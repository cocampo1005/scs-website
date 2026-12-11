import { describe, expect, it } from "vitest";
import { INQUIRY_SERVICES, INQUIRY_SERVICE_IDS } from "../../src/content/contactForm.ts";
import * as front from "../../src/utils/contactValidation.ts";
import { SERVICE_IDS, serviceLabel } from "./services.js";
import { ContactSubmission } from "./submission.js";
import { COMPANY_MAX, EMAIL_MAX, MESSAGE_MAX, NAME_MAX, validateSubmission } from "./validator.js";

const VALID = {
  name: "Jane Doe",
  email: "jane@example.com",
  message: "We need a new booking site for our clinic.",
  service: "custom-software",
  confirm: true,
};

/** @param {Record<string, unknown>} [overrides] */
const errors = (overrides = {}) => validateSubmission(ContactSubmission.fromInput({ ...VALID, ...overrides }));

describe("validateSubmission", () => {
  it("accepts a valid submission", () => {
    expect(errors()).toEqual({});
  });

  it("matches the front end's messages", () => {
    expect(errors({ name: " J ", email: "nope", message: "short" })).toEqual({
      name: "Please enter your name.",
      email: "Enter a valid email address.",
      message: "Tell us a bit more — at least 10 characters.",
    });
  });

  it.each([
    ["LF", "Jane\nBcc: victim@example.com"],
    ["CRLF", "Jane\r\nBcc: victim@example.com"],
    ["NUL", "Jane\0Doe"],
    ["line separator", "Jane\u2028Doe"],
  ])("rejects line breaks and control characters in the name: %s", (_, name) => {
    expect(errors({ name })).toHaveProperty("name");
  });

  it.each([
    ["header injection", "jane@example.com\r\nBcc: victim@example.com"],
    ["trailing LF", "jane@example.com\nx"],
    ["no TLD", "jane@localhost"],
    ["one-letter TLD", "jane@example.c"],
    ["two at signs", "jane@@example.com"],
    ["display name", "Jane <jane@example.com>"],
    ["too long", `${"a".repeat(250)}@example.com`],
  ])("rejects invalid emails: %s", (_, email) => {
    expect(errors({ email })).toHaveProperty("email");
  });

  it("enforces maximum lengths", () => {
    expect(errors({ name: "é".repeat(101) }).name).toBe("Please keep your name under 100 characters.");
    expect(errors({ name: "é".repeat(100) })).toEqual({}); // counts characters, not bytes
    expect(errors({ message: "a".repeat(5001) }).message).toBe("Please keep your message under 5,000 characters.");
  });

  it("ignores non-string fields", () => {
    expect(Object.keys(errors({ name: ["x"], email: 42, message: null }))).toEqual(["name", "email", "message"]);
  });

  it("treats the phone as optional", () => {
    expect(errors({ phone: { digits: "1", dialCode: "1" } })).toEqual({});
    expect(errors({ phone: [] })).toEqual({});
  });

  it.each([
    ["US complete", "19545592944", "1", true],
    ["US short", "1954559294", "1", false],
    ["UK mobile", "447700900123", "44", true],
    ["Colombia mobile", "573001234567", "57", true],
    ["too short", "4477009", "44", false],
    ["too long", "4412345678901234", "44", false],
  ])("validates phones like the front end: %s", (_, digits, dialCode, valid) => {
    expect(!("phone" in errors({ phone: { digits, dialCode } }))).toBe(valid);
    expect(front.validatePhone({ digits, dialCode }) === null).toBe(valid);
  });

  it("strips control characters from the message but keeps line breaks", () => {
    const s = ContactSubmission.fromInput({ ...VALID, message: "Line one\r\nLine\x0B two\tend\x07" });
    expect(s.message).toBe("Line one\nLine two\tend");
  });

  it("requires a known service", () => {
    for (const id of SERVICE_IDS) expect(errors({ service: id })).toEqual({});
    for (const bad of ["", "seo-services", "Custom-Software", ["custom-software"], null, "constructor", "__proto__"]) {
      expect(errors({ service: bad })).toEqual({ service: "Please choose what you need help with." });
    }
  });

  it("requires the confirmation to be exactly true", () => {
    for (const bad of [false, null, "true", "on", 1, ["x"]]) {
      expect(errors({ confirm: bad })).toEqual({ confirm: "Please confirm that your message is about our services." });
    }
  });

  it("treats the company as an optional, bounded single line", () => {
    expect(errors({ company: "" })).toEqual({});
    expect(errors({ company: "é".repeat(120) })).toEqual({});
    expect(errors({ company: "a".repeat(121) })).toEqual({ company: "Please keep the company name under 120 characters." });
    expect(Object.keys(errors({ company: "Acme\r\nBcc: x@example.com" }))).toEqual(["company"]);
    expect(errors({ company: ["x"] })).toEqual({}); // non-strings count as empty
    // Fields the form doesn't have are ignored, not stored or emailed
    expect(errors({ tools: "a".repeat(5000), anything: ["else"] })).toEqual({});
  });

  it("accepts personal email addresses", () => {
    for (const email of ["sam.lee@gmail.com", "priya_r+work@yahoo.co.in", "o.connor@proton.me", "jürgen@müller.example"]) {
      expect("email" in errors({ email }), email).toBe(email === "jürgen@müller.example");
    }
  });
});

describe("parity with the front end", () => {
  it("uses the same limits", () => {
    expect({ NAME_MAX, EMAIL_MAX, COMPANY_MAX, MESSAGE_MAX }).toEqual({
      NAME_MAX: front.NAME_MAX,
      EMAIL_MAX: front.EMAIL_MAX,
      COMPANY_MAX: front.COMPANY_MAX,
      MESSAGE_MAX: front.MESSAGE_MAX,
    });
  });

  it.each([
    ["everything missing", { name: "", email: "", message: "", service: "", confirm: false, phone: { digits: "4477", dialCode: "44" } }],
    ["too long", { ...VALID, name: "a".repeat(101), company: "b".repeat(121), message: "c".repeat(5001) }],
    ["bad shapes", { ...VALID, name: "Jane\nDoe", email: "jane@example.c", company: "Acme\nInc" }],
    ["valid", { ...VALID, phone: { digits: "19545592944", dialCode: "1" } }],
  ])("returns the same fields and messages: %s", (_, input) => {
    const server = validateSubmission(ContactSubmission.fromInput(input));
    expect(server).toEqual(front.validateContact(/** @type {import("../../src/utils/contactValidation.ts").ContactInput} */ (input)));
  });

  it("offers the same services, with the same labels, as the form", () => {
    expect(SERVICE_IDS).toEqual([...INQUIRY_SERVICE_IDS]);
    for (const option of INQUIRY_SERVICES.flatMap((group) => group.options)) expect(serviceLabel(option.id)).toBe(option.label);
  });
});
