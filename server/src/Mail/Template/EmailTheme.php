<?php

declare(strict_types=1);

namespace Scs\Contact\Mail\Template;

/**
 * Brand tokens for HTML email: who the sender is, and the colours, fonts and
 * radii EmailKit draws with. One theme per brand; the kit itself is neutral.
 */
final class EmailTheme
{
    /**
     * @param array<string, string> $colors Solid hex values only: email clients
     *        ignore CSS variables and most drop alpha colours
     * @param array<string, string> $fonts font-family stacks
     */
    public function __construct(
        public readonly string $brandName,
        public readonly string $legalName,
        public readonly string $siteUrl,
        public readonly string $logoUrl,
        public readonly array $colors,
        public readonly array $fonts,
        public readonly int $radiusCard = 20,
        public readonly int $radiusTile = 14,
        public readonly int $radiusControl = 12,
        public readonly int $radiusTag = 6,
    ) {
    }

    /**
     * Solid Code Solutions, from the site's tokens (src/index.css @theme). The
     * site's translucent lavender borders are flattened onto its surfaces, and
     * each web font is followed by the system fonts closest to it, because
     * most email clients never load web fonts.
     *
     * @param string|null $logoUrl Defaults to the PNG the site serves at /email/scs-logo.png
     */
    public static function solidCodeSolutions(string $siteUrl, ?string $logoUrl = null): self
    {
        $siteUrl = rtrim($siteUrl, '/');

        return new self(
            brandName: 'Solid Code Solutions',
            legalName: 'Solid Code Solutions LLC',
            siteUrl: $siteUrl,
            logoUrl: $logoUrl ?? $siteUrl . '/email/scs-logo.png',
            colors: [
                'bg' => '#08060d',            // --color-bg
                'card' => '#110d1b',          // --color-surface-deep
                'tile' => '#1b1529',          // --color-surface
                'line' => '#2a2340',          // --color-line on the card
                'line-strong' => '#43395f',   // --color-line-strong on the tile
                'ink' => '#f5f1fb',
                'ink-soft' => '#d9d0ea',
                'ink-muted' => '#c9c0d9',
                'ink-subtle' => '#9a90ad',
                'link' => '#d8ccff',
                'accent' => '#c4b5fd',
                'highlight' => '#f0abfc',     // --color-fuchsia
                'brand-start' => '#c026d3',   // --color-fuchsia-strong
                'brand-end' => '#7c3aed',     // --color-violet-strong
                'success' => '#6ce9a6',
                'danger' => '#f97066',
                // Email only: the site has no warning colour
                'warn' => '#fdb022',
                'warn-bg' => '#2a1e0c',
                'warn-line' => '#6b4a12',
            ],
            fonts: [
                'logo' => "Rajdhani, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
                'display' => "'Space Grotesk', 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif",
                'sans' => "'Work Sans', -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
                'mono' => "'JetBrains Mono', 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
            ],
        );
    }

    public function color(string $role): string
    {
        return $this->colors[$role];
    }

    public function font(string $role): string
    {
        return $this->fonts[$role];
    }

    /** The site's host without "www.", for display */
    public function siteHost(): string
    {
        return (string) preg_replace('/^www\./', '', (string) parse_url($this->siteUrl, PHP_URL_HOST));
    }
}
