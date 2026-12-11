<?php

declare(strict_types=1);

namespace Scs\Contact;

use RuntimeException;
use Scs\Contact\Turnstile\SiteverifyClient;

/** Settings from the server-only config.php (see config.example.php). */
final class Config
{
    /**
     * @param list<string> $allowedOrigins
     * @param array<string, mixed> $smtp
     * @param array{address: string, name?: string} $from
     * @param array{address: string, name?: string} $to
     * @param list<string> $trustedProxies
     * @param list<string> $turnstileHostnames Hostnames a Turnstile token may be issued for
     * @param array<string, mixed> $spam Overrides for Spam\SpamRules
     */
    public function __construct(
        public readonly string $transport,
        public readonly array $allowedOrigins,
        public readonly string $ipSalt,
        public readonly array $smtp = [],
        public readonly array $from = ['address' => ''],
        public readonly array $to = ['address' => ''],
        public readonly ?string $clientIpHeader = null,
        public readonly array $trustedProxies = [],
        public readonly string $subjectPrefix = '',
        public readonly string $timezone = 'UTC',
        public readonly int $sendsPerClient = 5,
        public readonly int $sendsWindow = 900,
        public readonly int $sendsPerEmail = 3,
        public readonly int $sendsEmailWindow = RateLimiter::HOUR,
        public readonly int $sitePerDay = 30,
        public readonly int $attemptsPerClient = 20,
        public readonly int $attemptsWindow = 600,
        public readonly int $attemptsSitePerHour = 300,
        public readonly int $minFillMs = 3000,
        public readonly string $siteUrl = '',
        public readonly string $turnstileSecret = '',
        public readonly array $turnstileHostnames = [],
        public readonly string $turnstileAction = 'contact',
        public readonly int $turnstileTimeout = 8,
        public readonly array $spam = [],
        public readonly int $duplicateWindow = RateLimiter::DAY,
        public readonly int $historyDays = 7,
        public readonly string $subjectTag = 'SCS',
    ) {
    }

    public static function load(string $path): self
    {
        if (!is_file($path)) {
            throw new RuntimeException('config_missing');
        }
        $values = require $path;
        if (!is_array($values)) {
            throw new RuntimeException('config_invalid');
        }
        return self::fromArray($values);
    }

    /** @param array<string, mixed> $v */
    public static function fromArray(array $v): self
    {
        $limits = $v['limits'] ?? [];
        $transport = (string) ($v['transport'] ?? 'smtp');
        $origins = array_values(array_map(
            static fn ($o) => rtrim((string) $o, '/'),
            (array) ($v['allowed_origins'] ?? []),
        ));

        $turnstile = (array) ($v['turnstile'] ?? []);
        $secret = trim((string) ($turnstile['secret_key'] ?? ''));
        if ($secret === '') {
            // The environment is the other place the secret may live
            $secret = trim((string) (getenv('TURNSTILE_SECRET_KEY') ?: ($_SERVER['TURNSTILE_SECRET_KEY'] ?? '')));
        }
        if ($secret === '' && $transport === 'file') {
            // Local development never sends mail, so Cloudflare's dummy secret is safe there
            $secret = SiteverifyClient::TEST_SECRET_PASS;
        }
        // A token is only valid for the pages allowed to post, unless told otherwise
        $hostnames = (array) ($turnstile['hostnames'] ?? array_map(
            static fn (string $origin): string => (string) parse_url($origin, PHP_URL_HOST),
            $origins,
        ));

        // The earlier top-level keys keep working: both now feed the scoring rules
        $spam = (array) ($v['spam'] ?? []);
        $spam['blocked_terms'] = array_merge((array) ($spam['blocked_terms'] ?? []), (array) ($v['blocked_terms'] ?? []));
        $spam['max_links'] ??= (int) ($limits['max_links'] ?? 3);
        $duplicates = (array) ($v['duplicates'] ?? []);

        $config = new self(
            transport: $transport,
            allowedOrigins: $origins,
            ipSalt: (string) ($v['ip_salt'] ?? ''),
            smtp: (array) ($v['smtp'] ?? []),
            from: (array) ($v['from'] ?? ['address' => '']),
            to: (array) ($v['to'] ?? ['address' => '']),
            clientIpHeader: isset($v['client_ip_header']) ? (string) $v['client_ip_header'] : null,
            trustedProxies: array_values(array_map('strval', (array) ($v['trusted_proxies'] ?? []))),
            subjectPrefix: (string) ($v['subject_prefix'] ?? ''),
            timezone: (string) ($v['timezone'] ?? 'UTC'),
            // per_client_per_hour is the name config.php files written before Dec 2026 use
            sendsPerClient: (int) ($limits['sends_per_client'] ?? $limits['per_client_per_hour'] ?? 5),
            sendsWindow: (int) ($limits['sends_window'] ?? 900),
            sendsPerEmail: (int) ($limits['sends_per_email'] ?? 3),
            sendsEmailWindow: (int) ($limits['sends_email_window'] ?? RateLimiter::HOUR),
            sitePerDay: (int) ($limits['site_per_day'] ?? 30),
            attemptsPerClient: (int) ($limits['attempts_per_client'] ?? 20),
            attemptsWindow: (int) ($limits['attempts_window'] ?? 600),
            attemptsSitePerHour: (int) ($limits['attempts_site_per_hour'] ?? 300),
            minFillMs: (int) ($limits['min_fill_ms'] ?? 3000),
            siteUrl: rtrim((string) ($v['site_url'] ?? $origins[0] ?? ''), '/'),
            turnstileSecret: $secret,
            turnstileHostnames: array_values(array_filter(array_map(
                static fn ($h): string => strtolower(trim((string) $h)),
                $hostnames,
            ))),
            turnstileAction: (string) ($turnstile['action'] ?? 'contact'),
            turnstileTimeout: (int) ($turnstile['timeout'] ?? 8),
            spam: $spam,
            duplicateWindow: (int) ($duplicates['window'] ?? RateLimiter::DAY),
            historyDays: (int) ($duplicates['memory_days'] ?? 7),
            subjectTag: (string) ($v['subject_tag'] ?? 'SCS'),
        );
        $config->check();
        return $config;
    }

