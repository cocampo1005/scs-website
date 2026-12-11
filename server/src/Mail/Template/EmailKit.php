<?php

declare(strict_types=1);

namespace Scs\Contact\Mail\Template;

/**
 * Building blocks for HTML email in one theme: the document shell, a card,
 * header, sections, label/value rows, buttons, tags, a notice and a footer.
 *
 * Written for email clients rather than browsers: nested presentation tables,
 * every critical style inline, solid `bgcolor` fallbacks under each gradient,
 * no scripts, no external stylesheets, no web fonts, and one small <style>
 * block that only improves the phone layout where it is supported.
 *
 * Strings passed in are text and get escaped. Only SafeHtml (what these
 * methods return, or html()) is output as markup.
 */
final class EmailKit
{
    public const WIDTH = 640;

    public function __construct(public readonly EmailTheme $theme)
    {
    }

    public static function esc(string $text): string
    {
        return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
    }

    /** Marks markup assembled from kit output as safe. Never pass user input. */
    public static function html(string ...$parts): SafeHtml
    {
        return new SafeHtml(implode('', $parts));
    }

    /** Escaped text with its line breaks kept, for multi-line user content */
    public static function multiline(string $text): SafeHtml
    {
        return new SafeHtml(str_replace("\n", "<br>\n", self::esc($text)));
    }

    private static function out(string|SafeHtml $value): string
    {
        return $value instanceof SafeHtml ? $value->html : self::esc($value);
    }

    /** A complete HTML document around $body, on the theme's page colour. */
    public function document(string $title, string $preheader, SafeHtml $body): string
    {
        $t = $this->theme;
        $bg = $t->color('bg');
        $width = self::WIDTH;
        $title = self::esc($title);
        // The preheader is the grey line inbox lists show after the subject;
        // the padding keeps body text from being appended to it
        $preheader = self::esc($preheader) . str_repeat('&#847;&zwnj;&nbsp;', 24);

        return <<<HTML
            <!DOCTYPE html>
            <html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="x-apple-disable-message-reformatting">
            <meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
            <meta name="color-scheme" content="dark">
            <meta name="supported-color-schemes" content="dark">
            <title>{$title}</title>
            <!--[if mso]>
            <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
            <![endif]-->
            <style>
            :root { color-scheme: dark; supported-color-schemes: dark; }
            body { margin: 0; padding: 0; width: 100%; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
            table { border-spacing: 0; mso-table-lspace: 0; mso-table-rspace: 0; }
            img { border: 0; line-height: 100%; outline: none; text-decoration: none; }
            @media only screen and (max-width: 620px) {
              .ek-outer { padding: 16px 8px !important; }
              .ek-pad { padding-left: 20px !important; padding-right: 20px !important; }
              .ek-title { font-size: 24px !important; }
              .ek-label, .ek-value { display: block !important; width: 100% !important; box-sizing: border-box; }
              .ek-label { padding-bottom: 2px !important; }
              .ek-value { padding-top: 0 !important; border-top: 0 !important; }
              .ek-btns { width: 100% !important; }
              .ek-btn { display: block !important; width: 100% !important; box-sizing: border-box; }
              .ek-btn a { display: block !important; }
              .ek-gap { display: block !important; width: 100% !important; height: 10px !important; line-height: 10px !important; }
            }
            </style>
            </head>
            <body style="margin:0;padding:0;background-color:{$bg};">
            <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:{$bg};">{$preheader}</div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$bg}" style="background-color:{$bg};">
            <tr>
            <td class="ek-outer" align="center" style="padding:32px 12px;">
            <!--[if mso]><table role="presentation" width="{$width}" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:{$width}px;">
            {$body}
            </table>
            <!--[if mso]></td></tr></table><![endif]-->
            </td>
            </tr>
            </table>
            </body>
            </html>

            HTML;
    }

    /**
     * The bordered card every section sits in, under a brand gradient bar.
     *
     * @param 'brand'|'warn' $tone
     */
    public function card(string $tone, SafeHtml ...$blocks): SafeHtml
    {
        $t = $this->theme;
        $r = $t->radiusCard;
        $bar = $tone === 'warn'
            ? "background-color:{$t->color('warn')};"
            : "background-color:{$t->color('brand-start')};background-image:linear-gradient(90deg,{$t->color('brand-start')},{$t->color('brand-end')});";
        $barColor = $tone === 'warn' ? $t->color('warn') : $t->color('brand-start');
        $inner = implode("\n", array_map(static fn (SafeHtml $b): string => $b->html, $blocks));

        return self::html(<<<HTML
            <tr>
            <td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$t->color('card')}" style="width:100%;border-collapse:separate;background-color:{$t->color('card')};border:1px solid {$t->color('line')};border-radius:{$r}px;">
            <tr>
            <td height="4" bgcolor="{$barColor}" style="height:4px;line-height:4px;font-size:0;{$bar}border-radius:{$r}px {$r}px 0 0;">&nbsp;</td>
            </tr>
            {$inner}
            <tr><td height="32" style="height:32px;line-height:32px;font-size:0;">&nbsp;</td></tr>
            </table>
            </td>
            </tr>
            HTML);
    }

