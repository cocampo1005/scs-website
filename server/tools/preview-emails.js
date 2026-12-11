/**
 * Development only: renders the notification email for each mock submission
 * in contact/mail/fixtures.js, exactly as the endpoint would, and writes the
 * results where a browser can open them. Nothing is sent and no network is
 * used.
 *
 *   node server/tools/preview-emails.js   (npm run email:preview once it points here)
 *
 * Output, in server/var/previews/ (gitignored):
 *   index.html        every email side by side at desktop and phone width,
 *                     with its subject line and plain-text alternative
 *   <name>.html       one email on its own, as the mail client receives it
 *   <name>.txt        its plain-text alternative
 *
 * Port of server/tools/preview-emails.php.
 */

import { Buffer } from "node:buffer";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { newReference } from "../contact/inquiry.js";
import { EMAIL_FIXTURES } from "../contact/mail/fixtures.js";
import { InquiryEmail } from "../contact/mail/inquiry-email.js";
import { EmailKit } from "../contact/mail/template/kit.js";
import { escapeHtml } from "../contact/mail/template/safe-html.js";
import { EmailTheme } from "../contact/mail/template/theme.js";
import { SolicitationClassifier } from "../contact/spam/classifier.js";
import { SpamRules } from "../contact/spam/rules.js";
import { ContactSubmission } from "../contact/submission.js";
import { TurnstileResult } from "../contact/turnstile.js";
import { validateSubmission } from "../contact/validator.js";

const server = dirname(dirname(fileURLToPath(import.meta.url)));

const out = join(server, "var", "previews");
try {
  mkdirSync(out, { recursive: true, mode: 0o700 });
} catch {
  process.stderr.write(`Could not create ${out}\n`);
  process.exit(1);
}

// The deployed logo URL only works once the site is live with it, so previews
// read the same file from the working tree
let logoPath = "";
try {
  logoPath = realpathSync(join(server, "..", "public", "email", "scs-logo.png"));
} catch {
  // Like PHP's realpath() returning false: an empty path
}
const logo = "file:///" + logoPath.replaceAll("\\", "/").replace(/^\/+/, "");
const email = new InquiryEmail(new EmailKit(EmailTheme.solidCodeSolutions("https://solidcodesolutionsllc.com", logo)), "America/New_York");
const classifier = new SolicitationClassifier(SpamRules.defaults());
const now = Math.floor(Date.now() / 1000);

/** @param {string} s */
const esc = (s) => escapeHtml(s);
/** @param {number} kb PHP's number_format($kb, 1) */
const kilobytes = (kb) => kb.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

let cards = "";
for (const [name, fixture] of Object.entries(EMAIL_FIXTURES)) {
  const submission = ContactSubmission.fromInput(fixture.input);
  const errors = validateSubmission(submission);
  if (Object.keys(errors).length > 0) {
    process.stderr.write(`Fixture ${name} is not a valid submission: ${Object.keys(errors).join(", ")}\n`);
    process.exit(1);
  }

  const verdict = classifier.classify(submission);
  const message = email.compose({
    submission,
    verdict,
    turnstile: TurnstileResult.passed("solidcodesolutionsllc.com", "contact"),
    reference: newReference(now),
    receivedAt: now,
    sourceOrigin: "https://solidcodesolutionsllc.com",
  });
  const htmlBody = message.htmlBody ?? "";

  writeFileSync(join(out, `${name}.html`), htmlBody);
  writeFileSync(join(out, `${name}.txt`), `Subject: ${message.subject}\nReply-To: ${message.replyToName} <${message.replyToAddress}>\n\n${message.textBody}`);

  cards += `<section>
  <h2>${esc(fixture.title)}</h2>
  <dl>
    <dt>Subject</dt><dd>${esc(message.subject)}</dd>
    <dt>Reply-To</dt><dd>${esc(message.replyToName)} &lt;${esc(message.replyToAddress)}&gt;</dd>
    <dt>Score</dt><dd>${verdict.score} of ${verdict.threshold} &rarr; ${verdict.isSuspected() ? "suspected solicitation" : "project inquiry"}</dd>
    <dt>HTML size</dt><dd>${kilobytes(Buffer.byteLength(htmlBody) / 1024)} KB</dd>
  </dl>
  <div class="frames">
    <figure><figcaption>Desktop &middot; 720px</figcaption><iframe title="${esc(fixture.title)}, desktop" src="${name}.html" width="720" height="900" loading="lazy"></iframe></figure>
    <figure><figcaption>Phone &middot; 375px</figcaption><iframe title="${esc(fixture.title)}, phone" src="${name}.html" width="375" height="900" loading="lazy"></iframe></figure>
  </div>
  <details><summary>Plain-text alternative</summary><pre>${esc(message.textBody)}</pre></details>
  <p><a href="${name}.html">Open this email on its own</a></p>
</section>
`;
  process.stdout.write(`${name.padEnd(26)} score ${String(verdict.score).padStart(2)}/${verdict.threshold}  ${message.subject}\n`);
}

writeFileSync(
  join(out, "index.html"),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Contact notification emails: previews</title>
<style>
  body { margin: 0; padding: 32px; background: #1f2430; color: #e6e8ee; font: 15px/1.5 system-ui, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  h2 { margin: 0 0 12px; font-size: 18px; }
  section { margin-top: 40px; padding-top: 28px; border-top: 1px solid #3a4152; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0 0 16px; }
  dt { color: #9aa3b5; } dd { margin: 0; font-family: ui-monospace, Consolas, monospace; font-size: 13px; overflow-wrap: anywhere; }
  .frames { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
  figure { margin: 0; } figcaption { margin-bottom: 6px; color: #9aa3b5; font-size: 13px; }
  iframe { display: block; max-width: 100%; border: 1px solid #3a4152; border-radius: 8px; background: #fff; }
  pre { padding: 16px; border-radius: 8px; background: #151922; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; }
  a { color: #9db7ff; } summary { cursor: pointer; margin: 16px 0 8px; }
</style>
</head>
<body>
<h1>Contact notification emails</h1>
<p>Rendered from mock submissions by <code>npm run email:preview</code>. Nothing here was sent. A browser is more forgiving than a mail client, so treat this as the design check and send yourself a real one before trusting a client-specific detail.</p>
${cards}
</body>
</html>
`,
);

process.stdout.write(`\nOpen ${out}${sep}index.html\n`);
