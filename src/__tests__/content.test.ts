import { describe, expect, it } from "vitest";
import { CASE_STUDIES, RETIRED_SLUGS, SOFTWARE_CASES, WEBSITE_CASES, slugForLegacyKey } from "../content/work";
import {
  ABOUT_DIFFERENTIATORS,
  APPLICATION_TYPES,
  CONTACT_FAQ,
  DIFFERENTIATORS,
  MISSION,
  PROCESS,
  SERVICES,
  SERVICE_FAQ,
  VISION,
} from "../content/services";
import { COMPANY_DESCRIPTION, CONTACT, TAGLINE } from "../content/site";
import { similarProjectMessage } from "../utils/similarProjectLinks";

// Percentages and multipliers such as "-75%" or "+5.5×" need a cited source
// before they can appear on the site.
const QUANTITATIVE_CLAIM = /[+\-−]?\d+(\.\d+)?\s?(%|×|x\b)/;
// Drafting placeholders must never ship
const PLACEHOLDER = /\[(Confirm|Add|YOUR)[^\]]*\]/i;
// Claims that need evidence or an agreement before they can be published
// (saying we make no guarantees is fine; promising one is not)
const UNVERIFIED = /\b(we guarantee|guaranteed|certified|ISO ?\d|SOC ?2|HIPAA|GDPR|testimonial|\d+\+? (clients|years))\b/i;

const text = (value: unknown) => JSON.stringify(value);

