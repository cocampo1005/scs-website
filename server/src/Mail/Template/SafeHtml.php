<?php

declare(strict_types=1);

namespace Scs\Contact\Mail\Template;

/**
 * Markup that EmailKit built itself and may be output as is. Everything else
 * the kit receives is treated as text and escaped, so user input can only
 * reach an email as markup through a deliberate EmailKit::html() call.
 */
final class SafeHtml
{
    public function __construct(public readonly string $html)
    {
    }

    public function __toString(): string
    {
        return $this->html;
    }
}
