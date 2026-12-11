// Which analytics providers this page may use. The one place that decides it.
//
// A provider is configured when
//   (a) the server wrote a valid ID into the page (production: the Node server
//       writes the meta tag only when its VITE_ENABLE_* flag is "true"), or
//   (b) the build compiled in a valid VITE_ ID with its VITE_ENABLE_* flag set
//       to "true", AND the page is on the production host.
// So development, preview and e2e builds never send data unless a test puts
// the meta tag in the page on purpose. Configured is not enough to load
// anything: the visitor's analytics consent is still required (analytics.ts).
import { isProductionHost, servedValue } from "../config/runtime";

export const GA4_ID_PATTERN = /^G-[A-Z0-9]{6,20}$/;
export const CLARITY_ID_PATTERN = /^[a-z0-9]{6,20}$/;

export type AnalyticsConfig = {
  /** GA4 measurement ID, or null when GA4 is off */
  ga4: string | null;
  /** Clarity project ID, or null when Clarity is off */
  clarity: string | null;
};

function resolve(served: string, built: string | undefined, flag: string | undefined, pattern: RegExp, productionHost: boolean): string | null {
  if (pattern.test(served)) return served;
  const id = (built ?? "").trim();
  if (flag === "true" && productionHost && pattern.test(id)) return id;
  return null;
}

export function analyticsConfig(): AnalyticsConfig {
  if (typeof document === "undefined") return { ga4: null, clarity: null };
  const env = import.meta.env;
  const production = isProductionHost();
  return {
    ga4: resolve(servedValue("ga4MeasurementId"), env.VITE_GA4_MEASUREMENT_ID, env.VITE_ENABLE_ANALYTICS, GA4_ID_PATTERN, production),
    clarity: resolve(servedValue("clarityProjectId"), env.VITE_CLARITY_PROJECT_ID, env.VITE_ENABLE_CLARITY, CLARITY_ID_PATTERN, production),
  };
}
