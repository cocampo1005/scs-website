// Checks a Cloudflare Turnstile token with the Siteverify API
// (developers.cloudflare.com/turnstile/get-started/server-side-validation).
// A token passes only when Cloudflare accepts it AND it was issued for one of
// our hostnames with our action. Tokens are single use and expire after five
// minutes; Cloudflare reports both as "timeout-or-duplicate".

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const MAX_TOKEN_LENGTH = 2048;

/** Cloudflare's published dummy secrets: always pass, always fail, already spent */
export const TEST_SECRET_PASS = "1x0000000000000000000000000000000AA";
export const TEST_SECRETS = [TEST_SECRET_PASS, "2x0000000000000000000000000000000AA", "3x0000000000000000000000000000000AA"];

/** Codes that mean the fault is ours or Cloudflare's, not the visitor's */
const SERVICE_ERRORS = ["missing-input-secret", "invalid-input-secret", "internal-error"];

/** @param {string} secret */
export const isTestSecret = (secret) => TEST_SECRETS.includes(secret);

/**
 * Outcome of one token check. `reason` is a short code that is safe to log:
 * Cloudflare's own error codes, or one of ours (missing_token, token_too_long,
 * hostname_mismatch, action_mismatch, network, bad_response).
 */
export class TurnstileResult {
  static PASSED = "passed";
  /** The token is missing, invalid, expired, already used, or for another site */
  static FAILED = "failed";
  /** Cloudflare could not be asked, or rejected our secret: nobody is verified */
  static UNAVAILABLE = "unavailable";

  /**
   * @param {"passed" | "failed" | "unavailable"} status
   * @param {{ reason?: string; hostname?: string; action?: string; testKey?: boolean }} [details]
   */
  constructor(status, { reason = "", hostname = "", action = "", testKey = false } = {}) {
    this.status = status;
    this.reason = reason;
    this.hostname = hostname;
    this.action = action;
    this.testKey = testKey;
    Object.freeze(this);
  }

  /** @param {string} hostname @param {string} action @param {boolean} [testKey] */
  static passed(hostname, action, testKey = false) {
    return new TurnstileResult("passed", { hostname, action, testKey });
  }

  /** @param {string} reason */
  static failed(reason) {
    return new TurnstileResult("failed", { reason });
  }

  /** @param {string} reason */
  static unavailable(reason) {
    return new TurnstileResult("unavailable", { reason });
  }

  isPassed() {
    return this.status === TurnstileResult.PASSED;
  }
}

/**
 * Sends a form POST and returns the response body, or null when the request
 * failed. Certificate checks are always on (fetch never skips them).
 *
 * @param {string} url
 * @param {Record<string, string>} fields
 * @param {number} timeoutSeconds
 * @returns {Promise<string | null>}
 */
async function postForm(url, fields, timeoutSeconds) {
  try {
    const res = await fetch(url, {
      method: "POST",
      body: new URLSearchParams(fields),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutSeconds * 1000),
    });
    // Siteverify explains errors in JSON, so the body of a non-2xx reply is still read
    const body = await res.text();
    return body !== "" ? body : null;
  } catch {
    return null;
  }
}

export class SiteverifyClient {
  /**
   * @param {{ secret: string; hostnames: string[]; action: string; timeout?: number;
   *   post?: (url: string, fields: Record<string, string>, timeout: number) => Promise<string | null> }} options
   *   `post` is injected in tests.
   */
  constructor({ secret, hostnames, action, timeout = 8, post = postForm }) {
    this.secret = secret;
    this.hostnames = hostnames;
    this.action = action;
    this.timeout = timeout;
    this.post = post;
  }

  /**
   * @param {string} token
   * @param {string} [clientIp]
   * @returns {Promise<TurnstileResult>}
   */
  async verify(token, clientIp = "") {
    if (token === "") return TurnstileResult.failed("missing_token");
    if (token.length > MAX_TOKEN_LENGTH) return TurnstileResult.failed("token_too_long");

    /** @type {Record<string, string>} */
    const fields = { secret: this.secret, response: token };
    if (clientIp !== "") fields.remoteip = clientIp;

    const body = await this.post(SITEVERIFY_URL, fields, this.timeout);
    if (body === null) return TurnstileResult.unavailable("network");

    /** @type {any} */
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      data = null;
    }
    if (!data || typeof data !== "object" || typeof data.success !== "boolean") return TurnstileResult.unavailable("bad_response");

    if (!data.success) {
      const codes = Array.isArray(data["error-codes"]) ? data["error-codes"].filter((c) => typeof c === "string") : [];
      const reason = codes.length === 0 ? "rejected" : codes.join(".");
      return codes.some((c) => SERVICE_ERRORS.includes(c)) ? TurnstileResult.unavailable(reason) : TurnstileResult.failed(reason);
    }

    const hostname = typeof data.hostname === "string" ? data.hostname : "";
    const action = typeof data.action === "string" ? data.action : "";
    // Dummy secrets answer with example.com and no action, so those two checks
    // only apply to real keys. The config refuses dummy secrets with SMTP.
    if (isTestSecret(this.secret)) return TurnstileResult.passed(hostname, action, true);
    if (!this.hostnames.includes(hostname.toLowerCase())) return TurnstileResult.failed("hostname_mismatch");
    if (action !== this.action) return TurnstileResult.failed("action_mismatch");
    return TurnstileResult.passed(hostname, action);
  }
}
