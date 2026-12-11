// Public settings the server writes into every page as <meta> tags, so they
// come from the host's environment at runtime instead of being fixed at build
// time. The browser reads them in src/config/runtime.ts. Only public
// identifiers, each checked against its format, can reach the HTML.

/** Meta tag names; the same as RUNTIME_META in src/config/runtime.ts (a test keeps them equal) */
export const RUNTIME_META = {
  turnstileSiteKey: "scs-turnstile-site-key",
  ga4MeasurementId: "scs-ga4-measurement-id",
  clarityProjectId: "scs-clarity-project-id",
};

/** Optional public variables read here (documented in .env.example; a test keeps them in sync) */
export const PUBLIC_ENV = ["VITE_GA4_MEASUREMENT_ID", "VITE_ENABLE_ANALYTICS", "VITE_CLARITY_PROJECT_ID", "VITE_ENABLE_CLARITY"];

const FORMATS = {
  turnstileSiteKey: /^[0-9A-Za-z_-]{10,100}$/,
  ga4MeasurementId: /^G-[A-Z0-9]{6,20}$/,
  clarityProjectId: /^[a-z0-9]{6,20}$/,
};

/** @typedef {Partial<Record<keyof typeof RUNTIME_META, string>>} PublicConfig */

/**
 * The analytics IDs to hand the page: each only when its switch is "true" and
 * the ID has the right format. The visitor's consent is still required before
 * either loads (src/consent).
 *
 * @param {Record<string, string | undefined>} env
 * @returns {PublicConfig}
 */
export function analyticsFromEnv(env) {
  const on = (/** @type {string} */ flag, /** @type {string} */ id) => (env[flag]?.trim() === "true" ? (env[id]?.trim() ?? "") : "");
  return {
    ga4MeasurementId: on("VITE_ENABLE_ANALYTICS", "VITE_GA4_MEASUREMENT_ID"),
    clarityProjectId: on("VITE_ENABLE_CLARITY", "VITE_CLARITY_PROJECT_ID"),
  };
}

/**
 * Adds a meta tag for each value in its expected format; anything else (empty,
 * malformed, an attempt at markup) is left out.
 *
 * @param {string} html
 * @param {PublicConfig} config
 */
export function withRuntimeConfig(html, config) {
  const tags = Object.entries(config)
    .filter(([key, value]) => value && FORMATS[/** @type {keyof typeof FORMATS} */ (key)]?.test(value))
    .map(([key, value]) => `<meta name="${RUNTIME_META[/** @type {keyof typeof RUNTIME_META} */ (key)]}" content="${value}" />`);
  if (!tags.length) return html;
  return html.replace("</head>", `  ${tags.join("\n    ")}\n  </head>`);
}
