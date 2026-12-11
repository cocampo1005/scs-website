import { blockListOf, clientIp } from "./contact/client-ip.js";
import { MAX_BODY_BYTES } from "./contact/handler.js";
import { withRuntimeConfig } from "./public-config.js";
import { redirectFor } from "./routes.js";
import { loadSite, negotiate, withHtml } from "./static.js";

/** Sent with every response */
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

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
 * The whole site in one request handler: the prerendered pages and assets,
 * the contact endpoint, redirects to each page's one canonical address, and
 * real 404s.
 *
 * @param {{
 *   distDir: string;
 *   contact: import("./contact/handler.js").ContactHandler | null;
 *   publicConfig?: import("./public-config.js").PublicConfig;
 *   canonicalHost?: string;
 *   clientIpHeader?: string;
 *   trustedProxies?: readonly string[];
 *   onError?: (err: unknown) => void;
 * }} options `contact` is null when its configuration is incomplete: the site
 *   is served and the form answers 503. `publicConfig` is written into every
 *   page (server/public-config.js). With `canonicalHost` (production), requests
 *   for its www twin are redirected to it.
 */
export function createApp({ distDir, contact, publicConfig = {}, canonicalHost = "", clientIpHeader = "x-forwarded-for", trustedProxies = [], onError = () => {} }) {
  const files = loadSite(distDir);
  if (!files.has("/index.html")) throw new Error(`No index.html in ${distDir}; run \`npm run build\` first`);

  // Every page is a prerendered <path>/index.html (scripts/prerender.mjs). HTML
  // is only served at its page's clean address, never as a file of its own.
  /** @type {Map<string, import("./static.js").StaticFile>} */
  const pages = new Map();
  /** @type {import("./static.js").StaticFile | undefined} */
  let notFoundPage;
  for (const [file, content] of [...files]) {
    if (!file.endsWith(".html")) continue;
    files.delete(file);
    const html = withHtml(content, withRuntimeConfig(content.body.toString("utf8"), publicConfig));
    if (file.endsWith("/index.html")) pages.set(file.slice(0, -"/index.html".length) || "/", html);
    else if (file === "/404.html") notFoundPage = html;
  }
  const notFound = /** @type {import("./static.js").StaticFile} */ (notFoundPage ?? pages.get("/"));
  const wwwHost = canonicalHost ? `www.${canonicalHost.toLowerCase()}` : "";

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
   * @param {import("node:http").ServerResponse} res
   * @param {string} location
   */
  function redirect(res, location) {
    res.writeHead(301, { ...SECURITY_HEADERS, Location: location, "Cache-Control": "public, max-age=86400" });
    res.end();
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

      // One address per page: the bare host, no trailing slash, no index.html
      if (wwwHost && (req.headers.host ?? "").toLowerCase().split(":")[0] === wwwHost) {
        return redirect(res, `https://${canonicalHost}${cleanPath(url.pathname)}${url.search}`);
      }
      const target = redirectFor(path, url.searchParams);
      if (target) return redirect(res, target);
      if (url.pathname.endsWith("/index.html")) return redirect(res, cleanPath(url.pathname.slice(0, -"index.html".length)) + url.search);
      const clean = cleanPath(url.pathname);
      const page = pages.get(path);
      if (page && clean !== url.pathname) return redirect(res, clean + url.search);
      if (page) return sendFile(req, res, page);

      const file = files.get(url.pathname);
      if (file) return sendFile(req, res, file);
      // A real 404 status, with the app's Not Found page
      return sendFile(req, res, notFound, 404);
    } catch (err) {
      onError(err);
      if (!res.headersSent) {
        res.writeHead(500, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      }
      res.end("Internal Server Error");
    }
  };
}

/**
 * A request path as it should be linked: one leading slash (so it can never
 * become a protocol-relative "//host" redirect) and no trailing one.
 * "//work/" → "/work"
 */
function cleanPath(/** @type {string} */ path) {
  return normalise(`/${path.replace(/^\/+/, "")}`);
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
