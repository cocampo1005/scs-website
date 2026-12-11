import { resolve } from "node:path";
import { DEFAULT_TRUSTED_PROXIES, isValidRange } from "./client-ip.js";
import { DAY, HOUR } from "./store.js";
import { TEST_SECRET_PASS, isTestSecret } from "./turnstile.js";
import { isEmail } from "./validator.js";

/**
 * The contact endpoint's settings, read from environment variables only. In
 * production they are set in Hostinger's Web App dashboard; .env.example is
 * the contract and lists every name here. Secrets never come from files in the
 * repository. Each setting has exactly one name.
 */
export const ENV = {
  // Required in production (.env.example)
  required: [
    "NODE_ENV",
    "SITE_URL",
    "VITE_TURNSTILE_SITE_KEY",
    "TURNSTILE_SECRET_KEY",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "CONTACT_TO_EMAIL",
    "CONTACT_IP_SALT",
  ],
  // Optional, with defaults (documented in .env.example)
  optional: [
    "MAIL_FROM",
    "MAIL_FROM_NAME",
    "ALLOWED_ORIGINS",
    "TURNSTILE_HOSTNAMES",
    "DATA_DIR",
    "CLIENT_IP_HEADER",
    "TRUSTED_PROXIES",
    "TIMEZONE",
    "SUBJECT_TAG",
    "SUBJECT_PREFIX",
    "SPAM_BLOCKED_TERMS",
    "MAIL_TRANSPORT",
  ],
};

/** Server-only values: read here and nowhere else, never logged, never bundled */
export const SECRET_ENV = ["TURNSTILE_SECRET_KEY", "SMTP_PASSWORD", "CONTACT_IP_SALT"];

/** @typedef {string} EnvName */

/**
 * @typedef {object} ContactConfig
 * @property {"smtp" | "file"} transport
 * @property {string} siteUrl
 * @property {string[]} allowedOrigins
 * @property {string} turnstileSiteKey Public; handed to the page
 * @property {string} turnstileSecret
 * @property {string[]} turnstileHostnames
 * @property {string} turnstileAction
 * @property {number} turnstileTimeout Seconds
 * @property {import("./mail/transports.js").SmtpSettings} smtp
 * @property {import("./mail/transports.js").Mailbox} from
 * @property {import("./mail/transports.js").Mailbox} to
 * @property {string} ipSalt
 * @property {string} dataDir
 * @property {string} clientIpHeader Lower-case header name
 * @property {string[]} trustedProxies
 * @property {string} timezone
 * @property {string} subjectPrefix
 * @property {string} subjectTag
 * @property {Record<string, unknown>} spam Overrides for SpamRules
 * @property {number} sendsPerClient
 * @property {number} sendsWindow
 * @property {number} sendsPerEmail
 * @property {number} sendsEmailWindow
 * @property {number} sitePerDay
 * @property {number} attemptsPerClient
 * @property {number} attemptsWindow
 * @property {number} attemptsSitePerHour
 * @property {number} minFillMs
 * @property {number} duplicateWindow Seconds
 * @property {number} historyDays
 */

/** Limits and windows; the same defaults the PHP endpoint used */
export const DEFAULT_LIMITS = {
  sendsPerClient: 5,
  sendsWindow: 900,
  sendsPerEmail: 3,
  sendsEmailWindow: HOUR,
  sitePerDay: 30,
  attemptsPerClient: 20,
  attemptsWindow: 600,
  attemptsSitePerHour: 300,
  minFillMs: 3000,
  duplicateWindow: DAY,
  historyDays: 7,
};

/** Thrown when the configuration can't be used. Lists variable names, never values. */
export class ConfigError extends Error {
  name = "ConfigError";

  /** @param {string[]} problems */
  constructor(problems) {
    super(`Contact form configuration is incomplete or invalid: ${problems.join(", ")}`);
    this.problems = problems;
  }
}

/**
 * @param {NodeJS.ProcessEnv} env
 * @param {EnvName} name
 */
function read(env, name) {
  const value = env[name];
  return typeof value === "string" ? value.trim() : "";
}

