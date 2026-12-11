import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { INQUIRY_SERVICE_IDS } from "../content/contactForm";
import { COMPANY_MAX, EMAIL_MAX, MESSAGE_MAX, NAME_MAX } from "../utils/contactValidation";
import { TURNSTILE_ACTION } from "../utils/turnstile";
import { SERVICE_IDS } from "../../server/contact/services.js";
import * as serverRules from "../../server/contact/validator.js";

const root = resolve(__dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");

function* files(dir: string): Generator<string> {
  for (const entry of readdirSync(resolve(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path.replaceAll("\\", "/");
  }
}

// The form's rules exist twice, in the browser (TypeScript) and in the Node
// server. These keep the two copies from drifting apart.
describe("the browser and the server agree", () => {
  it("on the services the form may send", () => {
    expect(SERVICE_IDS).toEqual([...INQUIRY_SERVICE_IDS]);
  });

  it("on the field limits", () => {
    const { NAME_MAX: name, EMAIL_MAX: email, COMPANY_MAX: company, MESSAGE_MAX: message } = serverRules;
    expect({ NAME_MAX: name, EMAIL_MAX: email, COMPANY_MAX: company, MESSAGE_MAX: message }).toEqual({ NAME_MAX, EMAIL_MAX, COMPANY_MAX, MESSAGE_MAX });
  });

  it("on the error messages", () => {
    const server = read("server/contact/validator.js");
    const ts = read("src/utils/contactValidation.ts");
    const messages = [...server.matchAll(/errors\.\w+ = "([^"]+)";/g)].map((m) => m[1]!);
    expect(messages.length).toBeGreaterThanOrEqual(8);
    for (const message of messages) expect(ts, message).toContain(`"${message}"`);
  });

  it("on the Turnstile action", () => {
    expect(read("server/contact/config.js")).toContain(`turnstileAction: "${TURNSTILE_ACTION}"`);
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

  it("production refuses Cloudflare's test keys, and every build is checked for secrets", () => {
    expect(read("server/contact/config.js")).toMatch(/VITE_TURNSTILE_SITE_KEY \(a Cloudflare test key\)/);
    expect(read("server/contact/config.js")).toContain('testSecret && (config.transport === "smtp" || production)');
    const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    expect(pkg.scripts.build).toContain("check-dist.mjs");
  });
});

// Google Ads was removed on 10 Dec 2026. Nothing may bring it back unnoticed.
// Google Analytics 4 (consent-gated, src/analytics/) is allowed; advertising is not.
describe("no Google Ads integration remains", () => {
  const ADS =
    /AW-\d{6,}|fireAdsLead|ADS_SEND_TO|googleadservices|doubleclick|recordConversion|send_to|_gcl_|["']conversion["']|(ad_storage|ad_user_data|ad_personalization)["']?\s*:\s*["']granted/;
  // The Google tag itself may only be loaded by the analytics facade's GA4 loader
  const GOOGLE_TAG = /googletagmanager|gtag\s*\(|dataLayer/;
  const GA4_LOADER = "src/analytics/ga4.ts";

  it("in the site's source, HTML, public files or dependencies", () => {
    const sources = [...files("src"), ...files("public"), "index.html", ".env.example", "vite.config.js"].filter(
      (f) => /\.(tsx?|jsx?|html|css|json|txt|xml|htaccess|example)$/.test(f) || f.endsWith(".htaccess"),
    );
    for (const file of sources.filter((f) => !/\.test\.|__tests__/.test(f))) {
      expect(read(file), file).not.toMatch(ADS);
      if (file !== GA4_LOADER) expect(read(file), file).not.toMatch(GOOGLE_TAG);
    }
    const pkg = JSON.parse(read("package.json")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((d) => /gtag|google|ga4|gtm|analytics|clarity/i.test(d))).toEqual([]);
  });

  it("in the server code", () => {
    const server = [...files("server")].filter((f) => /\.js$/.test(f) && !/\.test\.js$|\/(var|vendor|node_modules)\//.test(f));
    expect(server.length).toBeGreaterThan(10);
    for (const file of server) {
      expect(read(file), file).not.toMatch(ADS);
      expect(read(file), file).not.toMatch(GOOGLE_TAG);
    }
  });

  it("the GA4 loader keeps every advertising signal off", () => {
    const ga4 = read(GA4_LOADER);
    expect(ga4).toContain("allow_google_signals: false");
    expect(ga4).toContain("allow_ad_personalization_signals: false");
    expect(ga4).toContain("send_page_view: false");
    expect(ga4).toMatch(/ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied"/);
    // The only signal ever granted is analytics_storage
    expect(new Set([...ga4.matchAll(/(\w+)["']?\s*:\s*["']granted["']/g)].map((m) => m[1]))).toEqual(new Set(["analytics_storage"]));
    expect(read("src/analytics/clarity.ts")).not.toMatch(/ad_Storage["']?\s*:\s*["']granted/);
  });

  it("and the consent module has only the analytics category", () => {
    const consent = read("src/consent/consent.ts");
    expect(consent).toMatch(/analytics: boolean/);
    expect(consent).not.toMatch(/advertising|ads?:/i);
    expect(read("src/App.tsx")).toMatch(/<ConsentProvider>/);
  });
});
