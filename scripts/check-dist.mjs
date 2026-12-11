// Runs after every `vite build` (part of `npm run build`, so also on
// Hostinger's build). The build folder is public: everything in it can be
// downloaded. This fails the build if it holds anything that must not be:
//   - server-side code, configuration or dotfiles (.php, .htaccess, .env, …);
//   - the value of any secret in the build's environment (SMTP password,
//     Turnstile secret, IP salt), wherever it appears;
//   - a VITE_ variable that looks like a secret (Vite would bundle it);
//   - EmailJS or Google Ads markers (AW- IDs, googleadservices, doubleclick,
//     an Ads "conversion" event), which were removed on purpose. Google
//     Analytics 4 is allowed: it loads only after the visitor's consent.
// It reports file and variable names, never secret values.
//   node scripts/check-dist.mjs [dir]   (default: dist)
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
// Server-only variables; their values must never appear in the build
import { SECRET_ENV } from "../server/contact/config.js";

const FORBIDDEN_FILE = /(^|\/)\.(?!well-known\/)|\.(php|phtml|env|sqlite|log|map|pem|key)$|(^|\/)(config|composer)\.(php|json|lock)$/i;
const TEXT = /\.(html|js|mjs|css|json|xml|txt|svg|webmanifest)$/i;
// Google Ads: a conversion ID, its hosts, or an Ads conversion event / send_to
const ADS_MARKER = /\bAW-\d{6,}|googleadservices|doubleclick|["']conversion["']|\bsend_to\b/;

/**
 * @param {string} dir
 * @param {NodeJS.ProcessEnv} env
 * @returns {string[]} Problems; empty when the build is safe to publish
 */
export function checkDist(dir, env = process.env) {
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const files = [];
  const walk = (/** @type {string} */ d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push(relative(dir, full).split(sep).join("/"));
    }
  };
  walk(dir);

  for (const file of files) if (FORBIDDEN_FILE.test(file)) problems.push(`${file}: server-side or private file in the public build`);

  for (const name of Object.keys(env)) {
    if (/^VITE_/.test(name) && /SECRET|PASSWORD|PASS$|SALT|PRIVATE|TOKEN/i.test(name)) {
      problems.push(`${name}: a VITE_ variable is bundled into the page; secrets must not have that prefix`);
    }
  }

  // Values shorter than this are too generic to search for meaningfully
  const secrets = SECRET_ENV.map((name) => ({ name, value: (env[name] ?? "").trim() })).filter((s) => s.value.length >= 8);
  for (const file of files) {
    const body = readFileSync(join(dir, file));
    for (const { name, value } of secrets) if (body.includes(value)) problems.push(`${file}: contains the value of ${name}`);
    if (!TEXT.test(file)) continue;
    const text = body.toString("utf8");
    if (/emailjs/i.test(text)) problems.push(`${file}: references EmailJS`);
    if (ADS_MARKER.test(text)) problems.push(`${file}: references Google Ads`);
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? "dist");
  const problems = checkDist(dir);
  if (problems.length) {
    console.error(`Build check failed (${dir}):\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`Build check OK: nothing private in ${relative(process.cwd(), dir) || "."}.`);
}
