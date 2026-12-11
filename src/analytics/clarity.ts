// Microsoft Clarity, loaded only after analytics consent. Uses the official
// async loader (written out as typed code) and the Consent API v2
// (learn.microsoft.com/clarity/setup-and-installation/clarity-consent-api-v2).
// Ad storage is always denied. Clarity keeps recording in cookie-less
// "no-consent mode" when consent is merely denied, so a withdrawal also calls
// clarity('consent', false), which erases its cookies; the consent provider
// then reloads the page, so the tag is gone altogether. Never `identify`,
// never custom tags.

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };

declare global {
  interface Window {
    clarity?: ClarityFn;
  }
}

export const CLARITY_SRC = "https://www.clarity.ms/tag/";

let loadedId: string | null = null;
let granted = false;

function clarity(...args: unknown[]) {
  window.clarity?.(...args);
}

function load(id: string) {
  // The official snippet: a queue that collects calls until the tag arrives
  if (!window.clarity) {
    const queue: ClarityFn = function (...args: unknown[]) {
      (queue.q = queue.q || []).push(args);
    };
    window.clarity = queue;
  }
  if (document.querySelector(`script[src^="${CLARITY_SRC}"]`)) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = `${CLARITY_SRC}${encodeURIComponent(id)}`;
  const first = document.getElementsByTagName("script")[0];
  if (first?.parentNode) first.parentNode.insertBefore(s, first);
  else document.head.appendChild(s);
}

export function grantClarity(id: string) {
  if (loadedId === null) {
    loadedId = id;
    load(id);
  }
  if (!granted) clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
  granted = true;
}

export function revokeClarity() {
  if (loadedId !== null && granted) {
    clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
    clarity("consent", false);
  }
  granted = false;
}

export function clarityActive() {
  return loadedId !== null && granted;
}

/** Clarity's tag was put in the page (it stays there until the page is reloaded) */
export function clarityLoaded() {
  return loadedId !== null;
}

/** A named event (no data attached) */
export function sendClarityEvent(name: string) {
  if (clarityActive()) clarity("event", name);
}

/** Test hook */
export function resetClarityForTests() {
  loadedId = null;
  granted = false;
}
