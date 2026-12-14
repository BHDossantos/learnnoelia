import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { create: state.create } } }) }));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "learner", email: "l@example.com" } } }) } }),
}));
import { POST } from "./route";
const request = (body: unknown = {}) => new Request("http://localhost/api/stripe/checkout", { method: "POST", body: JSON.stringify(body), headers: { host: "localhost" } });
beforeEach(() => { vi.unstubAllEnvs(); state.create.mockReset(); });
it("shows as offline until the €49 price ID is configured", async () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_only");
  vi.stubEnv("STRIPE_NOELIA_49_PRICE_ID", "");
  const r = await POST(request());
  expect(r.status).toBe(503);
  expect(await r.json()).toEqual({ offline: true });
  expect(state.create).not.toHaveBeenCalled();
});
it("sells only the €49 plan, monthly by default, whatever the body asks for", async () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_only");
  vi.stubEnv("STRIPE_NOELIA_49_PRICE_ID", "price_noelia");
  vi.stubEnv("STRIPE_PLATINUM_ANNUAL_PRICE_ID", "price_old");
  state.create.mockResolvedValue({ url: "https://checkout.example/s" });
  const r = await POST(request({ tier: "platinum", interval: "annual", currency: "usd" }));
  expect(r.status).toBe(200);
  const args = state.create.mock.calls[0][0];
  expect(args.mode).toBe("subscription");
  expect(args.line_items).toEqual([{ price: "price_noelia", quantity: 1 }]);
  expect(args.subscription_data.metadata).toEqual({ user_id: "learner", plan: "noelia" });
});
