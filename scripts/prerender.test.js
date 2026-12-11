import { describe, expect, it } from "vitest";
import { checkPage, fileFor, sitemapXml, splitHead } from "./prerender.mjs";

const PAGE = (/** @type {string} */ head) => `<!doctype html><html><head>${head}</head><body><div id="root"><main>x</main></div></body></html>`;
const GOOD_HEAD = [
  "<title>Work | SCS</title>",
  '<meta name="description" content="d"/>',
  '<meta name="robots" content="index, follow"/>',
  '<link rel="canonical" href="https://solidcodesolutionsllc.com/work"/>',
  '<meta property="og:title" content="t"/>',
  '<meta property="og:image" content="https://solidcodesolutionsllc.com/og.jpg"/>',
  '<script type="application/ld+json">{}</script>',
].join("");

describe("prerender", () => {
  it("lifts React's hoisted head tags off the front and marks them", () => {
    const { head, body } = splitHead('<title>T</title><meta name="description" content="d"/><link rel="canonical" href="x"/><a href="#main">Skip</a><meta name="inside" />');
    expect(head).toBe('<title data-prerendered="">T</title>\n    <meta data-prerendered="" name="description" content="d"/>\n    <link data-prerendered="" rel="canonical" href="x"/>');
    // Tags after the app's markup starts stay where they are
    expect(body).toBe('<a href="#main">Skip</a><meta name="inside" />');
  });

  it("accepts a complete page", () => {
    expect(checkPage("/work", PAGE(GOOD_HEAD))).toEqual([]);
  });

  it("fails a page with a missing, repeated or wrong tag", () => {
    expect(checkPage("/work", PAGE(GOOD_HEAD.replace(/<title>[^<]*<\/title>/, "")))).toEqual(["/work: 0 <title>"]);
    expect(checkPage("/work", PAGE(GOOD_HEAD + "<title>Again</title>"))).toContain("/work: 2 <title>");
    expect(checkPage("/about", PAGE(GOOD_HEAD))).toContain("/about: canonical points to https://solidcodesolutionsllc.com/work");
    expect(checkPage("/work", PAGE(GOOD_HEAD.replace("https://solidcodesolutionsllc.com/work", "http://x.test/work?a=1")))[0]).toMatch(/not a clean absolute https URL/);
    expect(checkPage("/work", PAGE(GOOD_HEAD).replace("<main>x</main>", "<!--app-html-->"))).toContain("/work: template placeholders not filled");
  });

  it("requires the Not Found page to be noindex, without a canonical", () => {
    const head = GOOD_HEAD.replace("index, follow", "noindex, follow");
    expect(checkPage("404", PAGE(head), { noindex: true })).toEqual(["404: canonical on a noindex page"]);
    expect(checkPage("404", PAGE(head.replace(/<link rel="canonical"[^>]*>/, "")), { noindex: true })).toEqual([]);
    expect(checkPage("404", PAGE(GOOD_HEAD.replace(/<link rel="canonical"[^>]*>/, "")), { noindex: true })).toEqual(["404: not noindex"]);
  });

  it("writes each page to its folder's index.html", () => {
    expect(fileFor("/")).toBe("index.html");
    expect(fileFor("/work/meowmax")).toBe("work/meowmax/index.html");
  });

  it("lists absolute URLs in the sitemap, without invented dates", () => {
    const xml = sitemapXml("https://solidcodesolutionsllc.com", ["/", "/work"]);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual(["https://solidcodesolutionsllc.com/", "https://solidcodesolutionsllc.com/work"]);
    expect(xml).not.toContain("lastmod");
  });
});
