// Cloudflare Turnstile: the site key, and a loader for Cloudflare's script.
// The script is requested only by the page that renders a widget (the contact
// page), never site-wide. The matching secret key lives on the server only.

/** Cloudflare's published "always passes" site key, for development and tests */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

/** The action the widget is rendered with; the server refuses tokens issued for any other */
export const TURNSTILE_ACTION = "contact";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Set by the Node server from VITE_TURNSTILE_SITE_KEY at runtime (server/app.js) */
const SITE_KEY_META = "scs-turnstile-site-key";

/**
 * The public site key, VITE_TURNSTILE_SITE_KEY. In production the server also
 * puts it in the page from its runtime environment, so the form works even if
 * the host's build step didn't see the variable; otherwise the value Vite
 * compiled in is used. `npm run dev` falls back to
 * Cloudflare's test key; a production page without a key shows the form as
 * unavailable instead of quietly running without verification.
 */
export function turnstileSiteKey(): string {
  const served = document.querySelector<HTMLMetaElement>(`meta[name="${SITE_KEY_META}"]`)?.content.trim() ?? "";
  const key = served || (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
  return key || (import.meta.env.DEV ? TURNSTILE_TEST_SITE_KEY : "");
}

export type TurnstileOptions = {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "flexible" | "compact";
  appearance?: "always" | "execute" | "interaction-only";
  retry?: "auto" | "never";
  "refresh-expired"?: "auto" | "manual" | "never";
  "response-field"?: boolean;
  callback?: (token: string) => void;
  "before-interactive-callback"?: () => void;
  "after-interactive-callback"?: () => void;
  "error-callback"?: (code?: string) => boolean | void;
  "expired-callback"?: () => void;
  "timeout-callback"?: () => void;
  "unsupported-callback"?: () => void;
};

export type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string | undefined;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

/** Loads Cloudflare's script once and resolves with its API. Rejects if it can't be loaded. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile_missing")));
    script.onerror = () => reject(new Error("turnstile_blocked"));
    document.head.appendChild(script);
  }).catch((err: unknown) => {
    // Let a later attempt (the "Try again" button) request the script afresh
    loading = null;
    document.querySelector(`script[src="${SCRIPT_URL}"]`)?.remove();
    throw err;
  });
  return loading;
}
