import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ConfigError, DEFAULT_LIMITS, ENV, SECRET_ENV, loadConfig } from "./config.js";
import { DEFAULT_TRUSTED_PROXIES } from "./client-ip.js";
import { SpamRules } from "./spam/rules.js";
import { TEST_SECRETS, TEST_SECRET_PASS } from "./turnstile.js";

const REAL_SECRET = "0x4AAAAAAA-real-looking-secret";
const SALT = "s".repeat(64);
const PASSWORD = "set-on-server-pw";

/** Local development: the file transport and nothing else required */
const DEV = { SITE_URL: "https://example.com", CONTACT_IP_SALT: SALT };

/** What the production dashboard holds, secrets included (.env.example's required names) */
const PRODUCTION = {
  NODE_ENV: "production",
  SITE_URL: "https://solidcodesolutionsllc.com",
  VITE_TURNSTILE_SITE_KEY: "0x4AAAAAAAreal-site-key",
  TURNSTILE_SECRET_KEY: REAL_SECRET,
  SMTP_HOST: "smtp.hostinger.com",
  SMTP_PORT: "465",
  SMTP_SECURE: "true",
  SMTP_USER: "christian@solidcodesolutionsllc.com",
  SMTP_PASSWORD: PASSWORD,
  CONTACT_TO_EMAIL: "christian@solidcodesolutionsllc.com",
  CONTACT_IP_SALT: SALT,
};

/**
 * The problems loadConfig reports, or [] when it accepts the values
 *
 * @param {Record<string, string>} env
 * @param {Parameters<typeof loadConfig>[1]} [options]
 */
function problems(env, options = { production: false }) {
  try {
    loadConfig(env, options);
    return [];
  } catch (err) {
    expect(err).toBeInstanceOf(ConfigError);
    return /** @type {ConfigError} */ (err).problems;
  }
}

/** @param {Record<string, string>} env */
const production = (env) => problems(env, { production: true });

/** @param {Record<string, string>} env */
function errorMessage(env, isProduction = true) {
  try {
    loadConfig(env, { production: isProduction });
  } catch (err) {
    return /** @type {Error} */ (err).message;
  }
  throw new Error("expected a ConfigError");
}

