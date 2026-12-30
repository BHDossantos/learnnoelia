-- 0059: apply the three integrity migrations that never reached production.
--
-- The live database has 0052-0056 but not 0050_tutor_settlement_integrity,
-- 0051_assessment_integrity or 0057_vocab_items_no_client_update. The app
-- already calls the functions those files create (save_assessment_response,
-- submit_assessment_result, score_assessment_written, publish_assessment_result,
-- begin_tutor_settlement, finish_tutor_settlement), so learners can start a
-- test but cannot save or submit it, and can still write their own scores.
--
-- 0051 cannot be run as it stands on that database: it fails on
-- start_assessment_attempt (already created by 0052), and its versions of
-- start_assessment_attempt and commit_assessment_result are older than
-- 0052's. This file is the three migrations combined, without those two
-- functions, written to be safe to run more than once:
--   * create or replace for every function;
--   * if not exists on the table, column and index;
--   * drop policy / trigger if exists before each create.
-- On a fresh database that already ran 0050-0057 it changes nothing.
-- src/lib/missing-integrity-migrations-db.test.ts runs it twice and checks the
-- result matches the full migration chain.

-- == from 0050_tutor_settlement_integrity ==
-- Paid tutoring is paused until payment authorization is implemented.
-- Participants may read sessions but must never edit provider IDs or amounts.
drop policy if exists "session participants" on public.tutor_sessions;
drop policy if exists "session participants read" on public.tutor_sessions;
create policy "session participants read" on public.tutor_sessions
  for select to authenticated using (auth.uid() = student_id or auth.uid() = tutor_id);
revoke insert, update, delete on public.tutor_sessions from anon, authenticated;
grant select, update on public.tutor_sessions to service_role;
grant select, insert on public.payments to service_role;

