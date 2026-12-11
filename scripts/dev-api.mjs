// Local contact endpoint: the Node server's contact handler on port 8787, in
// development mode. `npm run dev` proxies /api/contact here (vite.config.js).
// Nothing is ever sent from a laptop: messages are written to var/outbox/
// (.txt and .html), and Turnstile is checked with Cloudflare's test secret,
// matching the test site key `npm run dev` uses. Needs no environment file.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { loadConfig } from "../server/contact/config.js";
import { ContactHandler } from "../server/contact/handler.js";

export const DEV_API_PORT = 8787;
const DEV_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173";

const config = loadConfig(
  {
    MAIL_TRANSPORT: "file",
    ALLOWED_ORIGINS: DEV_ORIGINS,
    SITE_URL: "http://localhost:5173",
    // A throwaway salt per run: local hashes needn't survive a restart
    CONTACT_IP_SALT: randomBytes(32).toString("hex"),
    SUBJECT_PREFIX: "[local] ",
    DATA_DIR: "var",
  },
  { production: false, overrides: { sendsPerClient: 50, sendsPerEmail: 50, sitePerDay: 500 } },
);
const contact = ContactHandler.create(config);

createServer(async (req, res) => {
  /** @type {Buffer[]} */
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  const result = await contact.handle({
    method: req.method ?? "GET",
    contentType: req.headers["content-type"] ?? "",
    body: body.toString("utf8"),
    bodyBytes: body.length,
    origin: req.headers.origin ?? "",
    referer: req.headers.referer ?? "",
    clientIp: req.socket.remoteAddress ?? "",
  });
  res.writeHead(result.status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...result.headers });
  res.end(JSON.stringify(result.body));
}).listen(DEV_API_PORT, "127.0.0.1", () => {
  console.log(`Contact endpoint (development) on http://127.0.0.1:${DEV_API_PORT}/api/contact; messages go to var/outbox/`);
});