    /**
     * Logo and brand name, then an eyebrow, the title and a one-line summary.
     *
     * @param 'brand'|'warn' $tone
     */
    public function header(string $eyebrow, string $title, string|SafeHtml $summary, string $tone = 'brand'): SafeHtml
    {
        $t = $this->theme;
        $eyebrowColor = $tone === 'warn' ? $t->color('warn') : $t->color('accent');
        $brand = self::esc($t->brandName);
        $logo = self::esc($t->logoUrl);
        $site = self::esc($t->siteUrl);
        $eyebrow = self::esc($eyebrow);
        $title = self::esc($title);
        $summary = self::out($summary);

        return self::html(<<<HTML
            <tr>
            <td class="ek-pad" style="padding:26px 32px 0 32px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
            <tr>
            <td width="44" style="width:44px;vertical-align:middle;">
            <a href="{$site}" style="text-decoration:none;"><img src="{$logo}" width="44" height="44" alt="{$brand} logo" style="display:block;width:44px;height:44px;border:0;font-family:{$t->font('mono')};font-size:9px;line-height:11px;color:{$t->color('ink-subtle')};"></a>
            </td>
            <td style="padding-left:12px;vertical-align:middle;font-family:{$t->font('logo')};font-size:21px;line-height:24px;font-weight:700;color:{$t->color('ink')};">
            <a href="{$site}" style="color:{$t->color('ink')};text-decoration:none;">{$brand}</a>
            </td>
            </tr>
            </table>
            </td>
            </tr>
            <tr>
            <td class="ek-pad" style="padding:26px 32px 0 32px;font-family:{$t->font('mono')};font-size:11px;line-height:16px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:{$eyebrowColor};">{$eyebrow}</td>
            </tr>
            <tr>
            <td class="ek-pad" style="padding:8px 32px 0 32px;">
            <h1 class="ek-title" style="margin:0;font-family:{$t->font('display')};font-size:28px;line-height:34px;font-weight:600;letter-spacing:-0.02em;color:{$t->color('ink')};">{$title}</h1>
            </td>
            </tr>
            <tr>
            <td class="ek-pad" style="padding:10px 32px 0 32px;font-family:{$t->font('sans')};font-size:15px;line-height:24px;color:{$t->color('ink-muted')};">{$summary}</td>
            </tr>
            HTML);
    }

    /** A warning panel: a short badge, a bold line and supporting text. */
    public function notice(string $badge, string $title, string|SafeHtml $text): SafeHtml
    {
        $t = $this->theme;
        $badge = self::esc($badge);
        $title = self::esc($title);
        $text = self::out($text);

        return self::html(<<<HTML
            <tr>
            <td class="ek-pad" style="padding:20px 32px 0 32px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$t->color('warn-bg')}" style="width:100%;border-collapse:separate;background-color:{$t->color('warn-bg')};border:1px solid {$t->color('warn-line')};border-radius:{$t->radiusControl}px;">
            <tr>
            <td style="padding:14px 16px;font-family:{$t->font('sans')};font-size:14px;line-height:22px;color:{$t->color('ink-soft')};">
            <span style="display:inline-block;padding:1px 7px;border:1px solid {$t->color('warn')};border-radius:{$t->radiusTag}px;font-family:{$t->font('mono')};font-size:10px;line-height:16px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:{$t->color('warn')};">{$badge}</span>
            <strong style="display:block;margin-top:8px;font-size:15px;font-weight:600;color:{$t->color('ink')};">{$title}</strong>
            {$text}
            </td>
            </tr>
            </table>
            </td>
            </tr>
            HTML);
    }

