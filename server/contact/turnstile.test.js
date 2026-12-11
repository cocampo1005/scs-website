import { describe, expect, it } from "vitest";
import { MAX_TOKEN_LENGTH, SITEVERIFY_URL, SiteverifyClient, TEST_SECRET_PASS, TurnstileResult, isTestSecret } from "./turnstile.js";

// Siteverify's documented replies, fed through a fake HTTP call: no network

const SECRET = "0x4AAAAAAA-real-looking-secret";
const HOSTS = ["solidcodesolutionsllc.com", "www.solidcodesolutionsllc.com"];

/**
 * @param {Record<string, unknown> | string | null} reply
 * @param {string} [secret]
 */
function client(reply, secret = SECRET) {
  /** @type {[string, Record<string, string>, number][]} */
  const requests = [];
  const verifier = new SiteverifyClient({
    secret,
    hostnames: HOSTS,
    action: "contact",
    timeout: 6,
    post: async (url, fields, timeout) => {
      requests.push([url, fields, timeout]);
      return reply !== null && typeof reply === "object" ? JSON.stringify(reply) : reply;
    },
  });
  return { verifier, requests };
}

/** @param {Record<string, unknown>} [overrides] */
const success = (overrides = {}) => ({
  success: true,
  challenge_ts: "2026-12-10T21:20:25.229Z",
  hostname: "solidcodesolutionsllc.com",
  action: "contact",
  "error-codes": [],
  ...overrides,
});

describe("SiteverifyClient", () => {
  it("passes a token issued for our hostname and action", async () => {
    const { verifier, requests } = client(success());
    const result = await verifier.verify("token-abc", "203.0.113.7");

    expect(result.isPassed()).toBe(true);
    expect(result.hostname).toBe("solidcodesolutionsllc.com");
    expect(result.action).toBe("contact");
    expect(result.testKey).toBe(false);
    expect(requests).toEqual([[SITEVERIFY_URL, { secret: SECRET, response: "token-abc", remoteip: "203.0.113.7" }, 6]]);
  });

  it("leaves out remoteip when the address is unknown", async () => {
    const { verifier, requests } = client(success());
    await verifier.verify("token-abc");
    expect(requests[0]?.[1]).toEqual({ secret: SECRET, response: "token-abc" });
  });

  it("accepts either configured hostname whatever its case", async () => {
    const { verifier } = client(success({ hostname: "WWW.SolidCodeSolutionsLLC.com" }));
    expect((await verifier.verify("t")).isPassed()).toBe(true);
  });

  it("fails a missing token without asking Cloudflare", async () => {
    const { verifier, requests } = client(success());
    const result = await verifier.verify("");

    expect(result.status).toBe(TurnstileResult.FAILED);
    expect(result.reason).toBe("missing_token");
    expect(requests).toEqual([]);
  });

  it("fails an oversized token without asking Cloudflare", async () => {
    const { verifier, requests } = client(success());
    const result = await verifier.verify("a".repeat(MAX_TOKEN_LENGTH + 1));

    expect(result.reason).toBe("token_too_long");
    expect(requests).toEqual([]);
  });

  it.each([
    ["invalid or forged", ["invalid-input-response"], "invalid-input-response"],
    ["expired or already used", ["timeout-or-duplicate"], "timeout-or-duplicate"],
    ["empty at Cloudflare", ["missing-input-response"], "missing-input-response"],
    ["malformed request", ["bad-request"], "bad-request"],
    ["no code given", [], "rejected"],
  ])("fails tokens Cloudflare rejects: %s", async (_, codes, reason) => {
    const { verifier } = client({ success: false, "error-codes": codes });
    const result = await verifier.verify("token");

    expect(result.status).toBe(TurnstileResult.FAILED);
    expect(result.reason).toBe(reason);
  });

  it("fails a token from another site", async () => {
    const { verifier } = client(success({ hostname: "evil.example" }));
    const result = await verifier.verify("token");
    expect(result.status).toBe(TurnstileResult.FAILED);
    expect(result.reason).toBe("hostname_mismatch");
  });

  it("fails a token for another action", async () => {
    for (const action of ["login", ""]) {
      expect((await client(success({ action })).verifier.verify("token")).reason).toBe("action_mismatch");
    }
    const missing = success();
    delete (/** @type {Record<string, unknown>} */ (missing).action);
    expect((await client(missing).verifier.verify("token")).reason).toBe("action_mismatch");
  });

  it.each([
    ["no response", null, "network"],
    ["an HTML error page", "<html>502 Bad Gateway</html>", "bad_response"],
    ["JSON without a verdict", { hostname: "solidcodesolutionsllc.com" }, "bad_response"],
    ["a truthy string is not a verdict", { success: "true" }, "bad_response"],
    ["our secret is wrong", { success: false, "error-codes": ["invalid-input-secret"] }, "invalid-input-secret"],
    ["our secret is missing", { success: false, "error-codes": ["missing-input-secret"] }, "missing-input-secret"],
    ["Cloudflare error", { success: false, "error-codes": ["internal-error"] }, "internal-error"],
  ])("lets nobody pass when Cloudflare cannot answer: %s", async (_, reply, reason) => {
    const result = await client(/** @type {Record<string, unknown> | string | null} */ (reply)).verifier.verify("token");

    expect(result.status).toBe(TurnstileResult.UNAVAILABLE);
    expect(result.isPassed()).toBe(false);
    expect(result.reason).toBe(reason);
  });

  it("passes dummy secrets without hostname or action, and says so", async () => {
    // What Cloudflare really answers for 1x0000000000000000000000000000000AA
    const reply = { success: true, "error-codes": [], hostname: "example.com", metadata: { result_with_testing_key: true } };
    const result = await client(reply, TEST_SECRET_PASS).verifier.verify("XXXX.DUMMY.TOKEN.XXXX");

    expect(result.isPassed()).toBe(true);
    expect(result.testKey).toBe(true);
  });

  it("never trusts a testing-key reply with a real secret", async () => {
    const reply = { success: true, hostname: "example.com", metadata: { result_with_testing_key: true } };
    expect((await client(reply).verifier.verify("XXXX.DUMMY.TOKEN.XXXX")).reason).toBe("hostname_mismatch");
  });

  it("knows Cloudflare's dummy secrets", () => {
    expect(isTestSecret("1x0000000000000000000000000000000AA")).toBe(true);
    expect(isTestSecret("2x0000000000000000000000000000000AA")).toBe(true);
    expect(isTestSecret("3x0000000000000000000000000000000AA")).toBe(true);
    expect(isTestSecret(SECRET)).toBe(false);
  });
});
