/**
 * The visitor's form fields, coerced to strings and trimmed. Nothing here is
 * trusted until the validator has passed it.
 */
export class ContactSubmission {
  /**
   * @param {{ name: string; email: string; message: string; phoneDigits?: string; phoneDialCode?: string;
   *   phoneDisplay?: string; company?: string; service?: string; confirmed?: boolean }} fields
   */
  constructor({ name, email, message, phoneDigits = "", phoneDialCode = "", phoneDisplay = "", company = "", service = "", confirmed = false }) {
    this.name = name;
    this.email = email;
    this.message = message;
    this.phoneDigits = phoneDigits;
    this.phoneDialCode = phoneDialCode;
    this.phoneDisplay = phoneDisplay;
    this.company = company;
    this.service = service;
    this.confirmed = confirmed;
    Object.freeze(this);
  }

  /** @param {Record<string, unknown>} input Decoded JSON body */
  static fromInput(input) {
    const phone = input.phone && typeof input.phone === "object" && !Array.isArray(input.phone) ? /** @type {Record<string, unknown>} */ (input.phone) : {};
    // Keep line breaks and tabs in the message; drop other control characters
    const message = str(input.message)
      .replace(/\r\n?/g, "\n")
      .replace(/\p{Cc}/gu, (c) => (c === "\n" || c === "\t" ? c : ""));

    return new ContactSubmission({
      name: str(input.name).trim(),
      email: str(input.email).trim(),
      message: message.trim(),
      phoneDigits: digits(phone.digits),
      phoneDialCode: digits(phone.dialCode),
      phoneDisplay: str(phone.display).trim(),
      company: str(input.company).trim(),
      service: str(input.service).trim(),
      // Only a real JSON true counts; "true", 1 and "on" do not
      confirmed: input.confirm === true,
    });
  }

  /** The phone field counts as filled once it holds more than the country code. */
  hasPhone() {
    return this.phoneDigits !== "" && this.phoneDigits !== this.phoneDialCode;
  }

  /** The number as typed, limited to characters a formatted number can contain */
  phoneLabel() {
    const display = this.phoneDisplay.replace(/[^0-9+()\-. ]/g, "").slice(0, 32);
    return display !== "" ? display : `+${this.phoneDigits}`;
  }
}

/** @param {unknown} value */
const str = (value) => (typeof value === "string" ? value : "");

/** @param {unknown} value */
const digits = (value) => str(value).replace(/\D/g, "");
