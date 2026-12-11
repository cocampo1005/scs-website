// Pre-flight for release builds (`npm run build:release`, `npm run package:release`).
// The contact form posts to the PHP endpoint, so a release needs that file, its
// .htaccess rules, the server's locked dependencies and a real Turnstile site
// key, and nothing left of EmailJS or Google Ads.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadEnv } from "vite";

const root = resolve(import.meta.dirname, "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const problems = [];

if (!existsSync(join(root, "public/api/contact.php"))) {
  problems.push("public/api/contact.php is missing");
}

const htaccess = read("public/.htaccess");
for (const rule of ["RewriteRule ^api/contact/?$ api/contact.php [L]", "RewriteRule ^api(/|$) - [R=404,L]"]) {
  if (!htaccess.includes(rule)) problems.push(`public/.htaccess lacks \`${rule}\``);
}

if (!existsSync(join(root, "server/composer.lock"))) {
  problems.push("server/composer.lock is missing (run `composer update` in server/)");
}
if (!existsSync(join(root, "server/vendor/autoload.php"))) {
  problems.push("server/vendor is not installed (run `composer install` in server/)");
}

// The Turnstile site key is compiled into the bundle, read the way Vite will
// read it for a production build: the shell first, then .env.production.local
// and the other .env files. Without it the form shows itself as unavailable;
// with a test key the server (which has the real secret) rejects every message.
const siteKey = (loadEnv("production", root, "VITE_").VITE_TURNSTILE_SITE_KEY ?? "").trim();
if (!siteKey) {
  problems.push("VITE_TURNSTILE_SITE_KEY is not set (put it in .env.production.local; see .env.example)");
} else if (/^[123]x0{20}(AA|BB)$/.test(siteKey)) {
  problems.push("VITE_TURNSTILE_SITE_KEY is one of Cloudflare's test keys; a release needs the real site key");
}
if (!existsSync(join(root, "public/email/scs-logo.png"))) {
  problems.push("public/email/scs-logo.png is missing (the logo in notification emails)");
}

function* sourceFiles(dir) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    // Tests may name EmailJS or Google Ads to assert they are gone
    if (entry.isDirectory()) entry.name !== "__tests__" && (yield* sourceFiles(path));
    else if (/\.(jsx?|tsx?|mjs|html)$/.test(entry.name) && !/\.test\./.test(entry.name)) yield path;
  }
}
const pkg = JSON.parse(read("package.json"));
if (pkg.dependencies?.["@emailjs/browser"]) problems.push("@emailjs/browser is still a dependency");
for (const file of [...sourceFiles("src"), "index.html"]) {
  const source = read(file);
  if (/emailjs|VITE_EMAILJS/i.test(source)) problems.push(`${file} still references EmailJS`);
  if (/googletagmanager|gtag\s*\(|AW-\d{6,}|dataLayer/.test(source)) problems.push(`${file} still references Google Ads`);
  if (/TURNSTILE_SECRET/i.test(source)) problems.push(`${file} names the Turnstile secret key, which must stay on the server`);
}

if (problems.length) {
  console.error(`Release check failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Release check OK.");
