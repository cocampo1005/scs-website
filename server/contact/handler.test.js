import { Buffer } from "node:buffer";
import { beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";
import { ContactHandler, MAX_BODY_BYTES } from "./handler.js";
import { ContactLog } from "./log.js";
import { InquiryEmail } from "./mail/inquiry-email.js";
import { EmailKit } from "./mail/template/kit.js";
import { EmailTheme } from "./mail/template/theme.js";
import { MailFailure } from "./mail/transports.js";
import { SolicitationClassifier } from "./spam/classifier.js";
import { messages } from "./spam/fixtures.js";
import { SpamRules } from "./spam/rules.js";
import { DAY, HOUR, RateLimiter, SubmissionHistory, openDatabase } from "./store.js";
import { TurnstileResult } from "./turnstile.js";

const ORIGIN = "https://solidcodesolutionsllc.com";
const T0 = 1_800_000_000;

/** @typedef {import("./inquiry.js").ContactMessage} ContactMessage */

/** Collects what would be sent */
class FakeTransport {
  /** @type {ContactMessage[]} */
  sent = [];
  /** @type {string | null} */
  failWith = null;

  /** @param {ContactMessage} message */
  async send(message) {
    if (this.failWith !== null) throw new MailFailure(this.failWith);
    this.sent.push(message);
  }
}

/**
 * Stands in for Cloudflare. Like the real service, it accepts each token once:
 * "good-…" tokens pass the first time and are "timeout-or-duplicate" after.
 */
class FakeTurnstile {
  /** @type {[string, string][]} Every [token, ip] asked about */
  calls = [];
  /** @type {TurnstileResult | null} When set, every check returns this instead */
  always = null;
  /** @type {Set<string>} */
  spent = new Set();

  /** @param {string} token @param {string} [clientIp] */
  async verify(token, clientIp = "") {
    this.calls.push([token, clientIp]);
    if (this.always !== null) return this.always;
    if (token === "") return TurnstileResult.failed("missing_token");
    if (!token.startsWith("good-")) return TurnstileResult.failed("invalid-input-response");
    if (this.spent.has(token)) return TurnstileResult.failed("timeout-or-duplicate");
    this.spent.add(token);
    return TurnstileResult.passed("solidcodesolutionsllc.com", "contact");
  }
}

/** @type {FakeTransport} */
let mail;
/** @type {FakeTurnstile} */
let turnstile;
/** @type {string[]} */
let logLines;
/** @type {ContactHandler} */
let handler;
let tokens = 0;

beforeEach(() => {
  mail = new FakeTransport();
  turnstile = new FakeTurnstile();
  logLines = [];
  tokens = 0;
  const config = loadConfig(
    {
      ALLOWED_ORIGINS: `${ORIGIN}/,https://staging.solidcodesolutionsllc.com`,
      CONTACT_IP_SALT: "s".repeat(64),
      SUBJECT_PREFIX: "[test] ",
      TIMEZONE: "America/New_York",
      SPAM_BLOCKED_TERMS: "casino",
    },
    { production: false },
  );
  const db = openDatabase(":memory:");
  handler = new ContactHandler({
    config,
    attempts: RateLimiter.attempts(db, 20, 600, 300),
    // The production defaults
    sends: RateLimiter.sends(db, 5, 900, 30),
    senders: RateLimiter.senders(db, 3, HOUR),
    transport: mail,
    log: new ContactLog((line) => logLines.push(line)),
    turnstile,
    classifier: new SolicitationClassifier(SpamRules.fromConfig(config.spam)),
    history: new SubmissionHistory(db, config.ipSalt),
    email: new InquiryEmail(new EmailKit(EmailTheme.solidCodeSolutions(config.siteUrl)), config.timezone, config.subjectPrefix),
  });
});

/**
 * A complete, valid form post. Each call gets a fresh token, as the widget
 * issues one per submission.
 *
 * @param {Record<string, unknown>} [overrides]
 */
function body(overrides = {}) {
  return JSON.stringify(fields(overrides));
}

/** @param {Record<string, unknown>} [overrides] */
function fields(overrides = {}) {
  return {
    name: "Jane Doe",
    email: "jane@example.com",
    company: "Acme Clinic",
    service: "custom-software",
    message: "Hello,\nwe need a booking site for our clinic.",
    phone: { digits: "447700900123", dialCode: "44", display: "+44 7700 900123" },
    confirm: true,
    website: "",
    elapsedMs: 45_000,
    turnstileToken: `good-${++tokens}`,
    ...overrides,
  };
}

/**
 * A different visitor's message each time, so nothing counts as a duplicate or hits the per-sender limit
 *
 * @param {number} i
 * @param {Record<string, unknown>} [overrides]
 */
const distinct = (i, overrides = {}) => body({ message: `We need a booking site for clinic number ${i}.`, email: `visitor${i}@example.com`, ...overrides });

/**
 * @param {string} payload
 * @param {Partial<import("./handler.js").ContactRequest>} [request]
 */
const post = (payload, request = {}) =>
  handler.handle({
    method: "POST",
    contentType: "application/json",
    body: payload,
    origin: ORIGIN,
    clientIp: "203.0.113.7",
    now: T0,
    ...request,
  });

const log = () => logLines.join("\n");

/** @param {number} i */
const sent = (i) => /** @type {ContactMessage} */ (mail.sent[i]);

describe("ContactHandler", () => {
  it("sends a valid message", async () => {
    const res = await post(body());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(mail.sent).toHaveLength(1);

    const msg = sent(0);
    expect(msg.subject).toBe("[test] [SCS] New Project Inquiry | Custom Software | Jane Doe");
    expect(msg.replyToAddress).toBe("jane@example.com");
    expect(msg.replyToName).toBe("Jane Doe");
    expect(msg.textBody).toContain("Phone: +44 7700 900123\nWhatsApp: https://wa.me/447700900123");
    expect(msg.textBody).toContain("PROJECT DETAILS\nHello,\nwe need a booking site");
    expect(msg.textBody).toContain("Company: Acme Clinic");
    expect(msg.textBody).toContain("Service: Custom software application");
    expect(msg.textBody).toContain("Submitted: Fri, Jan 15, 2027 at 3:00 AM EST");
    expect(msg.textBody).toContain("contact form on https://solidcodesolutionsllc.com.");
    expect(msg.textBody).toContain('Turnstile: Verified by Cloudflare (solidcodesolutionsllc.com, action "contact")');
    expect(msg.htmlBody).toContain("<!DOCTYPE html>");
    expect(msg.htmlBody).toContain("New Project Inquiry");
  });

  it("asks Cloudflare about the token with the visitor's address", async () => {
    await post(body({ turnstileToken: "good-abc" }));
    expect(turnstile.calls).toEqual([["good-abc", "203.0.113.7"]]);
  });

  it("omits an empty phone", async () => {
    await post(body({ phone: { digits: "1", dialCode: "1", display: "+1" } }));
    expect(sent(0).textBody).not.toContain("Phone:");
    expect(sent(0).textBody + sent(0).htmlBody).not.toContain("wa.me");
    expect(sent(0).htmlBody).not.toContain("tel:");
  });

  it("rejects other methods", async () => {
    const res = await post("", { method: "GET" });
    expect(res.status).toBe(405);
    expect(res.headers.Allow).toBe("POST");
    expect(res.body).toEqual({ ok: false, error: "method_not_allowed" });
  });

  it("requires JSON", async () => {
    expect((await post(body(), { contentType: "text/plain" })).status).toBe(415);
    expect((await post(body(), { contentType: "application/x-www-form-urlencoded" })).status).toBe(415);
    expect((await post(body(), { contentType: "" })).status).toBe(415);
    expect((await post(body(), { contentType: "application/jsonx" })).status).toBe(415);
    expect((await post(body(), { contentType: "application/json; charset=utf-8" })).status).toBe(200);
  });

  it("rejects oversized bodies", async () => {
    const res = await post(" ".repeat(MAX_BODY_BYTES + 1));
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ ok: false, error: "payload_too_large" });
    expect(mail.sent).toEqual([]);
    // The size the server measured counts, whatever was buffered
    expect((await post(body(), { bodyBytes: MAX_BODY_BYTES + 1 })).status).toBe(413);
  });

  it("measures the body in bytes, not characters", async () => {
    // 11,000 three-byte characters are under the limit in characters, over it in bytes
    expect((await post(body({ message: "漢".repeat(11_000) }))).status).toBe(413);
  });

  it("accepts the longest allowed message in any script", async () => {
    // 5,000 three-byte characters plus a full-size token still fit the body limit
    const payload = body({ message: "漢".repeat(5000), turnstileToken: `good-${"a".repeat(2040)}` });
    expect(Buffer.byteLength(payload)).toBeLessThan(MAX_BODY_BYTES);
    expect((await post(payload)).status).toBe(200);
  });

  it("rejects unknown origins", async () => {
    expect((await post(body(), { origin: "https://evil.example" })).status).toBe(403);
    expect((await post(body(), { origin: "null" })).status).toBe(403);
    expect((await post(body(), { origin: "" })).status).toBe(403); // no Origin and no Referer
    expect((await post(body(), { origin: "http://solidcodesolutionsllc.com" })).status).toBe(403);
    expect((await post(body(), { origin: "https://solidcodesolutionsllc.com.evil.example" })).status).toBe(403);
    const res = await post(body(), { origin: "https://evil.example" });
    expect(res.body).toEqual({ ok: false, error: "forbidden" });
    expect(mail.sent).toEqual([]);
    expect(turnstile.calls).toEqual([]); // never reaches verification
  });

  it("falls back to the Referer", async () => {
    const res = await post(body(), { origin: "", referer: "https://staging.solidcodesolutionsllc.com/contact?x=1" });
    expect(res.status).toBe(200);
    expect((await post(body(), { origin: "", referer: "https://evil.example/contact" })).status).toBe(403);
  });

  it("rejects malformed JSON", async () => {
    expect((await post('{"name":')).status).toBe(400);
    expect((await post('"just a string"')).status).toBe(400);
    expect((await post("null")).status).toBe(400);
    expect((await post("")).body).toEqual({ ok: false, error: "bad_request" });
  });

  it("rejects JSON nested deeper than the form ever sends", async () => {
    /** @param {number} levels */
    const nest = (levels) => {
      /** @type {unknown} */
      let value = "x";
      for (let i = 0; i < levels; i++) value = { v: value };
      return value;
    };
    // The body object is the first level
    expect((await post(body({ extra: nest(7) }))).status).toBe(200);
    expect((await post(body({ extra: nest(8) }))).status).toBe(400);
  });

  it("delivers a filled honeypot flagged, not dropped", async () => {
    // A password manager can fill the hidden field for a real person, so
    // the message arrives, labelled for review, instead of vanishing
    const res = await post(body({ website: "https://autofilled.example" }));

    expect(res.body).toEqual({ ok: true });
    expect(mail.sent).toHaveLength(1);
    expect(sent(0).subject).toContain("[SCS POSSIBLE SPAM]");
    expect(sent(0).textBody).toContain("Hidden anti-spam field was filled in");
    expect(log()).toMatch(/ sent_flagged client=\S+ ref:\S+,score:\d+,rules:[a-z_.]*honeypot/);
  });

  it("never lets genuine signs outweigh a filled honeypot", async () => {
    // However strongly the message reads as a real inquiry
    const res = await post(
      body({ website: "x", message: "We need a booking system for our clinic. Our staff track appointments in spreadsheets. Could you send a quote?" }),
    );
    expect(res.status).toBe(200);
    expect(sent(0).subject).toContain("POSSIBLE SPAM");
  });

  it("still requires a valid token with a filled honeypot", async () => {
    for (const token of ["forged", ""]) {
      expect((await post(body({ website: "https://spam.example", turnstileToken: token }))).status).toBe(403);
    }
    expect(mail.sent).toEqual([]);
  });

  it("does not count an empty honeypot as a signal", async () => {
    for (const empty of ["", "   ", null]) await post(distinct(1, { website: empty }));
    expect(mail.sent).toHaveLength(1); // the repeats are duplicates
    expect(sent(0).subject).not.toContain("POSSIBLE SPAM");
    expect(sent(0).textBody).not.toContain("Hidden anti-spam field");
  });

  it("adds a fast submission to the score but does not reject it", async () => {
    // Pasted text and autofill can be quicker than a bot threshold
    const res = await post(body({ elapsedMs: 900 }));

    expect(res.status).toBe(200);
    expect(mail.sent).toHaveLength(1);
    expect(sent(0).subject).not.toContain("POSSIBLE SPAM"); // speed alone never flags
    expect(sent(0).textBody).toContain("Indicators: Sent within seconds of the form opening");
  });

  it("lets speed tip a borderline message into review", async () => {
    // A mild pitch scores under the threshold on its own; sent in under a second, it reaches it
    const pitch = "Hello, we offer web design services and would love to work with you.";
    await post(distinct(1, { message: pitch }));
    await post(distinct(2, { message: `${pitch} Today.`, elapsedMs: 400 }));

    expect(sent(0).subject).not.toContain("POSSIBLE SPAM");
    expect(sent(1).subject).toContain("POSSIBLE SPAM");
  });

  it("does not treat missing or nonsense timing as a bot", async () => {
    const { elapsedMs: _, ...withoutTiming } = fields();
    expect((await post(JSON.stringify(withoutTiming))).status).toBe(200);
    for (const [i, elapsedMs] of /** @type {const} */ ([[1, "900"], [2, -5], [3, null]]).entries()) {
      await post(distinct(i, { elapsedMs }));
    }
    expect(mail.sent).toHaveLength(4);
    for (const msg of mail.sent) expect(msg.textBody).not.toContain("Sent within seconds");
  });

  it("returns field errors", async () => {
    const res = await post(body({ name: "Jane\r\nBcc: x@example.com", email: "bad" }));

    expect(res.status).toBe(422);
    expect(res.body.error).toBe("validation");
    expect(Object.keys(/** @type {object} */ (res.body.fields))).toEqual(["name", "email"]);
    expect(mail.sent).toEqual([]);
  });

  it("does not let a direct post skip the fields the form requires", async () => {
    // What a script posting straight to the endpoint might send: the old
    // three-field shape, with a perfectly good token
    const res = await post(
      JSON.stringify({ name: "Jane Doe", email: "jane@example.com", message: "We need a booking site for our clinic.", turnstileToken: "good-direct" }),
    );

    expect(res.status).toBe(422);
    expect(Object.keys(/** @type {object} */ (res.body.fields))).toEqual(["service", "confirm"]);

    for (const notTrue of ["true", 1, "on", null]) {
      expect((await post(body({ confirm: notTrue }))).body.fields).toHaveProperty("confirm");
    }
    expect((await post(body({ service: "seo-services" }))).body.fields).toHaveProperty("service");
    expect(mail.sent).toEqual([]);
  });

  // --- Turnstile -----------------------------------------------------------

  it("refuses a valid form without a token", async () => {
    const { turnstileToken: _, ...withoutToken } = fields();

    for (const attempt of [withoutToken, { ...withoutToken, turnstileToken: "" }, { ...withoutToken, turnstileToken: ["good-1"] }, { ...withoutToken, turnstileToken: true }]) {
      const res = await post(JSON.stringify(attempt));
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ ok: false, error: "verification" });
    }
    expect(mail.sent).toEqual([]);
    expect(log()).toContain("turnstile_failed client=");
    expect(log()).toContain("missing_token");
  });

  it("refuses an invalid or forged token", async () => {
    const res = await post(body({ turnstileToken: "made-up-token" }));

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("verification");
    expect(mail.sent).toEqual([]);
    expect(log()).toContain("invalid-input-response");
  });

  it("refuses an expired token", async () => {
    turnstile.always = TurnstileResult.failed("timeout-or-duplicate");
    expect((await post(body())).status).toBe(403);
    expect(mail.sent).toEqual([]);
  });

  it("accepts a token only once", async () => {
    expect((await post(distinct(1, { turnstileToken: "good-once" }))).status).toBe(200);
    // Replaying the token with a new message: Cloudflare has already spent it
    const replay = await post(distinct(2, { turnstileToken: "good-once" }));

    expect(replay.status).toBe(403);
    expect(mail.sent).toHaveLength(1);
    expect(log()).toContain("timeout-or-duplicate");
  });

  it("refuses a token for another site or action", async () => {
    for (const reason of ["hostname_mismatch", "action_mismatch"]) {
      turnstile.always = TurnstileResult.failed(reason);
      expect((await post(body())).status).toBe(403);
    }
    expect(mail.sent).toEqual([]);
  });

  it("sends nothing when Cloudflare is unreachable", async () => {
    turnstile.always = TurnstileResult.unavailable("network");
    const res = await post(body());

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, error: "unavailable" });
    expect(mail.sent).toEqual([]);
    expect(log()).toContain("turnstile_unavailable client=");
  });

  it("counts failed verifications as attempts", async () => {
    for (let i = 0; i < 20; i++) expect((await post(body({ turnstileToken: "forged" }))).status).toBe(403);
    expect((await post(body())).status).toBe(429);
    expect(mail.sent).toEqual([]);
  });

  // --- Solicitations -------------------------------------------------------

  it("delivers a solicitation with the spam subject", async () => {
    const res = await post(body({ name: "David Miller", message: messages.solicitation["seo audit"] }));

    expect(res.body).toEqual({ ok: true }); // the sender is told nothing different
    expect(mail.sent).toHaveLength(1); // never discarded for its content
    const msg = sent(0);
    expect(msg.subject).toBe("[test] [SCS POSSIBLE SPAM] Contact Form Submission | David Miller");
    expect(msg.htmlBody).toContain("Suspected Solicitation");
    expect(msg.textBody).toContain("Classification: Suspected solicitation");
    expect(log()).toMatch(/ sent_flagged client=[0-9a-f]{12} ref:SCS-20270115-[0-9A-Z]{6},score:\d+,rules:[a-z_.]+$/m);
  });

  it("delivers formerly rejected content as flagged", async () => {
    // A blocked term and a pile of links used to get a 422; both now arrive, labelled
    await post(body({ message: "Best online CASINO offers for you" }));
    await post(body({ message: "Look: https://a.example https://b.example https://c.example https://d.example https://e.example we offer SEO services" }));

    expect(mail.sent).toHaveLength(2);
    for (const msg of mail.sent) expect(msg.subject).toContain("[SCS POSSIBLE SPAM]");
  });

  it("flags the same pitch from several senders", async () => {
    /** @param {Record<string, unknown>} overrides */
    const postAndGetSubject = async (overrides) => {
      await post(body(overrides));
      return /** @type {ContactMessage} */ (mail.sent.at(-1)).subject;
    };
    // Mild enough to pass once; the repetition is what gives it away
    const message = "Good day. We offer vendor partnerships. Kindly advise who handles them at your company.";
    expect(await postAndGetSubject({ message, email: "a@one.example" })).not.toContain("POSSIBLE SPAM");
    // Reworded only in punctuation and case, from two more addresses
    await post(body({ message: message.toUpperCase(), email: "b@two.example" }), { clientIp: "198.51.100.2" });
    const third = await postAndGetSubject({ message: message.replaceAll(".", "!!"), email: "c@three.example", service: "website" });

    expect(mail.sent).toHaveLength(3);
    expect(sent(2).textBody).toContain("Same message already received from another sender");
    expect(third).not.toContain("New Project Inquiry");
  });

  // --- Duplicates ----------------------------------------------------------

  it("answers a repeated submission OK but sends it once", async () => {
    expect((await post(body())).status).toBe(200);
    // A double click, a retry after a slow response, a resend an hour later
    expect((await post(body(), { now: T0 + 1 })).body).toEqual({ ok: true });
    expect((await post(body({ message: "HELLO,   we need a booking site for our clinic!" }), { now: T0 + 3600 })).body).toEqual({ ok: true });

    expect(mail.sent).toHaveLength(1);
    expect(log().split(" duplicate client=")).toHaveLength(3);
  });

  it("does not use up the send limit with duplicates", async () => {
    for (let i = 0; i < 10; i++) await post(body());
    expect((await post(distinct(1))).status).toBe(200);
    expect(mail.sent).toHaveLength(2);
  });

  it("accepts the same message again after the window", async () => {
    await post(body());
    await post(body(), { now: T0 + DAY + 1 });
    expect(mail.sent).toHaveLength(2);
  });

  it("lets a failed send be retried without calling it a duplicate", async () => {
    mail.failWith = "smtp_connect";
    expect((await post(body())).status).toBe(503);

    mail.failWith = null;
    expect((await post(body(), { now: T0 + 30 })).status).toBe(200);
    expect(mail.sent).toHaveLength(1);
  });

  it("treats an unexpected transport error like a failed send", async () => {
    mail.send = async () => {
      throw new Error("Invalid login: jane@example.com hunter2");
    };
    const res = await post(body());
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, error: "unavailable" });
    expect(log()).toMatch(/ send_failed client=\S+ mail_error$/m);
    expect(log()).not.toContain("hunter2");
  });

  // --- Rate limits ---------------------------------------------------------

  it("rate-limits the sixth message in fifteen minutes", async () => {
    for (let i = 0; i < 5; i++) expect((await post(distinct(i), { now: T0 + i })).status).toBe(200);
    const res = await post(distinct(5), { now: T0 + 600 });

    // Five per 15 minutes: a slot frees up when the first send is 900 s old
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ ok: false, error: "rate_limited", retryAfter: 300 });
    expect(res.headers["Retry-After"]).toBe("300");
    expect(mail.sent).toHaveLength(5);
    expect(log()).toContain("rate_limited client=");

    const other = await post(distinct(6), { now: T0 + 600, clientIp: "198.51.100.2" });
    expect(other.status).toBe(200);

    // The limited message was not delivered, so it is not a duplicate later
    expect((await post(distinct(5), { now: T0 + 3700 })).status).toBe(200);
  });

  it("does not use up the send limit with invalid submissions", async () => {
    for (let i = 0; i < 10; i++) await post(body({ email: "bad" }));
    expect((await post(body())).status).toBe(200);
  });

  it("cuts off repeated invalid requests at the attempt limit", async () => {
    for (let i = 0; i < 20; i++) expect((await post(body({ email: "bad" }), { now: T0 + i })).status).toBe(422);
    const res = await post(body(), { now: T0 + 30 });

    expect(res.status).toBe(429); // even a valid message waits once attempts are used up
    expect(res.body.retryAfter).toBe(570);
    expect(res.headers["Retry-After"]).toBe("570");
    expect(mail.sent).toEqual([]);
    expect(log()).toContain("attempts_limited");

    expect((await post(body(), { now: T0 + 600 })).status).toBe(200);
  });

  it("counts every kind of rejected post as an attempt", async () => {
    /** @type {[string, Partial<import("./handler.js").ContactRequest>][]} */
    const abuse = [
      [body(), { origin: "https://evil.example" }],
      ['{"name":', {}],
      [body(), { contentType: "text/plain" }],
      [" ".repeat(MAX_BODY_BYTES + 1), {}],
      [body({ turnstileToken: "forged" }), {}],
    ];
    for (let i = 0; i < 20; i++) {
      const [payload, request] = /** @type {[string, Partial<import("./handler.js").ContactRequest>]} */ (abuse[i % abuse.length]);
      await post(payload, request);
    }
    expect((await post(body())).status).toBe(429);
  });

  it("does not store non-POST requests", async () => {
    for (let i = 0; i < 30; i++) await post("", { method: "GET" });
    expect((await post(body())).status).toBe(200);
  });

  it("uses up the send limit with SMTP failures", async () => {
    mail.failWith = "smtp_connect";
    for (let i = 0; i < 5; i++) expect((await post(distinct(i), { now: T0 + i })).status).toBe(503);
    mail.failWith = null;
    expect((await post(body(), { now: T0 + 10 })).status).toBe(429);
    expect(mail.sent).toEqual([]);
  });

  it("allows three messages per sender address per hour", async () => {
    // From three different connections, so only the per-sender limit applies
    for (const [i, ip] of ["198.51.100.1", "198.51.100.2", "198.51.100.3"].entries()) {
      expect((await post(distinct(i, { email: "pat@example.com" }), { clientIp: ip, now: T0 + i })).status).toBe(200);
    }
    // The address in other letter case is the same sender
    const res = await post(distinct(4, { email: "PAT@Example.com" }), { clientIp: "198.51.100.4", now: T0 + 60 });

    expect(res.status).toBe(429);
    expect(res.body.retryAfter).toBe(3540);
    expect(mail.sent).toHaveLength(3);
    expect(log()).toContain("sender_limited client=");
    expect(log().toLowerCase()).not.toContain("pat@example.com");

    // Someone else on that same connection is unaffected, and pat can write again after the hour
    expect((await post(distinct(5), { clientIp: "198.51.100.4", now: T0 + 61 })).status).toBe(200);
    expect((await post(distinct(4, { email: "pat@example.com" }), { clientIp: "198.51.100.4", now: T0 + 3601 })).status).toBe(200);
  });

  it("lets a sender-limited message be sent later without calling it a duplicate", async () => {
    for (let i = 0; i < 3; i++) await post(distinct(i, { email: "pat@example.com" }), { clientIp: `198.51.100.${i}` });
    // Each attempt carries a fresh token, as the form gets one per send
    expect((await post(distinct(9, { email: "pat@example.com" }), { clientIp: "198.51.100.9" })).status).toBe(429);
    expect((await post(distinct(9, { email: "pat@example.com" }), { clientIp: "198.51.100.9", now: T0 + 3601 })).status).toBe(200);
    expect(mail.sent).toHaveLength(4);
  });

  // --- Failures and logging ------------------------------------------------

  it("reports send failures as unavailable", async () => {
    mail.failWith = "smtp_auth";
    const res = await post(body());

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, error: "unavailable" });
    expect(log()).toContain("send_failed client=");
    expect(log()).toContain("smtp_auth");
  });

  it("logs outcomes without personal data", async () => {
    await post(body());
    await post(body({ email: "bad" }));
    await post(body(), { origin: "https://evil.example" });
    await post(body({ turnstileToken: "forged" }));

    const text = log();
    expect(text).toMatch(/^2027-01-15T\S+Z contact sent client=[0-9a-f]{12} ref:SCS-20270115-[0-9A-Z]{6},score:0$/m);
    expect(text).toContain("invalid client=");
    expect(text).toContain("forbidden_origin client=");
    expect(text).toContain("turnstile_failed client=");
    for (const secret of ["Jane", "jane@example.com", "booking", "203.0.113.7", "7700", "Acme", "good-", "forged"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("never puts exception details in error responses", async () => {
    mail.failWith = "smtp_connect";
    expect(JSON.stringify((await post(body())).body)).toBe('{"ok":false,"error":"unavailable"}');
  });
});
