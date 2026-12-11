// Consent state for the site's one optional category: analytics (Google
// Analytics 4 and Microsoft Clarity). Nothing optional runs until a visitor
// opts in; the choice is kept in this browser (localStorage) for
// CONSENT_MAX_AGE_DAYS, then asked again.
//
// A record says when the choice was made, which version of the notice it
// answered, how it was made, and whether a Global Privacy Control signal was
// present. It holds no personal information and never leaves the browser.
// Safe to import during the build's prerender: storage is only touched when a
// function is called, and the callers do that from effects and handlers.

/** Versioned key: the old "scs:consent" (Google Ads, retired) is deleted in main.tsx */
export const CONSENT_KEY = "scs:consent-v2";
/** Bump when the categories or the notice change materially: visitors are asked again */
export const CONSENT_VERSION = 1;
/** Re-ask after this long (the CNIL recommends at most six months) */
export const CONSENT_MAX_AGE_DAYS = 182;
export const CONSENT_EVENT = "scs:consent-change";

export type ConsentMethod = "accept_all" | "reject_all" | "custom";

export type ConsentChoices = {
  /** Google Analytics 4 and Microsoft Clarity */
  analytics: boolean;
};

export type ConsentRecord = ConsentChoices & {
  version: number;
  /** ISO timestamp of the choice */
  decidedAt: string;
  /** ISO timestamp after which the choice is no longer relied on */
  expiresAt: string;
  method: ConsentMethod;
  /** navigator.globalPrivacyControl was true when the choice was made */
  gpc: boolean;
};

export const DENIED: ConsentChoices = { analytics: false };
export const GRANTED: ConsentChoices = { analytics: true };

/** Global Privacy Control: a browser-level request not to sell or share personal data */
export function hasGlobalPrivacyControl(): boolean {
  return typeof navigator !== "undefined" && navigator.globalPrivacyControl === true;
}

function isRecord(value: unknown): value is ConsentRecord {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.version === "number" &&
    typeof r.decidedAt === "string" &&
    typeof r.expiresAt === "string" &&
    typeof r.analytics === "boolean" &&
    typeof r.method === "string" &&
    typeof r.gpc === "boolean"
  );
}

/** The stored choice, or null when there is none, it is for an older notice, or it has expired */
export function readConsent(now = Date.now()): ConsentRecord | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== CONSENT_VERSION) return null;
    if (consentExpired(parsed, now)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Whether analytics may run: only with a stored, valid opt-in, and never while
 * the browser sends a Global Privacy Control signal. GPC wins over any stored
 * acceptance, including one made while the signal was on: the visitor would
 * have to turn the signal off to allow analytics (owner's decision, conservative
 * reading of opt-out preference signals; see docs/seo-and-analytics.md).
 */
export function analyticsAllowed(record: ConsentRecord | null, gpc = hasGlobalPrivacyControl()): boolean {
  return !gpc && record?.analytics === true;
}

/** Whether a choice has passed its expiry date and should be asked again */
export function consentExpired(record: ConsentRecord, now = Date.now()): boolean {
  const expires = Date.parse(record.expiresAt);
  return !Number.isFinite(expires) || expires <= now;
}

export function writeConsent(choices: ConsentChoices, method: ConsentMethod, now = Date.now()): ConsentRecord {
  const record: ConsentRecord = {
    analytics: choices.analytics,
    version: CONSENT_VERSION,
    decidedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + CONSENT_MAX_AGE_DAYS * 86_400_000).toISOString(),
    method,
    gpc: hasGlobalPrivacyControl(),
  };
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(record));
  } catch {
    // Storage blocked (private mode, previews): the choice applies to this page view only
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: record }));
  return record;
}

export function clearConsent() {
  try {
    window.localStorage.removeItem(CONSENT_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: null }));
}

/** Runs `listener` whenever the choice changes, in this tab or another */
export function subscribeConsent(listener: (record: ConsentRecord | null) => void): () => void {
  const onLocal = (e: Event) => listener((e as CustomEvent<ConsentRecord | null>).detail);
  const onStorage = (e: StorageEvent) => {
    if (e.key === CONSENT_KEY || e.key === null) listener(readConsent());
  };
  window.addEventListener(CONSENT_EVENT, onLocal);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CONSENT_EVENT, onLocal);
    window.removeEventListener("storage", onStorage);
  };
}
