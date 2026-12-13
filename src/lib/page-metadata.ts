import type { Metadata } from "next";

// Per-page SEO metadata for public pages. The root layout sets a site-wide
// canonical ("/") and one Open Graph/Twitter title for every page, so a page
// that only exports { title } is shared and indexed as if it were the home
// page. Spread this into a page's `metadata` to give it its own canonical URL,
// description and share card. Next.js replaces (not merges) the parent's
// openGraph/twitter objects, so the share image is repeated here.

export const BRAND = "Noelia";
export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "Noelia — Learn anything, out loud." };

export function pageMetadata(opts: { title: string; description: string; path: string }): Metadata {
  const path = opts.path.startsWith("/") ? opts.path : `/${opts.path}`;
  const shareTitle = `${opts.title} — ${BRAND}`;
  return {
    // The layout's title template appends " — Noelia", so pass the bare title.
    title: opts.title,
    description: opts.description,
    alternates: { canonical: path },
    openGraph: {
      url: path,
      title: shareTitle,
      description: opts.description,
      siteName: BRAND,
      type: "website",
      images: [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: opts.description,
      images: [OG_IMAGE.url],
    },
  };
}
