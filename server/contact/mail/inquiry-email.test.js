import { describe, it, expect } from "vitest";
import { JSDOM } from "jsdom";
import { ContactSubmission } from "../submission.js";
import { SolicitationClassifier } from "../spam/classifier.js";
import { SpamRules } from "../spam/rules.js";
import { TurnstileResult } from "../turnstile.js";
import { EMAIL_FIXTURES } from "./fixtures.js";
import { InquiryEmail } from "./inquiry-email.js";
import { EmailKit } from "./template/kit.js";
import { EmailTheme } from "./template/theme.js";

// Port of server/tests/InquiryEmailTest.php

const T0 = 1_800_000_000;

/**
 * @param {Record<string, unknown>} [input]
 * @param {TurnstileResult | null} [turnstile]
 * @param {string} [prefix]
 */
function compose(input = {}, turnstile = null, prefix = "") {
  const submission = ContactSubmission.fromInput({
    name: "Jane Doe",
    email: "jane@example.com",
    company: "Acme Clinic",
    service: "custom-software",
    message: "We need a booking system.\n\nIt should send reminders.",
    phone: { digits: "13055550142", dialCode: "1", display: "+1 (305) 555-0142" },
    confirm: true,
    ...input,
  });
  const email = new InquiryEmail(new EmailKit(EmailTheme.solidCodeSolutions("https://solidcodesolutionsllc.com")), "America/New_York", prefix);

  return email.compose({
    submission,
    verdict: new SolicitationClassifier(SpamRules.defaults()).classify(submission),
    turnstile: turnstile ?? TurnstileResult.passed("solidcodesolutionsllc.com", "contact"),
    reference: "SCS-20270115-ABC123",
    receivedAt: T0,
    sourceOrigin: "https://solidcodesolutionsllc.com",
  });
}

const pitch = () => /** @type {string} */ (EMAIL_FIXTURES["suspected-solicitation"].input.message);

/** @param {string} html */
const parse = (html) => new JSDOM(html).window.document;

/**
 * @param {string} html
 * @returns {string[]}
 */
const hrefs = (html) => [...new Set(Array.from(parse(html).querySelectorAll("a[href]"), (a) => /** @type {string} */ (a.getAttribute("href"))))];

/** The body's text with whitespace runs collapsed, like the PHP test's textContent */
const bodyText = (/** @type {string} */ html) => (parse(html).body.textContent ?? "").replace(/\s+/g, " ").trim();

/** @param {string} value */
const bytes = (value) => new TextEncoder().encode(value).length;

