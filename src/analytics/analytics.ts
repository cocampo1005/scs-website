// The site's analytics facade: provider-agnostic, consent-gated, silent.
//
// - Nothing is loaded or sent until setAnalyticsConsent(true) is called (by
//   the consent provider, from the visitor's stored choice) AND a provider is
//   configured for this page (config.ts).
// - Events are dropped, not queued, while that is not the case.
// - Parameters pass through an allowlist (events.ts); personal data is dropped.
// - Nothing here throws: a blocked script or storage just means no data.
import { analyticsConfig } from "./config";
import { cleanPageLocation, sanitizeParams, type AnalyticsEventName, type AnalyticsEvents } from "./events";
import { deleteCookies, ga4Active, ga4Loaded, grantGa4, revokeGa4, sendGa4Event, sendGa4PageView, type PageInfo } from "./ga4";
import { clarityActive, clarityLoaded, grantClarity, revokeClarity, sendClarityEvent } from "./clarity";
import { findCaseStudy } from "../content/work";

/** Events that are also marked in Clarity's recordings (by name only) */
const CLARITY_EVENTS = new Set<AnalyticsEventName>(["generate_lead", "case_study_gallery_open", "hero_puzzle_completed"]);

const CLARITY_COOKIE = /^_cl(ck|sk)$/;

type Page = PageInfo & { key: string; path: string };

let consented = false;
/** The page the visitor is on (whether or not it was reported) */
let current: Page | null = null;
/** The key of the last page reported, so a page is never reported twice */
let reportedKey: string | null = null;

function safely(fn: () => void) {
  try {
    fn();
  } catch {
    // Blocked by an extension, storage disabled, a provider changed its API: no data, no error
  }
}

/** True while at least one provider is loaded with consent */
export function analyticsActive(): boolean {
  return consented && (ga4Active() || clarityActive());
}

function reportCurrentPage() {
  if (!current || reportedKey === current.key || !analyticsActive()) return;
  reportedKey = current.key;
  const page = current;
  safely(() => sendGa4PageView(page));
}

/**
 * Applies the visitor's analytics choice. Granting loads the configured
 * providers (once) and reports the page the visitor is on; withdrawing tells
 * them, deletes their cookies and stops all sending. Idempotent.
 *
 * Returns true when a withdrawal found a provider's script already in the
 * page. A loaded script can't be unloaded, and Clarity can keep measuring
 * without cookies after a denial, so the caller reloads the page: the new page
 * loads neither (src/consent/ConsentProvider.tsx).
 */
export function setAnalyticsConsent(granted: boolean): boolean {
  let reload = false;
  safely(() => {
    if (typeof window === "undefined") return;
    const config = analyticsConfig();
    if (granted) {
      consented = true;
      const page = current ?? pageFromWindow();
      if (config.ga4) grantGa4(config.ga4, page);
      if (config.clarity) {
        stripUntrackedParams();
        grantClarity(config.clarity);
      }
      reportCurrentPage();
      return;
    }
    const was = consented;
    consented = false;
    reload = ga4Loaded() || clarityLoaded();
    revokeGa4(config.ga4);
    revokeClarity();
    if (was || document.cookie) deleteCookies(CLARITY_COOKIE);
    // Clarity also keeps a key in this tab's session storage (_cltk)
    clearClarityStorage();
  });
  return reload;
}

function clearClarityStorage() {
  try {
    for (const key of Object.keys(window.sessionStorage)) if (/^_cl/.test(key)) window.sessionStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing was stored
  }
}

/**
 * Clarity records the page's full address, so while it runs, the query string
 * is reduced to values the site recognizes; anything else (an address another
 * site appended, such as ?email=…, or free text) is removed from the address
 * bar. What stays:
 * - utm_* campaign parameters whose values pass the same check as analytics
 *   parameters (no email addresses, phone numbers or long text);
 * - the contact page's own link: intent=start-similar, project=<a known case
 *   study>, and title only when it is that case study's name.
 */
function stripUntrackedParams() {
  const url = new URL(window.location.href);
  const params = url.searchParams;
  const study = findCaseStudy(params.get("project") ?? undefined);
  const keep = (key: string, value: string) => {
    if (/^utm_[a-z_]+$/.test(key)) return sanitizeParams({ page_path: value }).page_path !== undefined;
    if (key === "intent") return value === "start-similar";
    if (key === "project") return study !== undefined;
    if (key === "title") return study !== undefined && value === study.name;
    return false;
  };
  const kept = new URLSearchParams();
  for (const [key, value] of params) if (keep(key, value)) kept.append(key, value);
  if (kept.toString() === params.toString()) return;
  const query = kept.toString();
  window.history.replaceState(window.history.state, "", `${url.pathname}${query ? `?${query}` : ""}${url.hash}`);
}

function pageFromWindow(): Page {
  const { origin, pathname, search } = window.location;
  const location = cleanPageLocation(origin, pathname, search);
  return { location, title: document.title, path: pathname, key: location };
}

/**
 * Called once per route by <PageViewTracker>. Repeated calls for the same
 * path and campaign parameters (re-renders, StrictMode, hash or other query
 * changes) report nothing new.
 */
export function trackPageView({ pathname, search, title }: { pathname: string; search: string; title: string }) {
  safely(() => {
    if (consented && clarityActive()) stripUntrackedParams();
    const location = cleanPageLocation(window.location.origin, pathname, search);
    if (current?.key === location) return;
    current = { location, title, path: pathname, key: location };
    reportCurrentPage();
  });
}

/** Reports an event, if analytics consent is granted and a provider is configured */
export function track<E extends Exclude<AnalyticsEventName, "page_view">>(event: E, params: AnalyticsEvents[E]) {
  if (!analyticsActive()) return;
  safely(() => {
    const { origin, pathname, search } = window.location;
    const clean = sanitizeParams({ ...(params as Record<string, unknown>), page_path: pathname });
    // The page the event happened on, cleaned like page_view's (an event can
    // fire on a new route before its page_view has been sent)
    sendGa4Event(event, { ...clean, page_location: cleanPageLocation(origin, pathname, search) });
    if (CLARITY_EVENTS.has(event)) sendClarityEvent(event);
  });
}

/** Test hook: forget all state */
export function resetAnalyticsStateForTests() {
  consented = false;
  current = null;
  reportedKey = null;
}
