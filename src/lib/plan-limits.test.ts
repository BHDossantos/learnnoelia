import { describe, expect, it } from "vitest";
import {
  AI_LIMITS, aiLimitKey, describeLimit, getUserPlan, limitMessage,
  planFeatureLines, planFromSubscription,
} from "./plan-limits";
import { NOELIA_PLAN, noeliaPriceLabel } from "./pricing";

const reader = (result: { data?: unknown; error?: unknown } | Error) => ({
  from: () => {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => {
        if (result instanceof Error) throw result;
        return { data: result.data ?? null, error: result.error ?? null };
      },
    };
    return chain;
  },
});

describe("plan from the saved subscription", () => {
  it("only active or trialing rows are paid", () => {
    expect(planFromSubscription({ status: "active" })).toBe("noelia");
    expect(planFromSubscription({ status: "trialing" })).toBe("noelia");
    for (const status of ["past_due", "canceled", "inactive", null]) {
      expect(planFromSubscription({ status })).toBe("free");
    }
    expect(planFromSubscription(null)).toBe("free");
  });

  it("reads the row and fails closed to free", async () => {
    expect(await getUserPlan(reader({ data: { status: "active" } }), "u")).toBe("noelia");
    expect(await getUserPlan(reader({ data: null }), "u")).toBe("free");
    expect(await getUserPlan(reader({ error: { message: "boom" } }), "u")).toBe("free");
    expect(await getUserPlan(reader(new Error("network")), "u")).toBe("free");
  });
});

describe("limits config", () => {
  it("paid limits are higher than free for every feature", () => {
    for (const f of Object.keys(AI_LIMITS) as (keyof typeof AI_LIMITS)[]) {
      const free = AI_LIMITS[f].free, paid = AI_LIMITS[f].noelia;
      // Compare per-day capacity.
      expect((paid.max * 86400) / paid.windowSeconds).toBeGreaterThan((free.max * 86400) / free.windowSeconds);
    }
  });

  it("keys never share counters across plans or features", () => {
    const keys = new Set([
      aiLimitKey("coach", "free", "u"), aiLimitKey("coach", "noelia", "u"),
      aiLimitKey("roleplay", "free", "u"), aiLimitKey("translate", "free", "u"),
    ]);
    expect(keys.size).toBe(4);
  });

  it("pricing copy is generated from the enforced limits", () => {
    const paid = planFeatureLines("noelia").join("\n");
    expect(paid).toContain(describeLimit(AI_LIMITS.coach.noelia));
    expect(paid).toContain(describeLimit(AI_LIMITS.translate.noelia));
    const free = planFeatureLines("free").join("\n");
    expect(free).toContain(describeLimit(AI_LIMITS.roleplay.free));
    expect(free + paid).not.toMatch(/trial|students|offline|unlimited|certificate|tutor/i);
    expect(limitMessage("coach", "free")).toContain(describeLimit(AI_LIMITS.coach.noelia));
  });
});

describe("€49 plan label", () => {
  it("follows the one billing constant", () => {
    expect(NOELIA_PLAN.amountEur).toBe(49);
    expect(NOELIA_PLAN.currency).toBe("eur");
    expect(noeliaPriceLabel("monthly")).toEqual({ amount: "€49", suffix: "/ month" });
    expect(noeliaPriceLabel("one_time")).toEqual({ amount: "€49", suffix: "one-time" });
  });
});
