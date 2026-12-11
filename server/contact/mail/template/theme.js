/**
 * Brand tokens for HTML email: who the sender is, and the colours, fonts and
 * radii EmailKit draws with. One theme per brand; the kit itself is neutral.
 */
export class EmailTheme {
  /**
   * @param {object} options
   * @param {string} options.brandName
   * @param {string} options.legalName
   * @param {string} options.siteUrl
   * @param {string} options.logoUrl
   * @param {Record<string, string>} options.colors Solid hex values only: email clients
   *        ignore CSS variables and most drop alpha colours
   * @param {Record<string, string>} options.fonts font-family stacks
   * @param {number} [options.radiusCard]
   * @param {number} [options.radiusTile]
   * @param {number} [options.radiusControl]
   * @param {number} [options.radiusTag]
   */
  constructor({ brandName, legalName, siteUrl, logoUrl, colors, fonts, radiusCard = 20, radiusTile = 14, radiusControl = 12, radiusTag = 6 }) {
    this.brandName = brandName;
    this.legalName = legalName;
    this.siteUrl = siteUrl;
    this.logoUrl = logoUrl;
    this.colors = colors;
    this.fonts = fonts;
    this.radiusCard = radiusCard;
    this.radiusTile = radiusTile;
    this.radiusControl = radiusControl;
    this.radiusTag = radiusTag;
    Object.freeze(this);
  }

  /**
   * Solid Code Solutions, from the site's tokens (src/index.css @theme). The
   * site's translucent lavender borders are flattened onto its surfaces, and
   * each web font is followed by the system fonts closest to it, because
   * most email clients never load web fonts.
   *
   * @param {string} siteUrl
   * @param {string | null} [logoUrl] Defaults to the PNG the site serves at /email/scs-logo.png
   */
  static solidCodeSolutions(siteUrl, logoUrl = null) {
    siteUrl = siteUrl.replace(/\/+$/, "");

    return new EmailTheme({
      brandName: "Solid Code Solutions",
      legalName: "Solid Code Solutions LLC",
      siteUrl,
      logoUrl: logoUrl ?? `${siteUrl}/email/scs-logo.png`,
      colors: {
        bg: "#08060d", // --color-bg
        card: "#110d1b", // --color-surface-deep
        tile: "#1b1529", // --color-surface
        line: "#2a2340", // --color-line on the card
        "line-strong": "#43395f", // --color-line-strong on the tile
        ink: "#f5f1fb",
        "ink-soft": "#d9d0ea",
        "ink-muted": "#c9c0d9",
        "ink-subtle": "#9a90ad",
        link: "#d8ccff",
        accent: "#c4b5fd",
        highlight: "#f0abfc", // --color-fuchsia
        "brand-start": "#c026d3", // --color-fuchsia-strong
        "brand-end": "#7c3aed", // --color-violet-strong
        success: "#6ce9a6",
        danger: "#f97066",
        // Email only: the site has no warning colour
        warn: "#fdb022",
        "warn-bg": "#2a1e0c",
        "warn-line": "#6b4a12",
      },
      fonts: {
        logo: "Rajdhani, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
        display: "'Space Grotesk', 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif",
        sans: "'Work Sans', -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
        mono: "'JetBrains Mono', 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
      },
    });
  }

  /** @param {string} role */
  color(role) {
    return this.colors[role];
  }

  /** @param {string} role */
  font(role) {
    return this.fonts[role];
  }

  /** The site's host without "www.", for display */
  siteHost() {
    // Like PHP's parse_url(..., PHP_URL_HOST): the host as written, not normalised
    const host = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?([^:/?#]*)/i.exec(this.siteUrl)?.[1] ?? "";
    return host.replace(/^www\./, "");
  }
}