    private function check(): void
    {
        $problems = [];
        if (!in_array($this->transport, ['smtp', 'file'], true)) {
            $problems[] = 'transport';
        }
        if ($this->allowedOrigins === []) {
            $problems[] = 'allowed_origins';
        }
        if (strlen($this->ipSalt) < 32) {
            $problems[] = 'ip_salt';
        }
        foreach (['sendsPerClient', 'sendsWindow', 'sendsPerEmail', 'sendsEmailWindow', 'sitePerDay', 'attemptsPerClient', 'attemptsWindow', 'attemptsSitePerHour'] as $limit) {
            if ($this->{$limit} < 1) {
                $problems[] = "limits.{$limit}";
            }
        }
        // A forwarded-IP header is only safe from known proxy addresses
        if ($this->clientIpHeader !== null && $this->trustedProxies === []) {
            $problems[] = 'trusted_proxies';
        }
        foreach ($this->trustedProxies as $range) {
            if (!IpRange::isValid($range)) {
                $problems[] = 'trusted_proxies';
            }
        }
        if (!in_array($this->timezone, timezone_identifiers_list(), true)) {
            $problems[] = 'timezone';
        }
        // No secret, no form: a missing key must never mean "skip the check".
        // The dummy secrets accept anything, so they can't guard a real inbox.
        $testSecret = SiteverifyClient::isTestSecret($this->turnstileSecret);
        if ($this->turnstileSecret === '' || ($testSecret && $this->transport === 'smtp')) {
            $problems[] = 'turnstile.secret_key';
        }
        if ($this->turnstileHostnames === [] && !$testSecret) {
            $problems[] = 'turnstile.hostnames';
        }
        if (preg_match('/^[A-Za-z0-9_-]{1,32}$/', $this->turnstileAction) !== 1) {
            $problems[] = 'turnstile.action';
        }
        if ($this->turnstileTimeout < 1) {
            $problems[] = 'turnstile.timeout';
        }
        if ($this->duplicateWindow < 0 || $this->historyDays < 1) {
            $problems[] = 'duplicates';
        }
        if (preg_match('/^[A-Za-z0-9 ._-]{1,24}$/', $this->subjectTag) !== 1) {
            $problems[] = 'subject_tag';
        }
        if (!preg_match('~^https?://[^/\s]+~', $this->siteUrl)) {
            $problems[] = 'site_url';
        }
        if ($this->transport === 'smtp') {
            foreach (['host', 'port', 'encryption', 'username', 'password'] as $key) {
                if (empty($this->smtp[$key])) {
                    $problems[] = "smtp.{$key}";
                }
            }
            if (!in_array($this->smtp['encryption'] ?? '', ['smtps', 'starttls'], true)) {
                $problems[] = 'smtp.encryption';
            }
            foreach (['from' => $this->from, 'to' => $this->to] as $key => $mailbox) {
                if (!ContactValidator::isEmail((string) ($mailbox['address'] ?? ''))) {
                    $problems[] = "{$key}.address";
                }
            }
        }
        if ($problems !== []) {
            // Key names only, never values
            throw new RuntimeException('config_invalid:' . implode(',', array_unique($problems)));
        }
    }
}
