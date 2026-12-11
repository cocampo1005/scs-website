import { blockListOf, clientIp } from "./contact/client-ip.js";
import { MAX_BODY_BYTES } from "./contact/handler.js";
import { redirectFor } from "./routes.js";
import { loadSite, negotiate, withHtml } from "./static.js";

/** Sent with every response */
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

/** The meta tag the page reads its public Turnstile site key from (src/utils/turnstile.ts) */
export const SITE_KEY_META = "scs-turnstile-site-key";

/**
 * Puts the public Turnstile site key in the page shell, so the key can live in
 * the host's environment instead of being fixed at build time. Only a key in
 * Cloudflare's format is accepted, so nothing else can reach the HTML.
 *
 * @param {string} html
 * @param {string} siteKey
 */
export function withSiteKey(html, siteKey) {
  if (!/^[0-9A-Za-z_-]{10,100}$/.test(siteKey)) return html;
  return html.replace("</head>", `  <meta name="${SITE_KEY_META}" content="${siteKey}" />\n  </head>`);
}

/**
 * Reads at most `limit` + 1 bytes, so an oversized body is detectable without
 * buffering all of it.
 *
 * @param {import("node:http").IncomingMessage} req
 * @param {number} limit
 * @returns {Promise<{ body: string; bytes: number }>}
 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let bytes = 0;
    req.on("data", (/** @type {Buffer} */ chunk) => {
      bytes += chunk.length;
      if (bytes <= limit + 1) chunks.push(chunk);
      if (bytes > limit) {
        req.pause();
        resolve({ body: Buffer.concat(chunks).toString("utf8"), bytes });
      }
    });
    req.on("end", () => resolve({ body: Buffer.concat(chunks).toString("utf8"), bytes }));
    req.on("error", reject);
  });
}

/**
 * @param {import("node:http").ServerResponse} res
 * @param {number} status
 * @param {Record<string, unknown>} body
 * @param {Record<string, string>} [headers]
 */
function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    ...headers,
  });
  res.end(JSON.stringify(body));
}

/**
 * The whole site in one request handler: the built pages and assets, the
 * contact endpoint, redirects for old addresses, and real 404s.
 *
 * @param {{
 *   distDir: string;
 *   contact: import("./contact/handler.js").ContactHandler | null;
 *   turnstileSiteKey?: string;
 *   clientIpHeader?: string;
 *   trustedProxies?: readonly string[];
 *   onError?: (err: unknown) => void;
 * }} options `contact` is null when its configuration is incomplete: the site
 *   is served and the form answers 503.
 */
export function createApp({ distDir, contact, turnstileSiteKey = "", clientIpHeader = "x-forwarded-for", trustedProxies = [], onError = () => {} }) {
  const files = loadSite(distDir);
  const shell = files.get("/index.html");
  if (!shell) throw new Error(`No index.html in ${distDir}; run \`npm run build\` first`);
  const page = withHtml(shell, withSiteKey(shell.body.toString("utf8"), turnstileSiteKey));
  files.set("/index.html", page);

  // The app's pages, from the built sitemap (a test keeps it equal to src/routes.ts)
  const sitemap = files.get("/sitemap.xml")?.body.toString("utf8") ?? "";
  const pages = new Set([...sitemap.matchAll(/<loc>https?:\/\/[^/<]+(\/[^<]*)<\/loc>/g)].map((m) => normalise(m[1] ?? "/")));
  pages.add("/");

  const trusted = blockListOf(trustedProxies);

  /**
   * @param {import("node:http").IncomingMessage} req
   * @param {import("node:http").ServerResponse} res
   */
  async function contactRoute(req, res) {
    if (!contact) return sendJson(res, 503, { ok: false, error: "unavailable" });
    const { body, bytes } = req.method === "POST" ? await readBody(req, MAX_BODY_BYTES) : { body: "", bytes: 0 };
    const header = (/** @type {string} */ name) => {
      const v = req.headers[name];
      return Array.isArray(v) ? v.join(",") : (v ?? "");
    };
    const result = await contact.handle({
      method: req.method ?? "GET",
      contentType: header("content-type"),
      body,
      bodyBytes: bytes,
      origin: header("origin"),
      referer: header("referer"),
      clientIp: clientIp(req.socket.remoteAddress ?? "", req.headers[clientIpHeader], trusted),
    });
    sendJson(res, result.status, result.body, result.headers);
    // Stop reading an oversized or unwanted upload
    if (!req.complete) req.destroy();
  }

  /**
   * @param {import("node:http").IncomingMessage} req
   * @param {import("node:http").ServerResponse} res
   * @param {import("./static.js").StaticFile} file
   * @param {number} [status]
   */
  function sendFile(req, res, file, status = 200) {
    if (status === 200 && req.headers["if-none-match"] === file.etag) {
      res.writeHead(304, { ...SECURITY_HEADERS, ETag: file.etag, "Cache-Control": file.cacheControl });
      return res.end();
    }
    const { body, encoding } = negotiate(file, req.headers["accept-encoding"]);
    res.writeHead(status, {
      ...SECURITY_HEADERS,
      "Content-Type": file.type,
      "Content-Length": body.length,
      "Cache-Control": status === 200 ? file.cacheControl : "no-cache",
      ...(status === 200 ? { ETag: file.etag } : {}),
      ...(file.br ? { Vary: "Accept-Encoding" } : {}),
      ...(encoding ? { "Content-Encoding": encoding } : {}),
    });
    res.end(req.method === "HEAD" ? undefined : body);
  }

  /**
   * @param {import("node:http").IncomingMessage} req
   * @param {import("node:http").ServerResponse} res
   */
  return async function handle(req, res) {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = normalise(decodeSafely(url.pathname));

      if (path === "/api/contact") return await contactRoute(req, res);
      // Nothing else under /api exists
      if (path === "/api" || path.startsWith("/api/")) return sendJson(res, 404, { ok: false, error: "not_found" });

      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { ...SECURITY_HEADERS, Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Method Not Allowed");
      }

      const target = redirectFor(path, url.searchParams);
      if (target) {
        res.writeHead(301, { ...SECURITY_HEADERS, Location: target, "Cache-Control": "public, max-age=86400" });
        return res.end();
      }

      const file = files.get(url.pathname);
      if (file) return sendFile(req, res, file);
      if (pages.has(path)) return sendFile(req, res, page);
      // A real 404 status, with the app's Not Found page
      return sendFile(req, res, page, 404);
    } catch (err) {
      onError(err);
      if (!res.headersSent) {
        res.writeHead(500, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      }
      res.end("Internal Server Error");
    }
  };
}

/** "/work/" → "/work"; "/" stays */
function normalise(/** @type {string} */ path) {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/** @param {string} path */
function decodeSafely(path) {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}