describe("loadConfig", () => {
  it("needs only the password, salt and Turnstile secret on top of the public settings", () => {
    const { SMTP_PASSWORD: _p, CONTACT_IP_SALT: _s, TURNSTILE_SECRET_KEY: _t, ...publicOnly } = PRODUCTION;
    // The public settings alone must not be usable
    expect(production(publicOnly)).toEqual(["CONTACT_IP_SALT (at least 32 characters)", "TURNSTILE_SECRET_KEY", "SMTP_PASSWORD"]);

    const config = loadConfig(PRODUCTION);
    expect(config.transport).toBe("smtp");
    expect(config.smtp).toMatchObject({ host: "smtp.hostinger.com", port: 465, encryption: "smtps", username: PRODUCTION.SMTP_USER, password: PASSWORD });
    expect(config.from.address).toBe(PRODUCTION.SMTP_USER); // MAIL_FROM defaults to the mailbox
    expect(config.to.address).toBe(PRODUCTION.CONTACT_TO_EMAIL);
    expect(config.turnstileSiteKey).toBe(PRODUCTION.VITE_TURNSTILE_SITE_KEY);
    expect(config.turnstileSecret).toBe(REAL_SECRET);
    expect(config.turnstileAction).toBe("contact");
    expect(config.ipSalt).toBe(SALT);
    expect(config.siteUrl).toBe("https://solidcodesolutionsllc.com");
    expect(SpamRules.fromConfig(config.spam).threshold).toBe(6);
    expect(config).toMatchObject(DEFAULT_LIMITS);
  });

  it("reads exactly the names in .env.example", () => {
    const example = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
    const names = new Set([...example.matchAll(/^#? ?([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]));
    for (const name of [...ENV.required, ...ENV.optional]) expect(names, name).toContain(name);
    // Every required name is set (uncommented) there, and every secret is required
    for (const name of ENV.required) expect(example).toMatch(new RegExp(`^${name}=`, "m"));
    for (const name of SECRET_ENV) expect(ENV.required).toContain(name);
  });

  it("ignores names that are not in the contract", () => {
    const { CONTACT_IP_SALT: _s, CONTACT_TO_EMAIL: _t, VITE_TURNSTILE_SITE_KEY: _k, ...env } = PRODUCTION;
    const renamed = { ...env, IP_SALT: SALT, MAIL_TO: PRODUCTION.CONTACT_TO_EMAIL, TURNSTILE_SITE_KEY: PRODUCTION.VITE_TURNSTILE_SITE_KEY, SMTP_ENCRYPTION: "nonsense" };
    expect(production(renamed)).toEqual(["CONTACT_IP_SALT (at least 32 characters)", "VITE_TURNSTILE_SITE_KEY"]);
    // CONTACT_TO_EMAIL falls back to the sender, so it's not reported
    expect(loadConfig({ ...renamed, CONTACT_IP_SALT: SALT, VITE_TURNSTILE_SITE_KEY: "0x4AAAAAAAreal-site-key" }).to.address).toBe(PRODUCTION.SMTP_USER);
  });

  it("defaults to SMTP in production and the file transport elsewhere", () => {
    expect(loadConfig(PRODUCTION).transport).toBe("smtp");
    expect(loadConfig(DEV).transport).toBe("file");
    expect(loadConfig({ ...DEV, NODE_ENV: "development" }).transport).toBe("file");
    expect(problems({ ...DEV, NODE_ENV: "production" }, {})).toContain("TURNSTILE_SECRET_KEY");
  });

  it("maps SMTP_SECURE to implicit TLS or STARTTLS, defaulting by port", () => {
    const { SMTP_SECURE: _, ...unset } = PRODUCTION;
    expect(loadConfig(unset).smtp.encryption).toBe("smtps");
    expect(loadConfig({ ...unset, SMTP_PORT: "587" }).smtp.encryption).toBe("starttls");
    expect(loadConfig({ ...PRODUCTION, SMTP_PORT: "587", SMTP_SECURE: "false" }).smtp.encryption).toBe("starttls");
    expect(loadConfig({ ...PRODUCTION, SMTP_PORT: "587", SMTP_SECURE: "TRUE" }).smtp.encryption).toBe("smtps");
    expect(production({ ...PRODUCTION, SMTP_SECURE: "tls" })).toEqual(["SMTP_SECURE (true or false)"]);
    expect(production({ ...PRODUCTION, SMTP_PORT: "70000" })).toEqual(["SMTP_PORT"]);
  });

  it("names variables but never their values", () => {
    const env = {
      ...PRODUCTION,
      CONTACT_IP_SALT: "short-secret-value",
      SMTP_SECURE: "tls",
      SMTP_PASSWORD: "hunter2",
      CONTACT_TO_EMAIL: "not-an-email",
    };
    expect(production(env)).toEqual(["CONTACT_IP_SALT (at least 32 characters)", "SMTP_SECURE (true or false)", "CONTACT_TO_EMAIL"]);

    const message = errorMessage(env);
    for (const name of ["CONTACT_IP_SALT", "SMTP_SECURE", "CONTACT_TO_EMAIL"]) expect(message).toContain(name);
    for (const value of ["hunter2", "short-secret", "not-an-email", REAL_SECRET, PRODUCTION.VITE_TURNSTILE_SITE_KEY]) {
      expect(message).not.toContain(value);
    }
  });

  it("never reports a secret value, even when the secret itself is what's wrong", () => {
    const broken = [
      { ...PRODUCTION, SMTP_PASSWORD: " hunter2 ", CONTACT_IP_SALT: "x".repeat(20), TURNSTILE_SECRET_KEY: TEST_SECRETS[1] ?? "" },
      // Valid secrets alongside every other kind of problem
      { ...PRODUCTION, SITE_URL: "nope", SMTP_SECURE: "maybe", TIMEZONE: "Nowhere/Land", MAIL_TRANSPORT: "file", TRUSTED_PROXIES: "bad" },
    ];
    for (const env of broken) {
      const message = errorMessage(env);
      for (const name of SECRET_ENV) {
        const value = /** @type {Record<string, string>} */ (env)[name]?.trim() ?? "";
        expect(value).not.toBe("");
        expect(message, name).not.toContain(value);
      }
    }
    expect(errorMessage(broken[0] ?? {})).toContain("SMTP_PASSWORD (surrounding whitespace)");
  });

  it("refuses an invalid trusted-proxy list, and trusts only private ranges by default", () => {
    expect(problems({ ...DEV, TRUSTED_PROXIES: "10.0.0.0/99" })).toEqual(["TRUSTED_PROXIES"]);
    expect(problems({ ...DEV, TRUSTED_PROXIES: "10.0.0.0/8, example.com" })).toEqual(["TRUSTED_PROXIES"]);
    expect(problems({ ...DEV, CLIENT_IP_HEADER: "X Forwarded For" })).toEqual(["CLIENT_IP_HEADER"]);

    const config = loadConfig({ ...DEV, CLIENT_IP_HEADER: "X-Real-IP", TRUSTED_PROXIES: "10.0.0.0/8" });
    expect(config.trustedProxies).toEqual(["10.0.0.0/8"]);
    expect(config.clientIpHeader).toBe("x-real-ip");
    expect(loadConfig(DEV).trustedProxies).toEqual(DEFAULT_TRUSTED_PROXIES);
  });

  it("refuses an unknown timezone and transport", () => {
    expect(problems({ ...DEV, TIMEZONE: "Mars/Olympus_Mons" })).toEqual(["TIMEZONE"]);
    expect(loadConfig({ ...DEV, TIMEZONE: "Europe/London" }).timezone).toBe("Europe/London");
    expect(problems({ ...DEV, MAIL_TRANSPORT: "sendmail" })).toContain("MAIL_TRANSPORT");
  });

  it("requires every SMTP setting it can't default", () => {
    const { SMTP_USER: _u, SMTP_PASSWORD: _p, CONTACT_TO_EMAIL: _t, ...withoutMailbox } = PRODUCTION;
    expect(production(withoutMailbox)).toEqual(["SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM", "CONTACT_TO_EMAIL"]);
    expect(production({ ...PRODUCTION, MAIL_FROM: "website" })).toEqual(["MAIL_FROM"]);
    // The file transport needs none of them
    expect(problems(DEV)).toEqual([]);
  });

  // --- Turnstile: production must fail closed ------------------------------

  it("refuses to run in production without a Turnstile secret", () => {
    for (const missing of ["", "   "]) {
      expect(production({ ...PRODUCTION, TURNSTILE_SECRET_KEY: missing })).toEqual(["TURNSTILE_SECRET_KEY"]);
    }
    const { TURNSTILE_SECRET_KEY: _t, ...unset } = PRODUCTION;
    expect(production(unset)).toEqual(["TURNSTILE_SECRET_KEY"]);
    // Nor with SMTP outside production
    expect(problems({ ...unset, NODE_ENV: "development", MAIL_TRANSPORT: "smtp" }, {})).toEqual(["TURNSTILE_SECRET_KEY"]);
  });

  it("refuses Cloudflare's test secrets with SMTP or in production", () => {
    for (const secret of TEST_SECRETS) {
      expect(production({ ...PRODUCTION, TURNSTILE_SECRET_KEY: secret })).toEqual(["TURNSTILE_SECRET_KEY"]);
      expect(problems({ ...PRODUCTION, TURNSTILE_SECRET_KEY: secret, MAIL_TRANSPORT: "smtp" })).toEqual(["TURNSTILE_SECRET_KEY"]);
    }
  });

  it("refuses the file transport and test site keys in production", () => {
    expect(production({ ...PRODUCTION, MAIL_TRANSPORT: "file" })).toEqual(["MAIL_TRANSPORT (file is for local development)"]);
    expect(production({ ...PRODUCTION, VITE_TURNSTILE_SITE_KEY: "1x00000000000000000000AA" })).toEqual(["VITE_TURNSTILE_SITE_KEY (a Cloudflare test key)"]);
    expect(production({ ...PRODUCTION, VITE_TURNSTILE_SITE_KEY: "" })).toEqual(["VITE_TURNSTILE_SITE_KEY"]);
  });

  it("defaults local development to the always-pass test secret", () => {
    const config = loadConfig(DEV);
    expect(config.turnstileSecret).toBe(TEST_SECRET_PASS);
    expect(config.siteUrl).toBe("https://example.com");
  });

  it("ties tokens to the allowed origins' hosts unless told otherwise", () => {
    expect(loadConfig(PRODUCTION).turnstileHostnames).toEqual(["solidcodesolutionsllc.com", "www.solidcodesolutionsllc.com"]);
    expect(loadConfig({ ...PRODUCTION, TURNSTILE_HOSTNAMES: "Forms.Example.com " }).turnstileHostnames).toEqual(["forms.example.com"]);
    // A real key with nothing to check tokens against
    expect(production({ ...PRODUCTION, TURNSTILE_HOSTNAMES: " , " })).toEqual(["TURNSTILE_HOSTNAMES"]);
  });

  it("lets the bare and www forms of SITE_URL post, unless the origins are listed", () => {
    expect(loadConfig({ ...PRODUCTION, SITE_URL: "https://solidcodesolutionsllc.com/" }).allowedOrigins).toEqual([
      "https://solidcodesolutionsllc.com",
      "https://www.solidcodesolutionsllc.com",
    ]);
    expect(loadConfig({ ...PRODUCTION, SITE_URL: "https://www.solidcodesolutionsllc.com" }).allowedOrigins).toEqual([
      "https://www.solidcodesolutionsllc.com",
      "https://solidcodesolutionsllc.com",
    ]);
    expect(loadConfig({ ...DEV, SITE_URL: "http://localhost:5173" }).allowedOrigins).toEqual(["http://localhost:5173"]);

    const listed = loadConfig({ ...PRODUCTION, ALLOWED_ORIGINS: "https://staging.solidcodesolutionsllc.com/, https://solidcodesolutionsllc.com" });
    expect(listed.allowedOrigins).toEqual(["https://staging.solidcodesolutionsllc.com", "https://solidcodesolutionsllc.com"]);
    expect(listed.turnstileHostnames).toEqual(["staging.solidcodesolutionsllc.com", "solidcodesolutionsllc.com"]);
  });

  it("refuses a missing or malformed site address", () => {
    expect(problems({ CONTACT_IP_SALT: SALT })).toEqual(["SITE_URL", "ALLOWED_ORIGINS"]);
    expect(problems({ ...DEV, SITE_URL: "example.com" })).toEqual(expect.arrayContaining(["SITE_URL", "ALLOWED_ORIGINS"]));
    expect(problems({ ...DEV, ALLOWED_ORIGINS: "https://example.com/contact" })).toEqual(["ALLOWED_ORIGINS"]);
  });

  it("refuses nonsense Turnstile, duplicate and subject settings", () => {
    const found = problems(DEV, {
      production: false,
      overrides: { turnstileAction: "has spaces", turnstileTimeout: 0, duplicateWindow: -1, historyDays: 0 },
    });
    expect(found).toEqual(["turnstileAction", "turnstileTimeout", "limits.duplicateWindow", "limits.historyDays"]);
    expect(problems({ ...DEV, SUBJECT_TAG: "SCS]\r\nBcc: x" })).toEqual(["SUBJECT_TAG"]);
    expect(problems(DEV, { production: false, overrides: { duplicateWindow: 0 } })).toEqual([]); // 0 turns duplicate detection off
  });

  // --- Spam settings -------------------------------------------------------

  it("feeds the blocked terms to the scoring rules", () => {
    const config = loadConfig({ ...DEV, SPAM_BLOCKED_TERMS: "casino, crypto airdrop ," });
    expect(config.spam).toEqual({ blocked_terms: ["casino", "crypto airdrop"] });
    expect(SpamRules.fromConfig(config.spam).blockedTerms).toEqual(["casino", "crypto airdrop"]);
    expect(SpamRules.fromConfig(loadConfig(DEV).spam).maxLinks).toBe(3);
  });
});
