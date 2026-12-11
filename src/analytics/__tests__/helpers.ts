// Test helpers for the analytics facade (imported by *.test.* files only).
import { RUNTIME_META } from "../../config/runtime";
import { resetAnalyticsStateForTests } from "../analytics";
import { resetClarityForTests } from "../clarity";
import { resetGa4ForTests } from "../ga4";

export const TEST_GA4_ID = "G-TEST123456";
export const TEST_CLARITY_ID = "abc123xyz";

/** Puts the server's runtime meta tags in the page, as production does */
export function serveAnalyticsMeta({ ga4 = TEST_GA4_ID, clarity = TEST_CLARITY_ID }: { ga4?: string | null; clarity?: string | null } = {}) {
  for (const [name, value] of [
    [RUNTIME_META.ga4MeasurementId, ga4],
    [RUNTIME_META.clarityProjectId, clarity],
  ] as const) {
    document.head.querySelector(`meta[name="${name}"]`)?.remove();
    if (!value) continue;
    const meta = document.createElement("meta");
    meta.name = name;
    meta.content = value;
    document.head.appendChild(meta);
  }
}

/** Forgets every provider and page, removes scripts, metas, globals and cookies */
export function resetAnalytics() {
  resetAnalyticsStateForTests();
  resetGa4ForTests();
  resetClarityForTests();
  delete window.dataLayer;
  delete window.clarity;
  for (const key of Object.keys(window)) if (key.startsWith("ga-disable-")) delete (window as unknown as Record<string, unknown>)[key];
  document.querySelectorAll("script, meta[name^='scs-']").forEach((el) => el.remove());
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}

/** The dataLayer as plain arrays */
export const gtagCalls = () => (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
export const gtagEvents = (name?: string) => gtagCalls().filter((c) => c[0] === "event" && (!name || c[1] === name));
export const gtagScripts = () => document.querySelectorAll('script[src^="https://www.googletagmanager.com/gtag/js"]');
export const clarityScripts = () => document.querySelectorAll('script[src^="https://www.clarity.ms/tag/"]');
/** Calls queued for Clarity (the tag never loads in tests) */
export const clarityCalls = () => (window.clarity?.q ?? []) as unknown[][];
