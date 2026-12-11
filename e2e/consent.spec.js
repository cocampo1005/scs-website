import { expect, test } from "@playwright/test";

import { CONSENT_KEY, GA4_ID, CLARITY_ID, gaHits, pageViews, serveAnalyticsMeta, watchAnalytics } from "./analytics.js";
import { stubTurnstile } from "./turnstile.js";

// Consent is enforced technically. Analytics are configured in these tests
// (the production meta tags are put in each page), so only the visitor's
// choice stands between the page and Google Analytics / Microsoft Clarity.

const banner = (page) => page.getByRole("region", { name: "Privacy choices" });
const settings = (page) => page.getByRole("dialog", { name: "Choose what this site may use" });
const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), CONSENT_KEY);
const footerSettings = (page) => page.getByRole("contentinfo").getByRole("button", { name: "Privacy settings" });
const count = (requests, kind) => requests.filter((r) => r.kind === kind).length;

/**
 * Records each phase the privacy banner passes through ("gone" once removed),
 * and how many pieces dropped away on the way out, so short phases can't be missed
 */
async function recordPhases(page) {
  await page.addInitScript(() => {
    window.__phases = [];
    window.__exitPieces = 0;
    new MutationObserver(() => {
      const el = document.querySelector('[data-testid="cookie-banner"]');
      const phase = el ? el.getAttribute("data-phase") : window.__phases.length ? "gone" : null;
      if (phase && window.__phases.at(-1) !== phase) window.__phases.push(phase);
      if (phase === "exit") window.__exitPieces = Math.max(window.__exitPieces, el.querySelectorAll(".consent-piece").length);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-phase"] });
  });
}
const phases = (page) => page.evaluate(() => window.__phases);

/** A complete contact form, ready to send */
async function fillContactForm(page) {
  for (const [name, value] of [
    [/^Name/, "Jane Doe"],
    [/^Email/, "jane@example.com"],
    [/What would you like to build or improve/, "We need a booking site."],
  ]) {
    const field = page.getByRole("textbox", { name });
    // Focus first: under mobile emulation fill() on an unfocused field is dropped
    await field.click();
    await field.fill(value);
  }
  await page.getByRole("combobox", { name: "What do you need?" }).selectOption({ label: "Internal tools" });
  await page.getByRole("checkbox", { name: /service inquiry/ }).check();
  await expect(page.getByRole("group", { name: "Security check" }).getByText("Verified")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await stubTurnstile(page);
  await serveAnalyticsMeta(page);
});

test.describe("analytics consent", () => {
  test("nothing from Google or Microsoft loads before a choice, on any page", async ({ page }) => {
    const requests = await watchAnalytics(page);
    for (const path of ["/", "/services", "/work/meowmax", "/contact"]) {
      await page.goto(path);
      await expect(banner(page)).toBeVisible();
    }
    // The banner never takes focus
    await expect(banner(page).getByRole("heading", { name: "Solid code. Solid privacy." })).toBeVisible();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => [typeof window.dataLayer, typeof window.clarity, document.cookie])).toEqual(["undefined", "undefined", ""]);
    expect(await stored(page)).toBeNull();
  });

  test("Reject keeps analytics out, across pages and reloads", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Reject" }).click();
    await expect(banner(page)).toHaveCount(0);
    expect(await stored(page)).toMatchObject({ analytics: false, method: "reject_all", version: 1 });
    await page.reload();
    await expect(banner(page)).toHaveCount(0);
    await page.goto("/work");
    await page.goto("/contact");
    await expect(banner(page)).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => typeof window.dataLayer)).toBe("undefined");
  });

  test("Accept loads gtag.js and Clarity once, reports one page_view per navigation, and is remembered", async ({ page, isMobile }) => {
    const requests = await watchAnalytics(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await expect(banner(page)).toHaveCount(0);
    await expect.poll(() => count(requests, "gtag")).toBe(1);
    await expect.poll(() => count(requests, "clarity")).toBe(1);
    expect(requests.find((r) => r.kind === "gtag").url).toContain(`gtag/js?id=${GA4_ID}`);
    expect(requests.find((r) => r.kind === "clarity").url).toContain(`clarity.ms/tag/${CLARITY_ID}`);
    expect(await stored(page)).toMatchObject({ analytics: true, method: "accept_all" });

    const layer = await page.evaluate(() => (window.dataLayer || []).map((e) => Array.from(e)));
    expect(layer[0]).toEqual(["consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" }]);
    expect(layer[1]).toEqual(["consent", "update", { analytics_storage: "granted" }]);
    expect(layer.find((e) => e[0] === "config")[2]).toMatchObject({ send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    // Clarity is recording (the consentv2 grant itself is checked in the unit tests)
    await expect.poll(() => count(requests, "clarity-hit")).toBeGreaterThan(0);
    // The page the visitor accepted on is reported once
    await expect.poll(async () => (await pageViews(page)).map((v) => new URL(v.page_location).pathname)).toEqual(["/"]);

    // A client-side navigation: one page_view, after the new title
    if (isMobile) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Work" }).click();
    } else {
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Work" }).click();
    }
    await expect(page).toHaveURL(/\/work$/);
    await expect.poll(async () => (await pageViews(page)).length).toBe(2);
    const views = await pageViews(page);
    expect(new URL(views[1].page_location).pathname).toBe("/work");
    expect(views[1].page_title).toBe(await page.title());
    // A hash-only change is not a new page
    await page.evaluate(() => {
      window.history.pushState(null, "", "/work#websites");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.waitForTimeout(1500);
    expect(await pageViews(page)).toHaveLength(2);
    expect(count(requests, "gtag")).toBe(1);

    // Reload: no banner, the tag loads again for the new document (once)
    await page.reload();
    await expect(banner(page)).toHaveCount(0);
    await expect.poll(() => count(requests, "gtag")).toBe(2);
    expect(await page.locator('script[src*="googletagmanager.com/gtag/js"]').count()).toBe(1);
  });

  test("withdrawing from Privacy settings stops every request, cookie-less ones included, by reloading without the tags", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    // Data is leaving the page: GA4 hits and Clarity's continuous uploads
    await expect.poll(() => gaHits(requests).filter((h) => h.en === "page_view").length).toBe(1);
    await expect.poll(() => count(requests, "clarity-hit")).toBeGreaterThan(2);
    await page.evaluate(() => {
      document.cookie = "_ga=GA1.1.1.1; path=/";
      document.cookie = "_clck=x; path=/";
    });

    await footerSettings(page).click();
    await expect(settings(page)).toBeVisible();
    // The controlled reload: the only way to unload a tag that is running
    await Promise.all([page.waitForEvent("load"), settings(page).getByRole("button", { name: "Reject" }).click()]);
    const reloadedAt = Date.now();
    expect(await stored(page)).toMatchObject({ analytics: false });
    await expect(banner(page)).toHaveCount(0);
    expect(await page.evaluate(() => [typeof window.dataLayer, typeof window.clarity, document.cookie])).toEqual(["undefined", "undefined", ""]);

    // Navigating, clicking contact links and waiting several Clarity upload
    // intervals sends nothing, and no tag loads again
    await page.getByRole("contentinfo").getByRole("link", { name: "Services" }).first().click();
    await expect(page).toHaveURL(/\/services/);
    await page.getByRole("contentinfo").getByRole("link", { name: /@/ }).first().evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()));
    await page.getByRole("contentinfo").getByRole("link", { name: /@/ }).first().click();
    await page.waitForTimeout(2000);
    expect(requests.filter((r) => r.time >= reloadedAt)).toEqual([]);
  });

  test("events queued before gtag.js arrives are not sent after a withdrawal", async ({ page }) => {
    const requests = await watchAnalytics(page);
    // gtag.js is slow to arrive: the page queues commands meanwhile
    let release;
    const held = new Promise((r) => (release = r));
    await page.route("https://www.googletagmanager.com/**", async (route) => {
      await held;
      return route.fallback();
    });
    await page.goto("/contact");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await page.getByRole("textbox", { name: /^Name/ }).click();
    await footerSettings(page).click();
    await Promise.all([page.waitForEvent("load"), settings(page).getByRole("button", { name: "Reject" }).click()]);
    release();
    await page.waitForTimeout(1500);
    expect(gaHits(requests)).toEqual([]);
  });

  test("a choice that has expired counts as none: the banner returns and nothing loads", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.addInitScript((key) => {
      const past = Date.now() - 1000;
      localStorage.setItem(key, JSON.stringify({ version: 1, analytics: true, method: "accept_all", gpc: false, decidedAt: new Date(past - 182 * 86_400_000).toISOString(), expiresAt: new Date(past).toISOString() }));
    }, CONSENT_KEY);
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    await page.waitForTimeout(800);
    expect(requests).toEqual([]);
  });

  test("a Global Privacy Control signal turned on after accepting stops analytics", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.addInitScript((key) => {
      localStorage.setItem(key, JSON.stringify({ version: 1, analytics: true, method: "accept_all", gpc: false, decidedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString() }));
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
    }, CONSENT_KEY);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(800);
    expect(requests).toEqual([]);
    await footerSettings(page).click();
    await expect(settings(page).getByRole("switch", { name: "Analytics" })).not.toBeChecked();
  });

  test("a withdrawal in one tab stops analytics in the others", async ({ page, context }) => {
    const requests = await watchAnalytics(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await expect.poll(() => count(requests, "clarity-hit")).toBeGreaterThan(1);

    const other = await context.newPage();
    await stubTurnstile(other);
    await serveAnalyticsMeta(other);
    await watchAnalytics(other);
    await other.goto("/work");
    await other.getByRole("contentinfo").getByRole("button", { name: "Privacy settings" }).click();
    await Promise.all([page.waitForEvent("load"), other.getByRole("dialog", { name: "Choose what this site may use" }).getByRole("button", { name: "Reject" }).click()]);
    const stoppedAt = Date.now();
    await page.waitForTimeout(1500);
    expect(requests.filter((r) => r.time >= stoppedAt)).toEqual([]);
    expect(await page.evaluate(() => typeof window.clarity)).toBe("undefined");
    await other.close();
  });

  test("page views leave the page once per navigation, with clean addresses and referrers", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.goto("/services?utm_source=newsletter&email=jane%40example.com", { referer: "https://mail.example.com/inbox?user=jane%40example.com" });
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await expect.poll(() => gaHits(requests).filter((h) => h.en === "page_view").length).toBe(1);
    const [first] = gaHits(requests);
    expect(first.dl).toBe(new URL("/services?utm_source=newsletter", page.url()).href);
    expect(first.dr).toBe("https://mail.example.com/inbox");
    // Clarity records the address bar: the stray parameter is gone from it
    expect(new URL(page.url()).search).toBe("?utm_source=newsletter");
    await expect.poll(() => requests.filter((r) => r.kind === "clarity-hit").at(-1)?.url ?? "").not.toContain("jane");

    await page.getByRole("contentinfo").getByRole("link", { name: "Work" }).first().click();
    await expect(page).toHaveURL(/\/work$/);
    await expect.poll(() => gaHits(requests).filter((h) => h.en === "page_view").length).toBe(2);
    await page.waitForTimeout(1200);
    const views = gaHits(requests).filter((h) => h.en === "page_view");
    expect(views).toHaveLength(2);
    expect(new URL(views[1].dl).pathname).toBe("/work");
    expect(views[1].dr).toBe(first.dl);
    expect(requests.map((r) => r.url).join(" ")).not.toMatch(/jane/);
  });

  test("Customize opens a modal that traps focus, saves a choice, and Escape returns focus", async ({ page }) => {
    await watchAnalytics(page);
    await page.goto("/about");
    await banner(page).getByRole("button", { name: "Customize" }).click();
    const dialog = settings(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Choose what this site may use" })).toBeFocused();
    const necessary = dialog.getByRole("switch", { name: /Strictly necessary/ });
    await expect(necessary).toBeChecked();
    await expect(necessary).toBeDisabled();
    const analytics = dialog.getByRole("switch", { name: "Analytics" });
    await expect(analytics).not.toBeChecked();
    for (let i = 0; i < 14; i++) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.querySelector('[data-testid="cookie-settings"]')?.contains(document.activeElement))).toBe(true);
    await analytics.click();
    await dialog.getByRole("button", { name: "Save preferences" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await stored(page)).toMatchObject({ analytics: true, method: "custom" });

    await footerSettings(page).click();
    await expect(settings(page).getByRole("switch", { name: "Analytics" })).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(settings(page)).toHaveCount(0);
    await expect(footerSettings(page)).toBeFocused();
  });

  test("a Global Privacy Control signal counts as a rejection: no banner, nothing loads, explained in the settings", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(500);
    await expect(banner(page)).toHaveCount(0);
    expect(requests).toEqual([]);
    await footerSettings(page).click();
    await expect(settings(page)).toContainText("Global Privacy Control");
    await expect(settings(page).getByRole("switch", { name: "Analytics" })).not.toBeChecked();
    // While the signal is on, analytics cannot be turned on at all
    await expect(settings(page).getByRole("switch", { name: "Analytics" })).toBeDisabled();
    await expect(settings(page).getByRole("button", { name: "Accept" })).toBeDisabled();
  });

  test("a failed send is never a lead", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.route("**/api/contact", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"error":"unavailable"}' }));
    await page.goto("/contact");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await fillContactForm(page);
    await page.getByRole("button", { name: "Send inquiry" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
    await expect.poll(() => gaHits(requests).map((h) => h.en)).toContain("contact_form_error");
    await page.waitForTimeout(800);
    expect(gaHits(requests).map((h) => h.en)).not.toContain("generate_lead");
  });

  test("with analytics accepted, a sent message is one lead, and none of what was typed is reported", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await page.route("**/api/contact", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
    await page.goto("/contact");
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await expect(page.locator("form#form")).toHaveAttribute("data-clarity-mask", "true");
    for (const [name, value] of [
      [/^Name/, "Jane Doe"],
      [/^Email/, "jane@example.com"],
      [/What would you like to build or improve/, "We need a booking site."],
    ]) {
      const field = page.getByRole("textbox", { name });
      // Focus first: under mobile emulation fill() on an unfocused field is dropped
      await field.click();
      await field.fill(value);
    }
    await page.getByRole("combobox", { name: "What do you need?" }).selectOption({ label: "Internal tools" });
    await page.getByRole("checkbox", { name: /service inquiry/ }).check();
    await expect(page.getByRole("group", { name: "Security check" }).getByText("Verified")).toBeVisible();
    await page.getByRole("button", { name: "Send inquiry" }).click();
    await expect(page.getByText("Thanks — we'll be in touch shortly.")).toBeVisible();
    const events = await page.evaluate(() => (window.dataLayer || []).map((e) => Array.from(e)).filter((e) => e[0] === "event").map((e) => e[1]));
    expect(events.filter((e) => e === "generate_lead")).toHaveLength(1);
    expect(events).toContain("contact_form_start");
    expect(JSON.stringify(await page.evaluate(() => (window.dataLayer || []).map((e) => Array.from(e))))).not.toMatch(/Jane|jane@example|booking site/);
    // On the network: exactly one lead, and nothing typed in any request
    await expect.poll(() => gaHits(requests).filter((h) => h.en === "generate_lead").length).toBe(1);
    await page.waitForTimeout(800);
    expect(gaHits(requests).filter((h) => h.en === "generate_lead")).toHaveLength(1);
    expect(decodeURIComponent(requests.map((r) => r.url).join(" "))).not.toMatch(/Jane|jane@example|booking site/);
  });

  test("the banner assembles from falling pieces after a pause, once per page load, inside the viewport", async ({ page }) => {
    const requests = await watchAnalytics(page);
    await recordPhases(page);
    await page.goto("/services");
    const region = page.getByTestId("cookie-banner");
    await expect(region).toHaveAttribute("data-phase", "assemble");
    const pieces = region.locator(".consent-piece");
    expect(await pieces.count()).toBeGreaterThan(8);
    expect(new Set(await pieces.evaluateAll((els) => els.map((e) => e.getAttribute("data-type")))).size).toBeGreaterThanOrEqual(5);
    // Decorative, and no sideways overflow while the pieces fall
    await expect(region.locator(".consent-assembly")).toHaveAttribute("aria-hidden", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await expect(region).toHaveAttribute("data-phase", "done", { timeout: 4000 });
    await expect(region.locator(".consent-assembly")).toHaveCount(0);
    // A client-side navigation keeps the finished banner; nothing replays
    await page.getByRole("contentinfo").getByRole("link", { name: "Work" }).first().click();
    await expect(page).toHaveURL(/\/work$/);
    await expect(region).toHaveAttribute("data-phase", "done");
    expect(await phases(page)).toEqual(["wait", "assemble", "settle", "done"]);
    expect(requests).toEqual([]);
  });

  test("a choice applies at once, then the banner's pieces drop off the screen", async ({ page }) => {
    await watchAnalytics(page);
    await recordPhases(page);
    await page.goto("/");
    const region = page.getByTestId("cookie-banner");
    await expect(region).toHaveAttribute("data-phase", "done", { timeout: 4000 });
    await banner(page).getByRole("button", { name: "Reject" }).click();
    expect(await stored(page)).toMatchObject({ analytics: false });
    await expect(region).toHaveCount(0, { timeout: 2000 });
    expect(await phases(page)).toEqual(["wait", "assemble", "settle", "done", "exit", "gone"]);
    expect(await page.evaluate(() => window.__exitPieces)).toBeGreaterThan(8);
  });

  test("under reduced motion the banner is simply there", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await watchAnalytics(page);
    await page.goto("/");
    const region = page.getByTestId("cookie-banner");
    await expect(region).toHaveAttribute("data-phase", "done");
    await expect(region.locator(".consent-piece")).toHaveCount(0);
    await banner(page).getByRole("button", { name: "Accept" }).click();
    await expect(region).toHaveCount(0);
  });

  test("keyboard users reach the banner first and can decide without a pointer", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard navigation");
    await watchAnalytics(page);
    await page.goto("/");
    await expect(page.getByTestId("cookie-banner")).toHaveAttribute("data-phase", "done", { timeout: 4000 });
    await page.keyboard.press("Tab");
    await expect(banner(page).getByRole("button", { name: "Reject" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(banner(page).getByRole("button", { name: "Accept" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    expect(await stored(page)).toMatchObject({ analytics: false, method: "reject_all" });
    await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
  });

  test("the banner never blocks the page: the hero still solves and the page scrolls", async ({ page, isMobile }) => {
    await watchAnalytics(page);
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    await page.getByRole("button", { name: "Place it for me" }).click();
    await expect(page.getByText("Your business is unique. Your software should be too.")).toBeVisible();
    await page.mouse.wheel(0, 1200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
    if (!isMobile) await expect(banner(page)).toBeInViewport();
  });
});
