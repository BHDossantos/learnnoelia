import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mock = vi.hoisted(() => ({ from: vi.fn(), getUser: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  supabaseServer: async () => ({ auth: { getUser: mock.getUser }, from: mock.from }),
}));
const base = "http://localhost/api/lessons/offline?courseId=10000000-0000-0000-0000-000000000001&lessonId=20000000-0000-0000-0000-000000000002";
const req = (format = "practice") => new Request(base + "&format=" + format);
beforeEach(() => {
  vi.resetAllMocks();
  mock.getUser.mockResolvedValue({ data: { user: { id: "session-user" } }, error: null });
  const query = { select: () => query, eq: mock.eq, maybeSingle: mock.maybeSingle };
  mock.eq.mockReturnValue(query);
  mock.from.mockReturnValue(query);
});
describe("offline study sheet access", () => {
  it.each([null, {status:"active",tier:null}, {status:"active",tier:"unknown"}, {status:"canceled",tier:"bronze"}, {status:"trialing",tier:"bronze"}])("denies ineligible plans: %j", async (plan) => {
    mock.maybeSingle.mockResolvedValueOnce({ data: plan, error: null });
    expect((await GET(req())).status).toBe(403);
    expect(mock.from.mock.calls).toEqual([["subscriptions"]]);
  });
  it("denies failed authentication without reading any tables", async () => {
    mock.getUser.mockResolvedValueOnce({ data: { user: null }, error: { code: "synthetic" } });
    expect((await GET(req())).status).toBe(401);
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("fails closed when the subscription lookup fails", async () => {
    mock.maybeSingle.mockResolvedValueOnce({ data: null, error: { code: "synthetic" } });
    expect((await GET(req())).status).toBe(503);
    expect(mock.from.mock.calls).toEqual([["subscriptions"]]);
  });
  it.each(["bronze", "silver", "gold", "platinum"])("returns an uncached attachment to active %s", async (tier) => {
    mock.maybeSingle.mockResolvedValueOnce({ data: { status:"active", tier }, error: null })
      .mockResolvedValueOnce({ data: { title:"Synthetic Lesson", kind:"reading", body:{ sections:[{heading:"Synthetic",text:"A generated lesson paragraph for the offline sheet."}] } }, error:null });
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="Synthetic-Lesson-practice.md"');
    expect(await res.text()).toContain("A generated lesson paragraph");
    expect(mock.eq.mock.calls).toEqual([["user_id","session-user"],["id","20000000-0000-0000-0000-000000000002"],["course_id","10000000-0000-0000-0000-000000000001"]]);
  });
  it("rejects an unreadable or inaccessible lesson", async () => {
    mock.maybeSingle.mockResolvedValueOnce({ data: { status:"active",tier:"bronze" }, error:null })
      .mockResolvedValueOnce({ data:null,error:null });
    expect((await GET(req())).status).toBe(404);
  });
  it("rejects other output formats before fetching content", async () => {
    mock.maybeSingle.mockResolvedValueOnce({ data: { status:"active",tier:"bronze" }, error:null });
    expect((await GET(req("other"))).status).toBe(400);
    expect(mock.from.mock.calls).toEqual([["subscriptions"]]);
  });
});
