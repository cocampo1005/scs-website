/**
 * Markup that EmailKit built itself and may be output as is. Everything else
 * the kit receives is treated as text and escaped, so user input can only
 * reach an email as markup through a deliberate EmailKit.html() call.
 */
export class SafeHtml {
  /** @param {string} html */
  constructor(html) {
    /** @readonly */
    this.html = html;
    Object.freeze(this);
  }

  toString() {
    return this.html;
  }
}

/** @type {Record<string, string>} */
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

/**
 * PHP's htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5):
 * & < > " ' become entities (the apostrophe as &apos;), and text that is not
 * valid Unicode (a lone surrogate here, invalid UTF-8 there) becomes U+FFFD.
 *
 * @param {string} text
 */
export function escapeHtml(text) {
  return text.toWellFormed().replace(/[&<>"']/g, (c) => ENTITIES[c]);
}
