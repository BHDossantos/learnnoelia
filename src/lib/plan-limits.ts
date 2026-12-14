// What paying for the Noelia plan actually changes: higher per-user limits on
// the Claude-backed features. ONE config for every limit — the routes and the
// /pricing copy both read it, so the page can't promise more than the server
// enforces.

export type PlanId = "free" | "noelia";
export type AiFeature = "coach" | "roleplay" | "translate";

export type Limit = { max: number; windowSeconds: number };

const HOUR = 3600;
const DAY = 86400;

export const AI_LIMITS: Record<AiFeature, Record<PlanId, Limit>> = {
  // Before this change: 30/hour for everyone.
  coach: {
    free: { max: 20, windowSeconds: DAY },
    noelia: { max: 60, windowSeconds: HOUR },
  },
  // Before this change: no per-user limit.
  roleplay: {
    free: { max: 20, windowSeconds: DAY },
    noelia: { max: 60, windowSeconds: HOUR },
  },
  // Before this change: no per-user limit.
  translate: {
    free: { max: 30, windowSeconds: DAY },
    noelia: { max: 120, windowSeconds: HOUR },
  },
};

export const AI_FEATURE_LABEL: Record<AiFeature, string> = {
  coach: "Coach chat messages",
  roleplay: "Roleplay replies",
  translate: "Translations",
};

/** "20 a day" / "60 an hour" — for pricing copy. */
export function describeLimit(l: Limit): string {
  const per = l.windowSeconds === DAY ? "a day" : l.windowSeconds === HOUR ? "an hour" : `per ${l.windowSeconds}s`;
  return `${l.max} ${per}`;
}

// Statuses that grant the paid plan. A subscription row only exists for
// someone who went through Stripe checkout (the webhook is the only writer).
// Legacy Bronze–Platinum rows also count: they are paying customers.
const PAID_STATUSES = new Set(["active", "trialing"]);

export function planFromSubscription(sub: { status?: string | null } | null | undefined): PlanId {
  return sub?.status && PAID_STATUSES.has(sub.status) ? "noelia" : "free";
}

type SubscriptionReader = {
  from: (table: "subscriptions") => any;
};

/**
 * The caller's plan, read from the saved subscription (RLS: own row only).
 * Fails to "free" on any error — the lower limit, never an unpaid upgrade.
 */
export async function getUserPlan(supabase: SubscriptionReader, userId: string): Promise<PlanId> {
  try {
    const { data, error } = await supabase
      .from("subscriptions")
      .select("status")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return "free";
    return planFromSubscription(data);
  } catch {
    return "free";
  }
}

/** Rate-limit key; plan + window are part of it so counters never mix. */
export function aiLimitKey(feature: AiFeature, plan: PlanId, userId: string): string {
  const l = AI_LIMITS[feature][plan];
  return `${feature}:${plan}:${l.windowSeconds}:${userId}`;
}

/**
 * Take one unit of the user's quota for a Claude-backed feature.
 * Returns whether the call is allowed and which plan was applied.
 */
export async function takeAiQuota(
  supabase: SubscriptionReader,
  userId: string,
  feature: AiFeature,
): Promise<{ allowed: boolean; plan: PlanId; limit: Limit }> {
  const plan = await getUserPlan(supabase, userId);
  const limit = AI_LIMITS[feature][plan];
  const { takeRateLimit } = await import("@/lib/rate-limit");
  const allowed = await takeRateLimit(aiLimitKey(feature, plan, userId), limit.max, limit.windowSeconds);
  return { allowed, plan, limit };
}

/** User-facing 429 text: honest about the cap and, for free users, the upgrade. */
export function limitMessage(feature: AiFeature, plan: PlanId): string {
  const l = AI_LIMITS[feature][plan];
  const what = AI_FEATURE_LABEL[feature].toLowerCase();
  return plan === "free"
    ? `You've used your free ${what} for now (${describeLimit(l)}). The Noelia plan raises this to ${describeLimit(AI_LIMITS[feature].noelia)} — see /pricing.`
    : `You've hit the limit for ${what} (${describeLimit(l)}). Take a short break and try again soon.`;
}

/**
 * Pricing-page lines for a plan, generated from AI_LIMITS so the page only
 * promises what the server enforces.
 */
export function planFeatureLines(plan: PlanId): string[] {
  const base = plan === "free" ? ["Every course and lesson, with reviews and progress tracking"] : [];
  return [
    ...base,
    ...(Object.keys(AI_LIMITS) as AiFeature[]).map(
      (f) => `${AI_FEATURE_LABEL[f]}: ${describeLimit(AI_LIMITS[f][plan])}`,
    ),
  ];
}
