import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Migration 0059 brings a database that ran 0052-0056 but skipped 0050_tutor,
// 0051 and 0057 (the live state) up to the full chain. These tests apply it
// twice on such a database, compare the result with a database that ran every
// migration in order, then walk a test from start to grade.
const student = "11111111-1111-4111-8111-111111111111";
const teacher = "22222222-2222-4222-8222-222222222222";
const outsider = "33333333-3333-4333-8333-333333333333";
const classroom = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const assessment = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const question = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const session = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const sql = (name: string) => readFileSync(`supabase/migrations/${name}`, "utf8");

async function base(db: PGlite) {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  create function public.uuid_generate_v4() returns uuid language sql as $$select gen_random_uuid()$$;
  create table profiles(id uuid primary key); insert into profiles values('${student}'),('${teacher}'),('${outsider}');
  create table classrooms(id uuid primary key); insert into classrooms values('${classroom}');
  create table public.courses(id uuid primary key, teacher_id uuid, published boolean default false);
  create table public.vocab_items(id uuid primary key default uuid_generate_v4(), language text not null, dialect text,
    term text not null, translation text not null, ipa text, audio_url text, example_sentence text, unique(language, term, dialect));
  alter table public.courses enable row level security; alter table public.vocab_items enable row level security;
  create policy "vocab public read" on public.vocab_items for select using (true);
  create table public.tutor_sessions(id uuid primary key, student_id uuid, tutor_id uuid, status text default 'live',
    ended_at timestamptz, stripe_payment_intent text, max_budget_cents int, cents_charged int default 0);
  create table public.payments(id uuid primary key, user_id uuid, session_id uuid, stripe_payment_intent text, amount_cents int, status text);
  alter table tutor_sessions enable row level security;
  create policy "session participants" on tutor_sessions for all using(auth.uid()=student_id or auth.uid()=tutor_id) with check(auth.uid()=student_id or auth.uid()=tutor_id);
  create function public.is_classroom_teacher(uuid) returns boolean language sql as $$select auth.uid()='${teacher}'::uuid and $1='${classroom}'::uuid$$;
  create function public.is_classroom_member(uuid) returns boolean language sql as $$select auth.uid()='${student}'::uuid and $1='${classroom}'::uuid$$;`);
  await db.exec(sql("0014_course_authoring.sql"));
  await db.exec(sql("0030_mastery_engine.sql"));
  await db.exec(sql("0046_assessment_engine.sql"));
  await db.exec(sql("0048_assessment_expansion.sql"));
  await db.exec(sql("0049_assessment_monitoring.sql"));
  await db.exec(`create table grade_items(id uuid primary key default gen_random_uuid(),classroom_id uuid,assessment_id uuid references assessments(id) on delete cascade,name text,type text,max_points numeric,published boolean,unique(classroom_id,assessment_id));
  create table grade_entries(id uuid primary key default gen_random_uuid(),grade_item_id uuid references grade_items(id) on delete cascade,student_id uuid,points numeric,graded_by uuid,graded_at timestamptz default now(),unique(grade_item_id,student_id));
  grant all on all tables in schema public to authenticated, service_role;
  grant usage on all sequences in schema public to authenticated, service_role;`);
}

// What 0059 must make identical: functions, policies, triggers, indexes,
// constraints, columns and table grants in public.
async function schema(db: PGlite) {
  const q = async (text: string) => (await db.query(text)).rows.map((r) => JSON.stringify(r)).sort();
  return {
    functions: await q(`select p.proname, pg_get_functiondef(p.oid) as def, p.proacl::text as acl
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'`),
    policies: await q(`select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname='public'`),
    triggers: await q(`select tgrelid::regclass::text as t, tgname, pg_get_triggerdef(oid) as def from pg_trigger where not tgisinternal`),
    indexes: await q(`select indexname, indexdef from pg_indexes where schemaname='public'`),
    constraints: await q(`select conrelid::regclass::text as t, conname, pg_get_constraintdef(oid) as def from pg_constraint where connamespace='public'::regnamespace`),
    columns: await q(`select table_name, column_name, data_type from information_schema.columns where table_schema='public'`),
    grants: await q(`select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public'`),
  };
}

let live: PGlite;
let full: PGlite;

beforeAll(async () => {
  // Live-like: 0050_tutor, 0051 and 0057 skipped, 0052 applied, then 0059 twice.
  live = new PGlite();
  await base(live);
  await live.exec(sql("0052_course_assessments.sql"));
  await live.exec(sql("0059_apply_missing_integrity_migrations.sql"));
  await live.exec(sql("0059_apply_missing_integrity_migrations.sql"));
  // Reference: every migration in order.
  full = new PGlite();
  await base(full);
  await full.exec(sql("0050_tutor_settlement_integrity.sql"));
  await full.exec(sql("0051_assessment_integrity.sql"));
  await full.exec(sql("0052_course_assessments.sql"));
  await full.exec(sql("0057_vocab_items_no_client_update.sql"));
  await full.exec(sql("0059_apply_missing_integrity_migrations.sql"));
  await live.exec(`insert into tutor_sessions values('${session}','${student}','${teacher}','live',null,'pi_test',1000,0);
    insert into vocab_items(language,dialect,term,translation) values('es','mx','hola','hello');`);
}, 60000);

