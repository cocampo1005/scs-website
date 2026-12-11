<?php

declare(strict_types=1);

namespace Scs\Contact\Mail;

/**
 * An email ready for a transport: the same content as HTML and as plain text.
 * The recipient and the From address are not here; they are the transport's,
 * fixed by server configuration.
 */
final class ContactMessage
{
    public function __construct(
        public readonly string $subject,
        public readonly string $textBody,
        public readonly string $replyToAddress,
        public readonly string $replyToName,
        public readonly string $htmlBody = '',
    ) {
    }
}
