<?php

declare(strict_types=1);

namespace Scs\Contact\Tests;

use PHPUnit\Framework\TestCase;
use RuntimeException;
use Scs\Contact\Config;
use Scs\Contact\Turnstile\SiteverifyClient;

final class ConfigTest extends TestCase
{
    private const REAL_SECRET = '0x4AAAAAAA-real-looking-secret';

    private const DEV = ['transport' => 'file', 'allowed_origins' => ['https://example.com'], 'ip_salt' => 'ssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssss'];

    protected function tearDown(): void
    {
        putenv('TURNSTILE_SECRET_KEY');
        unset($_SERVER['TURNSTILE_SECRET_KEY']);
    }

    /** @param array<string, mixed> $values */
    private static function problems(array $values): string
    {
        try {
            Config::fromArray($values);
            return '';
        } catch (RuntimeException $e) {
            return $e->getMessage();
        }
    }

    /** @return array<string, mixed> A config that would run in production */
    private static function production(): array
    {
        $config = require dirname(__DIR__) . '/config.example.php';
        $config['ip_salt'] = bin2hex(random_bytes(32));
        $config['smtp']['password'] = 'set-on-server';
        $config['turnstile']['secret_key'] = self::REAL_SECRET;
        return $config;
    }

    public function testTheExampleNeedsOnlyThePasswordSaltAndTurnstileSecret(): void
    {
        $example = require dirname(__DIR__) . '/config.example.php';
        self::assertSame('config_invalid:ip_salt,turnstile.secret_key,smtp.password', self::problems($example), 'the example must not be usable as-is');

        $config = Config::fromArray(self::production());
        self::assertSame('smtp', $config->transport);
        self::assertSame(465, $config->smtp['port']);
        self::assertSame(self::REAL_SECRET, $config->turnstileSecret);
        self::assertSame('contact', $config->turnstileAction);
        self::assertSame('https://solidcodesolutionsllc.com', $config->siteUrl);
        self::assertSame(6, $config->spam['threshold']);
    }

    public function testErrorsNameKeysButNeverValues(): void
    {
        $message = self::problems([
            'allowed_origins' => ['https://example.com'],
            'ip_salt' => 'short-secret-value',
            'smtp' => ['host' => 'smtp.example.com', 'port' => 465, 'encryption' => 'tls', 'username' => 'u', 'password' => 'hunter2'],
            'from' => ['address' => 'website@example.com'],
            'to' => ['address' => 'not-an-email'],
            'turnstile' => ['secret_key' => self::REAL_SECRET],
        ]);

        self::assertSame('config_invalid:ip_salt,smtp.encryption,to.address', $message);
        self::assertStringNotContainsString('hunter2', $message);
        self::assertStringNotContainsString('short-secret', $message);
    }

    public function testAForwardedIpHeaderNeedsTrustedProxies(): void
    {
        foreach ([[], ['10.0.0.0/99']] as $proxies) {
            self::assertSame(
                'config_invalid:trusted_proxies',
                self::problems(self::DEV + ['client_ip_header' => 'HTTP_X_FORWARDED_FOR', 'trusted_proxies' => $proxies]),
            );
        }

        $config = Config::fromArray(self::DEV + ['client_ip_header' => 'HTTP_X_FORWARDED_FOR', 'trusted_proxies' => ['10.0.0.0/8']]);
        self::assertSame(['10.0.0.0/8'], $config->trustedProxies);
    }

    public function testMissingFile(): void
    {
        $this->expectExceptionMessage('config_missing');
        Config::load(__DIR__ . '/does-not-exist.php');
    }

    // --- Turnstile: production must fail closed ------------------------------

    public function testProductionRefusesToRunWithoutATurnstileSecret(): void
    {
        foreach ([null, '', '   '] as $missing) {
            $config = self::production();
            $config['turnstile']['secret_key'] = $missing;
            self::assertSame('config_invalid:turnstile.secret_key', self::problems($config));
        }

        $config = self::production();
        unset($config['turnstile']);
        self::assertSame('config_invalid:turnstile.secret_key', self::problems($config), 'a config.php written before Turnstile existed');
    }

    public function testProductionRefusesCloudflaresTestSecrets(): void
    {
        foreach (SiteverifyClient::TEST_SECRETS as $secret) {
            $config = self::production();
            $config['turnstile']['secret_key'] = $secret;
            self::assertSame('config_invalid:turnstile.secret_key', self::problems($config));
        }
    }

    public function testTheSecretCanComeFromTheEnvironmentAndIsNeverReported(): void
    {
        $config = self::production();
        $config['turnstile']['secret_key'] = '';

        putenv('TURNSTILE_SECRET_KEY=' . self::REAL_SECRET);
        self::assertSame(self::REAL_SECRET, Config::fromArray($config)->turnstileSecret);

        putenv('TURNSTILE_SECRET_KEY');
        $_SERVER['TURNSTILE_SECRET_KEY'] = self::REAL_SECRET; // Apache SetEnv arrives here
        self::assertSame(self::REAL_SECRET, Config::fromArray($config)->turnstileSecret);

        // config.php wins over the environment
        $config['turnstile']['secret_key'] = 'from-config-file';
        self::assertSame('from-config-file', Config::fromArray($config)->turnstileSecret);

        $config['turnstile']['action'] = 'not a valid action!';
        self::assertStringNotContainsString('from-config-file', self::problems($config));
    }

    public function testLocalDevelopmentDefaultsToTheAlwaysPassTestSecret(): void
    {
        $config = Config::fromArray(self::DEV);
        self::assertSame(SiteverifyClient::TEST_SECRET_PASS, $config->turnstileSecret);
        self::assertSame('https://example.com', $config->siteUrl);
    }

    public function testTokensAreTiedToTheAllowedOriginsHostsUnlessToldOtherwise(): void
    {
        self::assertSame(['solidcodesolutionsllc.com', 'www.solidcodesolutionsllc.com'], Config::fromArray(self::production())->turnstileHostnames);

        $config = self::production();
        $config['turnstile']['hostnames'] = ['Forms.Example.com '];
        self::assertSame(['forms.example.com'], Config::fromArray($config)->turnstileHostnames);

        $config['turnstile']['hostnames'] = [];
        self::assertSame('config_invalid:turnstile.hostnames', self::problems($config), 'a real key with nothing to check tokens against');
    }

    public function testRejectsNonsenseTurnstileAndDuplicateSettings(): void
    {
        $config = self::production();
        $config['turnstile']['action'] = 'has spaces';
        $config['turnstile']['timeout'] = 0;
        $config['duplicates'] = ['window' => -1];
        $config['subject_tag'] = "SCS]\r\nBcc: x";
        self::assertSame('config_invalid:turnstile.action,turnstile.timeout,duplicates,subject_tag', self::problems($config));
    }

    // --- Spam settings -------------------------------------------------------

    public function testTheEarlierBlocklistAndLinkKeysStillWork(): void
    {
        // The shape of a config.php written before scoring existed
        $config = Config::fromArray(self::DEV + ['blocked_terms' => ['casino'], 'limits' => ['max_links' => 2]]);
        self::assertSame(['casino'], $config->spam['blocked_terms']);
        self::assertSame(2, $config->spam['max_links']);

        $merged = Config::fromArray(self::DEV + ['blocked_terms' => ['casino'], 'spam' => ['blocked_terms' => ['vape'], 'max_links' => 5]]);
        self::assertSame(['vape', 'casino'], $merged->spam['blocked_terms']);
        self::assertSame(5, $merged->spam['max_links']);
    }
}
