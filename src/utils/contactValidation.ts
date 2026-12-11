// Contact form validation. Pure functions so the rules can be unit tested.
// The server repeats these rules (server/src/ContactValidator.php); keep the
// limits and messages in sync.
import { INQUIRY_SERVICE_IDS } from "../content/contactForm";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Control characters plus the Unicode line and paragraph separators
const LINE_BREAKS_OR_CONTROL = /[\p{Cc}\u2028\u2029]/u;

export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
export const COMPANY_MAX = 120;
export const MESSAGE_MAX = 5000;

export type ContactField = "name" | "email" | "company" | "service" | "message" | "phone" | "confirm";
export type ContactErrors = Partial<Record<ContactField, string>>;
export type PhoneValue = { digits?: string; dialCode?: string };
export type ContactInput = {
  name?: string;
  email?: string;
  company?: string;
  service?: string;
  message?: string;
  phone?: PhoneValue;
  confirm?: boolean;
};

export const onlyDigits = (s = "") => s.replace(/\D/g, "");

const length = (s: string) => [...s.trim()].length;

export function isEmail(value = ""): boolean {
  const email = value.trim();
  return email.length <= EMAIL_MAX && EMAIL_RE.test(email);
}

// Phone is optional. `digits` is the full international number without "+"
// (country code included), as the phone input reports it. E.164 numbers are at
// most 15 digits; North American (+1) numbers are exactly 11.
export function validatePhone({ digits = "", dialCode = "" }: PhoneValue = {}): string | null {
  if (!digits || digits === dialCode) return null;
  const complete =
    dialCode === "1"
      ? digits.length === 11
      : digits.length >= 8 && digits.length <= 15;
  return complete ? null : "Please enter a complete phone number, including the area code.";
}

export function validateContact({
  name = "",
  email = "",
  company = "",
  service = "",
  message = "",
  phone,
  confirm = false,
}: ContactInput = {}): ContactErrors {
  const errors: ContactErrors = {};
  const nameLength = length(name);
  const messageLength = length(message);
  if (nameLength < 2 || LINE_BREAKS_OR_CONTROL.test(name)) errors.name = "Please enter your name.";
  else if (nameLength > NAME_MAX) errors.name = "Please keep your name under 100 characters.";
  if (!isEmail(email)) errors.email = "Enter a valid email address.";
  if (length(company) > COMPANY_MAX || LINE_BREAKS_OR_CONTROL.test(company.trim()))
    errors.company = "Please keep the company name under 120 characters.";
  if (!INQUIRY_SERVICE_IDS.includes(service)) errors.service = "Please choose what you need help with.";
  if (messageLength < 10)
    errors.message = "Tell us a bit more — at least 10 characters.";
  else if (messageLength > MESSAGE_MAX)
    errors.message = "Please keep your message under 5,000 characters.";
  const phoneError = validatePhone(phone);
  if (phoneError) errors.phone = phoneError;
  if (confirm !== true) errors.confirm = "Please confirm that your message is about our services.";
  return errors;
}
