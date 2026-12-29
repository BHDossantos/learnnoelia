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
revoke select on public.lessons from anon;
grant select (id, course_id, position, title, kind, estimated_minutes)
  on public.lessons to anon;
