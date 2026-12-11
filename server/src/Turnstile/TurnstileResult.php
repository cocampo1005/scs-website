<?php

declare(strict_types=1);

namespace Scs\Contact\Turnstile;

/**
 * Outcome of one token check. `reason` is a short code that is safe to log:
 * Cloudflare's own error codes, or one of ours (missing_token, token_too_long,
 * hostname_mismatch, action_mismatch, network, bad_response).
 */
final class TurnstileResult
{
    public const PASSED = 'passed';
    /** The token is missing, invalid, expired, already used, or for another site */
    public const FAILED = 'failed';
    /** Cloudflare could not be asked, or rejected our secret: nobody is verified */
    public const UNAVAILABLE = 'unavailable';

    private function __construct(
        public readonly string $status,
        public readonly string $reason = '',
        public readonly string $hostname = '',
        public readonly string $action = '',
        public readonly bool $testKey = false,
    ) {
    }

    public static function passed(string $hostname, string $action, bool $testKey = false): self
    {
        return new self(self::PASSED, '', $hostname, $action, $testKey);
    }

    public static function failed(string $reason): self
    {
        return new self(self::FAILED, $reason);
    }

    public static function unavailable(string $reason): self
    {
        return new self(self::UNAVAILABLE, $reason);
    }

    public function isPassed(): bool
    {
        return $this->status === self::PASSED;
    }
}
