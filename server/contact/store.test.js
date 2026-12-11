import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { DAY, HOUR, RateLimiter, SubmissionHistory, openDatabase } from "./store.js";
import { ContactSubmission } from "./submission.js";

const T0 = 1_800_000_000;

/** @param {import("node:sqlite").DatabaseSync} db @param {string} sql */
const count = (db, sql) => Number(/** @type {{ n: number }} */ (db.prepare(sql).get()).n);

describe("RateLimiter", () => {
  /** @type {import("node:sqlite").DatabaseSync} */
  let db;
  beforeEach(() => {
    db = openDatabase(":memory:");
  });

  it("allows five per client per hour, then reports the wait", () => {
    const limiter = RateLimiter.sends(db, 5, HOUR, 30);
    for (let i = 0; i < 5; i++) expect(limiter.consume("a", T0 + i * 60)).toBe(0);

    // The first send (T0) ages out of the hour at T0 + 3600
    expect(limiter.consume("a", T0 + 300)).toBe(3600 - 300);
    expect(limiter.consume("b", T0 + 300)).toBe(0); // other clients are unaffected
    expect(limiter.consume("a", T0 + 3600)).toBe(0);
  });

  it("does not extend the window with rejected attempts", () => {
    const limiter = RateLimiter.sends(db, 1, HOUR, 30);
    expect(limiter.consume("a", T0)).toBe(0);
    expect(limiter.consume("a", T0 + 10)).toBeGreaterThan(0);
    expect(limiter.consume("a", T0 + 20)).toBeGreaterThan(0);
    expect(limiter.consume("a", T0 + 3600)).toBe(0);
  });

  it("caps the whole site per day", () => {
    const limiter = RateLimiter.sends(db, 5, HOUR, 3);
    expect(limiter.consume("a", T0)).toBe(0);
    expect(limiter.consume("b", T0 + 10)).toBe(0);
    expect(limiter.consume("c", T0 + 20)).toBe(0);

    expect(limiter.consume("d", T0 + 100)).toBe(86400 - 100);
    expect(limiter.consume("d", T0 + 86400)).toBe(0);
  });

  it("prunes rows older than a day", () => {
    const limiter = RateLimiter.sends(db, 5, HOUR, 30);
    limiter.consume("a", T0);
    limiter.consume("b", T0 + 1000);
    limiter.consume("c", T0 + 86400 + 500);

    expect(count(db, "SELECT COUNT(*) AS n FROM events WHERE bucket = 'sends'")).toBe(2);
  });

  it("persists across connections", () => {
    const dir = mkdtempSync(join(tmpdir(), "scs-rl-"));
    const path = join(dir, "contact.sqlite");
    const first = openDatabase(path);
    const second = openDatabase(path);
    try {
      RateLimiter.sends(first, 1, HOUR, 30).consume("a", T0);
      expect(RateLimiter.sends(second, 1, HOUR, 30).consume("a", T0 + 1)).toBeGreaterThan(0);
    } finally {
      first.close();
      second.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps attempts and sends in independent buckets", () => {
    const attempts = RateLimiter.attempts(db, 2, 600, 300);
    const sends = RateLimiter.sends(db, 5, HOUR, 30);

    expect(attempts.consume("a", T0)).toBe(0);
    expect(attempts.consume("a", T0 + 1)).toBe(0);
    expect(attempts.consume("a", T0 + 1)).toBe(599);
    expect(sends.consume("a", T0 + 1)).toBe(0); // attempts do not use up sends
    expect(attempts.consume("a", T0 + 600)).toBe(0);
  });

  it("caps attempts site-wide per hour", () => {
    const attempts = RateLimiter.attempts(db, 20, 600, 3);
    ["a", "b", "c"].forEach((client, i) => expect(attempts.consume(client, T0 + i)).toBe(0));
    expect(attempts.consume("d", T0 + 10)).toBe(3600 - 10);
  });

  it("does not store over-limit requests", () => {
    const attempts = RateLimiter.attempts(db, 2, 600, 300);
    for (let i = 0; i < 50; i++) attempts.consume("flood", T0 + i);
    // Storage stays bounded by the limit under a flood
    expect(count(db, "SELECT COUNT(*) AS n FROM events WHERE bucket = 'attempts'")).toBe(2);
  });
});

describe("SubmissionHistory", () => {
  /** @type {import("node:sqlite").DatabaseSync} */
  let db;
  /** @type {SubmissionHistory} */
  let history;
  beforeEach(() => {
    db = openDatabase(":memory:");
    history = new SubmissionHistory(db, "k".repeat(64), 7 * DAY);
  });

  const submission = (email = "jane@example.com", message = "We need a booking system for our clinic.") =>
    new ContactSubmission({ name: "Jane Doe", email, message });

  it("claims a new message and refuses its repeat", () => {
    expect(history.claim(submission(), T0, 3600)).toBeTypeOf("number");
    expect(history.claim(submission(), T0 + 5, 3600)).toBeNull();
    // Same sender and wording
    expect(history.claim(submission("JANE@Example.com", "we NEED a booking-system for our clinic!!"), T0 + 10, 3600)).toBeNull();

    expect(history.claim(submission(undefined, "A different question entirely."), T0 + 10, 3600)).toBeTypeOf("number");
    expect(history.claim(submission("sam@example.com"), T0 + 10, 3600)).toBeTypeOf("number"); // another sender
    expect(history.claim(submission(), T0 + 3601, 3600)).toBeTypeOf("number"); // after the window
  });

  it("lets a released claim be made again", () => {
    const id = history.claim(submission(), T0, 3600);
    expect(id).toBeTypeOf("number");
    history.release(/** @type {number} */ (id));
    expect(history.claim(submission(), T0 + 1, 3600)).toBeTypeOf("number");
  });

  it("never calls anything a duplicate with a zero window", () => {
    expect(history.claim(submission(), T0, 0)).toBeTypeOf("number");
    expect(history.claim(submission(), T0, 0)).toBeTypeOf("number");
  });

  it("counts other senders of the same message and this sender's recent messages", () => {
    expect(history.signals(submission(), T0)).toEqual({ otherSenders: 0, senderRecent: 0 });

    history.claim(submission("a@one.example"), T0, 60);
    history.claim(submission("b@two.example"), T0 + 60, 60);
    history.claim(submission("b@two.example", "Something else from the same person."), T0 + 120, 60);

    expect(history.signals(submission("c@three.example"), T0 + 200)).toEqual({ otherSenders: 2, senderRecent: 0 });
    expect(history.signals(submission("b@two.example"), T0 + 200)).toEqual({ otherSenders: 1, senderRecent: 2 });
    // "Recent" is one day; the fingerprint memory is seven
    expect(history.signals(submission("b@two.example"), T0 + 2 * DAY)).toEqual({ otherSenders: 1, senderRecent: 0 });
    expect(history.signals(submission("c@three.example"), T0 + 8 * DAY)).toEqual({ otherSenders: 0, senderRecent: 0 });
  });

  it("stores only keyed hashes and prunes old rows", () => {
    history.claim(submission(), T0, 60);

    const rows = /** @type {{ sender: string; content: string }[]} */ (db.prepare("SELECT sender, content FROM submissions").all());
    expect(rows).toHaveLength(1);
    for (const value of [rows[0]?.sender, rows[0]?.content]) expect(value).toMatch(/^[0-9a-f]{32}$/);
    // A different secret gives different hashes: they can't be matched across sites
    const other = new SubmissionHistory(openDatabase(":memory:"), "z".repeat(64));
    expect(other.claim(submission(), T0, 60)).toBeTypeOf("number");
    expect(other.keys(submission())).not.toEqual(history.keys(submission()));

    history.claim(submission("sam@example.com"), T0 + 7 * DAY + 1, 60);
    expect(count(db, "SELECT COUNT(*) AS n FROM submissions")).toBe(1);
  });

  it("shares a database with the rate limiter", () => {
    const limiter = RateLimiter.sends(db, 5, HOUR, 30);
    expect(limiter.consume("client", T0)).toBe(0);
    expect(history.claim(submission(), T0, 60)).toBeTypeOf("number");
    expect(limiter.consume("client", T0 + 1)).toBe(0);
  });
});
