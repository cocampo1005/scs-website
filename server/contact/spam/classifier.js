import { links, normalizeText } from "./normalizer.js";
import { escapeRegExp, LINK_SHORTENERS, MAX_CREDIT, PROMOTIONAL } from "./rules.js";
import { SpamVerdict } from "./verdict.js";

/** @typedef {{ id: string; category: string; weight: number; label: string }} Hit */

/**
 * Scores a validated submission against SpamRules. Deterministic: no network,
 * no model, the same input always gives the same verdict. A verdict only
 * labels a message; nothing is discarded here.
 */
export class SolicitationClassifier {
  /** @param {import("./rules.js").SpamRules} rules */
  constructor(rules) {
    this.rules = rules;
  }

  /**
   * @param {import("../submission.js").ContactSubmission} s
   * @param {number} [otherSenders] How many other senders sent this same message recently
   * @param {number} [senderRecent] How many messages this sender sent in the last day
   * @param {{ honeypot?: boolean; tooFast?: boolean }} [behaviour]
   *   honeypot: the hidden form field came back filled in;
   *   tooFast: the form was sent sooner after opening than a person types
   */
  classify(s, otherSenders = 0, senderRecent = 0, { honeypot = false, tooFast = false } = {}) {
    const text = normalizeText(s.message);
    const sender = normalizeText(`${s.name} ${s.company}`);

    /** @type {Hit[]} */
    const hits = [...matches(this.rules.patterns, text), ...matches(this.rules.senderPatterns, sender)];
    const promotional = hits.some((hit) => hit.weight > 0 && PROMOTIONAL.includes(hit.category));

    const found = links(s.message);
    /** @type {Record<string, boolean>} */
    const signals = {
      links_with_promo: found.length > 0 && promotional,
      several_links: found.length >= 3,
      too_many_links: found.length > this.rules.maxLinks,
      short_link: hasShortLink(found),
      repeated_message: otherSenders > 0,
      repeat_sender: senderRecent >= 2,
      blocked_sender: this.isBlockedSender(s.email),
      blocked_term: this.hasBlockedTerm(`${text} ${sender}`),
      honeypot,
      too_fast: tooFast,
    };
    for (const [id, present] of Object.entries(signals)) {
      const signal = this.rules.signals[id];
      if (present && signal.weight !== 0) {
        hits.push({ id, category: "signal", weight: signal.weight, label: signal.label });
      }
    }

    let raised = 0;
    let credit = 0;
    for (const hit of hits) {
      if (hit.weight > 0) raised += hit.weight;
      else credit -= hit.weight;
    }
    // A blocklist match or a filled hidden field stands whatever else the message says
    const blocked = signals.blocked_sender || signals.blocked_term || signals.honeypot;
    const score = blocked ? raised : Math.max(0, raised - Math.min(credit, MAX_CREDIT));

    // Array.prototype.sort is stable, like PHP 8's usort
    hits.sort((a, b) => b.weight - a.weight);

    return new SpamVerdict(
      score,
      this.rules.threshold,
      hits.map((hit) => ({ id: hit.id, label: hit.label, weight: hit.weight })),
    );
  }

  /**
   * Entries are full addresses or domains; a domain also covers its subdomains.
   *
   * @param {string} email
   */
  isBlockedSender(email) {
    email = email.toLowerCase();
    // As in PHP, an address without "@" is read from its second character
    const domain = email.slice(Math.max(0, email.lastIndexOf("@")) + 1);
    return this.rules.blockedSenders.some((entry) => entry === email || entry === domain || domain.endsWith(`.${entry}`));
  }

  /** @param {string} text */
  hasBlockedTerm(text) {
    return this.rules.blockedTerms.some((term) => new RegExp(String.raw`\b${escapeRegExp(term)}\b`).test(text));
  }
}

/**
 * @param {import("./rules.js").Rule[]} rules
 * @param {string} text
 * @returns {Hit[]}
 */
function matches(rules, text) {
  return rules
    .filter((rule) => rule.pattern.test(text))
    .map(({ id, category, weight, label }) => ({ id, category, weight, label }));
}

/** @param {string[]} found */
function hasShortLink(found) {
  for (const link of found) {
    const host = urlHost(/^https?:\/\//i.test(link) ? link : `http://${link}`).toLowerCase().replace(/^www\./, "");
    if (LINK_SHORTENERS.includes(host) || /[?&](utm_\w+|ref|aff|affiliate|clickid)=/i.test(link)) {
      return true;
    }
  }
  return false;
}

/**
 * The host part of scheme://[user@]host[:port]/..., read leniently like PHP's
 * parse_url(): no percent-decoding or IDN conversion (WHATWG URL would do
 * both, and throw on input parse_url accepts). A port that is not a number up
 * to 65535 makes parse_url fail, which leaves no host; the same here.
 *
 * @param {string} url Always starts with http:// or https://
 */
function urlHost(url) {
  const rest = url.slice(url.indexOf("://") + 3);
  let authority = rest.split(/[/?#]/, 1)[0];
  authority = authority.slice(authority.lastIndexOf("@") + 1);
  if (authority.startsWith("[")) {
    const end = authority.indexOf("]");
    return end === -1 ? "" : authority.slice(0, end + 1);
  }
  const colon = authority.indexOf(":");
  if (colon === -1) return authority;
  const port = authority.slice(colon + 1);
  if (port !== "" && (!/^\d+$/.test(port) || Number(port) > 65535)) return "";
  return authority.slice(0, colon);
}
