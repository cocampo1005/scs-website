// Site-wide SEO facts: one place for the canonical origin, names and the
// default social image. Page-specific titles and descriptions live in
// src/seo/pages.ts; structured data in src/seo/schema.ts.

/** The canonical origin. Every canonical URL, sitemap entry and JSON-LD @id is built from it. */
export const ORIGIN = "https://solidcodesolutionsllc.com";

export const SITE_NAME = "Solid Code Solutions";
export const LEGAL_NAME = "Solid Code Solutions LLC";
export const LOCALE = "en_US";
export const LANGUAGE = "en";

/** The square-ish brand logo used in structured data (public/) */
export const LOGO_PATH = "/solid-code-solutions-llc-logo.png";

export type OgImage = { url: string; width: number; height: number; alt: string };

// Shared social preview (1200x630) for every page without its own
export const DEFAULT_OG_IMAGE: OgImage = {
  url: "/og-default.jpg",
  width: 1200,
  height: 630,
  alt: "Solid Code Solutions: custom software built around your business",
};

/**
 * Where the business works. Based in South Florida (no public office address),
 * serving the region in person and clients anywhere remotely.
 */
export const SERVICE_AREA = {
  region: "South Florida",
  places: ["Fort Lauderdale", "Plantation", "Miami", "Broward County", "Miami-Dade County"],
  remote: "United States",
} as const;

/** An absolute URL on the canonical origin, without query or fragment */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const clean = path.split(/[?#]/)[0] || "/";
  return `${ORIGIN}${clean.startsWith("/") ? clean : `/${clean}`}`;
}
