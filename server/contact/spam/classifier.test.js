import { describe, it, expect } from "vitest";
import { ContactSubmission } from "../submission.js";
import { SolicitationClassifier } from "./classifier.js";
import { messages, previewFixtures } from "./fixtures.js";
import { links, normalizeText, replaceLinks, LINK } from "./normalizer.js";
import { MAX_CREDIT, SpamRules } from "./rules.js";

/**
 * @param {string} message
 * @param {{ input?: Partial<ConstructorParameters<typeof ContactSubmission>[0]>; spam?: Record<string, unknown>;
 *   otherSenders?: number; senderRecent?: number }} [options] spam: overrides, as in the config
 */
function classify(message, { input = {}, spam = {}, otherSenders = 0, senderRecent = 0 } = {}) {
  const submission = new ContactSubmission({
    name: "Jane Doe",
    email: "jane@example.com",
    service: "custom-software",
    message,
    confirmed: true,
    ...input,
  });
  return new SolicitationClassifier(SpamRules.fromConfig(spam)).classify(submission, otherSenders, senderRecent);
}

describe("SolicitationClassifier", () => {
  it.each(Object.entries(messages.genuine))("does not flag a genuine inquiry: %s", (_name, message) => {
    const verdict = classify(message);
    expect(verdict.isSuspected(), `score ${verdict.score}: ${verdict.indicatorIds().join(", ")}`).toBe(false);
    // Not merely under the line: a real prospect should be nowhere near it
    expect(verdict.score, verdict.indicatorIds().join(", ")).toBeLessThanOrEqual(3);
  });

  it.each(Object.entries(messages.solicitation))("flags a solicitation: %s", (_name, message) => {
    const verdict = classify(message);
    expect(verdict.isSuspected(), `score ${verdict.score}: ${verdict.indicatorIds().join(", ")}`).toBe(true);
    expect(verdict.indicators()).not.toEqual([]);
  });

  it("classifies the preview fixtures as labelled", () => {
    const classifier = new SolicitationClassifier(SpamRules.defaults());
    for (const [name, fixture] of Object.entries(previewFixtures)) {
      const verdict = classifier.classify(ContactSubmission.fromInput(fixture.input));
      expect(verdict.isSuspected(), name).toBe(name.startsWith("suspected"));
    }
  });

  it("is not swayed by a keyword alone", () => {
    for (const message of ["We need SEO.", "Is a free trial of the app possible for our team?", "Please send a quote for a marketing dashboard.", "Our website has some issues."]) {
      expect(classify(message).isSuspected(), message).toBe(false);
    }
  });

  it("is deterministic", () => {
    const message = messages.solicitation["seo audit"];
    expect(classify(message)).toEqual(classify(message));
  });

  it("reports why, strongest first", () => {
    const verdict = classify("We are an SEO agency. I noticed your website has errors. Can I send you a free audit?");

    expect(verdict.indicatorIds()).toContain("seo_pitch");
    expect(verdict.indicators()).toContain("Offers a free audit, mockup or proposal");
    const weights = verdict.hits.map((hit) => hit.weight);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });

  it("counts links only against promotional messages", () => {
    const plain = classify("Our current site is https://oldsite.example and we need it rebuilt with online ordering.");
    expect(plain.indicatorIds()).not.toContain("links_with_promo");

    const promo = classify("We offer SEO services. See https://agency.example");
    expect(promo.indicatorIds()).toContain("links_with_promo");
  });

  it("counts links and spots shorteners", () => {
    const four = classify("See https://a.example, http://b.example, www.c.example and d-site.com for what we want.");
    expect(four.indicatorIds()).toContain("several_links");
    expect(four.indicatorIds()).toContain("too_many_links");

    expect(classify("Details: https://bit.ly/abc123 thanks").indicatorIds()).toContain("short_link");
    expect(classify("Details: https://shop.example/x?utm_source=mail thanks").indicatorIds()).toContain("short_link");
    // An email address is not a link
    expect(classify("Write to me at owner@smallshop.com about an inventory app please.").indicatorIds()).toEqual([]);
  });

  it("defeats spacing, accents and look-alikes with normalization", () => {
    expect(normalizeText("S.E.O  services\tand b a c k l i n k s")).toBe("seo services and backlinks");
    expect(normalizeText("ＳＥＯ sеrviсes")).toBe("seo services"); // full-width, Cyrillic е and с
    expect(normalizeText("fr\u200Bee tri\u00ADal")).toBe("free trial");
    expect(normalizeText("Don’t miss our clínica!")).toBe("dont miss our clinica");
    expect(normalizeText("See https://x.example/a?b=1 now")).toBe("see urltoken now");
  });

  it("raises the score for repeats from history", () => {
    const message = "Hello, I would like to talk about a project for my company.";
    expect(classify(message).score).toBe(0);
    expect(classify(message, { otherSenders: 2 }).indicatorIds()).toContain("repeated_message");
    expect(classify(message, { senderRecent: 2 }).indicatorIds()).toContain("repeat_sender");
    expect(classify(message, { senderRecent: 1 }).indicatorIds()).not.toContain("repeat_sender");
  });

  it("flags blocked senders whatever they say", () => {
    const spam = { blocked_senders: ["Pitch@Agency.example", "@bulk.example"] };
    const message = "We need a booking system for our clinic. Could you send a quote?";

    expect(classify(message, { input: { email: "pitch@agency.example" }, spam }).isSuspected()).toBe(true);
    expect(classify(message, { input: { email: "anyone@bulk.example" }, spam }).isSuspected()).toBe(true);
    expect(classify(message, { input: { email: "anyone@mail.bulk.example" }, spam }).isSuspected(), "subdomains too").toBe(true);
    expect(classify(message, { input: { email: "other@agency.example" }, spam }).isSuspected()).toBe(false);
    expect(classify(message, { input: { email: "someone@notbulk.example" }, spam }).isSuspected()).toBe(false);
  });

  it("takes blocked terms and extra phrases from the config", () => {
    const verdict = classify("Try our new VAPE flavours today", { spam: { blocked_terms: ["vape"] } });
    expect(verdict.isSuspected()).toBe(true);
    expect(verdict.indicatorIds()).toContain("blocked_term");

    const phrase = classify("We sell press-release distribution.", { spam: { phrases: { "Press release distribution": 9 } } });
    expect(phrase.isSuspected()).toBe(true);
    expect(phrase.indicators()).toContain("Listed phrase: press release distribution");
  });

  it("takes the threshold and weights from the config", () => {
    const message = "We are an SEO agency. Can I send you a free audit?";
    expect(classify(message).isSuspected()).toBe(true);
    expect(classify(message, { spam: { threshold: 50 } }).isSuspected()).toBe(false);
    expect(classify(message, { spam: { threshold: 50 } }).threshold).toBe(50);

    const muted = classify(message, { spam: { weights: { free_offer: 0, seo_pitch: 1 } } });
    expect(muted.indicatorIds()).not.toContain("free_offer");
    expect(muted.score).toBeLessThan(classify(message).score);
  });

  it("lets genuine signals lower a score, but only so far", () => {
    // Stuffing a pitch with "we need" phrases must not rescue it
    const pitch = messages.solicitation["seo audit"];
    const stuffed = `${pitch} We need a quote for our current process. Could you send a proposal for our existing workflow? How much would it cost? I am interested in discussing a project similar to yours.`;
    expect(classify(stuffed).isSuspected()).toBe(true);
    expect(classify(stuffed).score).toBeGreaterThanOrEqual(classify(pitch).score - MAX_CREDIT);
  });

  it("considers the sender's name and company", () => {
    const verdict = classify("Hello, please contact me about your services.", { input: { company: "TopRank SEO Marketing" } });
    expect(verdict.indicatorIds()).toContain("vendor_name");
  });

  it("compiles every rule, with unique ids", () => {
    for (const rules of [SpamRules.defaults().patterns, SpamRules.defaults().senderPatterns]) {
      for (const rule of rules) {
        expect(rule.pattern, rule.id).toBeInstanceOf(RegExp);
        expect(() => rule.pattern.test("sample text"), rule.id).not.toThrow();
      }
    }
    const ids = SpamRules.defaults().patterns.map((rule) => rule.id);
    expect(ids, "rule ids are unique").toEqual([...new Set(ids)]);
  });
});