describe("case studies", () => {
  it("have unique slugs and legacy keys", () => {
    const slugs = CASE_STUDIES.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const keys = CASE_STUDIES.flatMap((c) => c.legacyKeys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("map every old /projects?case= key to its new page", () => {
    expect(slugForLegacyKey("cat-solutions-305")).toBe("meowmax");
    for (const c of CASE_STUDIES) for (const key of c.legacyKeys) expect(slugForLegacyKey(key)).toBe(c.slug);
    expect(slugForLegacyKey("nope")).toBeUndefined();
  });

  it("describe outcomes instead of unverified metrics", () => {
    for (const c of CASE_STUDIES) {
      expect(c.outcomes.length, c.slug).toBeGreaterThan(0);
      expect(text([c.outcomes, c.benefit, c.highlights]), c.slug).not.toMatch(QUANTITATIVE_CLAIM);
    }
  });

  it("give every screenshot a text alternative and every walkthrough screen a title", () => {
    for (const c of CASE_STUDIES) {
      const images = [c.cover, ...c.keyScreens.map((k) => k.image), ...c.tour.flatMap((g) => g.images)];
      for (const img of images) expect(img.alt.trim(), `${c.slug}: ${img.src}`).not.toBe("");
      expect(c.tour.length, c.slug).toBeGreaterThan(0);
      for (const g of c.tour) expect(g.images.length, `${c.slug}: ${g.title}`).toBeGreaterThan(0);
    }
  });

  it("tell the full story: challenge, approach, what we built, features and benefit", () => {
    for (const c of CASE_STUDIES) {
      expect(c.problem.points.length, c.slug).toBeGreaterThan(0);
      expect(c.approach.text, c.slug).not.toBe("");
      expect(c.built.points.length, c.slug).toBeGreaterThan(0);
      expect(c.highlights.length, c.slug).toBeGreaterThanOrEqual(3);
      expect(c.benefit, c.slug).not.toBe("");
    }
  });

  it("lead with software before websites", () => {
    const firstWebsite = CASE_STUDIES.findIndex((c) => c.kind === "website");
    expect(CASE_STUDIES.slice(firstWebsite).every((c) => c.kind === "website")).toBe(true);
    // Client work first; SolidBooks is our own system and follows it
    expect(SOFTWARE_CASES.map((c) => c.slug)).toEqual(["street-cat-clinic", "meowmax", "solidbooks"]);
  });

  it("no longer lists ELC Real Estate", () => {
    expect(text(CASE_STUDIES)).not.toMatch(/ELC|elchomes/);
  });

  it("shows the four custom-coded websites, in order", () => {
    expect(WEBSITE_CASES.map((c) => c.slug)).toEqual(["weston-international-realty", "mercury-arts-press", "aronson-estates", "bci-insurance"]);
    for (const slug of RETIRED_SLUGS) expect(CASE_STUDIES.some((c) => c.slug === slug), slug).toBe(false);
  });

  it("keeps planned work apart from what is built", () => {
    for (const c of WEBSITE_CASES) {
      expect(c.status, c.slug).toBeDefined();
      expect(c.status!.built.length, c.slug).toBeGreaterThan(0);
      // Every website is live and links to itself; anything unlaunched would carry no link
      if (c.status!.launched) expect(c.links?.[0]?.url, c.slug).toMatch(/^https:\/\//);
      else expect(c.links, c.slug).toBeUndefined();
    }
    // Not built yet: the portal for Aronson Estates; form delivery and PDF documents for BCI Insurance
    const aronson = WEBSITE_CASES.find((c) => c.slug === "aronson-estates")!;
    expect(text(aronson.status!.planned)).toMatch(/Administrative portal/);
    expect(text(aronson.status!.built)).not.toMatch(/portal/i);
    const bci = WEBSITE_CASES.find((c) => c.slug === "bci-insurance")!;
    expect(bci.status!.launched).toBe(true);
    expect(text(bci.status!.planned)).toMatch(/PDF/);
    expect(text([bci.status!.built, bci.outcomes, bci.built])).not.toMatch(/generat|PDFs? (are|is)/i);
    for (const c of [aronson, bci]) {
      for (const h of c.highlights.filter((h) => /portal|PDF|delivery/i.test(h.title))) expect(h.title, c.slug).toMatch(/\(planned\)$/);
    }
  });
});

describe("similar-project messages", () => {
  it("name the project and what kind of work it was", () => {
    const scc = CASE_STUDIES.find((c) => c.slug === "street-cat-clinic")!;
    expect(similarProjectMessage(scc)).toBe(
      "Hello, I'm interested in discussing a custom software project similar to the Street Cat Clinic records management platform. I'd like to learn more about what you could build for our business.",
    );
    const site = CASE_STUDIES.find((c) => c.kind === "website")!;
    expect(similarProjectMessage(site)).toMatch(/a website project similar to the/);
    expect(similarProjectMessage(undefined, "MeowMax")).toMatch(/similar to MeowMax/);
    expect(similarProjectMessage(undefined)).toMatch(/one of your featured projects/);
  });
});

describe("services and positioning", () => {
  it("promote exactly two services, custom software first", () => {
    expect(SERVICES.map((s) => [s.id, s.tier])).toEqual([
      ["custom", "primary"],
      ["websites", "secondary"],
    ]);
  });

  it("never positions automation, integrations, modernization or support as a service", () => {
    const standalone = /(automation|integration|moderni[sz]ation|maintenance|support) (service|&|and)/i;
    expect(text([SERVICES, APPLICATION_TYPES, DIFFERENTIATORS, ABOUT_DIFFERENTIATORS, TAGLINE, COMPANY_DESCRIPTION])).not.toMatch(standalone);
    for (const s of SERVICES) expect(s.title).not.toMatch(/automation|integration|moderni/i);
  });

  it("presents the phone as a phone, not WhatsApp", () => {
    expect(CONTACT.phoneTel).toMatch(/^tel:\+\d+$/);
    expect(text(CONTACT)).not.toMatch(/whatsapp|wa\.me/i);
  });

  it("offers six kinds of application and five process stages", () => {
    expect(APPLICATION_TYPES).toHaveLength(6);
    expect(PROCESS.map((p) => p.step)).toEqual(["Discover", "Design", "Build", "Test & refine", "Launch & evolve"]);
  });
});

describe("site copy", () => {
  const all = [CASE_STUDIES, SERVICES, APPLICATION_TYPES, DIFFERENTIATORS, ABOUT_DIFFERENTIATORS, MISSION, VISION, PROCESS, SERVICE_FAQ, CONTACT_FAQ];

  it("makes no unsourced quantitative claims", () => {
    expect(text([SERVICES, APPLICATION_TYPES, DIFFERENTIATORS, ABOUT_DIFFERENTIATORS, MISSION, VISION, PROCESS, SERVICE_FAQ, CONTACT_FAQ])).not.toMatch(QUANTITATIVE_CLAIM);
  });

  it("no longer offers WordPress or page-builder work", () => {
    expect(text([...all, COMPANY_DESCRIPTION, TAGLINE])).not.toMatch(/wordpress|elementor|woocommerce|page-builder site|theme-based/i);
  });

  it("contains no drafting placeholders", () => {
    expect(text(all)).not.toMatch(PLACEHOLDER);
  });

  it("makes no guarantees, certification or testimonial claims", () => {
    expect(text(all)).not.toMatch(UNVERIFIED);
  });
});
