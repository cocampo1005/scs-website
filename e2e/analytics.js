// Analytics and consent for browser tests. Nothing here reaches Google or
// Microsoft: their hosts are answered locally and every request is counted.

export const CONSENT_KEY = "scs:consent-v2";
export const GA4_ID = "G-E2ETEST123";
export const CLARITY_ID = "e2eclarity1";

const ANALYTICS_HOSTS = [
  "https://www.googletagmanager.com/**",
  "https://www.google-analytics.com/**",
  "https://*.google-analytics.com/**",
  "https://*.clarity.ms/**",
];

/** A valid stored choice, so the banner stays out of tests about other things */
export function consentRecord(analytics) {
  return JSON.stringify({
    version: 1,
    decidedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    analytics,
    method: analytics ? "accept_all" : "reject_all",
    gpc: false,
  });
}

/** Stores a choice before the page's scripts run (on every navigation of this page) */
export async function presetConsent(page, analytics = false) {
  await page.addInitScript(([key, record]) => {
    try {
      if (!localStorage.getItem(key)) localStorage.setItem(key, record);
    } catch {
      // Storage blocked: the banner shows
    }
  }, [CONSENT_KEY, consentRecord(analytics)]);
}

/**
 * Makes analytics "configured" as on production: the server's meta tags are
 * inserted into every HTML document the page loads.
 */
export async function serveAnalyticsMeta(page) {
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.fallback();
    const response = await route.fetch();
    const html = await response.text();
    const meta = `<meta name="scs-ga4-measurement-id" content="${GA4_ID}"><meta name="scs-clarity-project-id" content="${CLARITY_ID}">`;
    await route.fulfill({ response, body: html.replace("</head>", `${meta}</head>`) });
  });
}

// Stand-ins for gtag.js and Clarity's tag that behave like them on the
// network, so tests can assert on requests that actually leave the page:
// - gtag: reads the dataLayer (queued and later commands), sends one collect
//   request per event while analytics_storage is granted and
//   window["ga-disable-<ID>"] is not set, with dl/dr/dt and ep.* parameters.
// - Clarity: starts uploading as soon as it loads and keeps uploading every
//   400 ms, like a recording; a consentv2 denial alone does not stop it (as
//   in Clarity's cookie-less mode). Only clarity("consent", false) does.
// The real libraries are checked by hand against these behaviours
// (docs/seo-and-analytics.md, "Verifying consent with the real tags").
const GTAG_STUB = `(function () {
  var id = new URL(document.currentScript.src).searchParams.get("id");
  var dl = (window.dataLayer = window.dataLayer || []);
  var granted = false, cfg = {}, set = {};
  function hit(name, params) {
    if (!granted || window["ga-disable-" + id]) return;
    var p = Object.assign({}, cfg, set, params || {});
    var q = new URLSearchParams({ v: "2", tid: id, en: name, dl: p.page_location || location.href, dt: p.page_title || document.title, dr: p.page_referrer !== undefined ? p.page_referrer : document.referrer });
    for (var k in params || {}) if (!/^page_(location|referrer|title)$/.test(k)) q.set("ep." + k, String(params[k]));
    fetch("https://region1.google-analytics.com/g/collect?" + q, { method: "POST", mode: "no-cors", keepalive: true }).catch(function () {});
  }
  function run(args) {
    var a = Array.prototype.slice.call(args);
    if (a[0] === "consent" && a[2] && a[2].analytics_storage) granted = a[2].analytics_storage === "granted";
    else if (a[0] === "config") cfg = Object.assign({}, a[2]);
    else if (a[0] === "set") Object.assign(set, a[1]);
    else if (a[0] === "event") hit(a[1], a[2]);
  }
  dl.forEach(run);
  var push = dl.push;
  dl.push = function () { for (var i = 0; i < arguments.length; i++) run(arguments[i]); return push.apply(dl, arguments); };
})();`;

const CLARITY_STUB = `(function () {
  var queued = (window.clarity && window.clarity.q) || [];
  var stopped = false;
  function send(kind) {
    if (stopped) return;
    fetch("https://y.clarity.ms/collect?k=" + encodeURIComponent(kind) + "&u=" + encodeURIComponent(location.href), { method: "POST", mode: "no-cors", keepalive: true }).catch(function () {});
  }
  function run(args) {
    var a = Array.prototype.slice.call(args);
    if (a[0] === "consent" && a[1] === false) stopped = true;
    if (a[0] === "event") send("event:" + a[1]);
  }
  window.clarity = function () { run(arguments); };
  queued.forEach(run);
  send("start");
  var timer = setInterval(function () { if (stopped) clearInterval(timer); else send("upload"); }, 400);
})();`;

/**
 * Answers Google Analytics and Clarity locally with the stand-ins above (or a
 * 204 for their collection requests) and records each request:
 * { url, kind: "gtag" | "clarity" (the scripts) | "ga" | "clarity-hit" (data sent) }.
 * Nothing reaches Google or Microsoft.
 */
export async function watchAnalytics(page) {
  const requests = [];
  for (const pattern of ANALYTICS_HOSTS) {
    await page.route(pattern, (route) => {
      const url = route.request().url();
      const kind = url.includes("googletagmanager.com/gtag/js")
        ? "gtag"
        : url.includes("clarity.ms/tag/")
          ? "clarity"
          : url.includes("clarity.ms")
            ? "clarity-hit"
            : "ga";
      requests.push({ url, kind, time: Date.now() });
      if (kind === "gtag") return route.fulfill({ status: 200, contentType: "application/javascript", body: GTAG_STUB });
      if (kind === "clarity") return route.fulfill({ status: 200, contentType: "application/javascript", body: CLARITY_STUB });
      return route.fulfill({ status: 204, body: "" });
    });
  }
  return requests;
}

/** The GA4 events that left the page, in order: { en, dl, dr, params } */
export const gaHits = (requests) =>
  requests
    .filter((r) => r.kind === "ga")
    .map((r) => {
      const q = new URL(r.url).searchParams;
      return { en: q.get("en"), dl: q.get("dl"), dr: q.get("dr"), url: r.url };
    });

/** page_view events the page has queued for gtag.js */
export const pageViews = (page) =>
  page.evaluate(() => (window.dataLayer || []).map((e) => Array.from(e)).filter((e) => e[0] === "event" && e[1] === "page_view").map((e) => e[2]));