describe("behaviour signals", () => {
  // Neutral on purpose: no rule raises or credits it, so only the signal counts
  const message = "Hello, please get in touch.";
  const classifier = new SolicitationClassifier(SpamRules.defaults());
  const submission = new ContactSubmission({ name: "Jane Doe", email: "jane@example.com", message, confirmed: true });

  it("flags a filled honeypot outright", () => {
    const verdict = classifier.classify(submission, 0, 0, { honeypot: true });
    expect(verdict.isSuspected()).toBe(true);
    expect(verdict.score).toBe(SpamRules.DEFAULT_THRESHOLD);
    expect(verdict.indicatorIds()).toEqual(["honeypot"]);
  });

  it("weighs a too-fast submission without flagging it alone", () => {
    const verdict = classifier.classify(submission, 0, 0, { tooFast: true });
    expect(verdict.indicatorIds()).toEqual(["too_fast"]);
    expect(verdict.score).toBe(3);
    expect(verdict.isSuspected()).toBe(false);
  });
});

describe("SpamRules.fromConfig", () => {
  it("cleans blocklists and keeps the first of duplicates", () => {
    const rules = SpamRules.fromConfig({ blocked_senders: [" @@Bulk.Example ", "bulk.example", ""], blocked_terms: "  Cheap  V.I.A.G.R.A " });
    expect(rules.blockedSenders).toEqual(["bulk.example"]);
    expect(rules.blockedTerms).toEqual(["cheap viagra"]);
  });

  it("casts numbers like PHP and keeps the limits in range", () => {
    const rules = SpamRules.fromConfig({ threshold: "0", max_links: -2, weights: { too_fast: "5" } });
    expect(rules.threshold).toBe(1);
    expect(rules.maxLinks).toBe(0);
    expect(rules.signals.too_fast.weight).toBe(5);
    // Signals that flag outright take the threshold
    expect(SpamRules.fromConfig({ threshold: 9 }).signals.honeypot.weight).toBe(9);
  });
});

