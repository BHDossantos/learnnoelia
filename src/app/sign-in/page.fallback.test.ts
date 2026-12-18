import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ requestMagicLink: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ supabaseBrowser: () => ({ auth: {} }) }));
vi.mock("@/app/sign-in/actions", () => ({ requestMagicLink: mock.requestMagicLink }));
import SignInPage from "./page";
let tree: ReactTestRenderer;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("window", { location: { origin: "https://learnnoelia.com", search: "", hash: "", assign: vi.fn() } });
  act(() => { tree = create(React.createElement(SignInPage)); });
  act(() => {
    tree.root.findAllByType("input").find(i => i.props.type === "email")!.props.onChange({ target: { value: "qa@example.com" } });
  });
});
afterEach(() => { act(() => tree.unmount()); vi.unstubAllGlobals(); });
const submit = async () => {
  const form = tree.root.findAllByType("form")[0];
  await act(async () => { form.props.onSubmit({ preventDefault() {} }); await Promise.resolve(); await new Promise(r => setTimeout(r, 0)); });
};
it("moves the visitor to password sign-up when email links can't be sent", async () => {
  mock.requestMagicLink.mockResolvedValue({ ok: false, emailDown: true, error: "x" });
  await submit();
  const out = JSON.stringify(tree.toJSON());
  expect(out).toContain("Create an account");
  expect(out).toContain("couldn't email you a sign-in link");
  const email = tree.root.findAllByType("input").find(i => i.props.type === "email")!;
  expect(email.props.value).toBe("qa@example.com");
});
it("keeps ordinary magic-link errors on the magic-link form", async () => {
  mock.requestMagicLink.mockResolvedValue({ ok: false, error: "Enter a valid email address" });
  await submit();
  const out = JSON.stringify(tree.toJSON());
  expect(out).toContain("Enter a valid email address");
  expect(out).not.toContain("Create an account");
});
