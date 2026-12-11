<?php

declare(strict_types=1);

namespace Scs\Contact\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Scs\Contact\Turnstile\SiteverifyClient;
use Scs\Contact\Turnstile\TurnstileResult;

/** Siteverify's documented replies, fed through a fake HTTP call: no network. */
final class SiteverifyClientTest extends TestCase
{
    private const SECRET = '0x4AAAAAAA-real-looking-secret';
    private const HOSTS = ['solidcodesolutionsllc.com', 'www.solidcodesolutionsllc.com'];

    /** @var list<array{string, array<string, string>, int}> */
    private array $requests = [];

    /** @param array<string, mixed>|string|null $reply */
    private function client(array|string|null $reply, string $secret = self::SECRET): SiteverifyClient
    {
        $post = function (string $url, array $fields, int $timeout) use ($reply): ?string {
            $this->requests[] = [$url, $fields, $timeout];
            return is_array($reply) ? (string) json_encode($reply) : $reply;
        };
        return new SiteverifyClient($secret, self::HOSTS, 'contact', $post, 6);
    }

    /** @return array<string, mixed> */
    private static function success(array $overrides = []): array
    {
        return $overrides + [
            'success' => true,
            'challenge_ts' => '2026-12-10T21:20:25.229Z',
            'hostname' => 'solidcodesolutionsllc.com',
            'action' => 'contact',
            'error-codes' => [],
        ];
    }

    public function testPassesATokenIssuedForOurHostnameAndAction(): void
    {
        $result = $this->client(self::success())->verify('token-abc', '203.0.113.7');

        self::assertTrue($result->isPassed());
        self::assertSame('solidcodesolutionsllc.com', $result->hostname);
        self::assertSame('contact', $result->action);
        self::assertFalse($result->testKey);
        self::assertSame(
            [[SiteverifyClient::ENDPOINT, ['secret' => self::SECRET, 'response' => 'token-abc', 'remoteip' => '203.0.113.7'], 6]],
            $this->requests,
        );
    }

    public function testAcceptsEitherConfiguredHostnameWhateverItsCase(): void
    {
        self::assertTrue($this->client(self::success(['hostname' => 'WWW.SolidCodeSolutionsLLC.com']))->verify('t')->isPassed());
    }

    public function testAMissingTokenFailsWithoutAskingCloudflare(): void
    {
        $result = $this->client(self::success())->verify('');

        self::assertSame(TurnstileResult::FAILED, $result->status);
        self::assertSame('missing_token', $result->reason);
        self::assertSame([], $this->requests);
    }

    public function testAnOversizedTokenFailsWithoutAskingCloudflare(): void
    {
        $result = $this->client(self::success())->verify(str_repeat('a', SiteverifyClient::MAX_TOKEN_LENGTH + 1));

        self::assertSame('token_too_long', $result->reason);
        self::assertSame([], $this->requests);
    }

    /** @return iterable<string, array{list<string>, string}> */
    public static function rejections(): iterable
    {
        yield 'invalid or forged' => [['invalid-input-response'], 'invalid-input-response'];
        yield 'expired or already used' => [['timeout-or-duplicate'], 'timeout-or-duplicate'];
        yield 'empty at Cloudflare' => [['missing-input-response'], 'missing-input-response'];
        yield 'malformed request' => [['bad-request'], 'bad-request'];
        yield 'no code given' => [[], 'rejected'];
    }

    /** @param list<string> $codes */
    #[DataProvider('rejections')]
    public function testTokensCloudflareRejectsFail(array $codes, string $reason): void
    {
        $result = $this->client(['success' => false, 'error-codes' => $codes])->verify('token');

        self::assertSame(TurnstileResult::FAILED, $result->status);
        self::assertSame($reason, $result->reason);
    }

    public function testATokenFromAnotherSiteFails(): void
    {
        $result = $this->client(self::success(['hostname' => 'evil.example']))->verify('token');
        self::assertSame(TurnstileResult::FAILED, $result->status);
        self::assertSame('hostname_mismatch', $result->reason);
    }

    public function testATokenForAnotherActionFails(): void
    {
        foreach (['login', ''] as $action) {
            $result = $this->client(self::success(['action' => $action]))->verify('token');
            self::assertSame('action_mismatch', $result->reason);
        }
        $missing = self::success();
        unset($missing['action']);
        self::assertSame('action_mismatch', $this->client($missing)->verify('token')->reason);
    }

    /** @return iterable<string, array{array<string, mixed>|string|null, string}> */
    public static function outages(): iterable
    {
        yield 'no response' => [null, 'network'];
        yield 'an HTML error page' => ['<html>502 Bad Gateway</html>', 'bad_response'];
        yield 'JSON without a verdict' => [['hostname' => 'solidcodesolutionsllc.com'], 'bad_response'];
        yield 'a truthy string is not a verdict' => [['success' => 'true'], 'bad_response'];
        yield 'our secret is wrong' => [['success' => false, 'error-codes' => ['invalid-input-secret']], 'invalid-input-secret'];
        yield 'our secret is missing' => [['success' => false, 'error-codes' => ['missing-input-secret']], 'missing-input-secret'];
        yield 'Cloudflare error' => [['success' => false, 'error-codes' => ['internal-error']], 'internal-error'];
    }

    /** @param array<string, mixed>|string|null $reply */
    #[DataProvider('outages')]
    public function testWhenCloudflareCannotAnswerNobodyPasses(array|string|null $reply, string $reason): void
    {
        $result = $this->client($reply)->verify('token');

        self::assertSame(TurnstileResult::UNAVAILABLE, $result->status);
        self::assertFalse($result->isPassed());
        self::assertSame($reason, $result->reason);
    }

    public function testDummySecretsPassWithoutHostnameOrActionAndSayso(): void
    {
        // What Cloudflare really answers for 1x0000000000000000000000000000000AA
        $reply = ['success' => true, 'error-codes' => [], 'hostname' => 'example.com', 'metadata' => ['result_with_testing_key' => true]];
        $result = $this->client($reply, SiteverifyClient::TEST_SECRET_PASS)->verify('XXXX.DUMMY.TOKEN.XXXX');

        self::assertTrue($result->isPassed());
        self::assertTrue($result->testKey);
    }

    public function testARealSecretNeverTrustsATestingKeyReply(): void
    {
        $reply = ['success' => true, 'hostname' => 'example.com', 'metadata' => ['result_with_testing_key' => true]];
        self::assertSame('hostname_mismatch', $this->client($reply)->verify('XXXX.DUMMY.TOKEN.XXXX')->reason);
    }

    public function testKnowsCloudflaresDummySecrets(): void
    {
        self::assertTrue(SiteverifyClient::isTestSecret('1x0000000000000000000000000000000AA'));
        self::assertTrue(SiteverifyClient::isTestSecret('2x0000000000000000000000000000000AA'));
        self::assertTrue(SiteverifyClient::isTestSecret('3x0000000000000000000000000000000AA'));
        self::assertFalse(SiteverifyClient::isTestSecret(self::SECRET));
    }
}
