// Public settings for the browser. In production the Node server writes them
// into each page from its environment (server/app.js, `PUBLIC_META`), so they
// can change without a rebuild; otherwise Vite's build-time values are used.
// Only public identifiers live here: never a secret.
import { ORIGIN } from "../constants/seo";

/** The meta tag names the server writes; keep in sync with server/app.js */
export const RUNTIME_META = {
  turnstileSiteKey: "scs-turnstile-site-key",
  ga4MeasurementId: "scs-ga4-measurement-id",
  clarityProjectId: "scs-clarity-project-id",
} as const;

export type RuntimeKey = keyof typeof RUNTIME_META;

/** The value the server put in the page, or "" (also outside a browser) */
export function servedValue(key: RuntimeKey): string {
  if (typeof document === "undefined") return "";
  return document.querySelector<HTMLMetaElement>(`meta[name="${RUNTIME_META[key]}"]`)?.content.trim() ?? "";
}

/** The production site and its www twin: the only hosts where build-time analytics IDs count */
const PRODUCTION_HOSTS = (() => {
  const host = new URL(ORIGIN).hostname;
  return new Set([host, host.startsWith("www.") ? host.slice(4) : `www.${host}`]);
})();

export function isProductionHost(hostname = typeof location === "undefined" ? "" : location.hostname): boolean {
  return PRODUCTION_HOSTS.has(hostname);
}