    /** A labelled group: a mono caption above a tile holding $content. */
    public function section(string $label, SafeHtml $content): SafeHtml
    {
        $t = $this->theme;
        $label = self::esc($label);

        return self::html(<<<HTML
            <tr>
            <td class="ek-pad" style="padding:28px 32px 10px 32px;font-family:{$t->font('mono')};font-size:11px;line-height:16px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:{$t->color('highlight')};">{$label}</td>
            </tr>
            <tr>
            <td class="ek-pad" style="padding:0 32px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{$t->color('tile')}" style="width:100%;table-layout:fixed;border-collapse:separate;background-color:{$t->color('tile')};border:1px solid {$t->color('line')};border-radius:{$t->radiusTile}px;">
            {$content}
            </table>
            </td>
            </tr>
            HTML);
    }

    /**
     * Label/value rows for a section; side by side on desktop, stacked on phones.
     *
     * @param array<string, string|SafeHtml> $rows Label => value
     */
    public function rows(array $rows): SafeHtml
    {
        $t = $this->theme;
        $html = '';
        $first = true;
        foreach ($rows as $label => $value) {
            $border = $first ? '' : "border-top:1px solid {$t->color('line')};";
            $first = false;
            $label = self::esc((string) $label);
            $value = self::out($value);
            $html .= <<<HTML
                <tr>
                <td class="ek-label" width="132" style="width:132px;padding:13px 0 13px 18px;vertical-align:top;{$border}font-family:{$t->font('mono')};font-size:11px;line-height:22px;letter-spacing:0.08em;text-transform:uppercase;color:{$t->color('ink-subtle')};">{$label}</td>
                <td class="ek-value" style="padding:13px 18px;vertical-align:top;{$border}font-family:{$t->font('sans')};font-size:15px;line-height:22px;color:{$t->color('ink')};word-break:break-word;overflow-wrap:anywhere;">{$value}</td>
                </tr>

                HTML;
        }
        return self::html($html);
    }

    /** Running text for a section, such as the visitor's message. */
    public function prose(SafeHtml ...$paragraphs): SafeHtml
    {
        $t = $this->theme;
        $html = '';
        foreach ($paragraphs as $i => $paragraph) {
            $border = $i === 0 ? '' : "border-top:1px solid {$t->color('line')};";
            $html .= <<<HTML
                <tr>
                <td style="padding:16px 18px;{$border}font-family:{$t->font('sans')};font-size:15px;line-height:25px;color:{$t->color('ink-soft')};word-break:break-word;overflow-wrap:anywhere;">{$paragraph->html}</td>
                </tr>

                HTML;
        }
        return self::html($html);
    }

    /** A text link in the theme's link colour. $href must come from the application, not the visitor. */
    public function link(string $href, string $label): SafeHtml
    {
        return self::html(
            '<a href="' . self::esc($href) . "\" style=\"color:{$this->theme->color('link')};text-decoration:underline;\">",
            self::esc($label),
            '</a>',
        );
    }

    /**
     * Small outlined labels on one wrapping line.
     *
     * @param list<string> $labels
     * @param 'neutral'|'warn' $tone
     */
    public function tags(array $labels, string $tone = 'neutral'): SafeHtml
    {
        $t = $this->theme;
        [$border, $color] = $tone === 'warn'
            ? [$t->color('warn-line'), $t->color('warn')]
            : [$t->color('line-strong'), $t->color('ink-soft')];
        $html = '';
        foreach ($labels as $label) {
            $html .= "<span style=\"display:inline-block;margin:0 6px 6px 0;padding:2px 8px;border:1px solid {$border};border-radius:{$t->radiusTag}px;font-family:{$t->font('mono')};font-size:11px;line-height:18px;letter-spacing:0.03em;color:{$color};\">"
                . self::esc($label) . "</span>\n";
        }
        return self::html($html);
    }

