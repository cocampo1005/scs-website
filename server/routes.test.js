import { describe, expect, it } from "vitest";
import { CASE_STUDIES, RETIRED_SLUGS as APP_RETIRED } from "../src/content/work";
import { LEGACY_CASE_KEYS, RETIRED_SLUGS, redirectFor } from "./routes.js";

describe("server redirects", () => {
  it("match the app's legacy keys and retired case studies", () => {
    const fromApp = Object.fromEntries(CASE_STUDIES.flatMap((c) => c.legacyKeys.map((k) => [k, c.slug])));
    expect(LEGACY_CASE_KEYS).toEqual(fromApp);
    expect([...RETIRED_SLUGS].sort()).toEqual([...APP_RETIRED].sort());
  });

  it("leave current pages alone", () => {
    for (const c of CASE_STUDIES) expect(redirectFor(`/work/${c.slug}`, new URLSearchParams())).toBeNull();
    expect(redirectFor("/work", new URLSearchParams())).toBeNull();
  });
});
