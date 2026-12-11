import { expect, test } from "@playwright/test";

import { blockTurnstile, stubTurnstile, TURNSTILE_SCRIPT, turnstileState } from "./turnstile.js";
import { CONSENT_KEY, presetConsent } from "./analytics.js";

// A stored rejection keeps the privacy banner out of these tests (it has its
// own spec, e2e/consent.spec.js). The "privacy" tests start with no choice.
test.beforeEach(async ({ page }, testInfo) => {
  if (!testInfo.titlePath.includes("privacy")) await presetConsent(page, false);
});

// Hosts that would mean advertising or analytics had come back
const TRACKERS = /googletagmanager\.com|google-analytics\.com|doubleclick\.net|googleadservices\.com|google\.com\/pagead|googlesyndication\.com|facebook\.net|connect\.facebook\.com|clarity\.ms/;

/** Records every request the page makes to another origin, and keeps trackers off the network */
function watchThirdParties(page, baseURL) {
  const origin = new URL(baseURL).origin;
  const requests = [];
  page.on("request", (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== origin) requests.push(url);
  });
  page.route(TRACKERS, (route) => route.abort());
  return requests;
}

const NO_WEBGL = `
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    return /webgl/.test(type) ? null : original.call(this, type, ...args);
  };
`;

// Fails the test on page errors and on console errors other than expected
// WebGL/network noise from the fallback scenarios.
function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/WebGL|Failed to load resource|net::ERR/.test(m.text())) {
      errors.push(m.text());
    }
  });
  return errors;
}

const heroHeading = (page) =>
  page.getByRole("heading", { level: 1, name: "Custom Software. Built Around Your Business." });
const solvedLine = (page) => page.getByText("Your business is unique. Your software should be too.");

// Wait for the 3D scene to report ready (the loader's live region stops being busy)
// Tests select the 3D scenes as canvas[data-engine] (set by three.js): the closing panel has a 2D canvas too
const sceneReady = (page) => expect(page.locator('[role="status"][aria-busy="false"]')).toHaveCount(1);

// Mouse-over the stage's centre column until the scene offers the grab cursor
async function findLogoCube(page) {
  const canvas = page.locator("canvas[data-engine]");
  const box = await page.getByTestId("hero-stage").boundingBox();
  for (const fx of [0.5, 0.46, 0.54]) {
    for (let fy = 0.04; fy <= 0.6; fy += 0.02) {
      const x = box.x + box.width * fx;
      const y = box.y + box.height * fy;
      await page.mouse.move(x, y);
      // The scan meets the top edge of the cube's hit box first; grab a little inside it
      if ((await canvas.evaluate((el) => el.style.cursor)) === "grab") return { x, y: y + 24, box };
    }
  }
  return null;
}

