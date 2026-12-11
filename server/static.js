import { readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".pdf": "application/pdf",
};

/** Worth compressing; images, fonts and models already are */
const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".xml", ".txt", ".svg"]);

/**
 * Only public web files are ever served: no dotfiles (except .well-known), no
 * server-side code or configuration, whatever ends up in the build folder.
 */
const SERVABLE = (/** @type {string} */ path) => {
  const parts = path.split("/");
  if (parts.some((p, i) => p.startsWith(".") && !(i === 0 && p === ".well-known"))) return false;
  return Object.hasOwn(TYPES, extname(path).toLowerCase());
};

/**
 * @typedef {object} StaticFile
 * @property {Buffer} body
 * @property {Buffer} [br]
 * @property {Buffer} [gzip]
 * @property {string} type
 * @property {string} etag
 * @property {string} cacheControl
 */

/**
 * The built site (dist/) read into memory once at startup: it is small, never
 * changes while the process runs (each deploy restarts it), and serving from
 * memory means no request ever reaches the file system. Text files are
 * compressed once here too.
 *
 * @param {string} root
 * @returns {Map<string, StaticFile>} URL path → file
 */
export function loadSite(root) {
  /** @type {Map<string, StaticFile>} */
  const files = new Map();
  const walk = (/** @type {string} */ dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const path = relative(root, full).split(sep).join("/");
      if (!entry.isFile() || !SERVABLE(path)) continue;
      const ext = extname(path).toLowerCase();
      const body = readFileSync(full);
      const { mtimeMs, size } = statSync(full);
      /** @type {StaticFile} */
      const file = {
        body,
        type: TYPES[/** @type {keyof typeof TYPES} */ (ext)],
        etag: `"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}"`,
        // Hashed build assets never change; everything else is revalidated
        cacheControl: path.startsWith("assets/") ? "public, max-age=31536000, immutable" : path.endsWith(".html") ? "no-cache" : "public, max-age=3600",
      };
      if (COMPRESSIBLE.has(ext) && body.length > 1024) {
        file.br = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
        file.gzip = gzipSync(body, { level: 9 });
      }
      files.set(`/${path}`, file);
    }
  };
  walk(root);
  return files;
}

/**
 * Replaces the HTML of the page shell (index.html), recompressing it. Used to
 * hand the page the public Turnstile site key at runtime.
 *
 * @param {StaticFile} file
 * @param {string} html
 * @returns {StaticFile}
 */
export function withHtml(file, html) {
  const body = Buffer.from(html);
  return {
    ...file,
    body,
    br: brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }),
    gzip: gzipSync(body, { level: 9 }),
    etag: `"${body.length.toString(16)}-${file.etag.slice(1, -1).split("-")[1]}-k"`,
  };
}

/**
 * Picks the encoding the client accepts.
 *
 * @param {StaticFile} file
 * @param {string | undefined} accept Accept-Encoding
 * @returns {{ body: Buffer; encoding?: "br" | "gzip" }}
 */
export function negotiate(file, accept = "") {
  if (file.br && /\bbr\b/.test(accept)) return { body: file.br, encoding: "br" };
  if (file.gzip && /\bgzip\b/.test(accept)) return { body: file.gzip, encoding: "gzip" };
  return { body: file.body };
}
