import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LOCALE_COOKIE, LOCALE_META, UI_LOCALES } from "@/lib/i18n/config";

const mock = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mock.refresh }) }));
import { LanguageSwitcher } from "./LanguageSwitcher";

let tree: ReactTestRenderer;
let cookieWrites: string[];

beforeEach(() => {
  mock.refresh.mockReset();
  cookieWrites = [];
  vi.stubGlobal("document", { set cookie(value: string) { cookieWrites.push(value); } });
  act(() => { tree = create(React.createElement(LanguageSwitcher, { current: "en" })); });
});
afterEach(() => {
  act(() => tree.unmount());
  vi.unstubAllGlobals();
});

const picker = () => tree.root.findByType("select");
const choose = (value: string) => act(() => picker().props.onChange({ target: { value } }));

it("offers all supported native names via an accessible native select", () => {
  expect(picker().props["aria-label"]).toBe("Change language");
  expect(picker().props.value).toBe("en");
  expect(picker().findAllByType("option").map(o => [o.props.value, o.props.lang, o.children[0]])).toEqual(
    UI_LOCALES.map(locale => [locale, locale, LOCALE_META[locale].native])
  );
});
it("persists an allowed language and refreshes the current route once", () => {
  choose("es");
  expect(cookieWrites).toEqual([`${LOCALE_COOKIE}=es; path=/; max-age=31536000; samesite=lax`]);
  expect(mock.refresh).toHaveBeenCalledTimes(1);
  act(() => tree.update(React.createElement(LanguageSwitcher, { current: "es" })));
  expect(picker().props.value).toBe("es");
  expect(picker().props.disabled).toBe(false);
});
it("does not disable the picker forever when refresh leaves locale unchanged", () => {
  choose("es");
  expect(picker().props.value).toBe("en");
  expect(picker().props.disabled).toBe(false);
  choose("pt");
  expect(mock.refresh).toHaveBeenCalledTimes(2);
  expect(cookieWrites[1]).toContain("=pt;");
});
it("never writes the cookie or refreshes for unchanged or unsupported values", () => {
  choose("en");
  choose("invalid");
  choose("es; path=/");
  expect(cookieWrites).toEqual([]);
  expect(mock.refresh).not.toHaveBeenCalled();
});
