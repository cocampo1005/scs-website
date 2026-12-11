// Redirects the server answers itself. The app's own pages are read from the
// built sitemap.xml (which a test keeps equal to src/routes.ts), so only links
// that no longer exist are listed here. Server-side copies of legacyKeys and
// RETIRED_SLUGS in src/content/work.ts; a test keeps them in sync.

/** Old /projects?case=<key> links → the case study's current slug */
export const LEGACY_CASE_KEYS = {
  "street-cat-clinic": "street-cat-clinic",
  "cat-solutions-305": "meowmax",
  meowmax: "meowmax",
};

/** Case studies that were taken down; their addresses lead to the work page's websites */
export const RETIRED_SLUGS = ["let-me-style-your-career", "bio-coatings-blast-it-off"];

/**
 * Where a request for an old address should go, or null.
 *
 * @param {string} pathname Without a trailing slash (except "/")
 * @param {URLSearchParams} query
 */
export function redirectFor(pathname, query) {
  if (pathname === "/projects") {
    const slug = LEGACY_CASE_KEYS[/** @type {keyof typeof LEGACY_CASE_KEYS} */ (query.get("case") ?? "")];
    return slug ? `/work/${slug}` : "/work";
  }
  const retired = pathname.match(/^\/work\/([a-z0-9-]+)$/)?.[1];
  if (retired && RETIRED_SLUGS.includes(retired)) return "/work#websites";
  return null;
}
