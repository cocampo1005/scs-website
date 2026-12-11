// The production server: the built site (dist/) and POST /api/contact in one
// Node process, which is how Hostinger's Web App hosting runs a Node app.
//   npm run build && npm start
// An optional argument serves another build folder (the e2e build: dist-e2e).
// Settings come from environment variables only; see .env.example.
import { createServer } from "node:http";
import { resolve } from "node:path";
import { createApp } from "./app.js";
import { ConfigError, loadConfig } from "./contact/config.js";
import { ContactHandler } from "./contact/handler.js";
import { ContactLog } from "./contact/log.js";
import { analyticsFromEnv } from "./public-config.js";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.PORT) || 3000;
// All interfaces: Hostinger's proxy connects over the host's network
const host = "0.0.0.0";
const log = new ContactLog();

/** @type {import("./contact/config.js").ContactConfig | null} */
let config = null;
/** @type {ContactHandler | null} */
let contact = null;
try {
  config = loadConfig(process.env);
  contact = ContactHandler.create(config, { log });
  console.log(`Contact form ready (${config.transport === "smtp" ? `SMTP ${config.smtp.host}:${config.smtp.port}` : "file outbox"}, origins ${config.allowedOrigins.join(" ")})`);
} catch (err) {
  // The site still runs; the form answers "unavailable" until this is fixed.
  // ConfigError names the variables, never their values.
  const reason = err instanceof ConfigError ? err.message : `Contact form could not start: ${err instanceof Error ? err.name : "error"}`;
  console.error(reason);
  log.record("error", "-", err instanceof ConfigError ? "config_invalid" : "startup");
}

const app = createApp({
  distDir: resolve(root, process.argv[2] ?? "dist"),
  contact,
  // The public key may also be read without a working contact config, so the
  // widget still renders and the form reports the outage itself
  publicConfig: {
    turnstileSiteKey: config?.turnstileSiteKey ?? (process.env.VITE_TURNSTILE_SITE_KEY ?? "").trim(),
    ...analyticsFromEnv(process.env),
  },
  // In production, www.<host> redirects to the address in SITE_URL
  canonicalHost: process.env.NODE_ENV === "production" ? canonicalHost(process.env.SITE_URL) : "",
  clientIpHeader: config?.clientIpHeader,
  trustedProxies: config?.trustedProxies,
  onError: (err) => console.error(`Request failed: ${err instanceof Error ? err.name : "error"}`),
});

/** @param {string | undefined} siteUrl */
function canonicalHost(siteUrl) {
  try {
    const host = new URL(siteUrl ?? "").hostname;
    return host.startsWith("www.") ? "" : host;
  } catch {
    return "";
  }
}

const server = createServer(app);
server.keepAliveTimeout = 65_000;
server.listen(port, host, () => console.log(`Serving ${process.argv[2] ?? "dist"}/ on http://${host}:${port}`));

// Let in-flight requests finish when the host restarts the app (a new deploy)
for (const signal of /** @type {const} */ (["SIGTERM", "SIGINT"])) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}