describe("InquiryEmail", () => {
  // --- Subject lines -------------------------------------------------------

  it("subject names the service and the sender", () => {
    expect(compose().subject).toBe("[SCS] New Project Inquiry | Custom Software | Jane Doe");
    expect(compose({ service: "website", name: "John Smith" }).subject).toBe("[SCS] New Project Inquiry | Website Development | John Smith");
    expect(compose({ service: "not-sure" }, null, "[staging] ").subject).toBe("[staging] [SCS] New Project Inquiry | General | Jane Doe");
  });

  it("solicitations get the filterable subject", () => {
    expect(compose({ message: pitch() }).subject).toBe("[SCS POSSIBLE SPAM] Contact Form Submission | Jane Doe");
  });

  it("subject is one bounded line", () => {
    const subject = compose({ name: "Wolfeschlegelstein ".repeat(5) + "x" }).subject;
    expect(Array.from(subject).length).toBeLessThanOrEqual(150);
    expect(subject.endsWith("…")).toBe(true);
    expect(subject.startsWith("[SCS] New Project Inquiry | Custom Software | Wolfeschlegelstein")).toBe(true);

    // The validator rejects these long before this point; the template still must not pass them on
    const hostile = compose({ name: "Jane\r\nBcc: victim@example.com\u2028X-Injected: 1" });
    expect(hostile.subject).not.toMatch(/[\r\n\u2028\u2029]/u);
    expect(hostile.replyToName).not.toMatch(/[\r\n]/);
  });

  it("keeps international names", () => {
    const msg = compose({ name: "Zoë Ångström-Nuñez 山田太郎", company: "Ødegård & Søn A/S" });
    expect(msg.subject).toBe("[SCS] New Project Inquiry | Custom Software | Zoë Ångström-Nuñez 山田太郎");
    expect(msg.htmlBody).toContain("Zoë Ångström-Nuñez 山田太郎");
    expect(msg.htmlBody).toContain("Ødegård &amp; Søn A/S");
    expect(msg.textBody).toContain("Company: Ødegård & Søn A/S");
  });

  // --- Reply-To and recipients ---------------------------------------------

  it("reply-to is the sender and the message carries no recipient", () => {
    const msg = compose();
    expect(msg.replyToAddress).toBe("jane@example.com");
    expect(msg.replyToName).toBe("Jane Doe");
    // From and To are the transport's, from server configuration: a message cannot name them
    expect(Object.keys(msg)).toEqual(["subject", "textBody", "replyToAddress", "replyToName", "htmlBody"]);
  });

  // --- Content -------------------------------------------------------------

  it("shows every section of a legitimate inquiry", () => {
    const text = bodyText(/** @type {string} */ (compose().htmlBody));

    for (const expected of [
      "Solid Code Solutions",
      "New Project Inquiry",
      "Jane Doe from Acme Clinic sent a new inquiry through the website: Custom software application.",
      "Inquiry overview",
      "Name Jane Doe",
      "Company Acme Clinic",
      "Service Custom software application",
      "Submitted Fri, Jan 15, 2027 at 3:00 AM EST",
      "Reference SCS-20270115-ABC123",
      "Contact information",
      "jane@example.com",
      "+1 (305) 555-0142",
      "wa.me/13055550142",
      "Project details",
      "We need a booking system.",
      "It should send reminders.",
      "Reply to Inquiry",
      "Contact via WhatsApp",
      "Call Sender",
      "Submission verification",
      'Verified by Cloudflare (solidcodesolutionsllc.com, action "contact")',
      "Project inquiry",
      "0 (flagged at 6 or more)",
      "Solid Code Solutions LLC",
      "Generated by the contact form on solidcodesolutionsllc.com.",
    ]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain("Suspected");
  });

  it("quick actions point where they say", () => {
    expect(hrefs(/** @type {string} */ (compose().htmlBody))).toEqual([
      "https://solidcodesolutionsllc.com",
      "mailto:jane@example.com?subject=Re%3A%20Your%20inquiry%20to%20Solid%20Code%20Solutions",
      "tel:+13055550142",
      "https://wa.me/13055550142",
    ]);
  });

  it("leaves out what was not provided", () => {
    const msg = compose({ company: "", phone: null });
    const html = /** @type {string} */ (msg.htmlBody);

    for (const absent of ["Company", "Phone", "WhatsApp", "Call Sender", "tel:", "wa.me"]) {
      expect(html).not.toContain(absent);
      expect(msg.textBody).not.toContain(absent);
    }
    expect(html).toContain("Reply to Inquiry");
    expect(html).toContain("Jane Doe sent a new inquiry");
    expect(hrefs(html), "the site and the reply link only").toHaveLength(2);
  });

  it("keeps paragraphs and line breaks", () => {
    const msg = compose({ message: "First line\nSecond line\n\nNew paragraph" });
    expect(msg.htmlBody).toContain("First line<br>\nSecond line<br>\n<br>\nNew paragraph");
    expect(msg.textBody).toContain("PROJECT DETAILS\nFirst line\nSecond line\n\nNew paragraph\n");
  });

  it("long messages and unbroken strings can wrap", () => {
    const msg = compose(EMAIL_FIXTURES["inquiry-long-message"].input);
    const html = /** @type {string} */ (msg.htmlBody);

    expect(html).toContain("PM-2026-NORTHEAST-BLDG0417-UNIT22B-HVAC-EMERGENCY-AFTERHOURS-0000183742");
    expect(html).toContain("Thanks for reading all of this,");
    expect(html).toMatch(/word-break:break-word;overflow-wrap:anywhere;">Hi Christian,/);
    expect(html).toContain("table-layout:fixed");
    // Gmail clips messages over 102 KB
    expect(bytes(html)).toBeLessThan(60_000);
  });

  it("the plain-text alternative is complete", () => {
    const text = compose().textBody;

    expect(text).toBe(`NEW PROJECT INQUIRY
Jane Doe from Acme Clinic sent a new inquiry through the website: Custom software application.

INQUIRY OVERVIEW
Name: Jane Doe
Company: Acme Clinic
Service: Custom software application
Submitted: Fri, Jan 15, 2027 at 3:00 AM EST
Reference: SCS-20270115-ABC123

CONTACT INFORMATION
Email: jane@example.com
Phone: +1 (305) 555-0142
WhatsApp: https://wa.me/13055550142

PROJECT DETAILS
We need a booking system.

It should send reminders.

SUBMISSION VERIFICATION
Turnstile: Verified by Cloudflare (solidcodesolutionsllc.com, action "contact")
Classification: Project inquiry
Spam score: 0 (flagged at 6 or more)
Indicators: None

--
Generated by the contact form on https://solidcodesolutionsllc.com.
Replying to this email answers the sender directly.
Solid Code Solutions LLC · https://solidcodesolutionsllc.com
`);
    expect(text).not.toContain("<");
  });

  // --- Injection -----------------------------------------------------------

  it("user content is never markup", () => {
    const attack = '<script>alert(1)</script><img src=x onerror=alert(2)><a href="https://evil.example">click</a>"\'&';
    const msg = compose({
      name: 'Eve <b>Bold</b> "Quote"',
      company: '<iframe src="https://evil.example"></iframe>',
      message: "Hello there, this is a test.\n" + attack + "\n</td></tr></table><style>*{display:none}</style>",
      email: 'eve"onmouseover=alert(4)@example.com',
    });
    const html = /** @type {string} */ (msg.htmlBody);
    const doc = parse(html);

    expect(doc.querySelectorAll("script, iframe, svg, b, form, object, embed, link, base")).toHaveLength(0);
    expect(doc.querySelectorAll("img"), "only the logo").toHaveLength(1);
    expect(doc.querySelector("img")?.getAttribute("src")).toBe("https://solidcodesolutionsllc.com/email/scs-logo.png");
    expect(doc.querySelectorAll("style"), "only the template's own").toHaveLength(1);
    const handlers = Array.from(doc.querySelectorAll("*")).flatMap((el) => Array.from(el.attributes).filter((a) => a.name.startsWith("on")));
    expect(handlers, "no event handlers").toHaveLength(0);
    for (const href of hrefs(html)) {
      expect(href).not.toContain("evil.example");
      expect(href).toMatch(/^(https:\/\/solidcodesolutionsllc\.com$|https:\/\/wa\.me\/\d+$|mailto:|tel:\+\d+$)/);
    }
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Eve &lt;b&gt;Bold&lt;/b&gt; &quot;Quote&quot;");
    // The text part shows exactly what was typed
    expect(msg.textBody).toContain(attack);
  });

  it("the reply link cannot be extended through the address", () => {
    // Valid per RFC 5322, and would add a recipient if dropped into a mailto: as is
    const href = hrefs(/** @type {string} */ (compose({ email: "eve?cc=victim@elsewhere.example&x@example.com", phone: null }).htmlBody))[1];
    expect(href.startsWith("mailto:eve%3Fcc%3Dvictim%40elsewhere.example%26x@example.com?subject=")).toBe(true);
  });

  it("never embeds images or attachments from the message", () => {
    const msg = compose({ message: "Our logo is at https://cdn.example/logo.png and the brief is https://files.example/brief.pdf please look." });
    const html = /** @type {string} */ (msg.htmlBody);
    expect(parse(html).querySelectorAll("img")).toHaveLength(1);
    expect(hrefs(html).join(" ")).not.toContain("cdn.example");
  });

  // --- Suspected solicitations ---------------------------------------------

  it("the solicitation variant warns and shows why", () => {
    const msg = compose({ message: pitch(), name: "David Miller", company: "RankBoost Digital Marketing" });
    const text = bodyText(/** @type {string} */ (msg.htmlBody));

    for (const expected of [
      "Suspected Solicitation",
      "Flagged",
      "This looks like an unsolicited sales or marketing message.",
      "messages scoring 6 or more are flagged",
      "SEO services pitch",
      "Offers a free audit, mockup or proposal",
      "Message as received",
      "Hello Business Owner,",
      "Reply YES and I will share our price list.",
      "Reply to sender",
      "Suspected solicitation",
      "Nothing was discarded.",
    ]) {
      expect(text).toContain(expected);
    }
    for (const absent of ["New Project Inquiry", "Reply to Inquiry", "Contact via WhatsApp", "Call Sender"]) {
      expect(text).not.toContain(absent);
    }
    expect(msg.textBody).toContain("SUSPECTED SOLICITATION\n");
    expect(msg.textBody).toContain("Indicators: SEO services pitch; ");
  });

  it("suspicious links are never clickable", () => {
    const msg = compose({ message: pitch(), company: "Visit rankboost-digital.com and www.spam-tools.example" });
    const html = /** @type {string} */ (msg.htmlBody);

    // Nothing the sender supplied is a link: only the site, and a reply to the address they gave
    expect(hrefs(html)).toEqual([
      "https://solidcodesolutionsllc.com",
      "mailto:jane@example.com?subject=Re%3A%20Your%20inquiry%20to%20Solid%20Code%20Solutions",
    ]);
    // And nothing is left for a mail client to auto-link
    for (const part of [html, msg.textBody]) {
      expect(part).toContain("hxxps://rankboost-digital[.]example/portfolio?utm_source=contact");
      expect(part).toContain("hxxp://bit[.]ly/3xAmPlE");
      expect(part).toContain("rankboost-digital[.]com");
      expect(part).toContain("www[.]spam-tools[.]example");
      expect(part).not.toContain("https://rankboost");
      expect(part).not.toContain("bit.ly");
      expect(part).not.toContain("wa.me");
      expect(part).not.toContain("tel:");
    }
  });

  it("links in a genuine inquiry are left as typed", () => {
    const msg = compose({ message: "Our current site is https://oldsite.example and we need it rebuilt." });
    const html = /** @type {string} */ (msg.htmlBody);
    expect(html).toContain("https://oldsite.example");
    expect(html + msg.textBody).not.toContain("hxxp");
    expect(hrefs(html), "shown, but not turned into a link by us").not.toContain("https://oldsite.example");
  });

  // --- Verification details ------------------------------------------------

  it("says when a development test key was used", () => {
    const msg = compose({}, TurnstileResult.passed("example.com", "", true));
    expect(msg.textBody).toContain("Turnstile: Passed with a Cloudflare TEST key (development only)");
    expect(msg.htmlBody).toContain("TEST key");
  });

  // --- Email-client constraints --------------------------------------------

  it("is built for mail clients, not browsers", () => {
    for (const html of [/** @type {string} */ (compose().htmlBody), /** @type {string} */ (compose({ message: pitch() }).htmlBody)]) {
      const doc = parse(html);

      expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
      expect(doc.querySelectorAll("script, link, video, audio, form, input, button")).toHaveLength(0);
      expect(html).not.toMatch(/@import|@font-face|url\(|display:\s*(grid|flex)|position:\s*(fixed|absolute)|var\(--|\bclass="[^"]*\b(flex|grid|p-\d|text-)/i);
      expect(html).not.toContain("rgba(");

      // Layout tables are presentational, and every one carries its own background
      const tables = doc.querySelectorAll("table");
      expect(tables.length).toBeGreaterThan(5);
      for (const table of tables) {
        expect(table.getAttribute("role")).toBe("presentation");
      }
      expect(doc.querySelector("body > table")?.getAttribute("bgcolor")).toBe("#08060d");

      // Dark by design, declared so clients don't invert it
      expect(doc.querySelector('meta[name="color-scheme"]')?.getAttribute("content")).toBe("dark");

      // The one image has dimensions and alt text, and loads over HTTPS
      const img = /** @type {HTMLImageElement} */ (doc.querySelector("img"));
      expect(img.getAttribute("alt")).toBe("Solid Code Solutions logo");
      expect(img.getAttribute("width")).toBe("44");
      expect(img.getAttribute("src")?.startsWith("https://")).toBe(true);

      // Every link is absolute and none is a tracker
      for (const href of hrefs(html)) {
        expect(href).toMatch(/^(https:\/\/|mailto:|tel:)/);
      }
      // Gradients sit on a solid fallback
      expect(html.match(/background-color:#[0-9a-f]{6};background-image:linear-gradient/g)?.length ?? 0).toBe(html.split("background-image:linear-gradient").length - 1);
      // No line is long enough to be broken mid-tag by a mail server
      for (const line of html.split("\n")) {
        expect(bytes(line)).toBeLessThan(990);
      }
    }
  });

  it("theme and kit are not tied to this site", () => {
    const theme = new EmailTheme({
      brandName: "Other Client",
      legalName: "Other Client Inc.",
      siteUrl: "https://other.example",
      logoUrl: "https://other.example/logo.png",
      colors: EmailTheme.solidCodeSolutions("https://x.example").colors,
      fonts: EmailTheme.solidCodeSolutions("https://x.example").fonts,
    });
    const kit = new EmailKit(theme);
    const html = kit.document(
      "Subject",
      "Preheader",
      EmailKit.html(
        kit.card("brand", kit.header("Eyebrow", "Title", "Summary <not markup>"), kit.section("Rows", kit.rows({ A: "B & C" }))).html,
        kit.footer("A line").html,
      ),
    );

    expect(html).toContain("Other Client Inc.");
    expect(html).toContain("https://other.example/logo.png");
    expect(html).toContain("Summary &lt;not markup&gt;");
    expect(html).toContain("B &amp; C");
    expect(html).not.toContain("Solid Code");
  });
});
