import { describe, expect, it } from "vitest";
import { BRAND, OG_IMAGE, pageMetadata } from "./page-metadata";
import sitemap from "@/app/sitemap";

describe("pageMetadata", () => {
  const meta = pageMetadata({ title: "Privacy Policy", description: "How we handle data.", path: "/legal/privacy" });

  it("passes a bare title so the layout template adds the brand once", () => {
    expect(meta.title).toBe("Privacy Policy");
    expect(String(meta.title)).not.toContain(BRAND);
  });

  it("gives the page its own canonical URL instead of the home page", () => {
    expect(meta.alternates?.canonical).toBe("/legal/privacy");
  });

  it("sets a per-page share card with the 1200x630 image", () => {
    const og = meta.openGraph as { url?: string; title?: string; images?: unknown[] };
    expect(og.url).toBe("/legal/privacy");
    expect(og.title).toBe(`Privacy Policy — ${BRAND}`);
    expect(og.images).toEqual([OG_IMAGE]);
    expect(OG_IMAGE.width).toBe(1200);
    expect(OG_IMAGE.height).toBe(630);
    const tw = meta.twitter as { card?: string; title?: string };
    expect(tw.card).toBe("summary_large_image");
    expect(tw.title).toBe(`Privacy Policy — ${BRAND}`);
  });

  it("adds a leading slash when the path has none", () => {
    expect(pageMetadata({ title: "x", description: "y", path: "legal/terms" }).alternates?.canonical).toBe("/legal/terms");
  });
});

describe("sitemap", () => {
  it("lists every public legal page", () => {
    const urls = sitemap().map((e) => new URL(e.url).pathname);
    for (const p of ["/legal/privacy", "/legal/terms", "/legal/support", "/legal/delete-account"]) {
      expect(urls).toContain(p);
    }
  });
});
