// Prerenders every page of the built site, so each URL's first HTML already
// holds its own title, description, canonical, social tags, structured data
// and content. Crawlers and link previews that don't run JavaScript see the
// real page; browsers hydrate it (src/main.tsx).
//
//   node scripts/prerender.mjs [outDir] [--mode <mode>]
//
// Runs after `vite build`: builds src/entry-prerender.tsx for Node into a
// temporary folder, renders each path in src/routes.ts into the client
// index.html, writes <outDir>/<path>/index.html, <outDir>/404.html and
// <outDir>/sitemap.xml, and fails if a page's tags are missing or repeated.
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";

const args = process.argv.slice(2);
const modeAt = args.indexOf("--mode");
const mode = modeAt >= 0 ? args[modeAt + 1] : "production";
const outDir = resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--mode") ?? "dist");

const ROOT = resolve(import.meta.dirname, "..");
/** The address a page is rendered at to get the Not Found page */
const NOT_FOUND_PROBE = "/__not-found__";

/** Head tags React hoists to the front of the prerendered output */
const HEAD_TAG = /^(?:<title>[^<]*<\/title>|<meta\b[^>]*>|<link\b[^>]*>)/;

/**
 * Splits rendered output into the head tags React hoisted to the front and the
 * app's markup. Head tags get `data-prerendered` so the client can drop them
 * before hydrating, when React adds its own.
 *
 * @param {string} html
 */
export function splitHead(html) {
  const tags = [];
  let rest = html;
  for (let m = HEAD_TAG.exec(rest); m; m = HEAD_TAG.exec(rest)) {
    tags.push(m[0].replace(/^<(title|meta|link)\b/, "<$1 data-prerendered=\"\""));
    rest = rest.slice(m[0].length);
  }
  return { head: tags.join("\n    "), body: rest };
}

/**
 * Checks the tags a page must carry exactly once, so a broken page fails the
 * build rather than going live.
 *
 * @param {string} path
 * @param {string} html the whole page
 * @param {{ noindex?: boolean }} [opts]
 * @returns {string[]} problems
 */
export function checkPage(path, html, { noindex = false } = {}) {
  const count = (/** @type {RegExp} */ re) => (html.match(re) ?? []).length;
  const problems = [];
  const once = (/** @type {string} */ name, /** @type {RegExp} */ re) => {
    const n = count(re);
    if (n !== 1) problems.push(`${path}: ${n} ${name}`);
  };
  once("<title>", /<title\b/g);
  once("description", /<meta[^>]+name="description"/g);
  once("robots", /<meta[^>]+name="robots"/g);
  once("og:title", /<meta[^>]+property="og:title"/g);
  once("og:image", /<meta[^>]+property="og:image"/g);
  if (/<title[^>]*>\s*<\/title>/.test(html)) problems.push(`${path}: empty <title>`);
  if (noindex) {
    if (!/name="robots" content="noindex/.test(html)) problems.push(`${path}: not noindex`);
    if (count(/rel="canonical"/g)) problems.push(`${path}: canonical on a noindex page`);
  } else {
    once("canonical", /<link[^>]+rel="canonical"/g);
    const canonical = /rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? "";
    if (!/^https:\/\/[^/]+(\/[^?#]*)?$/.test(canonical)) problems.push(`${path}: canonical "${canonical}" is not a clean absolute https URL`);
    else if (new URL(canonical).pathname !== path) problems.push(`${path}: canonical points to ${canonical}`);
    once("JSON-LD", /<script type="application\/ld\+json"/g);
    if (/<html[^>]*>[\s\S]*name="robots" content="noindex/.test(html)) problems.push(`${path}: indexable page is noindex`);
  }
  if (!html.includes('<div id="root">') || html.includes("<!--app-html-->") || html.includes("<!--app-head-->")) {
    problems.push(`${path}: template placeholders not filled`);
  }
  return problems;
}

/**
 * The sitemap: every indexable page, as absolute URLs. No <lastmod>: the pages
 * have no reliable modification date, and a wrong one is worse than none.
 *
 * @param {string} origin
 * @param {readonly string[]} paths
 */
export function sitemapXml(origin, paths) {
  const urls = paths.map((p) => `  <url>\n    <loc>${origin}${p === "/" ? "/" : p}</loc>\n  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Where a page's HTML goes: "/" → index.html, "/work/x" → work/x/index.html */
export const fileFor = (/** @type {string} */ path) => (path === "/" ? "index.html" : `${path.slice(1)}/index.html`);

async function main() {
  const template = readFileSync(join(outDir, "index.html"), "utf8");
  if (!template.includes("<!--app-head-->") || !template.includes("<!--app-html-->")) {
    throw new Error(`${outDir}/index.html has no <!--app-head--> / <!--app-html--> placeholders`);
  }

  // Inside the project, so the build can import its dependencies from node_modules
  const cache = join(ROOT, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const ssrDir = mkdtempSync(join(cache, "scs-prerender-"));
  try {
    await build({
      root: ROOT,
      mode,
      logLevel: "warn",
      // Bundled, so this CommonJS package's default export resolves as it does in
      // the browser (only here: Vitest transforms it differently)
      ssr: { noExternal: ["react-phone-input-2"] },
      build: { ssr: "src/entry-prerender.tsx", outDir: ssrDir, emptyOutDir: true, copyPublicDir: false, minify: false },
    });
    const entry = await import(pathToFileURL(join(ssrDir, "entry-prerender.js")).href);
    /** @type {readonly string[]} */
    const paths = entry.PAGE_PATHS;
    /** @type {string} */
    const origin = entry.ORIGIN;

    const fill = (/** @type {string} */ rendered) => {
      const { head, body } = splitHead(rendered);
      return template.replace("<!--app-head-->", head).replace("<!--app-html-->", body);
    };

    const problems = [];
    for (const path of paths) {
      const html = fill(await entry.render(path));
      problems.push(...checkPage(path, html));
      const file = join(outDir, fileFor(path));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, html);
    }
    const notFound = fill(await entry.render(NOT_FOUND_PROBE));
    problems.push(...checkPage("404", notFound, { noindex: true }));
    writeFileSync(join(outDir, "404.html"), notFound);

    const titles = new Map();
    for (const path of paths) {
      const title = /<title[^>]*>([^<]*)<\/title>/.exec(readFileSync(join(outDir, fileFor(path)), "utf8"))?.[1];
      if (titles.has(title)) problems.push(`${path}: same title as ${titles.get(title)}`);
      titles.set(title, path);
    }

    writeFileSync(join(outDir, "sitemap.xml"), sitemapXml(origin, paths));

    if (problems.length) {
      console.error(`Prerender failed:\n  ${problems.join("\n  ")}`);
      process.exitCode = 1;
      return;
    }
    console.log(`Prerendered ${paths.length} pages, 404.html and sitemap.xml into ${outDir}`);
  } finally {
    rmSync(ssrDir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
