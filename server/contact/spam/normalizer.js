/**
 * Reduces free text to lower-case ASCII words separated by single spaces, so
 * rules match phrases whatever the punctuation, casing, accents or spacing
 * tricks ("S.E.O", "ＳＥＯ", "s e o", "SEO‑services" all become "seo ...").
 * Deliberately avoids Intl so results are the same on every host.
 */

/** Placeholder a link is replaced with, so rules never match inside URLs */
export const LINK = "urltoken";

// PHP's /u turns on Unicode properties for \w, \s and \b (PCRE2_UCP); in JS
// they stay ASCII even with the u flag, so the PCRE meanings are spelled out:
// \w = [\p{L}\p{N}_], \s = [\p{Z}\t\n\v\f\r\x85] (JS's \s would also take
// U+FEFF and miss U+0085), and the \b after a TLD (always a letter) = "no word
// character follows".
const WORD = String.raw`\p{L}\p{N}_`;
const SPACE = String.raw`\p{Z}\t\n\v\f\r\x85`;

// http(s):// and www. links, plus bare domains on common TLDs. The
// lookbehind keeps the domain of an email address from counting as a link.
const URL_SOURCE =
  String.raw`(?:https?:\/\/|www\.)[^${SPACE}<>"')\]]+` +
  String.raw`|(?<![@${WORD}.\-])(?:[a-z0-9\-]+\.)+(?:com|net|org|io|co|ai|app|biz|info|xyz|online|site|top|shop|store|link|agency|digital|ly)(?![${WORD}])(?:\/[^${SPACE}<>"')\]]*)?`;

/** A fresh global regex each time, so no lastIndex is shared between calls */
const urlPattern = () => new RegExp(URL_SOURCE, "giu");

// U+034F (combining grapheme joiner) sits outside the class only to keep
// ESLint's no-misleading-character-class quiet; it matches the same set
const INVISIBLE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]|\u034F/gu;

/** @type {Record<string, string>} */
const FOLD = {
  "à": "a", "á": "a", "â": "a", "ã": "a", "ä": "a", "å": "a", "ā": "a", "æ": "ae",
  "ç": "c", "ć": "c", "č": "c", "ď": "d", "đ": "d",
  "è": "e", "é": "e", "ê": "e", "ë": "e", "ē": "e", "ė": "e", "ę": "e", "ě": "e",
  "ì": "i", "í": "i", "î": "i", "ï": "i", "ī": "i", "ı": "i",
  "ł": "l", "ñ": "n", "ń": "n", "ň": "n",
  "ò": "o", "ó": "o", "ô": "o", "õ": "o", "ö": "o", "ø": "o", "ō": "o", "œ": "oe",
  "ř": "r", "ś": "s", "š": "s", "ß": "ss", "ť": "t",
  "ù": "u", "ú": "u", "û": "u", "ü": "u", "ū": "u", "ů": "u",
  "ý": "y", "ÿ": "y", "ź": "z", "ż": "z", "ž": "z",
  // Look-alikes used to dodge keyword filters
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y", "і": "i",
  "€": "$", "£": "$", "₹": "$", "¥": "$",
};

// Every key is one code point, so this matches what PHP's strtr() does with them
const FOLD_PATTERN = new RegExp(`[${Object.keys(FOLD).join("")}]`, "gu");

/**
 * @param {string} text
 * @returns {string[]} Every link in the text, as written
 */
export function links(text) {
  return Array.from(text.matchAll(urlPattern()), (m) => m[0]);
}

/**
 * @param {string} text
 * @param {(link: string) => string} replace Receives each link as written
 */
export function replaceLinks(text, replace) {
  return text.replace(urlPattern(), (link) => replace(link));
}

/** @param {string} text */
export function normalizeText(text) {
  text = text.replace(INVISIBLE, "");
  text = halfWidth(text);
  text = text.toLowerCase().replace(FOLD_PATTERN, (c) => FOLD[c]);
  text = text.replace(urlPattern(), ` ${LINK} `);
  // "don't" → "dont", "we're" → "were": rules are written without apostrophes
  text = text.replace(/['’‘ʼ`´]/gu, "");
  text = text.replace(/[^a-z0-9$%]+/g, " ");
  // Letters spaced out to dodge filters: "s e o" → "seo"
  text = text.replace(/\b(?:[a-z] ){2,}[a-z]\b/g, (m) => m.replaceAll(" ", ""));
  return text.replace(/ +/g, " ").trim();
}

/**
 * Full-width forms (Ａ, １, ＄) to their ASCII equivalents
 *
 * @param {string} text
 */
function halfWidth(text) {
  return text.replace(/[\uFF01-\uFF5E]/gu, (c) => String.fromCodePoint(/** @type {number} */ (c.codePointAt(0)) - 0xfee0));
}
