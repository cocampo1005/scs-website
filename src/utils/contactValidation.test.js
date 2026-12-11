import { describe, expect, it } from "vitest";
import { INQUIRY_SERVICE_IDS } from "../content/contactForm";
import { isEmail, validateContact, validatePhone } from "./contactValidation";

const valid = {
  name: "Jane Rivera",
  email: "jane@company.com",
  message: "We schedule intake over text messages.",
  service: "internal-tools",
  confirm: true,
};

describe("validatePhone", () => {
  it("treats an empty number or a bare country code as not provided", () => {
    expect(validatePhone({ digits: "", dialCode: "1" })).toBeNull();
    expect(validatePhone({ digits: "44", dialCode: "44" })).toBeNull();
    expect(validatePhone()).toBeNull();
  });

  it("requires 11 digits for North American numbers", () => {
    expect(validatePhone({ digits: "19545592944", dialCode: "1" })).toBeNull();
    expect(validatePhone({ digits: "1954559294", dialCode: "1" })).toMatch(/complete phone number/);
  });

  it("accepts international numbers that are not 10 local digits", () => {
    expect(validatePhone({ digits: "447700900123", dialCode: "44" })).toBeNull(); // UK mobile
    expect(validatePhone({ digits: "34612345678", dialCode: "34" })).toBeNull(); // Spain, 9 local digits
    expect(validatePhone({ digits: "573001234567", dialCode: "57" })).toBeNull(); // Colombia
    expect(validatePhone({ digits: "4930123456789", dialCode: "49" })).toBeNull(); // Germany, 11 local digits
  });

  it("rejects numbers that are too short or longer than E.164 allows", () => {
    expect(validatePhone({ digits: "44123", dialCode: "44" })).not.toBeNull();
    expect(validatePhone({ digits: "4412345678901234", dialCode: "44" })).not.toBeNull();
  });
});

describe("validateContact", () => {
  it("passes a complete submission", () => {
    expect(validateContact(valid)).toEqual({});
  });

  it("flags each missing or invalid field", () => {
    const errors = validateContact({
      name: " ",
      email: "jane@",
      message: "short",
      phone: { digits: "1954", dialCode: "1" },
    });
    expect(Object.keys(errors).sort()).toEqual(["confirm", "email", "message", "name", "phone", "service"]);
  });

  it("requires one of the listed services", () => {
    for (const id of INQUIRY_SERVICE_IDS) expect(validateContact({ ...valid, service: id })).toEqual({});
    expect(validateContact({ ...valid, service: "" }).service).toBe("Please choose what you need help with.");
    expect(validateContact({ ...valid, service: "seo-services" }).service).toBeDefined();
  });

  it("requires the confirmation to be ticked", () => {
    expect(validateContact({ ...valid, confirm: false }).confirm).toBe("Please confirm that your message is about our services.");
    expect(validateContact({ ...valid, confirm: "true" }).confirm).toBeDefined();
  });

  it("keeps the company optional, bounded and on one line", () => {
    expect(validateContact({ ...valid, company: "" })).toEqual({});
    expect(validateContact({ ...valid, company: "é".repeat(120) })).toEqual({});
    expect(validateContact({ ...valid, company: "a".repeat(121) }).company).toMatch(/under 120/);
    expect(validateContact({ ...valid, company: "Acme\nBcc: x@y.com" }).company).toBeDefined();
  });

  it("accepts personal email addresses and leaves the phone optional", () => {
    expect(validateContact({ ...valid, email: "sam.lee+work@gmail.com" })).toEqual({});
    expect(validateContact({ ...valid, phone: { digits: "1", dialCode: "1" } })).toEqual({});
  });

  it("checks email format", () => {
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("a@b")).toBe(false);
    expect(isEmail("a b@c.com")).toBe(false);
    expect(isEmail(`${"a".repeat(250)}@b.com`)).toBe(false);
  });

  it("applies the server's length limits and rejects line breaks in the name", () => {
    expect(validateContact({ ...valid, name: "é".repeat(100) })).toEqual({});
    expect(validateContact({ ...valid, name: "é".repeat(101) }).name).toMatch(/under 100/);
    expect(validateContact({ ...valid, message: "a".repeat(5001) }).message).toMatch(/under 5,000/);
    expect(validateContact({ ...valid, name: "Jane\r\nBcc: x@y.com" }).name).toBe("Please enter your name.");
  });
});
