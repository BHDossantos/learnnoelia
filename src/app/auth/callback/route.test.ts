import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn() }));
vi.mock("next/server", () => ({ NextResponse: { redirect: (url: URL) => ({ location: url.toString() }) } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: mock }) }));
import { GET } from "./route";
beforeEach(() => vi.resetAllMocks());

it("returns to school after a successful synthetic code exchange", async () => {
  mock.exchangeCodeForSession.mockResolvedValue({ error: null });
  const result = await GET(new Request("https://learnnoelia.com/auth/callback?code=fixture&redirectTo=%2Fschool"));
  expect(result).toEqual({ location: "https://learnnoelia.com/school" });
});
it("keeps the original destination when the provider rejects a code", async () => {
  mock.exchangeCodeForSession.mockResolvedValue({ error: { message: "expired" } });
  const result = await GET(new Request("https://learnnoelia.com/auth/callback?code=fixture&redirectTo=%2Fschool"));
  expect(result).toEqual({ location: "https://learnnoelia.com/sign-in?error=expired&redirectTo=%2Fschool" });
});
it("rejects external destination after successful exchange", async () => {
  mock.exchangeCodeForSession.mockResolvedValue({ error: null });
  const result = await GET(new Request("https://learnnoelia.com/auth/callback?code=fixture&redirectTo=%2F%2Fevil.example"));
  expect(result).toEqual({ location: "https://learnnoelia.com/" });
});

it("retains percent-encoded provider errors and the safe original destination", async () => {
  const result = await GET(new Request("https://learnnoelia.com/auth/callback?error_description=Provider+said+no&redirectTo=%2Fschool"));
  expect(result).toEqual({ location: "https://learnnoelia.com/sign-in?error=Provider%20said%20no&redirectTo=%2Fschool" });
  expect(mock.exchangeCodeForSession).not.toHaveBeenCalled();
});
