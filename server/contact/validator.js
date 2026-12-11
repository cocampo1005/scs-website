import { isValidService } from "./services.js";

// Server-side copy of src/utils/contactValidation.ts. Field messages match the
// front end so a server error reads the same as a client one.

export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
export const COMPANY_MAX = 120;
export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 5000;

// Control characters plus the Unicode line and paragraph separators
const LINE_BREAKS_OR_CONTROL = /[\p{Cc}\u2028\u2029]/u;
// Same shape the front end requires: a dot and a 2+ character TLD
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// An RFC 5321 address as PHP's FILTER_VALIDATE_EMAIL accepts it: an ASCII
// dot-atom local part and a domain of LDH labels
const LOCAL_PART = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const DOMAIN_LABEL = /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/** Length in characters (code points), as the browser counts them */
const length = (/** @type {string} */ s) => [...s].length;

/** @param {string} email */
export function isEmail(email) {
  if (email.length > EMAIL_MAX || LINE_BREAKS_OR_CONTROL.test(email) || !EMAIL_SHAPE.test(email)) return false;
  const at = email.lastIndexOf("@");
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  return local.length <= 64 && LOCAL_PART.test(local) && domain.length <= 253 && domain.split(".").every((label) => DOMAIN_LABEL.test(label));
}

/**
 * North American (+1) numbers are exactly 11 digits; E.164 allows 8–15.
 *
 * @param {string} digits
 * @param {string} dialCode
 */
export function isCompletePhone(digits, dialCode) {
  return dialCode === "1" ? digits.length === 11 : digits.length >= 8 && digits.length <= 15;
}

/**
 * @param {import("./submission.js").ContactSubmission} s
 * @returns {Record<string, string>} Field name → message; empty when valid
 */
export function validateSubmission(s) {
  /** @type {Record<string, string>} */
  const errors = {};
  const nameLength = length(s.name);
  if (nameLength < 2 || LINE_BREAKS_OR_CONTROL.test(s.name)) errors.name = "Please enter your name.";
  else if (nameLength > NAME_MAX) errors.name = "Please keep your name under 100 characters.";

  if (!isEmail(s.email)) errors.email = "Enter a valid email address.";

  if (length(s.company) > COMPANY_MAX || LINE_BREAKS_OR_CONTROL.test(s.company)) {
    errors.company = "Please keep the company name under 120 characters.";
  }

  if (!isValidService(s.service)) errors.service = "Please choose what you need help with.";

  const messageLength = length(s.message);
  if (messageLength < MESSAGE_MIN) errors.message = "Tell us a bit more — at least 10 characters.";
  else if (messageLength > MESSAGE_MAX) errors.message = "Please keep your message under 5,000 characters.";

  if (s.hasPhone() && !isCompletePhone(s.phoneDigits, s.phoneDialCode)) {
    errors.phone = "Please enter a complete phone number, including the area code.";
  }

  if (!s.confirmed) errors.confirm = "Please confirm that your message is about our services.";
  return errors;
}
