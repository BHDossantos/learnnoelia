-- 0058: signed-out visitors can no longer read lesson content.
--
-- 0001 gave lessons a "public read" policy with no role, so the anon role
-- (anyone holding the public API key, signed in or not) could select every
-- published lesson's body and grammar notes straight from /rest/v1/lessons.
-- The app itself never shows a lesson to a signed-out visitor: every page and
-- API route that reads body or grammar_notes_md first requires a signed-in
-- user, so it reads as the authenticated role, which keeps full access here.
--
-- Signed-out visitors keep the outline (id, course, position, title, kind,
-- minutes) so course listings still work; the content columns need a session.
--
-- This does NOT decide which signed-in users may read which lessons (free vs
-- paid plans). That is a pricing decision and a later change.

-- 1. Remove every SELECT path for signed-out visitors: the table grant, any
--    column grants, and anything they inherit through PUBLIC.
revoke select on public.lessons from public, anon;
do $$
declare col text;
begin
  for col in select column_name from information_schema.columns
             where table_schema = 'public' and table_name = 'lessons' loop
    execute format('revoke select (%I) on public.lessons from public, anon', col);
  end loop;
end $$;

-- 2. Signed-in users and the server keep full read access, whether they had
--    it directly or only through PUBLIC.
grant select on public.lessons to authenticated, service_role;

-- 3. Give signed-out visitors back only the outline.
grant select (id, course_id, position, title, kind, estimated_minutes)
  on public.lessons to anon;

-- 4. Fail the whole migration if anon can still read anything else, including
--    columns added later or privileges inherited from another role.
do $$
declare col text;
begin
  if has_table_privilege('anon', 'public.lessons', 'SELECT') then
    raise exception '0058: anon still has table-wide SELECT on lessons';
  end if;
  for col in select column_name from information_schema.columns
             where table_schema = 'public' and table_name = 'lessons'
               and column_name not in ('id', 'course_id', 'position', 'title', 'kind', 'estimated_minutes') loop
    if has_column_privilege('anon', 'public.lessons', col, 'SELECT') then
      raise exception '0058: anon can still read lessons.%', col;
    end if;
  end loop;
  if not has_table_privilege('authenticated', 'public.lessons', 'SELECT') then
    raise exception '0058: signed-in users lost SELECT on lessons';
  end if;
end $$;
