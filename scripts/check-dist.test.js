import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkDist } from "./check-dist.mjs";

/** @type {string[]} */
const dirs = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

/** @param {Record<string, string>} files */
function build(files) {
  const dir = mkdtempSync(join(tmpdir(), "scs-check-"));
  dirs.push(dir);
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  return dir;
}

const SAFE = { "index.html": "<html></html>", "assets/app.js": "console.log(1)", ".well-known/gpc.json": "{}", "robots.txt": "User-agent: *" };

describe("the public build check", () => {
  it("passes a clean build", () => {
    expect(checkDist(build(SAFE), {})).toEqual([]);
  });

  it("refuses server-side and private files", () => {
    const problems = checkDist(build({ ...SAFE, "api/contact.php": "<?php", ".htaccess": "x", ".env": "x", "data.sqlite": "x", "assets/app.js.map": "{}" }), {});
    expect(problems.join("\n")).toMatch(/api\/contact\.php/);
    expect(problems.join("\n")).toMatch(/\.htaccess/);
    expect(problems.join("\n")).toMatch(/\.env/);
    expect(problems.join("\n")).toMatch(/data\.sqlite/);
    expect(problems.join("\n")).toMatch(/app\.js\.map/);
  });

  it("finds a secret's value anywhere in the build, and names only the variable", () => {
    const secret = "s3cr3t-smtp-app-password";
    const problems = checkDist(build({ ...SAFE, "assets/app.js": `const k="${secret}"` }), { SMTP_PASSWORD: secret, CONTACT_IP_SALT: "z".repeat(64) });
    expect(problems).toEqual(["assets/app.js: contains the value of SMTP_PASSWORD"]);
    expect(problems.join("")).not.toContain(secret);
  });

  it("refuses VITE_ variables that look like secrets", () => {
    expect(checkDist(build(SAFE), { VITE_SMTP_PASSWORD: "x" })).toHaveLength(1);
    expect(checkDist(build(SAFE), { VITE_TURNSTILE_SITE_KEY: "public" })).toEqual([]);
  });

  it("refuses tags that were removed on purpose", () => {
    const problems = checkDist(build({ ...SAFE, "assets/app.js": "gtag('config','AW-123456789'); emailjs.send()" }), {});
    expect(problems).toHaveLength(2);
    for (const ads of [
      "s.src='https://www.googleadservices.com/pagead/conversion.js'",
      "fetch('https://ad.doubleclick.net/x')",
      "gtag('event','conversion',{x:1})",
      "gtag('event','purchase',{send_to:'G-1'})",
    ]) {
      expect(checkDist(build({ ...SAFE, "assets/app.js": ads }), {}), ads).toEqual(["assets/app.js: references Google Ads"]);
    }
  });

  it("allows the consent-gated Google Analytics 4 loader", () => {
    const ga4 =
      "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('config','G-ABC1234567',{send_page_view:false});s.src='https://www.googletagmanager.com/gtag/js?id=G-ABC1234567'";
    expect(checkDist(build({ ...SAFE, "assets/app.js": ga4 }), {})).toEqual([]);
  });
});
