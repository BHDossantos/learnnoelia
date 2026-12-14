import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Shared vocabulary (vocab_items) must be addable by learners but never
// rewritable by them: migration 0057 drops the blanket UPDATE policy from 0014.
const learner = "11111111-1111-4111-8111-111111111111";
const sql = (name: string) => readFileSync(`supabase/migrations/${name}`, "utf8");
let db: PGlite;

async function asLearner() {
  await db.exec(`reset role; set role authenticated; set test.uid='${learner}'`);
}
async function asOwner() {
  await db.exec("reset role");
}
async function translationOf(term: string) {
  await asOwner();
  const r = await db.query<{ translation: string }>(
    "select translation from vocab_items where term = $1",
    [term],
  );
  return r.rows.map((x) => x.translation);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
  create function public.uuid_generate_v4() returns uuid language sql as $$select gen_random_uuid()$$;
  create table public.courses (id uuid primary key, teacher_id uuid, published boolean default false);
  create table public.vocab_items (
    id uuid primary key default uuid_generate_v4(),
    language text not null, dialect text, term text not null, translation text not null,
    ipa text, audio_url text, example_sentence text,
    unique (language, term, dialect)
  );
  alter table public.courses enable row level security;
  alter table public.vocab_items enable row level security;
  create policy "vocab public read" on public.vocab_items for select using (true);
  grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
  insert into public.vocab_items (language, dialect, term, translation)
    values ('es', 'mx', 'hola', 'hello');`);
  await db.exec(sql("0014_course_authoring.sql"));
  await db.exec(sql("0057_vocab_items_no_client_update.sql"));
}, 30000);

afterAll(async () => {
  await db?.close();
});

describe("vocab_items after 0057", () => {
  it("does not let a learner overwrite an existing entry", async () => {
    await asLearner();
    await db.exec(`update vocab_items set translation = 'goodbye' where term = 'hola'`);
    expect(await translationOf("hola")).toEqual(["hello"]);
  });

  it("rejects the old upsert-with-update path for an existing word", async () => {
    await asLearner();
    await expect(
      db.exec(`insert into vocab_items (language, dialect, term, translation)
        values ('es', 'mx', 'hola', 'goodbye')
        on conflict (language, term, dialect) do update set translation = excluded.translation`),
    ).rejects.toThrow();
    expect(await translationOf("hola")).toEqual(["hello"]);
  });

  it("still lets a learner add a missing word and skip one that exists", async () => {
    await asLearner();
    await db.exec(`insert into vocab_items (language, dialect, term, translation)
      values ('es', 'mx', 'gracias', 'thank you')
      on conflict (language, term, dialect) do nothing`);
    await db.exec(`insert into vocab_items (language, dialect, term, translation)
      values ('es', 'mx', 'hola', 'goodbye')
      on conflict (language, term, dialect) do nothing`);
    expect(await translationOf("gracias")).toEqual(["thank you"]);
    expect(await translationOf("hola")).toEqual(["hello"]);
  });
});
