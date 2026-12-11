import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { INQUIRY_SERVICE_IDS } from "../content/contactForm";
import { COMPANY_MAX, EMAIL_MAX, MESSAGE_MAX, NAME_MAX } from "../utils/contactValidation";
import { TURNSTILE_ACTION } from "../utils/turnstile";

const root = resolve(__dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

function* files(dir: string): Generator<string> {
  for (const entry of readdirSync(resolve(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path.replaceAll("\\", "/");
  }
}

// The form's rules exist twice, in TypeScript and in PHP. These keep the two
// copies from drifting apart.
describe("the browser and the server agree", () => {
  it("on the services the form may send", () => {
    const php = read("server/src/Services.php");
    const ids = [...php.matchAll(/^\s+'([a-z-]+)' => \[/gm)].map((m) => m[1]);
    expect(ids).toEqual([...INQUIRY_SERVICE_IDS]);
  });

  it("on the field limits", () => {
    const php = read("server/src/ContactValidator.php");
    const limit = (name: string) => Number(php.match(new RegExp(`const ${name} = (\\d+);`))?.[1]);
    expect({
      NAME_MAX: limit("NAME_MAX"),
      EMAIL_MAX: limit("EMAIL_MAX"),
      COMPANY_MAX: limit("COMPANY_MAX"),
      MESSAGE_MAX: limit("MESSAGE_MAX"),
    }).toEqual({ NAME_MAX, EMAIL_MAX, COMPANY_MAX, MESSAGE_MAX });
  });

  it("on the error messages", () => {
    const php = read("server/src/ContactValidator.php");
    const ts = read("src/utils/contactValidation.ts");
    const messages = [...php.matchAll(/\$errors\['\w+'\] = '([^']+)';/g)].map((m) => m[1]!);
    expect(messages.length).toBeGreaterThanOrEqual(8);
    for (const message of messages) expect(ts, message).toContain(`"${message}"`);
  });

  it("on the Turnstile action", () => {
    expect(read("server/config.example.php")).toContain(`'action' => '${TURNSTILE_ACTION}'`);
    expect(read("server/src/Config.php")).toContain(`$turnstile['action'] ?? '${TURNSTILE_ACTION}'`);
  });
});

describe("secrets and test keys", () => {
  const shipped = [...files("src"), "index.html", ".env.example"].filter((f) => !/\.test\.|__tests__/.test(f));

  it("the Turnstile secret key is never read or named in browser code", () => {
    for (const file of shipped.filter((f) => f !== ".env.example")) {
      expect(read(file), file).not.toMatch(/TURNSTILE_SECRET|secret_key|siteverify/i);
    }
    // Only VITE_-prefixed variables reach the bundle, and the secret is not one of them
    expect(read(".env.example")).not.toMatch(/^\s*VITE_\w*SECRET/im);
  });

  it("Cloudflare's test site key is only a development fallback", () => {
    const users = shipped.filter((f) => read(f).includes("1x00000000000000000000AA"));
    expect(users).toEqual(["src/utils/turnstile.ts"]);
    expect(read("src/utils/turnstile.ts")).toMatch(/import\.meta\.env\.DEV \? TURNSTILE_TEST_SITE_KEY : ""/);
  });

  it("the release check refuses a build without a real site key", () => {
    const check = read("scripts/check-release.mjs");
    expect(check).toContain("VITE_TURNSTILE_SITE_KEY");
    expect(check).toMatch(/test key/i);
  });
});

// Google Ads was removed on 10 Dec 2026. Nothing may bring it back unnoticed.
describe("no Google Ads integration remains", () => {
  const ADS = /AW-\d{6,}|fireAdsLead|ADS_SEND_TO|googletagmanager|googleadservices|doubleclick|gtag\s*\(|dataLayer|recordConversion|send_to|_gcl_/;

  it("in the site's source, HTML, public files or dependencies", () => {
    const sources = [...files("src"), ...files("public"), "index.html", ".env.example", "vite.config.js"].filter(
      (f) => /\.(tsx?|jsx?|html|css|json|txt|xml|htaccess|example)$/.test(f) || f.endsWith(".htaccess"),
    );
    for (const file of sources.filter((f) => !/\.test\.|__tests__/.test(f))) {
      expect(read(file), file).not.toMatch(ADS);
    }
    const pkg = JSON.parse(read("package.json")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((d) => /gtag|google|ga4|gtm|analytics/i.test(d))).toEqual([]);
  });

  it("in the server code", () => {
    for (const file of [...files("server/src"), "server/bootstrap.php", "server/config.example.php", "public/api/contact.php"]) {
      expect(read(file), file).not.toMatch(ADS);
    }
  });

  it("and the consent module that existed only for it is gone", () => {
    expect([...files("src")].filter((f) => /consent|cookie/i.test(f))).toEqual([]);
    expect(read("src/App.tsx")).not.toMatch(/Consent/);
  });
});
