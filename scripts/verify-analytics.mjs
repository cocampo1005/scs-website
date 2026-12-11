// Checks the REAL Google Analytics and Microsoft Clarity tags, with the
// production IDs, against the local production build: what loads before and
// after consent, whether anything reaches an advertising host, whether page
// views are doubled (a dashboard setting), and whether withdrawal stops
// everything. Run it before turning analytics on, and after any change in the
// GA4, Google tag or Clarity dashboards:
//
//   npm run build && npm run analytics:verify
//
// Only the tags' public script files are downloaded. Every other request to
// Google or Microsoft is answered here with an empty 204 and recorded, so no
// data leaves this machine. Exits 1 when a check fails.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const PORT = "4195";
const BASE = `http://localhost:${PORT}`;
const GA4_ID = process.env.VITE_GA4_MEASUREMENT_ID || "G-82SWBNDSBB";
const CLARITY_ID = process.env.VITE_CLARITY_PROJECT_ID || "zrara4mylv";

/** Script downloads that may go out for real; nothing else does */
const TAG_SCRIPT = /^https:\/\/(www\.googletagmanager\.com\/gtag\/js|www\.clarity\.ms\/tag\/|scripts\.clarity\.ms\/)/;
const AD_HOST = /doubleclick\.net|googleadservices\.com|googlesyndication\.com|google\.com\/(pagead|ads)|bat\.bing\.com/;

const server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server/index.js", "dist"], {
  cwd: ROOT,
  env: { ...process.env, PORT, VITE_GA4_MEASUREMENT_ID: GA4_ID, VITE_ENABLE_ANALYTICS: "true", VITE_CLARITY_PROJECT_ID: CLARITY_ID, VITE_ENABLE_CLARITY: "true" },
  stdio: "ignore",
});
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
const check = (ok, name, detail = "") => results.push({ ok, name, detail });

try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(BASE).then(() => true, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const context = await browser.newContext();
  /** @type {{ t: number; host: string; url: string; events: string[]; data: boolean }[]} */
  const log = [];
  await context.route(/google|doubleclick|clarity\.ms|bing\.com/, (route) => {
    const req = route.request();
    const url = req.url();
    if (TAG_SCRIPT.test(url) && req.method() === "GET") {
      log.push({ t: Date.now(), host: new URL(url).host, url, events: [], data: false });
      return route.continue();
    }
    // GA4 sends events in the query string or, batched, one per body line
    const lines = [new URL(url).search.slice(1), ...(req.postData() ?? "").split("\n")];
    const events = lines.map((l) => new URLSearchParams(l).get("en")).filter(Boolean);
    log.push({ t: Date.now(), host: new URL(url).host, url, events, data: true });
    return route.fulfill({ status: 204, body: "" });
  });
  const since = (t) => log.filter((r) => r.t >= t);
  const page = await context.newPage();

  let t = Date.now();
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(2500);
  check(since(t).length === 0, "Nothing loads or is sent before a choice", `${since(t).length} requests`);

  t = Date.now();
  await page.getByRole("region", { name: "Privacy choices" }).getByRole("button", { name: "Accept" }).click();
  await page.waitForTimeout(4000);
  for (const path of ["Work", "Contact"]) {
    await page.getByRole("contentinfo").getByRole("link", { name: path }).first().click();
    await page.waitForTimeout(3000);
  }
  // Leaving the page flushes GA's batched events
  await page.goto("about:blank");
  await page.waitForTimeout(1500);
  const accepted = since(t);
  check(accepted.some((r) => r.url.includes("gtag/js")), "GA4 loads after consent");
  check(accepted.some((r) => r.url.includes(`clarity.ms/tag/${CLARITY_ID}`)), "Clarity loads after consent");
  const ads = accepted.filter((r) => AD_HOST.test(r.url));
  const adEvents = accepted.flatMap((r) => r.events).filter((e) => /^ads_|conversion/.test(e));
  check(ads.length === 0 && adEvents.length === 0, "No advertising host or Google Ads conversion is contacted", [...new Set([...ads.map((r) => r.host), ...adEvents])].join(", "));
  const views = accepted.filter((r) => /google-analytics\.com/.test(r.host)).flatMap((r) => r.events).filter((e) => e === "page_view").length;
  check(views === 3, "One page_view per page (3 pages visited)", `${views} sent`);

  await page.goto(`${BASE}/services`);
  await page.waitForTimeout(3000);
  await page.getByRole("contentinfo").getByRole("button", { name: "Privacy settings" }).click();
  await Promise.all([page.waitForEvent("load"), page.getByRole("dialog", { name: "Choose what this site may use" }).getByRole("button", { name: "Reject" }).click()]);
  t = Date.now();
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(500);
  }
  await page.getByRole("contentinfo").getByRole("link", { name: "Work" }).first().click();
  await page.waitForTimeout(5000);
  check(since(t).length === 0, "Nothing is sent after withdrawal", `${since(t).length} requests`);
  const left = (await context.cookies()).filter((c) => /^(_ga|_cl)/.test(c.name)).map((c) => c.name);
  const stored = await page.evaluate(() => Object.keys(sessionStorage).filter((k) => /^_cl/.test(k)));
  check(left.length === 0 && stored.length === 0, "Analytics cookies and storage on this site are deleted", [...left, ...stored].join(", "));
} finally {
  await browser.close();
  server.kill();
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  (${r.detail})` : ""}`);
if (results.some((r) => !r.ok)) {
  console.error("\nSee docs/seo-and-analytics.md, \"Before turning analytics on\", for the dashboard fixes.");
  process.exitCode = 1;
}