test.describe("homepage hero", () => {
  test("states the offer before the puzzle and completes from the visible control", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    await expect(heroHeading(page)).toBeVisible();
    const hero = page.getByRole("region", { name: /Custom Software/ });
    await expect(hero.getByRole("link", { name: "Discuss your project" })).toBeVisible();
    await expect(page.locator("canvas[data-engine]")).toHaveCount(1);

    await page.getByRole("button", { name: "Place it for me" }).click();
    await expect(solvedLine(page)).toBeVisible();
    await expect(heroHeading(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("the logo cube can be grabbed and dragged into place with the mouse", async ({ page, isMobile }) => {
    test.skip(isMobile, "mouse drag; touch is covered by the swipe test");
    const errors = watchErrors(page);
    await page.goto("/");
    await sceneReady(page);
    const grab = await findLogoCube(page);
    expect(grab, "the cube offers a grab cursor").not.toBeNull();

    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await expect(page.locator("canvas[data-engine]")).toHaveCSS("cursor", "grabbing");
    // Only partway: the piece floats back and the puzzle stays unsolved
    for (let i = 1; i <= 4; i++) await page.mouse.move(grab.x, grab.y + i * 6);
    await page.mouse.up();
    await expect(page.getByRole("button", { name: "Place it for me" })).toBeVisible();

    // All the way: the piece snaps in and the solve sequence plays. The cube
    // floats back up after the release, so find it again before grabbing.
    await page.waitForTimeout(800);
    const again = await findLogoCube(page);
    expect(again, "the cube is back in reach after a short drag").not.toBeNull();
    await page.mouse.move(again.x, again.y);
    await page.mouse.down();
    for (let i = 1; i <= 24; i++) await page.mouse.move(again.x, again.y + i * again.box.height * 0.025);
    await page.mouse.up();
    await expect(solvedLine(page)).toBeVisible();
    await expect(page.locator(".circuit")).toHaveAttribute("data-state", "playing");
    await expect(page.locator(".circuit")).toHaveAttribute("data-state", "ambient");
    expect(await page.evaluate(() => sessionStorage.getItem("scs:hero-solved"))).toBe("1");
    // The copy and controls over the canvas still take clicks
    await expect(heroHeading(page)).toBeVisible();
    await page.getByRole("link", { name: "See one in practice" }).click();
    await expect(page).toHaveURL(/\/work\/street-cat-clinic$/);
    expect(errors).toEqual([]);
  });

  test("the pointer lights the grid, and places pieces on it once solved", async ({ page, isMobile }) => {
    test.skip(isMobile, "pointer hover");
    await page.goto("/");
    await sceneReady(page);
    const hero = page.locator("section[aria-labelledby='hero-heading']");
    const box = await page.getByTestId("hero-stage").boundingBox();
    await page.mouse.move(box.x + 40, box.y + 40);
    await expect(hero).toHaveAttribute("data-pointer", "true");
    await expect(page.locator(".hero-spot")).toHaveAttribute("data-solved", "false");
    // Unsolved: a quiet highlight, no pieces however far the pointer travels
    const blocks = page.locator("canvas.hero-blocks");
    for (let i = 0; i < 10; i++) await page.mouse.move(box.x + 40 + i * 50, box.y + 300);
    await expect(blocks).toHaveAttribute("data-active", "false");
    expect(Number((await blocks.getAttribute("data-lit")) ?? 0)).toBe(0);

    await page.getByRole("button", { name: "Place it for me" }).click();
    await expect(page.locator(".hero-spot")).toHaveAttribute("data-solved", "true");
    // The solve sends a burst of pieces out from the cube, which then fades
    await expect(blocks).toHaveAttribute("data-active", "true");
    await expect.poll(async () => Number(await blocks.getAttribute("data-lit")), { timeout: 10_000 }).toBeGreaterThan(20);
    await expect.poll(async () => Number(await blocks.getAttribute("data-lit")), { timeout: 10_000 }).toBeLessThan(15);
    // Moving the pointer places pieces in the cells it crosses
    for (let i = 0; i < 10; i++) await page.mouse.move(box.x + 40 + i * 50, box.y + 320);
    await expect.poll(async () => Number(await blocks.getAttribute("data-lit"))).toBeGreaterThan(4);
    await page.mouse.move(5, 5);
    await expect(hero).toHaveAttribute("data-pointer", "false");
  });

  test("remembers the solve for the session, stays alive, and replays on request", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    const circuit = page.locator(".circuit");
    await expect(circuit).toHaveAttribute("data-state", "off");
    await page.getByRole("button", { name: "Place it for me" }).click();
    await expect(page.getByRole("button", { name: "Replay the puzzle" })).toBeVisible();
    await expect(circuit).toHaveAttribute("data-state", "playing");
    // After the sequence the hero keeps a quiet ambient pulse
    await expect(circuit).toHaveAttribute("data-state", "ambient");
    await expect(circuit).toHaveAttribute("data-active", "true");

    // A restored solve shows the finished state at once, with no sequence
    await page.reload();
    await expect(page.getByRole("button", { name: "Replay the puzzle" })).toBeVisible();
    await expect(circuit).toHaveAttribute("data-state", "ambient");

    // The loop pauses while the hero is off-screen
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
    await expect(circuit).toHaveAttribute("data-active", "false");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(circuit).toHaveAttribute("data-active", "true");

    await page.getByRole("button", { name: "Replay the puzzle" }).click();
    await expect(page.getByRole("button", { name: "Place it for me" })).toBeVisible();
    await expect(circuit).toHaveAttribute("data-state", "off");
    expect(await page.evaluate(() => sessionStorage.getItem("scs:hero-solved"))).toBeNull();
    await expect(page.locator("canvas[data-engine]")).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test("reduced motion shows the finished circuit still, with no animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "Place it for me" }).click();
    await expect(solvedLine(page)).toBeVisible();
    await expect(page.locator(".circuit")).toHaveAttribute("data-state", "static");
    await page.reload();
    await expect(page.locator(".circuit")).toHaveAttribute("data-state", "static");
  });

  test("keeps the page usable when the 3D model fails to load", async ({ page }) => {
    await page.route("**/scs-hero-puzzle.glb", (route) => route.abort());
    await page.goto("/");
    await expect(heroHeading(page)).toBeVisible();
    await expect(page.getByRole("img", { name: /completed Solid Code Solutions cube/ })).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(page.locator("#services")).toBeAttached();
  });

  test("shows the poster when WebGL is unavailable", async ({ page }) => {
    await page.addInitScript(NO_WEBGL);
    await page.goto("/");
    await expect(heroHeading(page)).toBeVisible();
    await expect(page.getByRole("img", { name: /completed Solid Code Solutions cube/ })).toBeVisible();
    await expect(page.locator("canvas[data-engine]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Place it for me" })).toHaveCount(0);
  });

  test("swiping on the hero scrolls the page on touch devices", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch only");
    await page.goto("/");
    await expect(page.locator("canvas[data-engine]")).toHaveCount(1);
    await page.waitForTimeout(2500); // let the scene finish loading
    const cdp = await page.context().newCDPSession(page);
    const { width, height } = page.viewportSize();
    const x = Math.round(width * 0.1);
    const touch = (type, y) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x, y }] });
    await touch("touchStart", height - 120);
    for (let i = 1; i <= 12; i++) await touch("touchMove", height - 120 - i * 35);
    await touch("touchEnd");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  });
});

