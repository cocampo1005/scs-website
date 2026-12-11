<?php

declare(strict_types=1);

namespace Scs\Contact\Tests;

use Scs\Contact\Turnstile\TurnstileResult;
use Scs\Contact\Turnstile\TurnstileVerifier;

/**
 * Stands in for Cloudflare. Like the real service, it accepts each token once:
 * "good-…" tokens pass the first time and are "timeout-or-duplicate" after.
 */
final class FakeTurnstile implements TurnstileVerifier
{
    /** @var list<array{string, string}> Every [token, ip] asked about */
    public array $calls = [];

    /** When set, every check returns this instead */
    public ?TurnstileResult $always = null;

    /** @var array<string, true> */
    private array $spent = [];

    public function verify(string $token, string $clientIp = ''): TurnstileResult
    {
        $this->calls[] = [$token, $clientIp];
        if ($this->always !== null) {
            return $this->always;
        }
        if ($token === '') {
            return TurnstileResult::failed('missing_token');
        }
        if (!str_starts_with($token, 'good-')) {
            return TurnstileResult::failed('invalid-input-response');
        }
        if (isset($this->spent[$token])) {
            return TurnstileResult::failed('timeout-or-duplicate');
        }
        $this->spent[$token] = true;
        return TurnstileResult::passed('solidcodesolutionsllc.com', 'contact');
    }
}
