<?php

declare(strict_types=1);

namespace Scs\Contact;

use Scs\Contact\Spam\SpamVerdict;
use Scs\Contact\Turnstile\TurnstileResult;

/** One accepted submission with everything the checks learned about it. */
final class Inquiry
{
    // Crockford's base32: no I, L, O or U, so a reference reads back unambiguously
    private const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

    public function __construct(
        public readonly ContactSubmission $submission,
        public readonly SpamVerdict $verdict,
        public readonly TurnstileResult $turnstile,
        public readonly string $reference,
        public readonly int $receivedAt,
        public readonly string $sourceOrigin = '',
    ) {
    }

    /** e.g. SCS-20261210-7K3QX9: the UTC date and six random characters */
    public static function newReference(int $now, string $prefix = 'SCS'): string
    {
        $suffix = '';
        for ($i = 0; $i < 6; $i++) {
            $suffix .= self::ALPHABET[random_int(0, 31)];
        }
        // The prefix is the configured subject tag, which may hold spaces or dots
        $prefix = (string) preg_replace('/[^A-Z0-9]/', '', strtoupper($prefix));

        return sprintf('%s-%s-%s', $prefix !== '' ? $prefix : 'REF', gmdate('Ymd', $now), $suffix);
    }
}
