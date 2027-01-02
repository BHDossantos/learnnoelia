import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ signInWithOtp: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Map([["host", "learnnoelia.com"]]) }));
vi.mock("@/lib/rate-limit", () => ({ takeRateLimit: async () => true }));
vi.mock("@/lib/supabase/server", () => ({ supabaseServer: async () => ({ auth: { signInWithOtp: mock.signInWithOtp } }) }));
import { requestMagicLink } from "./actions";
beforeEach(() => vi.resetAllMocks());
it("flags mailer failures so the page can offer password sign-up", async () => {
  mock.signInWithOtp.mockResolvedValue({ error: { message: "Error sending magic link email" } });
  const res = await requestMagicLink({ email: "qa@example.com" });
  expect(res.ok).toBe(false);
  expect(res.emailDown).toBe(true);
  expect(res.error).not.toContain("Error sending");
});
it("passes other auth errors through unchanged", async () => {
  mock.signInWithOtp.mockResolvedValue({ error: { message: "Signups not allowed for otp" } });
  const res = await requestMagicLink({ email: "qa@example.com" });
  expect(res).toEqual({ ok: false, error: "Signups not allowed for otp" });
});
it("succeeds when the link is sent", async () => {
  mock.signInWithOtp.mockResolvedValue({ error: null });
  expect(await requestMagicLink({ email: "qa@example.com" })).toEqual({ ok: true });
});

it("preserves original school path in the OTP callback", async () => {
  mock.signInWithOtp.mockResolvedValue({ error: null });
  expect(await requestMagicLink({ email: "qa@example.com", redirectTo: "/school" })).toEqual({ ok: true });
  expect(mock.signInWithOtp).toHaveBeenCalledWith({
    email: "qa@example.com", options: { emailRedirectTo: expect.stringMatching(/\/auth\/callback\?redirectTo=%2Fschool$/) },
  });
});
