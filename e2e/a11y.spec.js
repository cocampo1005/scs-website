import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

import { blockTurnstile, stubTurnstile } from "./turnstile.js";
import { presetConsent } from "./analytics.js";

// The contact page's security check is a stand-in here (e2e/turnstile.js);
// Cloudflare's own iframe is theirs to audit. A stored rejection keeps the
// privacy banner out of the page audits; it is audited on its own below.
test.beforeEach(async ({ page }, testInfo) => {
  await stubTurnstile(page);
  if (!testInfo.title.includes("privacy banner")) await presetConsent(page, false);
});

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];
const blocking = (results) => results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.help}`);

// Accessibility audit of every page with axe-core. Serious and critical
// violations fail the run; the rest are printed for review.
const PAGES = ["/", "/services", "/work", "/work/street-cat-clinic", "/work/meowmax", "/work/solidbooks", "/about", "/contact", "/privacy", "/terms", "/no-such-page"];

for (const path of PAGES) {
  test(`axe finds no serious or critical issues on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(500);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
      .analyze();
    const summarize = (v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`;
    const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    const minor = results.violations.filter((v) => !blocking.includes(v));
    if (minor.length) console.log(`${path} (minor/moderate):\n  ${minor.map(summarize).join("\n  ")}`);
    expect(blocking.map(summarize)).toEqual([]);
  });
}

test("the contact form's error states pass axe", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByText("Please choose what you need help with.")).toBeVisible();
  await expect(page.getByText("Please confirm that your message is about our services.")).toBeVisible();
  expect(blocking(await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze())).toEqual([]);
});

test("the contact form passes axe when the security check cannot load", async ({ page }) => {
  await page.unroute("https://challenges.cloudflare.com/**");
  await blockTurnstile(page);
  await page.goto("/contact");
  await expect(page.getByText(/The security check couldn't load/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  expect(blocking(await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze())).toEqual([]);
});

test("the privacy banner and the privacy settings dialog pass axe", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Privacy choices" })).toBeVisible();
  expect(blocking(await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze())).toEqual([]);
  await page.getByRole("button", { name: "Customize" }).click();
  await expect(page.getByRole("dialog", { name: "Choose what this site may use" })).toBeVisible();
  expect(blocking(await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze())).toEqual([]);
});
