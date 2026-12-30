import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Lesson content (body, grammar notes, any later column) must not be readable
// by signed-out visitors: migration 0058 limits the anon role to the outline
// columns, removes grants inherited through PUBLIC, and refuses to finish if
// anon can still read anything else.
const teacher = "22222222-2222-4222-8222-222222222222";
const otherTeacher = "44444444-4444-4444-8444-444444444444";
const learner = "11111111-1111-4111-8111-111111111111";
const course = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const draftCourse = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const sql = (name: string) => readFileSync(`supabase/migrations/${name}`, "utf8");

async function setup(db: PGlite, extra = "") {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  create table public.courses (id uuid primary key, teacher_id uuid, published boolean default false);
  create table public.lessons (
    id uuid primary key default gen_random_uuid(),
    course_id uuid not null references public.courses(id) on delete cascade,
    position int not null, title text not null, kind text not null,
    body jsonb not null, grammar_notes_md text, estimated_minutes int default 8,
    -- stands in for any content column added after 0001
    teacher_notes text
  );
  -- 0014 (applied below) also touches shared vocabulary.
  create table public.vocab_items (id uuid primary key default gen_random_uuid(), language text, dialect text, term text, translation text);
  alter table public.courses enable row level security;
  alter table public.lessons enable row level security;
  create policy "courses public read" on public.courses for select using (published);
  create policy "lessons public read" on public.lessons for select using (
    exists (select 1 from public.courses c where c.id = course_id and c.published)
  );
  -- Supabase grants table privileges to both API roles by default. Also add
  -- the leaks 0058 must close: a grant to PUBLIC and a column grant to anon.
  grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
  grant select on public.lessons to public;
  grant select (body, teacher_notes) on public.lessons to anon;
  insert into public.courses values ('${course}', '${teacher}', true), ('${draftCourse}', '${teacher}', false);
  insert into public.lessons (course_id, position, title, kind, body, grammar_notes_md, teacher_notes) values
    ('${course}', 1, 'Greetings', 'reading', '{"text":"paid content"}', 'notes', 'private'),
    ('${draftCourse}', 1, 'Draft lesson', 'reading', '{"text":"draft"}', null, null);
  ${extra}`);
  await db.exec(sql("0008_lesson_authoring.sql"));
  await db.exec(sql("0014_course_authoring.sql"));
}

let db: PGlite;

async function as(role: "anon" | "authenticated", uid = "") {
  await db.exec(`reset role; set role ${role}; set test.uid='${uid}'`);
}

beforeAll(async () => {
  db = new PGlite();
  await setup(db);
  await db.exec(sql("0058_lessons_body_signed_in_only.sql"));
}, 30000);

afterAll(async () => {
  await db?.close();
});

describe("lessons after 0058", () => {
  it("does not let a signed-out visitor read content columns or select *", async () => {
    await as("anon");
    for (const col of ["body", "grammar_notes_md", "teacher_notes", "*"]) {
      await expect(db.query(`select ${col} from public.lessons`)).rejects.toThrow(/permission denied/);
    }
  });

  it("does not let a signed-out visitor filter or sort on lesson content", async () => {
    await as("anon");
    await expect(db.query(`select id from public.lessons where body->>'text' = 'paid content'`))
      .rejects.toThrow(/permission denied/);
    await expect(db.query("select id from public.lessons order by grammar_notes_md"))
      .rejects.toThrow(/permission denied/);
  });

  it("closes access anon only had through PUBLIC or a column grant", async () => {
    await db.exec("reset role");
    const r = await db.query<{ t: boolean; b: boolean; n: boolean }>(`select
      has_table_privilege('anon','public.lessons','SELECT') as t,
      has_column_privilege('anon','public.lessons','body','SELECT') as b,
      has_column_privilege('anon','public.lessons','teacher_notes','SELECT') as n`);
    expect(r.rows).toEqual([{ t: false, b: false, n: false }]);
  });

  it("still shows a signed-out visitor the outline of published courses only", async () => {
    await as("anon");
    const r = await db.query<{ title: string }>(
      "select id, course_id, position, title, kind, estimated_minutes from public.lessons",
    );
    expect(r.rows.map((x) => x.title)).toEqual(["Greetings"]);
  });

  it("keeps full lesson content for a signed-in learner, but not drafts", async () => {
    await as("authenticated", learner);
    const r = await db.query<{ title: string; body: { text: string } }>("select * from public.lessons");
    expect(r.rows.map((x) => [x.title, x.body.text])).toEqual([["Greetings", "paid content"]]);
  });

  it("keeps a teacher able to read and edit their own lessons, drafts included", async () => {
    await as("authenticated", teacher);
    await db.exec(`update public.lessons set grammar_notes_md = 'edited' where course_id = '${course}'`);
    const r = await db.query<{ title: string; grammar_notes_md: string | null }>(
      "select title, grammar_notes_md from public.lessons order by title",
    );
    expect(r.rows).toEqual([{ title: "Draft lesson", grammar_notes_md: null }, { title: "Greetings", grammar_notes_md: "edited" }]);
  });

  it("does not let another teacher edit or see a course they don't own", async () => {
    await as("authenticated", otherTeacher);
    await db.exec(`update public.lessons set title = 'hijacked'`);
    expect((await db.query("select title from public.lessons")).rows).toEqual([{ title: "Greetings" }]);
    await db.exec("reset role");
    expect((await db.query("select title from public.lessons order by title")).rows)
      .toEqual([{ title: "Draft lesson" }, { title: "Greetings" }]);
  });
});

describe("0058 safety check", () => {
  it("fails the migration if anon can still read content through another role", async () => {
    const leaky = new PGlite();
    try {
      await setup(leaky, `create role leaky; grant select on public.lessons to leaky; grant leaky to anon;`);
      await expect(leaky.exec(sql("0058_lessons_body_signed_in_only.sql"))).rejects.toThrow(/anon still has/);
    } finally {
      await leaky.close();
    }
  }, 30000);
});