create table if not exists public.tutor_settlements (
  session_id uuid primary key references public.tutor_sessions(id) on delete cascade,
  stripe_payment_intent text unique,
  state text not null default 'pending' check (state in ('pending','review_required','captured','cancelled')),
  amount_cents integer not null default 0 check (amount_cents >= 0),
  ended_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.tutor_settlements enable row level security;
revoke all on public.tutor_settlements from public, anon, authenticated;
grant all on public.tutor_settlements to service_role;

-- SECURITY INVOKER: service_role is the sole caller. Owner checks are also
-- enforced here so an application bug cannot freeze another user's session.
create or replace function public.begin_tutor_settlement(p_session uuid, p_actor uuid)
returns public.tutor_settlements language plpgsql security invoker set search_path = '' as $$
declare s public.tutor_sessions; result public.tutor_settlements;
begin
  select * into s from public.tutor_sessions where id=p_session for update;
  if not found or p_actor is null or (p_actor <> s.student_id and p_actor <> s.tutor_id) then
    raise exception 'session not found';
  end if;
  select * into result from public.tutor_settlements where session_id=p_session;
  if found then return result; end if;
  insert into public.tutor_settlements(session_id,stripe_payment_intent,ended_at)
    values(s.id,s.stripe_payment_intent,coalesce(s.ended_at,now())) returning * into result;
  update public.tutor_sessions set status='ended',ended_at=result.ended_at where id=s.id;
  return result;
end $$;
revoke all on function public.begin_tutor_settlement(uuid,uuid) from public, anon, authenticated;
grant execute on function public.begin_tutor_settlement(uuid,uuid) to service_role;

-- Receipt and session accounting commit together. Replayed or concurrent
-- reconciliation cannot duplicate a payment or downgrade a confirmed result.
create or replace function public.finish_tutor_settlement(p_session uuid,p_state text,p_amount integer)
returns public.tutor_settlements language plpgsql security invoker set search_path = '' as $$
declare s public.tutor_sessions; result public.tutor_settlements;
begin
  if p_state is null or p_amount is null or p_state not in ('review_required','captured','cancelled') or p_amount < 0
    or (p_state <> 'captured' and p_amount <> 0) then raise exception 'invalid outcome'; end if;
  select * into result from public.tutor_settlements where session_id=p_session for update;
  if not found then raise exception 'missing settlement'; end if;
  if result.state in ('captured','cancelled') then return result; end if;
  select * into s from public.tutor_sessions where id=p_session;
  if p_state='captured' and (s.max_budget_cents is null or p_amount > s.max_budget_cents) then
    raise exception 'receipt exceeds approved budget';
  end if;
  -- Old payment rows were not reliably provider-verified. Keep them for
  -- reconciliation; never silently create a second receipt for that session.
  if exists(select 1 from public.payments where session_id=p_session and id<>p_session) then
    p_state := 'review_required'; p_amount := 0;
  end if;
  if p_state='captured' then
    insert into public.payments(id,user_id,session_id,stripe_payment_intent,amount_cents,status)
      values(s.id,s.student_id,s.id,result.stripe_payment_intent,p_amount,'captured');
  end if;
  update public.tutor_settlements set state=p_state,amount_cents=p_amount,updated_at=now()
    where session_id=p_session returning * into result;
  update public.tutor_sessions set cents_charged=p_amount where id=p_session;
  return result;
end $$;
revoke all on function public.finish_tutor_settlement(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.finish_tutor_settlement(uuid,text,integer) to service_role;

-- == from 0051_assessment_integrity (without start_assessment_attempt and commit_assessment_result) ==
-- All result mutations take the attempt lock. Clients may read through existing
-- RLS, but cannot bypass validation by directly writing scores or status.
revoke insert,update,delete on public.assessment_attempts,public.assessment_responses from public,anon,authenticated;
alter table public.skill_states drop constraint if exists skill_states_skill_kind_check;
alter table public.skill_states add constraint skill_states_skill_kind_check check(skill_kind in ('lesson','concept','skill','assessment'));
alter table public.mastery_events add column if not exists assessment_attempt_id uuid references public.assessment_attempts(id) on delete cascade;
create unique index if not exists assessment_mastery_once on public.mastery_events(assessment_attempt_id,skill_id) where assessment_attempt_id is not null;
-- Preserve general self-study evidence policies, excluding formal assessments.
drop policy if exists "own mastery_events" on public.mastery_events;
create policy "own mastery_events" on public.mastery_events for all using(auth.uid()=user_id and assessment_attempt_id is null and skill_kind<>'assessment') with check(auth.uid()=user_id and assessment_attempt_id is null and skill_kind<>'assessment');
drop policy if exists "read own assessment evidence" on public.mastery_events;
create policy "read own assessment evidence" on public.mastery_events for select using(auth.uid()=user_id);
drop policy if exists "own skill_states" on public.skill_states;
create policy "own skill_states" on public.skill_states for all using(auth.uid()=user_id and skill_kind<>'assessment') with check(auth.uid()=user_id and skill_kind<>'assessment');
drop policy if exists "read own assessment state" on public.skill_states;
create policy "read own assessment state" on public.skill_states for select using(auth.uid()=user_id);


create or replace function public.save_assessment_response(p_attempt uuid,p_question uuid,p_response jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts;
begin
 select * into a from public.assessment_attempts where id=p_attempt for update;
 if auth.uid() is null or not found or a.student_id<>auth.uid() or a.status<>'in_progress' then raise exception 'Attempt is unavailable or already submitted'; end if;
 if not exists(select 1 from public.assessment_questions where id=p_question and assessment_id=a.assessment_id) then raise exception 'Question not in this assessment'; end if;
 if pg_catalog.pg_column_size(p_response)>100000 then raise exception 'Answer too large'; end if;
 insert into public.assessment_responses(attempt_id,question_id,response) values(a.id,p_question,p_response)
 on conflict(attempt_id,question_id) do update set response=excluded.response,updated_at=now();
end $$;
revoke all on function public.save_assessment_response(uuid,uuid,jsonb) from public,anon;
grant execute on function public.save_assessment_response(uuid,uuid,jsonb) to authenticated;

-- Freeze question/key definitions once an attempt exists. This also makes the
-- server-side grading snapshot stable while an answer submission is in flight.
create or replace function public.guard_assessment_definition() returns trigger language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 if tg_table_name='assessment_questions' then
   if tg_op='INSERT' then aid:=new.assessment_id; else aid:=old.assessment_id; end if;
   if tg_op='UPDATE' and new.assessment_id<>old.assessment_id then raise exception 'Cannot move a question'; end if;
 else
   if tg_op='INSERT' then select assessment_id into aid from public.assessment_questions where id=new.question_id;
   else select assessment_id into aid from public.assessment_questions where id=old.question_id; end if;
   if tg_op='UPDATE' and new.question_id<>old.question_id then raise exception 'Cannot move an answer key'; end if;
 end if;
 perform 1 from public.assessments where id=aid for update;
 -- Parent deletion cascades are allowed; direct edits remain locked.
 if not found then if tg_op='DELETE' then return old; else return new; end if; end if;
 if exists(select 1 from public.assessment_attempts where assessment_id=aid) then raise exception 'Assessment has attempts; create a new assessment to change questions or keys'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function public.guard_assessment_definition() from public,anon,authenticated;
drop trigger if exists freeze_assessment_questions on public.assessment_questions;
create trigger freeze_assessment_questions before insert or update or delete on public.assessment_questions for each row execute function public.guard_assessment_definition();
drop trigger if exists freeze_assessment_keys on public.assessment_answer_keys;
create trigger freeze_assessment_keys before insert or update or delete on public.assessment_answer_keys for each row execute function public.guard_assessment_definition();


-- Only the trusted server can submit computed grades. Identity comes from its
-- verified user session; clients never receive answer keys or this capability.
create or replace function public.submit_assessment_result(p_attempt uuid,p_actor uuid,p_results jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare at public.assessment_attempts; q public.assessment_questions; r jsonb;
begin
 select * into at from public.assessment_attempts where id=p_attempt for update;
 if not found or p_actor is null or at.student_id<>p_actor then raise exception 'Attempt not found'; end if;
 if at.status<>'in_progress' then return at.assessment_id; end if;
 if p_results is null or jsonb_typeof(p_results)<>'array' or jsonb_array_length(p_results)=0 or jsonb_array_length(p_results)<>(select count(*) from public.assessment_questions where assessment_id=at.assessment_id) or (select count(distinct value->>'question_id') from jsonb_array_elements(p_results))<>jsonb_array_length(p_results) then raise exception 'Incomplete grading result'; end if;
 for r in select value from jsonb_array_elements(p_results) loop
   select * into q from public.assessment_questions where id=(r->>'question_id')::uuid and assessment_id=at.assessment_id;
   if not found or q.points<0 or q.points::text in ('NaN','Infinity','-Infinity') or (q.kind<>'written' and (r->>'points_awarded' is null or (r->>'points_awarded')::numeric<0 or (r->>'points_awarded')::numeric>q.points)) or (q.kind='written' and r->>'points_awarded' is not null) then raise exception 'Invalid grading result'; end if;
   insert into public.assessment_responses(attempt_id,question_id,response,points_awarded,is_correct) values(at.id,q.id,r->'response',(r->>'points_awarded')::numeric,(r->>'is_correct')::boolean)
   on conflict(attempt_id,question_id) do update set response=excluded.response,points_awarded=excluded.points_awarded,is_correct=excluded.is_correct,updated_at=now();
 end loop;
 update public.assessment_attempts set status='submitted',submitted_at=now(),score=(select sum(points_awarded) from public.assessment_responses where attempt_id=at.id),max_score=(select sum(points) from public.assessment_questions where assessment_id=at.assessment_id) where id=at.id;
 if not exists(select 1 from public.assessment_questions where assessment_id=at.assessment_id and kind='written') then perform public.commit_assessment_result(at.id); end if;
 return at.assessment_id;
end $$;
revoke all on function public.submit_assessment_result(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.submit_assessment_result(uuid,uuid,jsonb) to service_role;

create or replace function public.score_assessment_written(p_classroom uuid,p_attempt uuid,p_question uuid,p_points numeric,p_feedback text) returns void
language plpgsql security definer set search_path='' as $$
declare at public.assessment_attempts; maximum numeric;
begin
 select * into at from public.assessment_attempts where id=p_attempt for update;
 if auth.uid() is null or not found or not exists(select 1 from public.assessments where id=at.assessment_id and classroom_id=p_classroom and public.is_classroom_teacher(classroom_id)) then raise exception 'Attempt not found'; end if;
 if at.status<>'submitted' or at.published then raise exception 'Only submitted, unpublished attempts can be scored'; end if;
 select points into maximum from public.assessment_questions where id=p_question and assessment_id=at.assessment_id and kind='written';
 if not found or p_points is null or p_points<0 or p_points>maximum or p_points::text in ('NaN','Infinity','-Infinity') then raise exception 'Invalid written score'; end if;
 update public.assessment_responses set points_awarded=p_points,is_correct=(p_points=maximum),feedback_md=p_feedback,updated_at=now() where attempt_id=at.id and question_id=p_question;
 if not found then raise exception 'Response not found'; end if;
end $$;
revoke all on function public.score_assessment_written(uuid,uuid,uuid,numeric,text) from public,anon;
grant execute on function public.score_assessment_written(uuid,uuid,uuid,numeric,text) to authenticated;

create or replace function public.publish_assessment_result(p_classroom uuid,p_attempt uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare at public.assessment_attempts;
begin
 select * into at from public.assessment_attempts where id=p_attempt for update;
 if auth.uid() is null or not found or not exists(select 1 from public.assessments where id=at.assessment_id and classroom_id=p_classroom and public.is_classroom_teacher(classroom_id)) then raise exception 'Attempt not found'; end if;
 perform public.commit_assessment_result(at.id);
 return at.assessment_id;
end $$;
revoke all on function public.publish_assessment_result(uuid,uuid) from public,anon;
grant execute on function public.publish_assessment_result(uuid,uuid) to authenticated;

-- == from 0057_vocab_items_no_client_update ==
-- 0057: learners can no longer overwrite shared vocabulary.
--
-- vocab_items is one pool every learner reads (term, translation, IPA, audio
-- link). 0014 granted "vocab authenticated update ... using (true)" so the SRS
-- upsert's ON CONFLICT DO UPDATE path would pass RLS, which let any signed-in
-- user rewrite any entry through /rest/v1/vocab_items.
--
-- The app now looks an item up first and inserts it only if it is missing
-- (ON CONFLICT DO NOTHING, which needs INSERT but not UPDATE), so the update
-- policy is no longer needed. Learners can still add new items; only the
-- service role (and the owner) can change existing ones.
--
-- Apply AFTER the app change in src/lib/srs-server.ts is deployed: with the
-- old code still live, rating a card for an existing word would fail RLS.
drop policy if exists "vocab authenticated update" on public.vocab_items;
