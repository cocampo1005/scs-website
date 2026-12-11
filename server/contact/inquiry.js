import { randomInt } from "node:crypto";

// Crockford's base32: no I, L, O or U, so a reference reads back unambiguously
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * One accepted submission with everything the checks learned about it.
 *
 * @typedef {object} Inquiry
 * @property {import("./submission.js").ContactSubmission} submission
 * @property {import("./spam/verdict.js").SpamVerdict} verdict
 * @property {import("./turnstile.js").TurnstileResult} turnstile
 * @property {string} reference e.g. SCS-20261210-7K3QX9
 * @property {number} receivedAt Unix time in seconds
 * @property {string} sourceOrigin scheme://host of the page that posted, or ""
 */

/**
 * e.g. SCS-20261210-7K3QX9: the UTC date and six random characters
 *
 * @param {number} now Unix time in seconds
 * @param {string} [prefix] The configured subject tag, which may hold spaces or dots
 */
export function newReference(now, prefix = "SCS") {
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += ALPHABET[randomInt(32)];
  const tag = prefix.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const date = new Date(now * 1000).toISOString().slice(0, 10).replaceAll("-", "");
  return `${tag || "REF"}-${date}-${suffix}`;
}

/**
 * An email ready for a transport: the same content as HTML and as plain text.
 * The recipient and the From address are not here; they are the transport's,
 * fixed by server configuration.
 *
 * @typedef {object} ContactMessage
 * @property {string} subject
 * @property {string} textBody
 * @property {string} replyToAddress
 * @property {string} replyToName
 * @property {string} [htmlBody]
 */