    /**
     * A row of buttons; full width and stacked on phones.
     *
     * @param list<array{label: string, href: string, variant?: 'primary'|'secondary'}> $buttons
     */
    public function buttons(array $buttons): SafeHtml
    {
        if ($buttons === []) {
            return self::html('');
        }
        $t = $this->theme;
        $r = $t->radiusControl;
        $cells = '';
        foreach ($buttons as $i => $button) {
            if ($i > 0) {
                $cells .= '<td class="ek-gap" width="10" style="width:10px;font-size:0;line-height:0;">&nbsp;</td>' . "\n";
            }
            $primary = ($button['variant'] ?? 'secondary') === 'primary';
            $href = self::esc($button['href']);
            $label = self::esc($button['label']);
            [$fill, $cell, $text] = $primary
                ? [
                    $t->color('brand-start'),
                    "background-color:{$t->color('brand-start')};background-image:linear-gradient(100deg,{$t->color('brand-start')},{$t->color('brand-end')});",
                    '#ffffff',
                ]
                : [
                    $t->color('tile'),
                    "background-color:{$t->color('tile')};border:1px solid {$t->color('line-strong')};",
                    $t->color('ink'),
                ];
            $pad = $primary ? '13px 22px' : '12px 20px';
            $cells .= <<<HTML
                <td class="ek-btn" align="center" bgcolor="{$fill}" style="{$cell}border-radius:{$r}px;text-align:center;">
                <a href="{$href}" style="display:inline-block;padding:{$pad};font-family:{$t->font('sans')};font-size:15px;line-height:22px;font-weight:600;color:{$text};text-decoration:none;border-radius:{$r}px;white-space:nowrap;">{$label}</a>
                </td>

                HTML;
        }

        return self::html(<<<HTML
            <tr>
            <td class="ek-pad" style="padding:22px 32px 0 32px;">
            <table class="ek-btns" role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
            <tr>
            {$cells}</tr>
            </table>
            </td>
            </tr>
            HTML);
    }

    /**
     * Quiet technical details: small mono pairs, visually below everything else.
     *
     * @param array<string, string|SafeHtml> $rows Label => value
     */
    public function meta(string $label, array $rows): SafeHtml
    {
        $t = $this->theme;
        $label = self::esc($label);
        $html = '';
        foreach ($rows as $name => $value) {
            $name = self::esc((string) $name);
            $value = self::out($value);
            $html .= <<<HTML
                <tr>
                <td class="ek-label" width="132" style="width:132px;padding:3px 0;vertical-align:top;font-family:{$t->font('mono')};font-size:11px;line-height:18px;letter-spacing:0.04em;color:{$t->color('ink-subtle')};">{$name}</td>
                <td class="ek-value" style="padding:3px 0;vertical-align:top;font-family:{$t->font('mono')};font-size:11px;line-height:18px;letter-spacing:0.02em;color:{$t->color('ink-muted')};word-break:break-word;overflow-wrap:anywhere;">{$value}</td>
                </tr>

                HTML;
        }

        return self::html(<<<HTML
            <tr>
            <td class="ek-pad" style="padding:30px 32px 0 32px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-top:1px solid {$t->color('line')};">
            <tr>
            <td style="padding:16px 0 8px 0;font-family:{$t->font('mono')};font-size:10px;line-height:16px;letter-spacing:0.1em;text-transform:uppercase;color:{$t->color('ink-subtle')};">{$label}</td>
            </tr>
            <tr>
            <td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;">
            {$html}</table>
            </td>
            </tr>
            </table>
            </td>
            </tr>
            HTML);
    }

    /** The lines under the card: who sent this and why. */
    public function footer(string|SafeHtml ...$lines): SafeHtml
    {
        $t = $this->theme;
        $site = self::esc($t->siteUrl);
        $host = self::esc($t->siteHost());
        $legal = self::esc($t->legalName);
        $extra = '';
        foreach ($lines as $line) {
            $extra .= '<br>' . self::out($line);
        }

        return self::html(<<<HTML
            <tr>
            <td class="ek-pad" align="center" style="padding:22px 32px 0 32px;font-family:{$t->font('sans')};font-size:12px;line-height:20px;color:{$t->color('ink-subtle')};text-align:center;">
            <strong style="font-weight:600;color:{$t->color('ink-soft')};">{$legal}</strong> &nbsp;&middot;&nbsp; <a href="{$site}" style="color:{$t->color('link')};text-decoration:underline;">{$host}</a>{$extra}
            </td>
            </tr>
            HTML);
    }
}
