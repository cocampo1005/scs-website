<?php

declare(strict_types=1);

namespace Scs\Contact\Turnstile;

interface TurnstileVerifier
{
    /** Never throws: every failure is a result. */
    public function verify(string $token, string $clientIp = ''): TurnstileResult;
}
