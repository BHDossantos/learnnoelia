import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
import { PricingTiers } from "./PricingTiers";

vi.mock("next/link", () => ({ default: "a" }));

const offline = { monthly: false, annual: false };
const unavailable = { bronze: offline, silver: offline, gold: offline, platinum: offline };

describe("public pricing availability", () => {
  it.each([false, true])("preserves actual availability without unverified promotion copy (live=%s)", (live) => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(React.createElement(PricingTiers, {
        live: { ...unavailable, silver: { monthly: live, annual: live } },
        currentTier: null,
        signedIn: false,
        currency: "eur",
      }));
    });
    try {
      const content = JSON.stringify(tree.toJSON());
      expect(content).not.toContain("7-day free trial on Silver and up");
      expect(content).not.toContain("Students save 30%");
      expect(content).toContain("Coming soon");
      expect(content).toContain("Start free");
      expect(tree.root.findAllByType("button").some((button) => button.children.join("") === "Choose Silver")).toBe(live);
    } finally {
      act(() => tree.unmount());
    }
  });
});