test.describe("about page SOLID exhibit", () => {
  test("can be completed with the keyboard piece buttons", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/about");
    const pieces = page.getByRole("list", { name: "Puzzle pieces" }).getByRole("button");
    await expect(pieces).toHaveCount(7);
    for (let i = 0; i < 7; i++) {
      await page.getByRole("button", { name: /^Place the .* piece (.*) in its outline$/ }).first().click();
    }
    await expect(page.getByRole("progressbar", { name: "Pieces placed" })).toHaveAttribute("aria-valuenow", "7");
    // The win: the card over the board (an accessible status with the
    // invitation), dismissable to a slim bar under the board, and "Play again"
    const win = page.getByRole("status", { name: /That’s SOLID/ });
    await expect(win).toBeVisible();
    await expect(win.getByRole("link", { name: /Press start on your project/ })).toHaveAttribute("href", "/contact");
    await win.getByRole("button", { name: "Show the finished wall" }).click();
    await expect(win).toHaveCount(0);
    const bar = page.getByRole("status").filter({ hasText: "Stage clear" });
    await expect(bar.getByRole("link", { name: /Press start on your project/ })).toBeVisible();
    await bar.getByRole("button", { name: "Play again" }).click();
    await expect(page.getByRole("progressbar", { name: "Pieces placed" })).toHaveAttribute("aria-valuenow", "0");
    await expect(bar).toHaveCount(0);
    for (let i = 0; i < 7; i++) {
      await page.getByRole("button", { name: /^Place the .* piece (.*) in its outline$/ }).first().click();
    }
    await expect(page.getByRole("status", { name: /That’s SOLID/ })).toBeVisible();
    // The board loads lazily; placements made before it loaded carry over
    // (two canvases: the hero's 3D stack and the board)
    await page.getByRole("progressbar", { name: "Pieces placed" }).scrollIntoViewIfNeeded();
    await expect(page.locator("canvas[data-engine]")).toHaveCount(2);
    expect(errors).toEqual([]);
  });
});

test.describe("navigation", () => {
  test("the mobile menu opens, navigates and closes", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone layout only");
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("navigation", { name: "Mobile" });
    await expect(menu).toBeVisible();
    // Every link and the call to action fit on screen without scrolling the panel
    for (const name of ["Services", "Work", "About", "Contact"]) {
      await expect(menu.getByRole("link", { name })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator("#mobile-nav").getByRole("link", { name: "Discuss your project" })).toBeInViewport({ ratio: 1 });
    const panel = await page.locator("#mobile-nav").boundingBox();
    const viewport = page.viewportSize();
    expect(panel && viewport && panel.y + panel.height).toBeGreaterThanOrEqual((viewport?.height ?? 0) - 1);
    await menu.getByRole("link", { name: "Services" }).click();
    await expect(page).toHaveURL(/\/services$/);
    await expect(menu).toBeHidden();
    await expect(page.getByRole("heading", { level: 2, name: /Software that fits your business/ })).toBeVisible();
  });

  test("every page renders without errors", async ({ page }) => {
    const errors = watchErrors(page);
    for (const path of ["/services", "/work", "/work/weston-international-realty", "/work/mercury-arts-press", "/work/aronson-estates", "/work/bci-insurance", "/about", "/contact", "/privacy", "/terms"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("head title")).toHaveCount(1);
    }
    expect(errors).toEqual([]);
  });

  test("promotes two services and no standalone automation or modernization", async ({ page }) => {
    await page.goto("/services");
    await expect(page.locator("#custom")).toBeAttached();
    await expect(page.locator("#websites")).toBeAttached();
    await expect(page.locator("#automation, #modernization")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/modernization/i);
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: "Custom software" })).toHaveAttribute("href", "/services#custom");
    await expect(footer.getByRole("link", { name: "Custom websites" })).toHaveAttribute("href", "/services#websites");
    await expect(footer.getByRole("link", { name: "+1 (954) 559-2944" })).toHaveAttribute("href", "tel:+19545592944");
    await expect(footer).not.toContainText(/WhatsApp/);
  });
});

