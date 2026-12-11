<?php

declare(strict_types=1);

namespace Scs\Contact\Turnstile;

/**
 * Checks a Cloudflare Turnstile token with the Siteverify API
 * (developers.cloudflare.com/turnstile/get-started/server-side-validation).
 * A token passes only when Cloudflare accepts it AND it was issued for one of
 * our hostnames with our action. Tokens are single use and expire after five
 * minutes; Cloudflare reports both as "timeout-or-duplicate".
 */
final class SiteverifyClient implements TurnstileVerifier
{
    public const ENDPOINT = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
    public const MAX_TOKEN_LENGTH = 2048;

    /** Cloudflare's published dummy secrets: always pass, always fail, already spent */
    public const TEST_SECRET_PASS = '1x0000000000000000000000000000000AA';
    public const TEST_SECRETS = [
        self::TEST_SECRET_PASS,
        '2x0000000000000000000000000000000AA',
        '3x0000000000000000000000000000000AA',
    ];

    /** Codes that mean the fault is ours or Cloudflare's, not the visitor's */
    private const SERVICE_ERRORS = ['missing-input-secret', 'invalid-input-secret', 'internal-error'];

    /** @var callable(string, array<string, string>, int): ?string */
    private $post;

    /**
     * @param list<string> $hostnames Hostnames a token may have been issued for
     * @param (callable(string, array<string, string>, int): ?string)|null $post
     *        Sends a form POST and returns the response body, or null when the
     *        request failed. Injected in tests.
     */
    public function __construct(
        private readonly string $secret,
        private readonly array $hostnames,
        private readonly string $action,
        ?callable $post = null,
        private readonly int $timeout = 8,
    ) {
        $this->post = $post ?? [HttpPost::class, 'send'];
    }

    public static function isTestSecret(string $secret): bool
    {
        return in_array($secret, self::TEST_SECRETS, true);
    }

    public function verify(string $token, string $clientIp = ''): TurnstileResult
    {
        if ($token === '') {
            return TurnstileResult::failed('missing_token');
        }
        if (strlen($token) > self::MAX_TOKEN_LENGTH) {
            return TurnstileResult::failed('token_too_long');
        }

        $fields = ['secret' => $this->secret, 'response' => $token];
        if ($clientIp !== '') {
            $fields['remoteip'] = $clientIp;
        }
        $body = ($this->post)(self::ENDPOINT, $fields, $this->timeout);
        if ($body === null) {
            return TurnstileResult::unavailable('network');
        }
        $data = json_decode($body, true);
        if (!is_array($data) || !is_bool($data['success'] ?? null)) {
            return TurnstileResult::unavailable('bad_response');
        }

        if (!$data['success']) {
            $codes = array_values(array_filter((array) ($data['error-codes'] ?? []), 'is_string'));
            $reason = $codes === [] ? 'rejected' : implode('.', $codes);
            return array_intersect($codes, self::SERVICE_ERRORS) !== []
                ? TurnstileResult::unavailable($reason)
                : TurnstileResult::failed($reason);
        }

        $hostname = is_string($data['hostname'] ?? null) ? $data['hostname'] : '';
        $action = is_string($data['action'] ?? null) ? $data['action'] : '';

        // Dummy secrets answer with example.com and no action, so those two
        // checks only apply to real keys. Config refuses dummy secrets with SMTP.
        if (self::isTestSecret($this->secret)) {
            return TurnstileResult::passed($hostname, $action, true);
        }
        if (!in_array(strtolower($hostname), $this->hostnames, true)) {
            return TurnstileResult::failed('hostname_mismatch');
        }
        if ($action !== $this->action) {
            return TurnstileResult::failed('action_mismatch');
        }
        return TurnstileResult::passed($hostname, $action);
    }
}
