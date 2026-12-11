import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { normalizeText } from "./spam/normalizer.js";

export const HOUR = 3600;
export const DAY = 86400;

/**
 * Opens (creating if needed) the SQLite file shared by the rate limiters and
 * the submission history. ":memory:" for tests.
 *
 * @param {string} path
 */
export function openDatabase(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path, { timeout: 5000 });
  db.exec("PRAGMA journal_mode = WAL");
  return db;
}

/**
 * Runs `work` in a write transaction. IMMEDIATE takes the write lock up front,
 * so check-and-insert is atomic even if two app processes share the file.
 *
 * @template T
 * @param {DatabaseSync} db
 * @param {() => T} work
 * @returns {T}
 */
function inTransaction(db, work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/**
 * @typedef {{ scope: "client" | "site"; limit: number; window: number }} Rule
 */

/**
 * Sliding-window limits. Each limiter owns a bucket of events and a set of
 * rules, either per client (a keyed hash) or site-wide. The handler uses three
 * buckets on one database:
 *
 * - "attempts": every POST, whatever its outcome, so repeated bad requests are
 *   cut off early;
 * - "sends": only messages that reach the mail transport, per connection and
 *   site-wide, so the mailbox is protected even when attempts stay under
 *   their limit;
 * - "senders": messages per sender address, so people behind one shared IP
 *   don't use up each other's allowance.
 *
 * Over-limit requests are not recorded, so a client's rows stay bounded by its
 * limit and the window ends on schedule. Old rows are pruned on every call.
 */
export class RateLimiter {
  /**
   * @param {DatabaseSync} db
   * @param {string} bucket
   * @param {Rule[]} rules
   */
  constructor(db, bucket, rules) {
    this.db = db;
    this.bucket = bucket;
    this.rules = rules;
    this.maxWindow = Math.max(...rules.map((r) => r.window), DAY);
    db.exec("CREATE TABLE IF NOT EXISTS events (bucket TEXT NOT NULL, client TEXT NOT NULL, at INTEGER NOT NULL)");
    db.exec("CREATE INDEX IF NOT EXISTS events_bucket_client_at ON events (bucket, client, at)");
  }

  /** Messages handed to the mail transport, per connection and site-wide. */
  static sends(/** @type {DatabaseSync} */ db, /** @type {number} */ perClient, /** @type {number} */ clientWindow, /** @type {number} */ sitePerDay) {
    return new RateLimiter(db, "sends", [
      { scope: "client", limit: perClient, window: clientWindow },
      { scope: "site", limit: sitePerDay, window: DAY },
    ]);
  }

  /** Messages handed to the mail transport per sender address (a keyed hash of the email). */
  static senders(/** @type {DatabaseSync} */ db, /** @type {number} */ perSender, /** @type {number} */ window) {
    return new RateLimiter(db, "senders", [{ scope: "client", limit: perSender, window }]);
  }

  /** Every POST to the endpoint, counted before any other work. */
  static attempts(/** @type {DatabaseSync} */ db, /** @type {number} */ perClient, /** @type {number} */ clientWindow, /** @type {number} */ sitePerHour) {
    return new RateLimiter(db, "attempts", [
      { scope: "client", limit: perClient, window: clientWindow },
      { scope: "site", limit: sitePerHour, window: HOUR },
    ]);
  }

  /**
   * Records one event for `client` if every rule allows it.
   *
   * @param {string} client
   * @param {number} now Unix time in seconds
   * @returns {number} 0 when allowed, otherwise seconds until it would be
   */
  consume(client, now) {
    return inTransaction(this.db, () => {
      this.db.prepare("DELETE FROM events WHERE bucket = ? AND at <= ?").run(this.bucket, now - this.maxWindow);
      let wait = 0;
      for (const rule of this.rules) {
        const row = /** @type {{ n: number; oldest: number | null }} */ (
          rule.scope === "client"
            ? this.db.prepare("SELECT COUNT(*) AS n, MIN(at) AS oldest FROM events WHERE bucket = ? AND client = ? AND at > ?").get(this.bucket, client, now - rule.window)
            : this.db.prepare("SELECT COUNT(*) AS n, MIN(at) AS oldest FROM events WHERE bucket = ? AND at > ?").get(this.bucket, now - rule.window)
        );
        // A slot frees up when the oldest event in the window ages out
        if (row.n >= rule.limit) wait = Math.max(wait, Math.max(1, Number(row.oldest) + rule.window - now));
      }
      if (wait === 0) this.db.prepare("INSERT INTO events (bucket, client, at) VALUES (?, ?, ?)").run(this.bucket, client, now);
      return wait;
    });
  }
}

/**
 * Remembers recent submissions as keyed hashes (never the text or the
 * address), in the same SQLite file. It answers two questions:
 *
 * - is this the same message from the same sender again? Then it was already
 *   delivered, and sending it twice helps nobody (claim());
 * - has this message arrived from other senders, or has this sender written
 *   several times today? Both are spam-scoring signals (signals()).
 *
 * Rows are pruned after `memory` seconds.
 */
export class SubmissionHistory {
  /**
   * @param {DatabaseSync} db
   * @param {string} secret Keys the hashes (the IP salt)
   * @param {number} [memory] Seconds
   */
  constructor(db, secret, memory = 7 * DAY) {
    this.db = db;
    this.secret = secret;
    this.memory = memory;
    db.exec("CREATE TABLE IF NOT EXISTS submissions (id INTEGER PRIMARY KEY, sender TEXT NOT NULL, content TEXT NOT NULL, at INTEGER NOT NULL)");
    db.exec("CREATE INDEX IF NOT EXISTS submissions_content_at ON submissions (content, at)");
    db.exec("CREATE INDEX IF NOT EXISTS submissions_sender_at ON submissions (sender, at)");
  }

  /**
   * @param {import("./submission.js").ContactSubmission} s
   * @param {number} now
   * @returns {{ otherSenders: number; senderRecent: number }}
   */
  signals(s, now) {
    const [sender, content] = this.keys(s);
    const others = /** @type {{ n: number }} */ (
      this.db.prepare("SELECT COUNT(DISTINCT sender) AS n FROM submissions WHERE content = ? AND sender <> ? AND at > ?").get(content, sender, now - this.memory)
    );
    const recent = /** @type {{ n: number }} */ (this.db.prepare("SELECT COUNT(*) AS n FROM submissions WHERE sender = ? AND at > ?").get(sender, now - DAY));
    return { otherSenders: Number(others.n), senderRecent: Number(recent.n) };
  }

  /**
   * Records the submission unless the same sender sent the same message in the
   * last `window` seconds.
   *
   * @param {import("./submission.js").ContactSubmission} s
   * @param {number} now
   * @param {number} window
   * @returns {number | null} The new record's id (pass it to release() if the
   *   send fails), or null for a duplicate
   */
  claim(s, now, window) {
    const [sender, content] = this.keys(s);
    return inTransaction(this.db, () => {
      this.db.prepare("DELETE FROM submissions WHERE at <= ?").run(now - this.memory);
      const seen = this.db.prepare("SELECT 1 AS hit FROM submissions WHERE sender = ? AND content = ? AND at > ? LIMIT 1").get(sender, content, now - window);
      if (seen) return null;
      const { lastInsertRowid } = this.db.prepare("INSERT INTO submissions (sender, content, at) VALUES (?, ?, ?)").run(sender, content, now);
      return Number(lastInsertRowid);
    });
  }

  /** Forgets a claim whose message was never delivered, so the visitor can retry. */
  release(/** @type {number} */ id) {
    this.db.prepare("DELETE FROM submissions WHERE id = ?").run(id);
  }

  /**
   * Keyed hashes of the sender address and the message wording
   *
   * @param {import("./submission.js").ContactSubmission} s
   */
  keys(s) {
    return [this.hash(s.email.toLowerCase()), this.hash(normalizeText(s.message))];
  }

  /** @param {string} value */
  hash(value) {
    return createHmac("sha256", this.secret).update(value).digest("hex").slice(0, 32);
  }
}
