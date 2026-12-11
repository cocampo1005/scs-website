import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RUNTIME_META as BROWSER_META } from "../src/config/runtime";
import { PUBLIC_ENV, RUNTIME_META, analyticsFromEnv, withRuntimeConfig } from "./public-config.js";

const HTML = "<html><head><title>x</title></head><body></body></html>";

describe("public settings in the page", () => {
  it("writes only values in their expected format", () => {
    const html = withRuntimeConfig(HTML, { turnstileSiteKey: "0x4AAAAAAAexampleKey01", ga4MeasurementId: "G-82SWBNDSBB", clarityProjectId: "zrara4mylv" });
    expect(html).toContain('<meta name="scs-turnstile-site-key" content="0x4AAAAAAAexampleKey01" />');
    expect(html).toContain('<meta name="scs-ga4-measurement-id" content="G-82SWBNDSBB" />');
    expect(html).toContain('<meta name="scs-clarity-project-id" content="zrara4mylv" />');

    for (const bad of ['"><script>alert(1)</script>', "", "UA-12345-1", "AW-17675252735", "g-lowercase1"]) {
      expect(withRuntimeConfig(HTML, { turnstileSiteKey: bad.length > 20 ? bad : "", ga4MeasurementId: bad, clarityProjectId: bad })).toBe(HTML);
    }
  });

  it("hands over the analytics IDs only when their switch is \"true\"", () => {
    const ids = { VITE_GA4_MEASUREMENT_ID: "G-82SWBNDSBB", VITE_CLARITY_PROJECT_ID: "zrara4mylv" };
    expect(analyticsFromEnv(ids)).toEqual({ ga4MeasurementId: "", clarityProjectId: "" });
    expect(analyticsFromEnv({ ...ids, VITE_ENABLE_ANALYTICS: "1", VITE_ENABLE_CLARITY: "yes" })).toEqual({ ga4MeasurementId: "", clarityProjectId: "" });
    expect(analyticsFromEnv({ ...ids, VITE_ENABLE_ANALYTICS: "true" })).toEqual({ ga4MeasurementId: "G-82SWBNDSBB", clarityProjectId: "" });
    expect(analyticsFromEnv({ ...ids, VITE_ENABLE_ANALYTICS: "true", VITE_ENABLE_CLARITY: "true" })).toEqual({ ga4MeasurementId: "G-82SWBNDSBB", clarityProjectId: "zrara4mylv" });
  });

  it("uses the same meta names as the browser", () => {
    expect(RUNTIME_META).toEqual(BROWSER_META);
  });

  it("documents every variable in .env.example", () => {
    const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
    for (const name of PUBLIC_ENV) expect(example).toMatch(new RegExp(`^#? ?${name}=`, "m"));
  });
});