describe("normalizeText", () => {
  it("lower-cases, folds accents and collapses everything else to single spaces", () => {
    expect(normalizeText("  Ça   coûte 50€ — 20% OFF!!  ")).toBe("ca coute 50$ 20% off");
    expect(normalizeText("Straße, Œuvre, Ærø")).toBe("strasse oeuvre aero");
  });

  it("removes apostrophes before splitting words", () => {
    expect(normalizeText("We're sure you`ll like it, I'm told")).toBe("were sure youll like it im told");
  });

  it("joins letters spaced out to dodge filters, but not real one-letter words", () => {
    expect(normalizeText("c a s i n o")).toBe("casino");
    expect(normalizeText("I need a b")).toBe("i need a b");
    expect(normalizeText("a b")).toBe("a b");
  });

  it("replaces links but not email addresses", () => {
    expect(normalizeText("Mail owner@shop.com or visit shop.com/menu")).toBe(`mail owner shop com or visit ${LINK}`);
    expect(normalizeText("")).toBe("");
  });

  it("finds and replaces links as written", () => {
    const text = "See https://A.example/x, www.b.example and c.io. Mail me@d.com";
    expect(links(text)).toEqual(["https://A.example/x,", "www.b.example", "c.io"]);
    expect(replaceLinks(text, (link) => `<${link.length}>`)).toBe("See <20> <13> and <4>. Mail me@d.com");
  });
});
