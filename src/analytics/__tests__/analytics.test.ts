import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyticsActive, setAnalyticsConsent, track, trackPageView } from "../analytics";
import { analyticsConfig } from "../config";
import { cleanPageLocation, sanitizeParams } from "../events";
import { cleanReferrer } from "../ga4";
import { handleAnalyticsClick, installAnalyticsClicks } from "../clicks";
import {
  clarityCalls,
  clarityScripts,
  gtagCalls,
  gtagEvents,
  gtagScripts,
  resetAnalytics,
  serveAnalyticsMeta,
  TEST_CLARITY_ID,
  TEST_GA4_ID,
} from "./helpers";

beforeEach(() => resetAnalytics());
afterEach(() => {
  vi.unstubAllEnvs();
  resetAnalytics();
});

const page = (pathname = "/", search = "", title = "Home") => trackPageView({ pathname, search, title });

describe("provider configuration", () => {
  it("is off without a served ID, and in development, preview or e2e builds with only build-time IDs", () => {
    expect(analyticsConfig()).toEqual({ ga4: null, clarity: null });
    vi.stubEnv("VITE_GA4_MEASUREMENT_ID", TEST_GA4_ID);
    vi.stubEnv("VITE_ENABLE_ANALYTICS", "true");
    vi.stubEnv("VITE_CLARITY_PROJECT_ID", TEST_CLARITY_ID);
    vi.stubEnv("VITE_ENABLE_CLARITY", "true");
    // jsdom runs on localhost: not the production host
    expect(window.location.hostname).toBe("localhost");
    expect(analyticsConfig()).toEqual({ ga4: null, clarity: null });
  });

  it("uses build-time IDs only on the production host, with the flag set to \"true\"", async () => {
    vi.resetModules();
    vi.doMock("../../config/runtime", async (orig) => ({ ...(await orig<typeof import("../../config/runtime")>()), isProductionHost: () => true }));
    const { analyticsConfig: onProduction } = await import("../config");
    vi.stubEnv("VITE_GA4_MEASUREMENT_ID", TEST_GA4_ID);
    vi.stubEnv("VITE_ENABLE_ANALYTICS", "true");
    vi.stubEnv("VITE_CLARITY_PROJECT_ID", TEST_CLARITY_ID);
    vi.stubEnv("VITE_ENABLE_CLARITY", "false");
    expect(onProduction()).toEqual({ ga4: TEST_GA4_ID, clarity: null });
    vi.stubEnv("VITE_GA4_MEASUREMENT_ID", "UA-1234-5");
    expect(onProduction().ga4).toBeNull();
    vi.doUnmock("../../config/runtime");
  });

  it("is on with valid IDs served in the page, and ignores malformed ones", () => {
    serveAnalyticsMeta();
    expect(analyticsConfig()).toEqual({ ga4: TEST_GA4_ID, clarity: TEST_CLARITY_ID });
    serveAnalyticsMeta({ ga4: "AW-17675252735", clarity: "<script>" });
    expect(analyticsConfig()).toEqual({ ga4: null, clarity: null });
  });
});

describe("before consent", () => {
  it("loads nothing, sends nothing and drops events, even when configured", () => {
    serveAnalyticsMeta();
    page();
    track("cta_click", { cta_id: "discuss_project", cta_location: "hero" });
    setAnalyticsConsent(false);
    expect(gtagScripts()).toHaveLength(0);
    expect(clarityScripts()).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
    expect(window.clarity).toBeUndefined();
    expect(analyticsActive()).toBe(false);
  });

  it("granting without a configured provider loads nothing", () => {
    setAnalyticsConsent(true);
    track("generate_lead", { form_id: "contact", lead_source: "contact_form" });
    expect(gtagScripts()).toHaveLength(0);
    expect(clarityScripts()).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
  });
});

