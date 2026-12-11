import { Buffer } from "node:buffer";
import { createHmac } from "node:crypto";
import { join } from "node:path";
import { newReference } from "./inquiry.js";
import { ContactLog } from "./log.js";
import { FileTransport, MailFailure, SmtpTransport } from "./mail/transports.js";
import { InquiryEmail } from "./mail/inquiry-email.js";
import { EmailKit } from "./mail/template/kit.js";
import { EmailTheme } from "./mail/template/theme.js";
import { SolicitationClassifier } from "./spam/classifier.js";
import { SpamRules } from "./spam/rules.js";
import { DAY, RateLimiter, SubmissionHistory, openDatabase } from "./store.js";
import { ContactSubmission } from "./submission.js";
import { SiteverifyClient } from "./turnstile.js";
import { validateSubmission } from "./validator.js";

/** Bodies above this are rejected with 413 */
export const MAX_BODY_BYTES = 32768;

/**
 * @typedef {object} ContactRequest
 * @property {string} method
 * @property {string} [contentType]
 * @property {string} [body] Up to MAX_BODY_BYTES + 1 bytes, so an oversized body is detectable
 * @property {number} [bodyBytes] The body's size in bytes, when known
 * @property {string} [origin]
 * @property {string} [referer]
 * @property {string} [clientIp]
 * @property {number} [now] Unix time in seconds
 *
 * @typedef {{ status: number; body: Record<string, unknown>; headers: Record<string, string> }} ContactResponse
 */

/** @returns {ContactResponse} */
const ok = () => ({ status: 200, body: { ok: true }, headers: {} });

/**
 * @param {number} status
 * @param {string} error
 * @param {Record<string, unknown>} [extra]
 * @param {Record<string, string>} [headers]
 * @returns {ContactResponse}
 */
const fail = (status, error, extra = {}, headers = {}) => ({ status, body: { ok: false, error, ...extra }, headers });

/** @param {number} wait */
const rateLimited = (wait) => fail(429, "rate_limited", { retryAfter: wait }, { "Retry-After": String(wait) });

