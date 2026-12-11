// The events the site may report, and the only parameters they may carry.
// Reference with triggers and purposes: docs/seo-and-analytics.md, "Event reference".

export type AnalyticsEvents = {
  /** Sent by the facade itself, once per route (trackPageView) */
  page_view: Record<string, never>;
  /** The contact endpoint accepted a message ({ ok: true }); once per send */
  generate_lead: { form_id: "contact"; lead_source: "contact_form" };
  /**
   * First focus or input in the contact form, once per page view. Not named
   * form_start, which GA4's enhanced measurement uses for its own event
   */
  contact_form_start: { form_id: "contact" };
  /** A send that did not go through: a ContactError code, or "validation" */
  contact_form_error: { form_id: "contact"; error_type: string };
  /** A mailto: or tel: link was clicked */
  contact_click: { method: "email" | "phone"; cta_location: string };
  /** A marked call to action (data-cta) was clicked */
  cta_click: { cta_id: string; cta_location: string };
  /** A "Start a similar project" link was clicked */
  start_similar_project: { project_id: string; cta_location: string };
  /** A case study page was shown, once per slug per visit to it */
  case_study_view: { project_id: string; project_kind: "software" | "website" };
  /** The walkthrough's full-screen view was opened */
  case_study_gallery_open: { project_id: string; group: string };
  /** The visitor grabbed the hero cube (first drag of an attempt) */
  hero_puzzle_started: { interaction_type: "drag" };
  /** The hero puzzle was solved: dragged into place, or "Place it for me" */
  hero_puzzle_completed: { method: "drag" | "placed" };
  /** The About page's SOLID wall was completed */
  interactive_complete: { experience: "solid_puzzle" };
};

export type AnalyticsEventName = keyof AnalyticsEvents;

/** Parameters that may leave the browser. Anything else is dropped. */
export const ALLOWED_PARAMS = new Set([
  "page_path",
  "project_id",
  "project_kind",
  "cta_id",
  "cta_location",
  "method",
  "form_id",
  "lead_source",
  "error_type",
  "interaction_type",
  "experience",
  "group",
]);

export const MAX_PARAM_LENGTH = 100;

const LOOKS_LIKE_EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
// Seven or more digits, allowing the usual separators: a phone number
const LOOKS_LIKE_PHONE = /(?:\d[\s().+-]*){7,}/;

/**
 * Keeps only allowlisted keys with short, non-personal string, number or
 * boolean values. Drops anything that looks like an email address or a phone
 * number, and anything longer than MAX_PARAM_LENGTH characters.
 */
export function sanitizeParams(params: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  if (!params) return clean;
  for (const [key, value] of Object.entries(params)) {
    if (!ALLOWED_PARAMS.has(key)) continue;
    if (typeof value === "number" || typeof value === "boolean") {
      if (typeof value === "number" && !Number.isFinite(value)) continue;
      clean[key] = value;
      continue;
    }
    if (typeof value !== "string") continue;
    const v = value.trim();
    if (!v || v.length > MAX_PARAM_LENGTH) continue;
    if (LOOKS_LIKE_EMAIL.test(v) || LOOKS_LIKE_PHONE.test(v) || /^(mailto|tel):/i.test(v)) continue;
    clean[key] = v;
  }
  return clean;
}

/**
 * The page's address as analytics may see it: origin and path, plus only the
 * utm_* campaign parameters. No other query parameter and no hash.
 */
export function cleanPageLocation(origin: string, pathname: string, search: string): string {
  const kept = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(search)) {
    if (/^utm_[a-z_]+$/.test(key) && sanitizeParams({ page_path: value }).page_path !== undefined) kept.append(key, value.trim());
  }
  const query = kept.toString();
  return `${origin}${pathname}${query ? `?${query}` : ""}`;
}
