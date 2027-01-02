import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ signUp: vi.fn(), signInWithPassword: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ supabaseBrowser: () => ({ auth: { signUp: mock.signUp, signInWithPassword: mock.signInWithPassword } }) }));
vi.mock("@/app/sign-in/actions", () => ({ requestMagicLink: vi.fn() }));
import SignInPage from "./page";
let tree: ReactTestRenderer;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("window", { location: { origin: "https://learnnoelia.com", search: "", hash: "", assign: vi.fn() } });
  act(() => { tree = create(React.createElement(SignInPage)); });
  act(() => tree.root.findAllByType("button").find(b => b.children.includes("Use a password instead"))!.props.onClick());
  act(() => {
    tree.root.findAllByType("input").find(i => i.props.type === "email")!.props.onChange({ target: { value: "qa@example.com" } });
    tree.root.findAllByType("input").find(i => i.props.type === "password")!.props.onChange({ target: { value: "test-password" } });
  });
});
afterEach(() => { act(() => tree.unmount()); vi.unstubAllGlobals(); });
const signup = () => tree.root.findAllByType("button").find(b => b.children.includes("Create an account"))!;
it("routes confirmation through the session exchange callback without claiming signup is complete", async () => {
  mock.signUp.mockResolvedValue({ data: { session: null }, error: null });
  await act(async () => { await signup().props.onClick(); });
  expect(mock.signUp).toHaveBeenCalledWith({ email: "qa@example.com", password: "test-password", options: { emailRedirectTo: "https://learnnoelia.com/auth/callback" } });
  expect(JSON.stringify(tree.toJSON())).toContain("Check your inbox to confirm");
  expect(window.location.assign).not.toHaveBeenCalled();
});
it("recovers from a network failure and allows retry", async () => {
  mock.signUp.mockRejectedValue(new Error("network"));
  await act(async () => { await signup().props.onClick(); });
  expect(signup().props.disabled).toBe(false);
  expect(JSON.stringify(tree.toJSON())).toContain("Check your connection");
});
it("does not bypass provider confirmation when signup returns an error", async () => {
  mock.signUp.mockResolvedValue({ data: {}, error: { message: "Signup unavailable" } });
  await act(async () => { await signup().props.onClick(); });
  expect(window.location.assign).not.toHaveBeenCalled();
  expect(signup().props.disabled).toBe(false);
  expect(JSON.stringify(tree.toJSON())).toContain("Signup unavailable");
});
it("explains an email outage on password sign-up instead of showing the raw mailer error", async () => {
  mock.signUp.mockResolvedValue({ data: {}, error: { message: "Error sending confirmation email" } });
  await act(async () => { await signup().props.onClick(); });
  const out = JSON.stringify(tree.toJSON());
  expect(out).toContain("couldn't send a confirmation email");
  expect(out).not.toContain("Error sending confirmation email");
  expect(window.location.assign).not.toHaveBeenCalled();
});

it("unlocks password sign-in after a rejected auth request, then allows a retry", async () => {
  mock.signInWithPassword.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ error: null });
  const form = () => tree.root.findByType("form");
  await act(async () => { await form().props.onSubmit({ preventDefault() {} }); });
  const btn = tree.root.findAllByType("button").find(b => b.props.type === "submit")!;
  expect(btn.props.disabled).toBe(false);
  expect(tree.root.findByProps({ role: "alert" }).children.join("")).toContain("Could not reach the sign-in service");
  expect(window.location.assign).not.toHaveBeenCalled();
  await act(async () => { await form().props.onSubmit({ preventDefault() {} }); });
  expect(window.location.assign).toHaveBeenCalledWith("/");
});

it("returns a signed-in school visitor to the original page", async () => {
  window.location.search = "?redirectTo=%2Fschool";
  mock.signInWithPassword.mockResolvedValue({ error: null });
  const form = tree.root.findByType("form");
  await act(async () => { await form.props.onSubmit({ preventDefault() {} }); });
  expect(window.location.assign).toHaveBeenCalledWith("/school");
});
it("preserves school intent through password confirmation", async () => {
  window.location.search = "?redirectTo=%2Fschool";
  mock.signUp.mockResolvedValue({ data: { session: null }, error: null });
  await act(async () => { await signup().props.onClick(); });
  expect(mock.signUp).toHaveBeenCalledWith({ email: "qa@example.com", password: "test-password", options: { emailRedirectTo: "https://learnnoelia.com/auth/callback?redirectTo=%2Fschool" } });
  expect(window.location.assign).not.toHaveBeenCalled();
});
it("rejects cross-site destination on immediate session", async () => {
  window.location.search = "?redirectTo=%2F%2Fevil.example";
  mock.signUp.mockResolvedValue({ data: { session: {} }, error: null });
  await act(async () => { await signup().props.onClick(); });
  expect(window.location.assign).toHaveBeenCalledWith("/");
});
