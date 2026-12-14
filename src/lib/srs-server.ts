import { supabaseServer } from "@/lib/supabase/server";
import { reviewCard } from "@/lib/srs";

export type RateInput = {
  language: string;
  dialect?: string | null;
  term: string;
  translation: string;
  ipa?: string | null;
  example?: string | null;
  rating: number;
};

type ServerClient = Awaited<ReturnType<typeof supabaseServer>>;
type VocabInput = Omit<RateInput, "rating">;

async function lookupVocab(supabase: ServerClient, item: VocabInput) {
  let query = supabase
    .from("vocab_items")
    .select("id")
    .eq("language", item.language)
    .eq("term", item.term);
  query = item.dialect ? query.eq("dialect", item.dialect) : query.is("dialect", null);
  const { data, error } = await query.limit(1);
  if (error) throw error;
  return (data?.[0] as { id: string } | undefined) ?? null;
}

// vocab_items is a shared pool every learner reads, so a learner may add a
// missing word but never rewrite an existing one (no UPDATE policy since
// migration 0057). Look the word up first; insert only if it is missing
// (ON CONFLICT DO NOTHING needs no UPDATE right), then read it back, which
// also covers a concurrent insert by another learner.
export async function findOrCreateVocab(supabase: ServerClient, item: VocabInput) {
  const found = await lookupVocab(supabase, item);
  if (found) return found;

  const { error: insertErr } = await supabase.from("vocab_items").upsert(
    {
      language: item.language,
      dialect: item.dialect ?? null,
      term: item.term,
      translation: item.translation,
      ipa: item.ipa ?? null,
      example_sentence: item.example ?? null,
    },
    { onConflict: "language,term,dialect", ignoreDuplicates: true },
  );
  if (insertErr) throw insertErr;

  const created = await lookupVocab(supabase, item);
  if (!created) throw new Error("vocab insert failed");
  return created;
}

export async function rateCardForUser(input: RateInput) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthorized");

  // 1) Find the shared vocab item, adding it only if it is missing.
  const vocab = await findOrCreateVocab(supabase, input);

  // 2) Get or create card
  const { data: existing } = await supabase
    .from("srs_cards")
    .select("id,ease,interval_days,repetitions,due_at")
    .eq("user_id", user.id)
    .eq("vocab_id", vocab.id)
    .maybeSingle();

  const current = existing
    ? {
        ease: existing.ease,
        intervalDays: existing.interval_days,
        repetitions: existing.repetitions,
        dueAt: new Date(existing.due_at),
      }
    : { ease: 2.5, intervalDays: 0, repetitions: 0, dueAt: new Date() };

  const next = reviewCard(current, input.rating);

  if (existing) {
    await supabase
      .from("srs_cards")
      .update({
        ease: next.ease,
        interval_days: next.intervalDays,
        repetitions: next.repetitions,
        due_at: next.dueAt.toISOString(),
        last_reviewed_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
    await supabase.from("srs_reviews").insert({ card_id: existing.id, rating: input.rating });
    return { cardId: existing.id, dueAt: next.dueAt };
  }

  const { data: created } = await supabase
    .from("srs_cards")
    .insert({
      user_id: user.id,
      vocab_id: vocab.id,
      ease: next.ease,
      interval_days: next.intervalDays,
      repetitions: next.repetitions,
      due_at: next.dueAt.toISOString(),
      last_reviewed_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (created) {
    await supabase.from("srs_reviews").insert({ card_id: created.id, rating: input.rating });
  }
  return { cardId: created?.id, dueAt: next.dueAt };
}

export async function ensureCardsForVocab(
  items: Array<Omit<RateInput, "rating">>,
) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  for (const it of items) {
    let vocab: { id: string };
    try {
      vocab = await findOrCreateVocab(supabase, it);
    } catch {
      continue;
    }
    await supabase
      .from("srs_cards")
      .upsert(
        { user_id: user.id, vocab_id: vocab.id },
        { onConflict: "user_id,vocab_id", ignoreDuplicates: true },
      );
  }
}
