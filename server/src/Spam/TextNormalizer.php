<?php

declare(strict_types=1);

namespace Scs\Contact\Spam;

/**
 * Reduces free text to lower-case ASCII words separated by single spaces, so
 * rules match phrases whatever the punctuation, casing, accents or spacing
 * tricks ("S.E.O", "ＳＥＯ", "s e o", "SEO‑services" all become "seo ...").
 * Deliberately avoids ext-intl so results are the same on every host.
 */
final class TextNormalizer
{
    /** Placeholder a link is replaced with, so rules never match inside URLs */
    public const LINK = 'urltoken';

    // http(s):// and www. links, plus bare domains on common TLDs. The
    // lookbehind keeps the domain of an email address from counting as a link.
    private const URL = '~(?:https?://|www\.)[^\s<>"\')\]]+'
        . '|(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|ai|app|biz|info|xyz|online|site|top|shop|store|link|agency|digital|ly)\b(?:/[^\s<>"\')\]]*)?~iu';

    private const INVISIBLE = '/[\x{00AD}\x{034F}\x{061C}\x{180E}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2064}\x{FEFF}]/u';

    private const FOLD = [
        'à' => 'a', 'á' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'å' => 'a', 'ā' => 'a', 'æ' => 'ae',
        'ç' => 'c', 'ć' => 'c', 'č' => 'c', 'ď' => 'd', 'đ' => 'd',
        'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ē' => 'e', 'ė' => 'e', 'ę' => 'e', 'ě' => 'e',
        'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i', 'ī' => 'i', 'ı' => 'i',
        'ł' => 'l', 'ñ' => 'n', 'ń' => 'n', 'ň' => 'n',
        'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ö' => 'o', 'ø' => 'o', 'ō' => 'o', 'œ' => 'oe',
        'ř' => 'r', 'ś' => 's', 'š' => 's', 'ß' => 'ss', 'ť' => 't',
        'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'ū' => 'u', 'ů' => 'u',
        'ý' => 'y', 'ÿ' => 'y', 'ź' => 'z', 'ż' => 'z', 'ž' => 'z',
        // Look-alikes used to dodge keyword filters
        'а' => 'a', 'е' => 'e', 'о' => 'o', 'р' => 'p', 'с' => 'c', 'х' => 'x', 'у' => 'y', 'і' => 'i',
        '€' => '$', '£' => '$', '₹' => '$', '¥' => '$',
    ];

    /** @return list<string> Every link in the text, as written */
    public static function links(string $text): array
    {
        preg_match_all(self::URL, $text, $matches);
        return $matches[0];
    }

    /**
     * @param callable(string): string $replace Receives each link as written
     */
    public static function replaceLinks(string $text, callable $replace): string
    {
        return (string) preg_replace_callback(self::URL, static fn (array $m): string => $replace($m[0]), $text);
    }

    public static function normalize(string $text): string
    {
        $text = (string) preg_replace(self::INVISIBLE, '', $text);
        $text = self::halfWidth($text);
        $text = strtr(mb_strtolower($text), self::FOLD);
        $text = (string) preg_replace(self::URL, ' ' . self::LINK . ' ', $text);
        // "don't" → "dont", "we're" → "were": rules are written without apostrophes
        $text = (string) preg_replace('/[\'’‘ʼ`´]/u', '', $text);
        $text = (string) preg_replace('/[^a-z0-9$%]+/', ' ', $text);
        // Letters spaced out to dodge filters: "s e o" → "seo"
        $text = (string) preg_replace_callback(
            '/\b(?:[a-z] ){2,}[a-z]\b/',
            static fn (array $m): string => str_replace(' ', '', $m[0]),
            $text,
        );
        return trim((string) preg_replace('/ +/', ' ', $text));
    }

    /** Full-width forms (Ａ, １, ＄) to their ASCII equivalents */
    private static function halfWidth(string $text): string
    {
        return (string) preg_replace_callback(
            '/[\x{FF01}-\x{FF5E}]/u',
            static fn (array $m): string => mb_chr(mb_ord($m[0]) - 0xFEE0),
            $text,
        );
    }
}