/** scheme://host[:port] of the page that sent the request, or "" */
export function sourceOrigin(/** @type {string} */ origin = "", /** @type {string} */ referer = "") {
  if (origin !== "") return origin === "null" ? "" : origin.replace(/\/+$/, "");
  try {
    const url = new URL(referer);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
}

const isJson = (/** @type {string} */ type) => /^application\/json\s*(;|$)/i.test(type);

/**
 * POST /api/contact. Checks run in this order; the first failure answers:
 * method → attempt limit → content type → size → origin → JSON →
 * validation → Turnstile → duplicate → send limits (connection, sender) → send.
 *
 * Everything up to and including Turnstile is security validation and rejects
 * the request. The origin check is defence in depth against other sites
 * posting from a visitor's browser, not authentication: any script can send
 * any Origin header, which is what Turnstile is for.
 *
 * Spam scoring is different: it never rejects, it only decides which subject
 * tag and template variant the delivered email gets. The hidden honeypot field
 * and the fill time feed it as signals rather than deciding on their own, so a
 * person whose browser autofilled the hidden field, or who pasted a prepared
 * message, still reaches the inbox (labelled for review).
 *
 * The attempt limit counts every POST, so invalid or abusive requests are
 * capped too; the send limits protect the mailbox, per connection and per
 * sender address. Response shapes are documented in docs/contact-security.md.
 */
export class ContactHandler {
  /**
   * @param {{
   *   config: import("./config.js").ContactConfig;
   *   attempts: RateLimiter; sends: RateLimiter; senders: RateLimiter;
   *   transport: { send(message: import("./inquiry.js").ContactMessage): Promise<void> };
   *   log: ContactLog;
   *   turnstile: { verify(token: string, clientIp?: string): Promise<import("./turnstile.js").TurnstileResult> };
   *   classifier: SolicitationClassifier;
   *   history: SubmissionHistory;
   *   email: InquiryEmail;
   * }} parts
   */
  constructor(parts) {
    this.config = parts.config;
    this.attempts = parts.attempts;
    this.sends = parts.sends;
    this.senders = parts.senders;
    this.transport = parts.transport;
    this.log = parts.log;
    this.turnstile = parts.turnstile;
    this.classifier = parts.classifier;
    this.history = parts.history;
    this.email = parts.email;
  }

  /**
   * Wires the real collaborators. The SQLite file, and the outbox in
   * development, live in config.dataDir.
   *
   * @param {import("./config.js").ContactConfig} config
   * @param {{ log?: ContactLog; database?: string }} [options]
   */
  static create(config, { log = new ContactLog(), database = join(config.dataDir, "contact.sqlite") } = {}) {
    const db = openDatabase(database);
    const transport = config.transport === "file" ? new FileTransport(join(config.dataDir, "outbox")) : new SmtpTransport(config.smtp, config.from, config.to);
    return new ContactHandler({
      config,
      attempts: RateLimiter.attempts(db, config.attemptsPerClient, config.attemptsWindow, config.attemptsSitePerHour),
      sends: RateLimiter.sends(db, config.sendsPerClient, config.sendsWindow, config.sitePerDay),
      senders: RateLimiter.senders(db, config.sendsPerEmail, config.sendsEmailWindow),
      transport,
      log,
      turnstile: new SiteverifyClient({
        secret: config.turnstileSecret,
        hostnames: config.turnstileHostnames,
        action: config.turnstileAction,
        timeout: config.turnstileTimeout,
      }),
      classifier: new SolicitationClassifier(SpamRules.fromConfig(config.spam)),
      history: new SubmissionHistory(db, config.ipSalt, config.historyDays * DAY),
      email: new InquiryEmail(new EmailKit(EmailTheme.solidCodeSolutions(config.siteUrl)), config.timezone, config.subjectPrefix, config.subjectTag),
    });
  }

  /** @param {string} value */
  hmac(value) {
    return createHmac("sha256", this.config.ipSalt).update(value).digest("hex");
  }

  /**
   * @param {ContactRequest} request
   * @returns {Promise<ContactResponse>}
   */
  async handle(request) {
    const now = request.now ?? Math.floor(Date.now() / 1000);
    const ip = request.clientIp ?? "";
    const client = ip === "" ? "-" : this.hmac(ip);
    const log = (/** @type {string} */ outcome, detail = "") => this.log.record(outcome, client, detail, now);

    if (request.method !== "POST") return fail(405, "method_not_allowed", {}, { Allow: "POST" });

    const attemptWait = this.attempts.consume(client, now);
    if (attemptWait > 0) {
      log("attempts_limited");
      return rateLimited(attemptWait);
    }
    if (!isJson(request.contentType ?? "")) return fail(415, "unsupported_media_type");
    const body = request.body ?? "";
    if ((request.bodyBytes ?? Buffer.byteLength(body)) > MAX_BODY_BYTES) {
      log("too_large");
      return fail(413, "payload_too_large");
    }

    const origin = sourceOrigin(request.origin, request.referer);
    if (!this.config.allowedOrigins.includes(origin)) {
      log("forbidden_origin");
      return fail(403, "forbidden");
    }

    /** @type {unknown} */
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      data = null;
    }
    // A JSON object only, and no deeper than the form ever sends
    if (!data || typeof data !== "object" || Array.isArray(data) || depth(data) > 8) {
      log("bad_json");
      return fail(400, "bad_request");
    }
    const input = /** @type {Record<string, unknown>} */ (data);

    const submission = ContactSubmission.fromInput(input);
    const fields = validateSubmission(submission);
    if (Object.keys(fields).length > 0) {
      log("invalid", Object.keys(fields).join(","));
      return fail(422, "validation", { fields });
    }

    // Nothing below runs without a token Cloudflare vouches for. If Cloudflare
    // can't be asked, nobody is let through.
    const token = typeof input.turnstileToken === "string" ? input.turnstileToken : "";
    const check = await this.turnstile.verify(token, ip);
    if (check.status === "unavailable") {
      log("turnstile_unavailable", check.reason);
      return fail(503, "unavailable");
    }
    if (!check.isPassed()) {
      log("turnstile_failed", check.reason);
      return fail(403, "verification");
    }

    // Behaviour signals: scored, never decisive on their own (see the class comment)
    const trap = input.website ?? "";
    const elapsed = input.elapsedMs;
    const seen = this.history.signals(submission, now);
    const verdict = this.classifier.classify(submission, seen.otherSenders, seen.senderRecent, {
      honeypot: typeof trap === "string" ? trap.trim() !== "" : Boolean(trap),
      tooFast: typeof elapsed === "number" && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < this.config.minFillMs,
    });

    // The same message from the same sender was already delivered: say so
    // again without sending it twice (a double click, a retry, a resend)
    const claim = this.history.claim(submission, now, this.config.duplicateWindow);
    if (claim === null) {
      log("duplicate");
      return ok();
    }

    // Per connection, then per sender address (a keyed hash, never the address)
    const sender = this.hmac(submission.email.toLowerCase());
    for (const [outcome, limiter, key] of /** @type {const} */ ([
      ["rate_limited", this.sends, client],
      ["sender_limited", this.senders, sender],
    ])) {
      const wait = limiter.consume(key, now);
      if (wait > 0) {
        this.history.release(claim);
        log(outcome);
        return rateLimited(wait);
      }
    }

    /** @type {import("./inquiry.js").Inquiry} */
    const inquiry = { submission, verdict, turnstile: check, reference: newReference(now, this.config.subjectTag), receivedAt: now, sourceOrigin: origin };
    try {
      await this.transport.send(this.email.compose(inquiry));
    } catch (err) {
      // Not delivered, so the visitor's retry must not count as a duplicate
      this.history.release(claim);
      log("send_failed", err instanceof MailFailure ? err.message : "mail_error");
      return fail(503, "unavailable");
    }

    const detail = `ref:${inquiry.reference},score:${verdict.score}`;
    if (verdict.isSuspected()) log("sent_flagged", `${detail},rules:${verdict.indicatorIds().join(".")}`);
    else log("sent", detail);
    return ok();
  }
}

/** Nesting depth of a parsed JSON value */
function depth(/** @type {unknown} */ value, level = 1) {
  if (!value || typeof value !== "object") return level - 1;
  let max = level;
  for (const child of Object.values(value)) max = Math.max(max, depth(child, level + 1));
  return max;
}
