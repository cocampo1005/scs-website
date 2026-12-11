import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SITE_KEY_META, createApp, withSiteKey } from "./app.js";

const SITE_KEY = "0x4AAAAAAAexampleKey01";
const BIG_JS = `console.log(${JSON.stringify("x".repeat(4000))});`;

/** A small built site, with the files a build must never serve mixed in */
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "scs-dist-"));
  const put = (/** @type {string} */ path, /** @type {string} */ body) => {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), body);
  };
  put("index.html", "<!doctype html><html><head><title>SCS</title></head><body><div id=root></div></body></html>");
  put("assets/index-abc123.js", BIG_JS);
  put("robots.txt", "User-agent: *\nAllow: /\n");
  put("sitemap.xml", ["/", "/work", "/work/meowmax", "/contact"].map((p) => `<url><loc>https://solidcodesolutionsllc.com${p}</loc></url>`).join("\n"));
  put(".well-known/gpc.json", '{"gpc":true}');
  put(".htaccess", "deny");
  put(".env", "SMTP_PASSWORD=nope");
  put("api/contact.php", "<?php echo 'secret';");
  put("config.php", "<?php return [];");
  return dir;
}

/** @type {string} */
let dir;
/** @type {import("node:http").Server} */
let server;
/** @type {string} */
let base;
/** @type {any[]} */
const contactCalls = [];

beforeAll(async () => {
  dir = fixture();
  const contact = /** @type {any} */ ({
    async handle(/** @type {any} */ request) {
      contactCalls.push(request);
      return { status: 200, body: { ok: true }, headers: {} };
    },
  });
  const app = createApp({ distDir: dir, contact, turnstileSiteKey: SITE_KEY, trustedProxies: ["127.0.0.0/8", "::1/128"] });
  server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const address = /** @type {import("node:net").AddressInfo} */ (server.address());
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

const get = (/** @type {string} */ path, /** @type {RequestInit} */ init = {}) => fetch(base + path, { redirect: "manual", ...init });

describe("pages", () => {
  it("serves every page in the sitemap with the app shell, and the site key", async () => {
    for (const path of ["/", "/work", "/work/", "/work/meowmax", "/contact"]) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(res.headers.get("cache-control")).toBe("no-cache");
      const html = await res.text();
      expect(html).toContain('<div id=root>');
      expect(html).toContain(`<meta name="${SITE_KEY_META}" content="${SITE_KEY}" />`);
    }
  });

  it("answers unknown addresses with a real 404 and the app's Not Found page", async () => {
    for (const path of ["/nope", "/work/unknown-study", "/services/extra"]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.text()).toContain("<div id=root>");
    }
  });

  it("sends security headers", async () => {
    const res = await get("/");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("x-powered-by")).toBeNull();
  });
});

describe("files", () => {
  it("serves hashed assets as immutable, compressed when the client accepts it", async () => {
    const res = await fetch(`${base}/assets/index-abc123.js`, { headers: { "Accept-Encoding": "br" } });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(res.headers.get("content-encoding")).toBe("br");
    // fetch decodes it again, so the text round-trips
    expect(await res.text()).toBe(BIG_JS);
  }, 10_000);

  it("answers a matching ETag with 304", async () => {
    const first = await get("/robots.txt");
    const etag = /** @type {string} */ (first.headers.get("etag"));
    const again = await get("/robots.txt", { headers: { "If-None-Match": etag } });
    expect(again.status).toBe(304);
  });

  it("serves .well-known but never other dotfiles, PHP or configuration", async () => {
    expect((await get("/.well-known/gpc.json")).status).toBe(200);
    for (const path of ["/.htaccess", "/.env", "/api/contact.php", "/config.php", "/%2e%2e/package.json", "/../package.json"]) {
      const res = await get(path);
      expect(res.status, path).not.toBe(200);
      const body = await res.text();
      expect(body, path).not.toContain("SMTP_PASSWORD");
      expect(body, path).not.toContain("<?php");
    }
  });

  it("refuses methods other than GET and HEAD for pages", async () => {
    expect((await get("/", { method: "POST" })).status).toBe(405);
    const head = await get("/work", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
  });
});

describe("redirects", () => {
  it("sends old portfolio links to their case study, and retired case studies to /work", async () => {
    const cases = [
      ["/projects?case=cat-solutions-305", "/work/meowmax"],
      ["/projects?case=street-cat-clinic", "/work/street-cat-clinic"],
      ["/projects?case=unknown", "/work"],
      ["/projects", "/work"],
      ["/work/let-me-style-your-career", "/work"],
      ["/work/bio-coatings-blast-it-off/", "/work"],
    ];
    for (const [from, to] of cases) {
      const res = await get(/** @type {string} */ (from));
      expect(res.status, from).toBe(301);
      expect(res.headers.get("location"), from).toBe(to);
    }
  });
});

describe("contact endpoint", () => {
  it("hands POST /api/contact to the handler with the request's details", async () => {
    const res = await get("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://solidcodesolutionsllc.com", "X-Forwarded-For": "203.0.113.9" },
      body: JSON.stringify({ name: "Jane" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true });
    const call = contactCalls.at(-1);
    expect(call.method).toBe("POST");
    expect(call.contentType).toBe("application/json");
    expect(call.origin).toBe("https://solidcodesolutionsllc.com");
    expect(JSON.parse(call.body)).toEqual({ name: "Jane" });
    // The test client connects from loopback, a trusted proxy, so the forwarded address counts
    expect(call.clientIp).toBe("203.0.113.9");
  });

  it("reads at most one byte past the size limit", async () => {
    await get("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: "x".repeat(200_000) }).catch(() => null);
    const call = contactCalls.at(-1);
    expect(call.bodyBytes).toBeGreaterThan(32768);
    expect(Buffer.byteLength(call.body)).toBeLessThanOrEqual(32768 + 65536);
  });

  it("404s every other /api path", async () => {
    for (const path of ["/api", "/api/other", "/api/contact.php"]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.json()).toEqual({ ok: false, error: "not_found" });
    }
  });

  it("answers 503 when the contact configuration is incomplete, and still serves the site", async () => {
    const app = createApp({ distDir: dir, contact: null });
    const other = createServer(app);
    await new Promise((resolve) => other.listen(0, "127.0.0.1", () => resolve(undefined)));
    const { port } = /** @type {import("node:net").AddressInfo} */ (other.address());
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/contact`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ ok: false, error: "unavailable" });
      expect((await fetch(`http://127.0.0.1:${port}/`)).status).toBe(200);
    } finally {
      other.close();
    }
  });
});

describe("site key in the page", () => {
  it("adds only a key in Cloudflare's format", () => {
    const html = "<html><head></head></html>";
    expect(withSiteKey(html, SITE_KEY)).toContain(`content="${SITE_KEY}"`);
    expect(withSiteKey(html, '"><script>alert(1)</script>')).toBe(html);
    expect(withSiteKey(html, "")).toBe(html);
  });
});
