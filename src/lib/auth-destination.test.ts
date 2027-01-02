import { describe, expect, it } from "vitest";
import { safeAuthDestination, authCallbackUrl } from "./auth-destination";
describe("auth destination", () => {
  it.each([
    ["/school", "/school"], ["/tutors?sort=name#bio", "/tutors?sort=name#bio"],
    ["/pricing?plan=bronze", "/pricing?plan=bronze"], ["/safe/../school", "/school"],
    ["//evil.example", "/"], ["/\\evil.example", "/"], ["https://evil.example", "/"],
    ["/\n/evil.example", "/"], ["/test/..//evil.example", "/"],
    ["/sign-in", "/"], ["/auth/callback", "/"], [null, "/"], ["", "/"],
  ])("checks %s", (input, expected) => expect(safeAuthDestination(input)).toBe(expected));
  it("embeds destination in first-party callback", () => {
    expect(authCallbackUrl("https://learnnoelia.com", "/school")).toBe("https://learnnoelia.com/auth/callback?redirectTo=%2Fschool");
    expect(authCallbackUrl("https://learnnoelia.com", "//evil.example")).toBe("https://learnnoelia.com/auth/callback");
  });
});
