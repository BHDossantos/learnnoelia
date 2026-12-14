import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ allowed: true, plan: "free" as string, generate: vi.fn(), keys: [] as string[] }));
vi.mock("@/lib/anthropic", () => ({ MODEL: "test-model", anthropic: { messages: { create: state.generate } } }));
vi.mock("@/lib/rate-limit", () => ({ takeRateLimit: async (key: string) => { state.keys.push(key); return state.allowed; } }));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "learner" } } }) },
    from: () => {
      const chain: any = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: state.plan === "noelia" ? { status: "active" } : null, error: null }) };
      return chain;
    },
  }),
}));
import { POST } from "./route";
const request = () => new Request("http://localhost/api/translate", { method: "POST", body: JSON.stringify({ text: "Hola", target: "en" }) });
beforeEach(() => { vi.stubEnv("ANTHROPIC_API_KEY", "test-only"); state.allowed = true; state.plan = "free"; state.keys = []; state.generate.mockReset(); });
it("refuses over the per-user limit without calling Claude", async () => {
  state.allowed = false;
  const r = await POST(request());
  expect(r.status).toBe(429);
  expect((await r.json()).error).toMatch(/Noelia plan/);
  expect(state.generate).not.toHaveBeenCalled();
});
it("applies the paid plan's limit key for an active subscription", async () => {
  state.plan = "noelia";
  state.generate.mockResolvedValue({ content: [{ type: "text", text: JSON.stringify({ translation: "Hello" }) }] });
  expect((await POST(request())).status).toBe(200);
  expect(state.keys[0]).toMatch(/^translate:noelia:/);
});
