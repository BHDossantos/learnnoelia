import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Lesson content (body, grammar notes) must not be readable by signed-out
// visitors: migration 0058 limits the anon role to the outline columns.
const teacher = "22222222-2222-4222-8222-222222222222";
const learner = "11111111-1111-4111-8111-111111111111";
const course = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const sql = (name: string) => readFileSync(`supabase/migrations/${name}`, "utf8");
let db: PGlite;

async function as(role: "anon" | "authenticated", uid = "") {
  await db.exec(`reset role; set role ${role}; set test.uid='${uid}'`);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  create table public.courses (id uuid primary key, teacher_id uuid, published boolean default false);
  create table public.lessons (
    id uuid primary key default gen_random_uuid(),
    course_id uuid not null references public.courses(id) on delete cascade,
    position int not null, title text not null, kind text not null,
    body jsonb not null, grammar_notes_md text, estimated_minutes int default 8
  );
  alter table public.courses enable row level security;
  alter table public.lessons enable row level security;
  create policy "courses public read" on public.courses for select using (published);
  create policy "lessons public read" on public.lessons for select using (
    exists (select 1 from public.courses c where c.id = course_id and c.published)
  );
  -- Supabase grants table privileges to both API roles by default.
  grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
  insert into public.courses values ('${course}', '${teacher}', true);
  insert into public.lessons (course_id, position, title, kind, body, grammar_notes_md)
    values ('${course}', 1, 'Greetings', 'reading', '{"text":"paid content"}', 'notes');`);
  await db.exec(sql("0008_lesson_authoring.sql"));
  await db.exec(sql("0058_lessons_body_signed_in_only.sql"));
}, 30000);

afterAll(async () => {
  await db?.close();
});

describe("lessons after 0058", () => {
  it("does not let a signed-out visitor read the body", async () => {
    await as("anon");
    await expect(db.query("select body from public.lessons")).rejects.toThrow(/permission denied/);
  });

  it("does not let a signed-out visitor read grammar notes or select *", async () => {
    await as("anon");
    await expect(db.query("select grammar_notes_md from public.lessons")).rejects.toThrow(/permission denied/);
    await expect(db.query("select * from public.lessons")).rejects.toThrow(/permission denied/);
  });

  it("still shows a signed-out visitor the course outline", async () => {
    await as("anon");
    const r = await db.query<{ title: string }>(
      "select id, course_id, position, title, kind, estimated_minutes from public.lessons",
    );
    expect(r.rows.map((x) => x.title)).toEqual(["Greetings"]);
  });

  it("keeps full lesson content for a signed-in learner", async () => {
    await as("authenticated", learner);
    const r = await db.query<{ body: { text: string } }>("select * from public.lessons");
    expect(r.rows[0].body.text).toBe("paid content");
  });

  it("keeps a teacher able to read and edit their own lesson", async () => {
    await as("authenticated", teacher);
    await db.exec(`update public.lessons set grammar_notes_md = 'edited' where course_id = '${course}'`);
    const r = await db.query<{ grammar_notes_md: string }>("select grammar_notes_md from public.lessons");
    expect(r.rows[0].grammar_notes_md).toBe("edited");
  });
});