/** "true"/"false" (also 1/0, yes/no); "" when unset or unrecognised */
function flag(/** @type {string} */ value) {
  if (/^(true|1|yes)$/i.test(value)) return "true";
  if (/^(false|0|no)$/i.test(value)) return "false";
  return value === "" ? "" : "invalid";
}

const list = (/** @type {string} */ value) =>
  value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** The www and bare twin of an origin, so either form of the site can post */
function withTwin(/** @type {string} */ origin) {
  try {
    const url = new URL(origin);
    const host = url.hostname.startsWith("www.") ? url.hostname.slice(4) : `www.${url.hostname}`;
    if (/^[\d.]+$|^\[|localhost/.test(url.hostname)) return [url.origin];
    return [url.origin, `${url.protocol}//${host}${url.port ? `:${url.port}` : ""}`];
  } catch {
    return [];
  }
}

function isTimezone(/** @type {string} */ tz) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads and validates the configuration.
 *
 * @param {NodeJS.ProcessEnv} env
 * @param {{ production?: boolean; overrides?: Partial<ContactConfig> }} [options]
 *   `production` (NODE_ENV=production) refuses the file transport and test keys;
 *   `overrides` set values directly (local development, tests).
 * @returns {ContactConfig}
 * @throws {ConfigError}
 */
export function loadConfig(env, { production = env.NODE_ENV === "production", overrides = {} } = {}) {
  /** @type {string[]} */
  const problems = [];
  const transportName = read(env, "MAIL_TRANSPORT") || (production ? "smtp" : "file");
  const transport = /** @type {"smtp" | "file"} */ (transportName);

  const siteUrl = read(env, "SITE_URL").replace(/\/+$/, "");
  const origins = read(env, "ALLOWED_ORIGINS");
  const allowedOrigins = origins ? list(origins).map((o) => o.replace(/\/+$/, "")) : siteUrl ? withTwin(siteUrl) : [];

  let turnstileSecret = read(env, "TURNSTILE_SECRET_KEY");
  // Local development never sends mail, so Cloudflare's dummy secret is safe there
  if (turnstileSecret === "" && transport === "file" && !production) turnstileSecret = TEST_SECRET_PASS;
  const hostnames = read(env, "TURNSTILE_HOSTNAMES");
  // A token is only valid for the pages allowed to post, unless told otherwise
  const turnstileHostnames = (hostnames ? list(hostnames) : allowedOrigins.map((o) => safeHost(o)))
    .map((h) => h.toLowerCase())
    .filter(Boolean);

  const port = Number(read(env, "SMTP_PORT") || 465);
  // SMTP_SECURE=true: TLS from the first byte (port 465); false: STARTTLS (587)
  const secure = flag(read(env, "SMTP_SECURE")) || (port === 465 ? "true" : "false");
  const encryption = /** @type {"smtps" | "starttls"} */ (secure === "true" ? "smtps" : secure === "false" ? "starttls" : "invalid");
  const username = read(env, "SMTP_USER");
  const fromAddress = read(env, "MAIL_FROM") || username;
  const blocked = read(env, "SPAM_BLOCKED_TERMS");

  /** @type {ContactConfig} */
  const config = {
    transport,
    siteUrl: siteUrl || allowedOrigins[0] || "",
    allowedOrigins,
    turnstileSiteKey: read(env, "VITE_TURNSTILE_SITE_KEY"),
    turnstileSecret,
    turnstileHostnames,
    turnstileAction: "contact",
    turnstileTimeout: 8,
    smtp: {
      host: read(env, "SMTP_HOST") || "smtp.hostinger.com",
      port,
      encryption,
      username,
      // Not trimmed beyond what read() does: a password is used exactly as stored
      password: env.SMTP_PASSWORD ?? "",
    },
    from: { address: fromAddress, name: read(env, "MAIL_FROM_NAME") || "Solid Code Solutions Website" },
    to: { address: read(env, "CONTACT_TO_EMAIL") || fromAddress },
    ipSalt: read(env, "CONTACT_IP_SALT"),
    dataDir: resolve(read(env, "DATA_DIR") || "var"),
    clientIpHeader: (read(env, "CLIENT_IP_HEADER") || "x-forwarded-for").toLowerCase(),
    trustedProxies: read(env, "TRUSTED_PROXIES") ? list(read(env, "TRUSTED_PROXIES")) : DEFAULT_TRUSTED_PROXIES,
    timezone: read(env, "TIMEZONE") || "America/New_York",
    subjectPrefix: env.SUBJECT_PREFIX ?? "",
    subjectTag: read(env, "SUBJECT_TAG") || "SCS",
    spam: blocked ? { blocked_terms: list(blocked) } : {},
    ...DEFAULT_LIMITS,
    ...overrides,
  };

  // Which variables are wrong, never what they hold
  if (!["smtp", "file"].includes(config.transport)) problems.push("MAIL_TRANSPORT");
  if (production && config.transport === "file") problems.push("MAIL_TRANSPORT (file is for local development)");
  if (!/^https?:\/\/[^/\s]+$/.test(config.siteUrl)) problems.push("SITE_URL");
  if (config.allowedOrigins.length === 0 || config.allowedOrigins.some((o) => !/^https?:\/\/[^/\s]+$/.test(o))) problems.push("ALLOWED_ORIGINS");
  if (config.ipSalt.length < 32) problems.push("CONTACT_IP_SALT (at least 32 characters)");
  // No secret, no form: a missing key must never mean "skip the check". The
  // dummy secrets accept anything, so they can't guard a real inbox.
  const testSecret = isTestSecret(config.turnstileSecret);
  if (config.turnstileSecret === "" || (testSecret && (config.transport === "smtp" || production))) problems.push("TURNSTILE_SECRET_KEY");
  if (config.turnstileHostnames.length === 0 && !testSecret) problems.push("TURNSTILE_HOSTNAMES");
  // Not variables, but overridable: the same checks the PHP config made
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(config.turnstileAction)) problems.push("turnstileAction");
  if (!Number.isInteger(config.turnstileTimeout) || config.turnstileTimeout < 1) problems.push("turnstileTimeout");
  if (production && !/^[0-9A-Za-z_-]{10,100}$/.test(config.turnstileSiteKey)) problems.push("VITE_TURNSTILE_SITE_KEY");
  if (production && /^[123]x0{10,}/.test(config.turnstileSiteKey)) problems.push("VITE_TURNSTILE_SITE_KEY (a Cloudflare test key)");
  if (!/^[a-z0-9-]{1,64}$/.test(config.clientIpHeader)) problems.push("CLIENT_IP_HEADER");
  if (config.trustedProxies.some((r) => !isValidRange(r))) problems.push("TRUSTED_PROXIES");
  if (!isTimezone(config.timezone)) problems.push("TIMEZONE");
  if (!/^[A-Za-z0-9 ._-]{1,24}$/.test(config.subjectTag)) problems.push("SUBJECT_TAG");
  for (const key of /** @type {(keyof typeof DEFAULT_LIMITS)[]} */ (Object.keys(DEFAULT_LIMITS))) {
    if (!Number.isInteger(config[key]) || config[key] < (key === "duplicateWindow" ? 0 : 1)) problems.push(`limits.${key}`);
  }
  if (config.transport === "smtp") {
    if (!config.smtp.host) problems.push("SMTP_HOST");
    if (!Number.isInteger(config.smtp.port) || config.smtp.port < 1 || config.smtp.port > 65535) problems.push("SMTP_PORT");
    if (!["smtps", "starttls"].includes(config.smtp.encryption)) problems.push("SMTP_SECURE (true or false)");
    if (!config.smtp.username) problems.push("SMTP_USER");
    if (!config.smtp.password) problems.push("SMTP_PASSWORD");
    else if (config.smtp.password !== config.smtp.password.trim()) problems.push("SMTP_PASSWORD (surrounding whitespace)");
    if (!isEmail(config.from.address)) problems.push("MAIL_FROM");
    if (!isEmail(config.to.address)) problems.push("CONTACT_TO_EMAIL");
  }

  if (problems.length > 0) throw new ConfigError(problems);
  return config;
}

/** @param {string} origin */
function safeHost(origin) {
  try {
    return new URL(origin).hostname;
  } catch {
    return "";
  }
}