describe("with consent", () => {
  beforeEach(() => serveAnalyticsMeta());

  it("queues the consent default (all denied) and grants analytics only, then loads gtag.js once", () => {
    page("/", "", "Home");
    setAnalyticsConsent(true);
    setAnalyticsConsent(true);
    expect(gtagScripts()).toHaveLength(1);
    expect(gtagScripts()[0]?.getAttribute("src")).toBe(`https://www.googletagmanager.com/gtag/js?id=${TEST_GA4_ID}`);
    const calls = gtagCalls();
    expect(calls[0]).toEqual(["consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" }]);
    expect(calls[1]).toEqual(["consent", "update", { analytics_storage: "granted" }]);
    expect(calls[2]?.[0]).toBe("js");
    expect(calls[3]?.slice(0, 2)).toEqual(["config", TEST_GA4_ID]);
    expect(calls[3]?.[2]).toMatchObject({ send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    expect(calls.filter((c) => c[0] === "consent")).toHaveLength(2);
    // The page the visitor was on when they accepted is reported once
    expect(gtagEvents("page_view")).toEqual([["event", "page_view", { page_location: "http://localhost:3000/", page_title: "Home", page_referrer: "" }]]);
  });

  it("loads Clarity once and tells it analytics storage is granted, ad storage denied", () => {
    setAnalyticsConsent(true);
    setAnalyticsConsent(true);
    expect(clarityScripts()).toHaveLength(1);
    expect(clarityScripts()[0]?.getAttribute("src")).toBe(`https://www.clarity.ms/tag/${TEST_CLARITY_ID}`);
    expect(clarityCalls()).toEqual([["consentv2", { ad_Storage: "denied", analytics_Storage: "granted" }]]);
  });

  it("sends events with allowlisted parameters, and mirrors a few names to Clarity", () => {
    page("/contact", "", "Contact");
    setAnalyticsConsent(true);
    track("generate_lead", { form_id: "contact", lead_source: "contact_form" });
    track("cta_click", { cta_id: "discuss_project", cta_location: "hero" });
    expect(gtagEvents("generate_lead")).toEqual([
      ["event", "generate_lead", { form_id: "contact", lead_source: "contact_form", page_path: "/", page_location: "http://localhost:3000/" }],
    ]);
    expect(clarityCalls().filter((c) => c[0] === "event")).toEqual([["event", "generate_lead"]]);
  });

  it("asks for a reload only when a withdrawal finds a provider's script in the page", () => {
    // Rejecting before anything loaded: nothing to stop
    expect(setAnalyticsConsent(false)).toBe(false);
    setAnalyticsConsent(true);
    expect(setAnalyticsConsent(false)).toBe(true);
  });

  it("removes query parameters the site doesn't use from the address while Clarity runs", () => {
    window.history.replaceState(null, "", "/contact?intent=start-similar&project=meowmax&utm_source=x&email=jane%40example.com#form");
    setAnalyticsConsent(true);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/contact?intent=start-similar&project=meowmax&utm_source=x#form");
    window.history.replaceState(null, "", "/");
  });

  it("keeps a recognized parameter only with a value the site would put there", () => {
    const url = () => window.location.pathname + window.location.search;
    // A known project and its own name stay; free text in title does not
    window.history.replaceState(null, "", "/contact?intent=start-similar&project=meowmax&title=MeowMax");
    setAnalyticsConsent(true);
    expect(url()).toBe("/contact?intent=start-similar&project=meowmax&title=MeowMax");
    resetAnalytics();
    serveAnalyticsMeta();
    window.history.replaceState(null, "", "/contact?intent=other&project=unknown&title=Call%20Jane%20on%20555-123-4567&utm_source=news&utm_term=jane%40example.com");
    setAnalyticsConsent(true);
    expect(url()).toBe("/contact?utm_source=news");
    window.history.replaceState(null, "", "/");
  });

  it("clears Clarity's session storage key on withdrawal", () => {
    setAnalyticsConsent(true);
    sessionStorage.setItem("_cltk", "x");
    sessionStorage.setItem("scs:hero-solved", "1");
    setAnalyticsConsent(false);
    expect(sessionStorage.getItem("_cltk")).toBeNull();
    expect(sessionStorage.getItem("scs:hero-solved")).toBe("1");
    sessionStorage.clear();
  });

  it("on withdrawal: consent denied, ga-disable set, cookies deleted, Clarity told and erased, nothing more sent", () => {
    page();
    setAnalyticsConsent(true);
    document.cookie = "_ga=GA1.1.123.456; path=/";
    document.cookie = "_ga_TEST123456=GS1.1.1; path=/";
    document.cookie = "_clck=abc; path=/";
    document.cookie = "keep=1; path=/";
    expect(setAnalyticsConsent(false)).toBe(true);

    expect(gtagCalls().filter((c) => c[0] === "consent").at(-1)).toEqual(["consent", "update", { analytics_storage: "denied" }]);
    expect((window as unknown as Record<string, unknown>)[`ga-disable-${TEST_GA4_ID}`]).toBe(true);
    expect(document.cookie).not.toMatch(/_ga|_clck/);
    expect(document.cookie).toContain("keep=1");
    expect(clarityCalls().slice(-2)).toEqual([["consentv2", { ad_Storage: "denied", analytics_Storage: "denied" }], ["consent", false]]);

    const before = gtagCalls().length;
    const clarityBefore = clarityCalls().length;
    track("generate_lead", { form_id: "contact", lead_source: "contact_form" });
    page("/work", "", "Work");
    expect(gtagCalls()).toHaveLength(before);
    expect(clarityCalls()).toHaveLength(clarityBefore);
    expect(analyticsActive()).toBe(false);

    // Consenting again later re-grants without loading anything twice
    setAnalyticsConsent(true);
    expect(gtagScripts()).toHaveLength(1);
    expect(clarityScripts()).toHaveLength(1);
    expect((window as unknown as Record<string, unknown>)[`ga-disable-${TEST_GA4_ID}`]).toBe(false);
    expect(gtagCalls().filter((c) => c[0] === "consent").at(-1)).toEqual(["consent", "update", { analytics_storage: "granted" }]);
  });

  it("never throws, even if a provider breaks", () => {
    setAnalyticsConsent(true);
    window.dataLayer = { push: () => { throw new Error("blocked"); } } as unknown as unknown[];
    expect(() => track("cta_click", { cta_id: "x", cta_location: "y" })).not.toThrow();
    expect(() => page("/about")).not.toThrow();
    expect(() => setAnalyticsConsent(false)).not.toThrow();
  });
});

describe("page views", () => {
  beforeEach(() => {
    serveAnalyticsMeta();
    setAnalyticsConsent(true);
  });

  it("are reported once per path, never for a repeat, a hash-only change or other query parameters", () => {
    page("/", "", "Home");
    page("/", "", "Home");
    page("/", "?ref=x", "Home");
    page("/work", "", "Work");
    page("/work", "", "Work");
    page("/", "", "Home");
    expect(gtagEvents("page_view").map((e) => (e[2] as { page_location: string }).page_location)).toEqual([
      "http://localhost:3000/",
      "http://localhost:3000/work",
      "http://localhost:3000/",
    ]);
  });

  it("keep utm_* parameters and nothing else, and set the address for later events", () => {
    page("/services", "?utm_source=newsletter&utm_medium=email&email=jane%40example.com&gclid=abc", "Services");
    const [, , params] = gtagEvents("page_view")[0]!;
    expect(params).toEqual({ page_location: "http://localhost:3000/services?utm_source=newsletter&utm_medium=email", page_title: "Services", page_referrer: "" });
    expect(gtagCalls().some((c) => c[0] === "set" && (c[1] as { page_location?: string }).page_location?.includes("utm_source"))).toBe(true);
  });
});

describe("parameter allowlist", () => {
  it("drops unknown keys, personal data and long values", () => {
    expect(
      sanitizeParams({
        cta_id: "discuss_project",
        email: "jane@example.com",
        message: "hello",
        cta_location: "jane@example.com",
        method: "+1 (954) 559-2944",
        group: "x".repeat(101),
        project_id: "street-cat-clinic",
        experience: "mailto:someone",
        form_id: "",
      }),
    ).toEqual({ cta_id: "discuss_project", project_id: "street-cat-clinic" });
  });

  it("keeps only the origin and path of a referrer", () => {
    expect(cleanReferrer("https://mail.example.com/inbox?email=jane%40example.com#msg")).toBe("https://mail.example.com/inbox");
    expect(cleanReferrer("https://www.google.com/")).toBe("https://www.google.com/");
    expect(cleanReferrer("")).toBe("");
    expect(cleanReferrer("android-app://com.example")).toBe("");
  });

  it("cleans page addresses", () => {
    expect(cleanPageLocation("https://solidcodesolutionsllc.com", "/contact", "?intent=start-similar&utm_campaign=fall&utm_term=jane@x.com")).toBe(
      "https://solidcodesolutionsllc.com/contact?utm_campaign=fall",
    );
  });
});

describe("delegated clicks", () => {
  beforeEach(() => {
    serveAnalyticsMeta();
    setAnalyticsConsent(true);
    document.body.innerHTML = `
      <div data-analytics-location="footer"><a id="mail" href="mailto:christian@solidcodesolutionsllc.com">Email</a></div>
      <a id="tel" href="tel:+19545592944">Call</a>
      <a id="similar" href="/contact?intent=start-similar&project=meowmax&title=MeowMax#form" data-cta-location="case_study_header">Start</a>
      <a id="cta" href="/contact" data-cta="discuss_project" data-cta-location="hero"><span id="inner">Discuss</span></a>
      <a id="plain" href="/work">Work</a>`;
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const click = (id: string) => document.getElementById(id)!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

  it("reports contact links, similar-project links and marked CTAs, never the address or number", () => {
    const uninstall = installAnalyticsClicks();
    const uninstallAgain = installAnalyticsClicks();
    document.body.addEventListener("click", (e) => e.preventDefault());
    for (const id of ["mail", "tel", "similar", "inner", "plain"]) click(id);
    const events = gtagEvents().filter((e) => e[1] !== "page_view").map(([, name, params]) => [name, params]);
    expect(events).toEqual([
      ["contact_click", expect.objectContaining({ method: "email", cta_location: "footer" })],
      ["contact_click", expect.objectContaining({ method: "phone", cta_location: "/" })],
      ["start_similar_project", expect.objectContaining({ project_id: "meowmax", cta_location: "case_study_header" })],
      ["cta_click", expect.objectContaining({ cta_id: "discuss_project", cta_location: "hero" })],
    ]);
    expect(JSON.stringify(window.dataLayer)).not.toMatch(/christian@|9545592944/);
    uninstall();
    uninstallAgain();
    click("cta");
    expect(gtagEvents("cta_click")).toHaveLength(1);
  });

  it("ignores clicks that are not on an element", () => {
    expect(() => handleAnalyticsClick(new MouseEvent("click"))).not.toThrow();
  });
});