afterAll(async () => {
  await live?.close();
  await full?.close();
});

async function as(role: "authenticated" | "service_role", uid = "") {
  await live.exec(`reset role; set role ${role}; set test.uid='${uid}'`);
}
async function owner() {
  await live.exec("reset role");
}

describe("0059 on a database that skipped 0050_tutor, 0051 and 0057", () => {
  it("runs twice and leaves the same schema as the full migration chain", async () => {
    expect(await schema(live)).toEqual(await schema(full));
  });

  it("does not change 0052's start_assessment_attempt", async () => {
    const def = (await live.query<{ d: string }>(
      "select pg_get_functiondef('public.start_assessment_attempt(uuid)'::regprocedure) as d",
    )).rows[0].d;
    expect(def).toContain("a.course_id is not null");
  });

  it("lets a learner start, save and submit a test, and records one grade", async () => {
    await owner();
    await live.exec(`insert into assessments(id,classroom_id,created_by,title,status) values('${assessment}','${classroom}','${teacher}','Exam','published');
      insert into assessment_questions(id,assessment_id,kind,prompt,points) values('${question}','${assessment}','short','Question',2);
      insert into assessment_answer_keys(question_id,correct_text) values('${question}','answer');`);
    await as("authenticated", student);
    const attempt = (await live.query<{ id: string }>(`select start_assessment_attempt('${assessment}') as id`)).rows[0].id;
    await live.query("select save_assessment_response($1,$2,$3)", [attempt, question, JSON.stringify({ text: "answer" })]);
    await as("service_role");
    await live.query("select submit_assessment_result($1,$2,$3)", [attempt, student,
      JSON.stringify([{ question_id: question, response: { text: "answer" }, points_awarded: 2, is_correct: true }])]);
    await owner();
    expect((await live.query("select status, published, score from assessment_attempts")).rows)
      .toEqual([{ status: "graded", published: true, score: "2" }]);
    expect((await live.query("select points from grade_entries")).rows).toEqual([{ points: "2" }]);
    expect((await live.query("select skill_kind from skill_states")).rows).toEqual([{ skill_kind: "assessment" }]);
  });

  it("lets the teacher score and publish a written answer", async () => {
    await owner();
    await live.exec(`delete from assessment_attempts; delete from grade_entries; delete from grade_items;
      delete from mastery_events; delete from skill_states; update assessment_questions set kind='written'`);
    await as("authenticated", student);
    const attempt = (await live.query<{ id: string }>(`select start_assessment_attempt('${assessment}') as id`)).rows[0].id;
    await live.query("select save_assessment_response($1,$2,$3)", [attempt, question, JSON.stringify({ text: "essay" })]);
    await as("service_role");
    await live.query("select submit_assessment_result($1,$2,$3)", [attempt, student,
      JSON.stringify([{ question_id: question, response: { text: "essay" }, points_awarded: null, is_correct: null }])]);
    await as("authenticated", teacher);
    await live.query(`select score_assessment_written('${classroom}','${attempt}','${question}',1.5,'Good')`);
    await live.query(`select publish_assessment_result('${classroom}','${attempt}')`);
    await owner();
    expect((await live.query("select status, published, score from assessment_attempts")).rows)
      .toEqual([{ status: "graded", published: true, score: "1.5" }]);
  });

  it("stops a learner from writing their own score or answer marks", async () => {
    await owner();
    const attempt = (await live.query<{ id: string }>("select id from assessment_attempts")).rows[0].id;
    await as("authenticated", student);
    await expect(live.exec("update assessment_attempts set score=100, max_score=100, published=true")).rejects.toThrow();
    await expect(live.exec("update assessment_responses set is_correct=true, points_awarded=2")).rejects.toThrow();
    await expect(live.query(`select submit_assessment_result('${attempt}','${student}','[]')`)).rejects.toThrow();
    await as("authenticated", outsider);
    await expect(live.query(`select score_assessment_written('${classroom}','${attempt}','${question}',2,null)`)).rejects.toThrow();
  });

  it("stops a learner from overwriting shared vocabulary but still lets them add a word", async () => {
    await as("authenticated", student);
    await live.exec("update vocab_items set translation='goodbye' where term='hola'");
    await live.exec(`insert into vocab_items(language,dialect,term,translation) values('es','mx','gracias','thank you')
      on conflict(language,term,dialect) do nothing`);
    await owner();
    expect((await live.query("select term, translation from vocab_items order by term")).rows)
      .toEqual([{ term: "gracias", translation: "thank you" }, { term: "hola", translation: "hello" }]);
  });

  it("keeps tutor billing server-only", async () => {
    await as("authenticated", student);
    await expect(live.exec("update tutor_sessions set cents_charged=0")).rejects.toThrow();
    await expect(live.query(`select begin_tutor_settlement('${session}','${student}')`)).rejects.toThrow();
    await as("service_role");
    const r = await live.query<{ state: string }>(`select (begin_tutor_settlement('${session}','${student}')).state`);
    expect(r.rows).toEqual([{ state: "pending" }]);
  });
});