test.describe("homepage sections", () => {
  test("tells the story in order and lights the process as it scrolls into view", async ({ page }) => {
    await page.goto("/");
    const headings = await page.getByRole("heading", { level: 2 }).allTextContents();
    // What we do, what it can look like, proof, how a project runs, who we are, then the invitation
    const order = ["right digital solution", "better way to run it", "Real systems", "Five stages", "isn't a template", "What could your business"];
    // The introduction to the company leads to the About page
    await expect(page.getByRole("region", { name: /isn't a template/ }).getByRole("link", { name: "More about us" })).toHaveAttribute("href", "/about");
    const positions = order.map((t) => headings.findIndex((h) => h.includes(t)));
    expect(positions, headings.join(" | ")).toEqual([...positions].sort((a, b) => a - b));
    expect(positions.every((p) => p >= 0)).toBe(true);
    await expect(page.locator("main")).not.toContainText(/Software & websites for|How it fits|ELC Real Estate/);

    // The timeline is unlit above the fold and fills as it scrolls past
    const timeline = page.locator("ol[data-active]");
    await expect(timeline).toHaveAttribute("data-active", "-1");
    await page.getByRole("heading", { name: "Five stages. You're part of every one." }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 300);
    await expect.poll(() => timeline.getAttribute("data-active")).not.toBe("-1");
    // Scrolling past the whole timeline lights every step
    await page.getByRole("heading", { name: /Your business isn.t a template/ }).scrollIntoViewIfNeeded();
    await expect(timeline).toHaveAttribute("data-active", "4");
    await expect(timeline.locator("li[data-lit='true']")).toHaveCount(5);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(timeline).toHaveAttribute("data-active", "-1");
  });

  test("featured projects offer a case study and a prefilled similar-project inquiry", async ({ page }) => {
    await page.goto("/");
    const card = page.getByRole("article", { name: "MeowMax" });
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByRole("link", { name: "View case study" })).toHaveAttribute("href", "/work/meowmax");
    await card.getByRole("link", { name: "Start a similar project" }).click();
    await expect(page).toHaveURL(/\/contact\?intent=start-similar&project=meowmax/);
    const message = page.getByRole("textbox", { name: /What would you like to build or improve/ });
    await expect(message).toHaveValue(/a custom software project similar to the MeowMax scheduling and management platform/);
    await message.fill("Edited by hand.");
    await expect(message).toHaveValue("Edited by hand.");
  });
});

test.describe("routing and SEO", () => {
  test("unknown paths answer 404 with the Not Found page, noindex and no canonical", async ({ page }) => {
    const res = await page.goto("/no-such-page");
    // The live site's status is checked too; a soft 404 would be 200
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: /doesn’t fit anywhere/ })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content^="noindex"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  });

  test("each page's HTML carries its own tags and content before any JavaScript runs", async ({ request }) => {
    const pages = [
      ["/", /Custom Software Development in South Florida/, "og-default.jpg"],
      ["/services", /Services/, "og-default.jpg"],
      ["/work/meowmax", /MeowMax/, "og/work/meowmax.jpg"],
      ["/contact", /Contact/, "og-default.jpg"],
    ];
    const titles = new Set();
    for (const [path, title, image] of pages) {
      const res = await request.get(/** @type {string} */ (path), { maxRedirects: 0 });
      expect(res.status(), path).toBe(200);
      const html = await res.text();
      const pageTitle = /<title[^>]*>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
      expect(pageTitle, path).toMatch(title);
      titles.add(pageTitle);
      expect(html.match(/<title/g), path).toHaveLength(1);
      expect(html, path).toContain(`<link data-prerendered="" rel="canonical" href="https://solidcodesolutionsllc.com${path === "/" ? "/" : path}"/>`);
      expect(html, path).toContain(`property="og:image" content="https://solidcodesolutionsllc.com/${image}"`);
      expect(html, path).toContain('<script type="application/ld+json">');
      // The page's own heading is in the HTML, not only after the app runs
      expect(html, path).toMatch(/<h1[^>]*>/);
    }
    expect(titles.size).toBe(pages.length);
    const image = await request.get("/og/work/meowmax.jpg");
    expect(image.headers()["content-type"]).toBe("image/jpeg");
  });

  test("pages hydrate without errors and keep one set of head tags", async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on("console", (m) => {
      if (m.type() === "error" && /hydrat|did not match|Minified React error #4(18|19|23|25)/i.test(m.text())) errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await stubTurnstile(page);
    for (const path of ["/", "/about", "/contact", "/work/solidbooks"]) {
      await page.goto(path);
      await page.waitForLoadState("load");
      // Lazy routes hydrate once their chunk arrives; give them a moment to report
      await page.waitForTimeout(1000);
      await expect(page.locator("head title"), path).toHaveCount(1);
      await expect(page.locator('head meta[name="description"]'), path).toHaveCount(1);
      await expect(page.locator('head link[rel="canonical"]'), path).toHaveCount(1);
      await expect(page.locator("[data-prerendered]"), path).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  test("navigating inside the app replaces the previous page's tags", async ({ page }) => {
    await page.goto("/");
    // The header's link (behind the menu on phones), followed by the router, not a page load
    await page.locator('header a[href="/work"]').first().dispatchEvent("click");
    await expect(page).toHaveURL(/\/work$/);
    await expect(page).toHaveTitle("Case Studies: Custom Software & Websites | Solid Code Solutions");
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute("href", "https://solidcodesolutionsllc.com/work");
    await expect(page.locator('head link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('head meta[property="og:url"]')).toHaveCount(1);
  });

  test("robots.txt and the generated sitemap are real files", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(await robots.text()).toContain("Sitemap: https://solidcodesolutionsllc.com/sitemap.xml");
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.headers()["content-type"]).toContain("xml");
    const xml = await sitemap.text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("<loc>https://solidcodesolutionsllc.com/work/meowmax</loc>");
    expect(xml).not.toContain("lastmod");
  });

  test("other spellings of a page redirect to its one address, keeping the path and query", async ({ request }) => {
    for (const [from, to] of [
      ["/work/", "/work"],
      ["/contact/index.html", "/contact"],
      ["/work/meowmax/?utm_source=newsletter", "/work/meowmax?utm_source=newsletter"],
      ["/projects?case=meowmax", "/work/meowmax"],
    ]) {
      const res = await request.get(/** @type {string} */ (from), { maxRedirects: 0 });
      expect(res.status(), from).toBe(301);
      expect(res.headers().location, from).toBe(to);
    }
  });

  test("every page in the sitemap is indexable, with its own tags, content, image and resolvable structured data", async ({ request }) => {
    test.setTimeout(120_000);
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(robots.headers()["content-type"]).toContain("text/plain");
    expect(await robots.text()).not.toMatch(/^Disallow:\s*\/\s*$/m);

    const xml = await (await request.get("/sitemap.xml")).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toHaveLength(14);
    const titles = new Set();
    for (const loc of locs) {
      const path = new URL(loc).pathname;
      expect(loc, path).toMatch(/^https:\/\/solidcodesolutionsllc\.com\//);
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(200);
      expect(res.headers()["x-robots-tag"] ?? "", path).not.toMatch(/noindex/);
      const html = await res.text();
      const tag = (re) => re.exec(html)?.[1] ?? "";
      expect(tag(/<link[^>]*rel="canonical" href="([^"]+)"/), path).toBe(loc);
      expect(tag(/<meta[^>]*name="robots" content="([^"]+)"/), path).toMatch(/^index, follow/);
      const title = tag(/<title[^>]*>([^<]+)<\/title>/);
      expect(title, path).not.toBe("");
      titles.add(title);
      expect(tag(/<meta[^>]*name="description" content="([^"]+)"/).length, path).toBeGreaterThan(60);
      expect(html, path).toMatch(/<h1[^>]*>/);
      // The social image is served
      const image = new URL(tag(/<meta[^>]*property="og:image" content="([^"]+)"/)).pathname;
      const img = await request.get(image);
      expect(img.status(), image).toBe(200);
      expect(img.headers()["content-type"], image).toBe("image/jpeg");
      // Structured data parses, and every @id it refers to is described on the page
      const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
      expect(blocks.length, path).toBeGreaterThan(0);
      const described = new Set();
      const visit = (o) => {
        if (Array.isArray(o)) return o.forEach(visit);
        if (o && typeof o === "object") {
          if (o["@id"] && Object.keys(o).length > 1) described.add(o["@id"]);
          Object.values(o).forEach(visit);
        }
      };
      visit(blocks);
      const referenced = [...JSON.stringify(blocks).matchAll(/"@id":"([^"]+)"/g)].map((m) => m[1]);
      expect(referenced.filter((id) => !described.has(id)), path).toEqual([]);
    }
    expect(titles.size).toBe(locs.length);
  });
});

test.describe("work and case studies", () => {
  test("old /projects links land on the new pages", async ({ page }) => {
    await page.goto("/projects?case=cat-solutions-305#featured");
    // The server's 301; browsers carry the old fragment over, which is harmless
    await expect(page).toHaveURL(/\/work\/meowmax(#featured)?$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("self-service clinic booking");
    await page.goto("/projects");
    await expect(page).toHaveURL(/\/work$/);
  });

  test("lists software case studies before websites", async ({ page }) => {
    await page.goto("/work");
    await expect(page.getByRole("heading", { level: 3, name: "Street Cat Clinic" })).toBeVisible();
    const headings = await page.getByRole("heading", { level: 3 }).allTextContents();
    expect(headings.indexOf("Street Cat Clinic")).toBeLessThan(headings.indexOf("Weston International Realty"));
    // The four custom-coded websites, in their agreed order, each opening its own case study
    const sites = await page.locator("#websites").getByRole("heading", { level: 3 }).allTextContents();
    expect(sites).toEqual(["Weston International Realty", "Mercury Arts Press", "Aronson Estates", "BCI Insurance"]);
    // Each card offers the case study and the live site, as two separate links
    const bciCard = page.getByRole("article", { name: "BCI Insurance" });
    await expect(bciCard.getByRole("link", { name: /Case study/ })).toHaveAttribute("href", "/work/bci-insurance");
    await expect(bciCard.getByRole("link", { name: /Visit site/ })).toHaveAttribute("href", "https://bci-ins.com");
    await expect(page.locator("#websites")).not.toContainText("In development");
    await expect(page.locator("main")).not.toContainText(/WordPress|Elementor/i);
    await expect(page.locator("main")).not.toContainText("ELC Real Estate");
    await page.getByRole("article", { name: "Street Cat Clinic" }).getByRole("link", { name: "View case study" }).click();
    await expect(page).toHaveURL(/\/work\/street-cat-clinic$/);
    await expect(page).toHaveTitle(/Street Cat Clinic/);
  });

  test("“See the product” takes a software case study to its walkthrough", async ({ page }) => {
    await page.goto("/work/meowmax");
    await page.getByRole("link", { name: "See the product" }).click();
    await expect(page).toHaveURL(/#walkthrough$/);
    await expect(page.getByRole("heading", { name: /screen by screen/ })).toBeInViewport();
  });

  test("website case studies keep planned work apart from what is built", async ({ page }) => {
    await page.goto("/work/bci-insurance");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("rebuilt around its forms");
    const status = page.getByRole("region", { name: "Live · delivery planned" });
    await expect(status).toContainText("Planned, not built yet");
    await expect(status).toContainText("Automatic PDF documents filled from submitted answers");
    // The header button opens the live site in a new tab
    const visit = page.getByRole("link", { name: /Visit the site/ });
    await expect(visit).toHaveAttribute("href", "https://bci-ins.com");
    await expect(visit).toHaveAttribute("target", "_blank");

    await page.goto("/work/aronson-estates");
    await expect(page.getByRole("region", { name: "Live · portal planned" })).toContainText("Administrative portal: create, edit and publish articles");
    await expect(page.getByRole("link", { name: /Visit Aronson Estates/ })).toHaveAttribute("href", "https://aronsonestates.com");

    // A retired case study's address leads to the current website work
    await page.goto("/work/let-me-style-your-career");
    await expect(page).toHaveURL(/\/work#websites$/);
  });

  test("a case study opens at its top, however it is reached", async ({ page }) => {
    // From a card far down the page, and by loading the address directly
    await page.goto("/work");
    const card = page.getByRole("article", { name: "SolidBooks" });
    await card.scrollIntoViewIfNeeded();
    await card.getByRole("link", { name: "View case study" }).click();
    await expect(page).toHaveURL(/\/work\/solidbooks$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
    await page.waitForTimeout(800); // after the walkthrough and images have settled
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.goto("/work/meowmax");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("unknown case studies are Not Found", async ({ page }) => {
    await page.goto("/work/no-such-case");
    await expect(page.getByRole("heading", { level: 1, name: /doesn’t fit anywhere/ })).toBeVisible();
  });

  test("the product walkthrough moves with buttons, keys, thumbnails and groups", async ({ page }) => {
    await page.goto("/work/meowmax");
    const tour = page.getByRole("region", { name: "MeowMax: Trapper app" });
    await tour.scrollIntoViewIfNeeded();
    await expect(tour).toContainText("1 / 10");
    await expect(tour.getByRole("heading", { level: 3 })).toHaveText("Home — Upcoming At-a-Glance");

    await tour.getByRole("button", { name: "Next screen" }).click();
    await expect(tour).toContainText("2 / 10");
    await expect(tour.getByRole("heading", { level: 3 })).toHaveText("Book Appointment — Calendar & Slots");
    await tour.getByRole("button", { name: "Previous screen" }).click();
    await tour.getByRole("button", { name: "Previous screen" }).click();
    await expect(tour).toContainText("10 / 10");

    await tour.focus();
    await page.keyboard.press("ArrowRight");
    await expect(tour).toContainText("1 / 10");
    await page.keyboard.press("End");
    await expect(tour).toContainText("10 / 10");

    await page.getByRole("button", { name: "Show screen 3: Confirmation — Appointments Booked" }).click();
    await expect(tour).toContainText("3 / 10");
    await expect(page.getByRole("button", { name: /^Show screen 3:/ })).toHaveAttribute("aria-current", "true");

    await page.getByRole("button", { name: "Admin dashboard" }).click();
    const admin = page.getByRole("region", { name: "MeowMax: Admin dashboard" });
    await expect(admin).toContainText("1 / 5");
    await expect(admin.getByRole("heading", { level: 3 })).toHaveText("Appointments Manager — Daily Overview");
  });

  test("lightbox opens from the keyboard and returns focus when closed", async ({ page }) => {
    await page.goto("/work/street-cat-clinic");
    const shot = page.getByRole("button", { name: /^Full screen:/ }).first();
    await shot.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Close lightbox" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(shot).toBeFocused();
  });

  test("the case study's similar-project action carries its context to the form", async ({ page }) => {
    await page.goto("/work/street-cat-clinic");
    await page.getByRole("link", { name: "Start a similar project" }).first().click();
    await expect(page).toHaveURL(/\/contact\?intent=start-similar&project=street-cat-clinic/);
    await expect(page.getByRole("textbox", { name: /What would you like to build or improve/ })).toHaveValue(
      /similar to the Street Cat Clinic records management platform/,
    );
  });

  test("shows outcomes, not unverified percentages", async ({ page }) => {
    await page.goto("/work/meowmax");
    await expect(page.getByRole("heading", { name: "Outcomes" })).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/[+-]\d+(\.\d+)?(%|×)/);
  });
});

test.describe("contact form", () => {
  const sendButton = (page) => page.getByRole("button", { name: "Send inquiry" });
  const sentNotice = (page) => page.getByText("Thanks — we'll be in touch shortly.");

  async function fillForm(page) {
    await page.goto("/contact");
    for (const [name, value] of [
      [/^Name/, "Jane Doe"],
      [/^Email/, "jane@example.com"],
      [/Company or organization/, "Rivera Dental"],
      [/What would you like to build or improve/, "We need a booking site."],
    ]) {
      const field = page.getByRole("textbox", { name });
      // Focus first: under mobile emulation fill() on an unfocused field is dropped
      await field.click();
      await field.fill(value);
      await expect(field).toHaveValue(value);
    }
    await page.getByRole("combobox", { name: "What do you need?" }).selectOption({ label: "Business process automation" });
    await page.getByRole("checkbox", { name: /I'm submitting a service inquiry, not a sales or marketing offer/ }).check();
  }

  /** Answers /api/contact with each reply in turn and records what was posted */
  async function mockEndpoint(page, ...replies) {
    const posts = [];
    await page.route("**/api/contact", (route) => {
      posts.push(route.request());
      const { status = 200, body = '{"ok":true}', headers = {} } = replies[Math.min(posts.length, replies.length) - 1] ?? {};
      return route.fulfill({ status, contentType: "application/json", headers, body });
    });
    return posts;
  }

  test("posts the whole inquiry with a security token, and tells no advertiser", async ({ page, baseURL }) => {
    await stubTurnstile(page);
    const thirdParties = watchThirdParties(page, baseURL);
    const posts = await mockEndpoint(page);
    await fillForm(page);
    await sendButton(page).click();

    await expect(sentNotice(page)).toBeVisible();
    expect(posts).toHaveLength(1);
    expect(posts[0].method()).toBe("POST");
    expect(posts[0].headers()["content-type"]).toBe("application/json");
    expect(posts[0].postDataJSON()).toMatchObject({
      name: "Jane Doe",
      email: "jane@example.com",
      company: "Rivera Dental",
      service: "process-automation",
      message: "We need a booking site.",
      phone: null,
      confirm: true,
      turnstileToken: "e2e-token-1",
      website: "",
    });
    expect((await turnstileState(page)).options).toMatchObject({ action: "contact", theme: "dark" });

    // Google Ads is gone: no conversion, no tag, no data layer, and the only
    // other origin the page spoke to is Cloudflare's security check
    expect(await page.evaluate(() => [typeof window.dataLayer, typeof window.gtag])).toEqual(["undefined", "undefined"]);
    expect(await page.locator('script[src*="google"]').count()).toBe(0);
    expect([...new Set(thirdParties.map((url) => new URL(url).host))]).toEqual(["challenges.cloudflare.com"]);
    expect(await page.evaluate(() => document.cookie)).toBe("");
  });

  test("requires the service and the confirmation before anything is posted", async ({ page }) => {
    await stubTurnstile(page);
    const posts = await mockEndpoint(page);
    await page.goto("/contact");
    await sendButton(page).click();

    await expect(page.getByText("Please choose what you need help with.")).toBeVisible();
    await expect(page.getByText("Please confirm that your message is about our services.")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "What do you need?" })).toHaveAttribute("aria-invalid", "true");
    expect(posts).toHaveLength(0);
    // Focus goes to the first field that needs fixing, and the problem is announced
    await expect(page.getByRole("textbox", { name: /^Name/ })).toBeFocused();
    await expect(page.getByRole("alert")).toHaveText("Please fix the highlighted fields.");
  });

  test("the honeypot is out of reach: not in the accessibility tree, never focused by Tab", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard navigation");
    await stubTurnstile(page);
    await page.goto("/contact");
    await expect(page.getByRole("textbox", { name: /Leave this field empty/ })).toHaveCount(0);
    const snapshot = await page.locator("#form").ariaSnapshot();
    expect(snapshot).not.toMatch(/Leave this field empty|website/i);

    // Tab from the first field through the whole form: the hidden field never takes focus
    await page.getByRole("textbox", { name: /^Name/ }).focus();
    const visited = [];
    for (let i = 0; i < 14; i++) {
      visited.push(await page.evaluate(() => document.activeElement?.getAttribute("name") ?? document.activeElement?.tagName));
      await page.keyboard.press("Tab");
    }
    expect(visited).not.toContain("website");
    expect(visited).toEqual(expect.arrayContaining(["name", "email", "company", "phone", "service", "message", "confirm"]));
  });

  test("shows the server's errors, and each new attempt carries a new token", async ({ page }) => {
    await stubTurnstile(page);
    const posts = await mockEndpoint(
      page,
      { status: 429, headers: { "Retry-After": "1200" }, body: '{"ok":false,"error":"rate_limited","retryAfter":1200}' },
      { status: 503, body: '{"ok":false,"error":"unavailable"}' },
      { status: 403, body: '{"ok":false,"error":"verification"}' },
      {},
    );
    await fillForm(page);
    // Each response resets the check; a real visitor can't click before the new token arrives either
    const send = async () => {
      await expect(page.getByRole("group", { name: "Security check" }).getByText("Verified")).toBeVisible();
      await sendButton(page).click();
    };

    await send();
    await expect(page.getByText(/Too many attempts/)).toBeVisible();
    await send();
    await expect(page.getByText(/Couldn't send the message right now/)).toBeVisible();
    // An expired or already-used token: the widget is reset and the visitor can simply resend
    await send();
    await expect(page.getByText(/couldn't verify your browser/)).toBeVisible();
    await send();
    await expect(sentNotice(page)).toBeVisible();

    expect(posts.map((p) => p.postDataJSON().turnstileToken)).toEqual(["e2e-token-1", "e2e-token-2", "e2e-token-3", "e2e-token-4"]);
    expect((await turnstileState(page)).resets).toBe(4);
  });

  test("waits for the security check, and recovers when its token expires", async ({ page }) => {
    await stubTurnstile(page);
    await page.addInitScript(() => {
      // Hold the stand-in back until the test lets it pass
      Object.defineProperty(window, "__turnstile", {
        configurable: true,
        set(value) {
          value.auto = false;
          Object.defineProperty(window, "__turnstile", { value, writable: true, configurable: true });
        },
      });
    });
    const posts = await mockEndpoint(page);
    await fillForm(page);

    await sendButton(page).click();
    await expect(page.getByText("Please wait for the security check to finish, then send again.")).toBeVisible();
    expect(posts).toHaveLength(0);

    await page.evaluate(() => window.__turnstile.pass());
    await expect(page.getByText("Please wait for the security check to finish, then send again.")).toBeHidden();
    await page.evaluate(() => window.__turnstile.expire());
    await expect(page.getByText("The security check expired and is being refreshed.")).toBeVisible();
    await sendButton(page).click();
    expect(posts).toHaveLength(0);

    await page.evaluate(() => window.__turnstile.pass());
    await sendButton(page).click();
    await expect(sentNotice(page)).toBeVisible();
    expect(posts.map((p) => p.postDataJSON().turnstileToken)).toEqual(["e2e-token-2"]);
  });

  test("a failed security check can be retried", async ({ page }) => {
    await stubTurnstile(page);
    await mockEndpoint(page);
    await fillForm(page);
    await page.evaluate(() => window.__turnstile.fail());

    await expect(page.getByText("The security check didn't complete.")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("The security check didn't complete.")).toBeHidden();
    await sendButton(page).click();
    await expect(sentNotice(page)).toBeVisible();
  });

  test("without Cloudflare's script nothing is posted, and the visitor is told how to reach us", async ({ page }) => {
    await blockTurnstile(page);
    const posts = await mockEndpoint(page);
    await fillForm(page);

    await expect(page.getByText(/The security check couldn't load/)).toBeVisible();
    await sendButton(page).click();
    await expect(page.getByText("Please wait for the security check to finish, then send again.")).toBeVisible();
    expect(posts).toHaveLength(0);
    await expect(page.getByRole("group", { name: "Security check" }).getByRole("link", { name: "christian@solidcodesolutionsllc.com" })).toBeVisible();

    // The blocker is switched off: "Try again" loads the check and the form works
    await page.unroute(TURNSTILE_SCRIPT);
    await stubTurnstile(page);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("group", { name: "Security check" }).getByText("Verified")).toBeVisible();
    await sendButton(page).click();
    await expect(sentNotice(page)).toBeVisible();
    expect(posts).toHaveLength(1);
  });

  test("the security check fits the form on every screen", async ({ page }) => {
    await stubTurnstile(page);
    await page.goto("/contact");
    const check = page.getByRole("group", { name: "Security check" });
    await expect(check.getByText("Verified")).toBeVisible();
    // It is a row of the form: as wide as the fields, and Cloudflare's own box stays out of sight
    const form = await page.locator("#form").boundingBox();
    const box = await check.boundingBox();
    expect(Math.abs(box.x - form.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.width - form.width)).toBeLessThanOrEqual(1);
    expect(box.height).toBeLessThanOrEqual(64);
    await expect(page.getByTestId("turnstile")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe("privacy", () => {
  test("without a consent choice no page loads advertising or analytics, and only the contact page reaches Cloudflare", async ({ page, baseURL }) => {
    await stubTurnstile(page);
    const thirdParties = watchThirdParties(page, baseURL);
    // A choice stored by the retired Google Ads banner is cleaned up, not acted on
    await page.addInitScript(() => localStorage.setItem("scs:consent", '{"version":1,"advertising":true}'));

    for (const path of ["/", "/services", "/work", "/work/meowmax", "/about", "/privacy", "/terms"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // The analytics question is asked, with equal choices; nothing is assumed
      await expect(page.getByRole("region", { name: "Privacy choices" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Reject" })).toBeVisible();
    }
    await page.waitForTimeout(500);
    expect(thirdParties).toEqual([]);
    expect(
      await page.evaluate((key) => [typeof window.dataLayer, typeof window.clarity, document.cookie, localStorage.getItem("scs:consent"), localStorage.getItem(key)], CONSENT_KEY),
    ).toEqual(["undefined", "undefined", "", null, null]);

    await page.goto("/contact");
    await expect(page.getByRole("group", { name: "Security check" }).getByText("Verified")).toBeVisible();
    expect([...new Set(thirdParties.map((url) => new URL(url).host))]).toEqual(["challenges.cloudflare.com"]);
  });
});
