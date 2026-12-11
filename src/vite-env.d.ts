/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Cloudflare Turnstile site key (public) for development and e2e builds. In
   * production the Node server also puts it in the page at runtime.
   */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  /**
   * Google Analytics 4 measurement ID (public, G-XXXXXXXXXX). Used as a build-time
   * fallback only when VITE_ENABLE_ANALYTICS is "true" and the page is on the
   * production host; normally the server writes it into the page.
   */
  readonly VITE_GA4_MEASUREMENT_ID?: string;
  /** "true" turns GA4 on (still only after the visitor's consent) */
  readonly VITE_ENABLE_ANALYTICS?: string;
  /** Microsoft Clarity project ID (public). Same rules as the GA4 ID */
  readonly VITE_CLARITY_PROJECT_ID?: string;
  /** "true" turns Clarity on (still only after the visitor's consent) */
  readonly VITE_ENABLE_CLARITY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Navigator {
  /** Global Privacy Control signal (https://w3c.github.io/gpc/) */
  readonly globalPrivacyControl?: boolean;
}
