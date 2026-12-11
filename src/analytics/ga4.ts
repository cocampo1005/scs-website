// Google Analytics 4 through gtag.js, Consent Mode "basic": nothing from
// Google loads, and no consent ping is sent, until the visitor grants
// analytics consent. Advertising signals are never granted: ad_storage,
// ad_user_data and ad_personalization stay denied, Google signals and ad
// personalization signals are off. This file is the only place in src/ that
// may name gtag or the dataLayer (src/__tests__/contactStack.test.ts).

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const GTAG_SRC = "https://www.googletagmanager.com/gtag/js";

// Google Analytics' own cookies on this site: _ga and _ga_<container>
const GA_COOKIE = /^_ga($|_)/;

let loadedId: string | null = null;
let granted = false;
/** The last page reported: the next page's referrer */
let previousLocation: string | null = null;

function gtag(..._args: unknown[]) {
  window.dataLayer = window.dataLayer || [];
  // gtag.js reads an Arguments object, not an array
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

function disableFlag(id: string, disabled: boolean) {
  (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = disabled;
}

function injectScript(id: string) {
  if (document.querySelector(`script[src^="${GTAG_SRC}"]`)) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = `${GTAG_SRC}?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

/** Deletes cookies matching `pattern` on this host and on the registrable domain */
export function deleteCookies(pattern: RegExp) {
  const host = window.location.hostname;
  const labels = host.split(".");
  const domains = new Set<string | undefined>([undefined, host, `.${host}`]);
  if (labels.length >= 2) domains.add(`.${labels.slice(-2).join(".")}`);
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (!name || !pattern.test(name)) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=/${domain ? `; domain=${domain}` : ""}`;
    }
  }
}

export type PageInfo = { location: string; title: string };

/**
 * The page the visitor came from, as analytics may see it: origin and path
 * only. Another site's address can carry personal data in its query string.
 */
export function cleanReferrer(referrer: string): string {
  try {
    const url = new URL(referrer);
    return /^https?:$/.test(url.protocol) ? `${url.origin}${url.pathname}` : "";
  } catch {
    return "";
  }
}

/**
 * Loads GA4 (once) with analytics consent granted, or re-grants it after a
 * withdrawal on the same page. `page` is the current page's cleaned address.
 */
export function grantGa4(id: string, page: PageInfo) {
  disableFlag(id, false);
  if (loadedId === null) {
    loadedId = id;
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" });
    gtag("consent", "update", { analytics_storage: "granted" });
    gtag("js", new Date());
    gtag("config", id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: page.location,
      page_title: page.title,
      page_referrer: cleanReferrer(document.referrer),
    });
    injectScript(id);
  } else if (!granted) {
    gtag("consent", "update", { analytics_storage: "granted" });
  }
  granted = true;
}

/**
 * Withdrawal (or a denied choice): tells a loaded tag consent is denied, stops
 * gtag.js from sending anything more, and deletes Google Analytics' cookies.
 */
export function revokeGa4(id: string | null) {
  const target = loadedId ?? id;
  if (loadedId !== null && granted) gtag("consent", "update", { analytics_storage: "denied" });
  if (target) disableFlag(target, true);
  granted = false;
  deleteCookies(GA_COOKIE);
}

export function ga4Active() {
  return loadedId !== null && granted;
}

/** gtag.js was put in the page (it stays there until the page is reloaded) */
export function ga4Loaded() {
  return loadedId !== null;
}

/** Sends one page_view; the page's address is set first so later events carry it too */
export function sendGa4PageView(page: PageInfo) {
  if (!ga4Active()) return;
  // After the first page, the referrer is the previous page of the visit
  const referrer = previousLocation ?? cleanReferrer(document.referrer);
  previousLocation = page.location;
  gtag("set", { page_location: page.location, page_title: page.title, page_referrer: referrer });
  gtag("event", "page_view", { page_location: page.location, page_title: page.title, page_referrer: referrer });
}

export function sendGa4Event(name: string, params: Record<string, string | number | boolean>) {
  if (!ga4Active()) return;
  gtag("event", name, params);
}

/** Test hook: forget the loaded state (the DOM is reset by the test) */
export function resetGa4ForTests() {
  loadedId = null;
  granted = false;
  previousLocation = null;
}
