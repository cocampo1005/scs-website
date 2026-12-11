import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  analyticsAllowed,
  CONSENT_KEY,
  CONSENT_MAX_AGE_DAYS,
  CONSENT_VERSION,
  clearConsent,
  consentExpired,
  hasGlobalPrivacyControl,
  readConsent,
  subscribeConsent,
  writeConsent,
} from "./consent";

const DAY = 86_400_000;

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("consent storage", () => {
  it("uses a new versioned key, never the retired Google Ads one", () => {
    expect(CONSENT_KEY).toBe("scs:consent-v2");
    writeConsent({ analytics: true }, "accept_all");
    expect(localStorage.getItem("scs:consent")).toBeNull();
  });

  it("stores a dated, versioned record of the choice and reads it back", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    const record = writeConsent({ analytics: true }, "accept_all", now);
    expect(record).toMatchObject({ analytics: true, method: "accept_all", version: CONSENT_VERSION, gpc: false });
    expect(record.decidedAt).toBe("2026-12-11T12:00:00.000Z");
    expect(CONSENT_MAX_AGE_DAYS).toBe(182);
    expect(Date.parse(record.expiresAt) - now).toBe(CONSENT_MAX_AGE_DAYS * DAY);
    expect(readConsent(now)).toEqual(record);
    expect(JSON.parse(localStorage.getItem(CONSENT_KEY)!)).toEqual(record);
  });

  it("asks again once the choice has expired", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    writeConsent({ analytics: false }, "reject_all", now);
    expect(readConsent(now + (CONSENT_MAX_AGE_DAYS - 1) * DAY)).not.toBeNull();
    expect(readConsent(now + CONSENT_MAX_AGE_DAYS * DAY)).toBeNull();
  });

  it("ignores records from another notice version, the old Ads shape, malformed values and foreign data", () => {
    const record = writeConsent({ analytics: true }, "accept_all");
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ ...record, version: CONSENT_VERSION + 1 }));
    expect(readConsent()).toBeNull();
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ ...record, analytics: undefined, advertising: true }));
    expect(readConsent()).toBeNull();
    localStorage.setItem(CONSENT_KEY, "{not json");
    expect(readConsent()).toBeNull();
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ analytics: "yes" }));
    expect(readConsent()).toBeNull();
  });

  it("survives blocked storage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(writeConsent({ analytics: true }, "accept_all").analytics).toBe(true);
    expect(readConsent()).toBeNull();
  });

  it("notifies subscribers of every change", () => {
    const seen: unknown[] = [];
    const stop = subscribeConsent((r) => seen.push(r?.analytics ?? null));
    writeConsent({ analytics: true }, "accept_all");
    writeConsent({ analytics: false }, "reject_all");
    clearConsent();
    expect(seen).toEqual([true, false, null]);
    stop();
    writeConsent({ analytics: true }, "accept_all");
    expect(seen).toHaveLength(3);
  });

  it("allows analytics only with a stored opt-in", () => {
    expect(analyticsAllowed(null)).toBe(false);
    expect(analyticsAllowed(writeConsent({ analytics: false }, "reject_all"))).toBe(false);
    expect(analyticsAllowed(writeConsent({ analytics: true }, "custom"))).toBe(true);
  });

  it("never allows analytics while a Global Privacy Control signal is on, whatever was stored", () => {
    const before = writeConsent({ analytics: true }, "accept_all");
    expect(before.gpc).toBe(false);
    expect(analyticsAllowed(before, false)).toBe(true);
    // Accepted before the signal was turned on, or while it was on: off either way
    expect(analyticsAllowed(before, true)).toBe(false);
    expect(analyticsAllowed({ ...before, gpc: true }, true)).toBe(false);
  });

  it("treats a choice past its expiry date as no choice", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    const record = writeConsent({ analytics: true }, "accept_all", now);
    expect(consentExpired(record, now + 181 * 86_400_000)).toBe(false);
    expect(consentExpired(record, now + 183 * 86_400_000)).toBe(true);
    expect(readConsent(now + 183 * 86_400_000)).toBeNull();
  });

  it("records the Global Privacy Control signal when present", () => {
    expect(hasGlobalPrivacyControl()).toBe(false);
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true, configurable: true });
    expect(hasGlobalPrivacyControl()).toBe(true);
    expect(writeConsent({ analytics: false }, "reject_all").gpc).toBe(true);
    Object.defineProperty(navigator, "globalPrivacyControl", { value: undefined, configurable: true });
  });
});
