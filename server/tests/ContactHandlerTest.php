<?php

declare(strict_types=1);

namespace Scs\Contact\Tests;

use PDO;
use PHPUnit\Framework\TestCase;
use Scs\Contact\Config;
use Scs\Contact\ContactHandler;
use Scs\Contact\ContactLog;
use Scs\Contact\Mail\InquiryEmail;
use Scs\Contact\Mail\Template\EmailKit;
use Scs\Contact\Mail\Template\EmailTheme;
use Scs\Contact\RateLimiter;
use Scs\Contact\Request;
use Scs\Contact\Response;
use Scs\Contact\Spam\SolicitationClassifier;
use Scs\Contact\Spam\SpamRules;
use Scs\Contact\SubmissionHistory;
use Scs\Contact\Turnstile\TurnstileResult;

final class ContactHandlerTest extends TestCase
{
    private const ORIGIN = 'https://solidcodesolutionsllc.com';
    private const T0 = 1_800_000_000;

    private FakeTransport $mail;
    private FakeTurnstile $turnstile;
    private string $logPath;
    private ContactHandler $handler;
    private int $tokens = 0;

    protected function setUp(): void
    {
        $this->mail = new FakeTransport();
        $this->turnstile = new FakeTurnstile();
        $this->logPath = (string) tempnam(sys_get_temp_dir(), 'scs-log-');
        $config = Config::fromArray([
            'transport' => 'file',
            'allowed_origins' => [self::ORIGIN . '/', 'https://staging.solidcodesolutionsllc.com'],
            'ip_salt' => str_repeat('s', 64),
            'subject_prefix' => '[test] ',
            'timezone' => 'America/New_York',
            'blocked_terms' => ['casino'],
        ]);
        $db = new PDO('sqlite::memory:');
        $this->handler = new ContactHandler(
            $config,
            RateLimiter::attempts($db, 20, 600, 300),
            // The production defaults (config.example.php)
            RateLimiter::sends($db, 5, 900, 30),
            RateLimiter::senders($db, 3, RateLimiter::HOUR),
            $this->mail,
            new ContactLog($this->logPath),
            $this->turnstile,
            new SolicitationClassifier(SpamRules::fromConfig($config->spam)),
            new SubmissionHistory($db, $config->ipSalt),
            new InquiryEmail(new EmailKit(EmailTheme::solidCodeSolutions($config->siteUrl)), $config->timezone, $config->subjectPrefix),
        );
    }

    protected function tearDown(): void
    {
        @unlink($this->logPath);
    }

    /**
     * A complete, valid form post. Each call gets a fresh token, as the widget
     * issues one per submission.
     *
     * @param array<string, mixed> $overrides
     */
    private function body(array $overrides = []): string
    {
        return (string) json_encode($overrides + [
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'company' => 'Acme Clinic',
            'service' => 'custom-software',
            'message' => "Hello,\nwe need a booking site for our clinic.",
            'phone' => ['digits' => '447700900123', 'dialCode' => '44', 'display' => '+44 7700 900123'],
            'confirm' => true,
            'website' => '',
            'elapsedMs' => 45_000,
            'turnstileToken' => 'good-' . ++$this->tokens,
        ]);
    }

    /** A different visitor's message each time, so nothing counts as a duplicate or hits the per-sender limit */
    private function distinct(int $i, array $overrides = []): string
    {
        return $this->body($overrides + ['message' => "We need a booking site for clinic number {$i}.", 'email' => "visitor{$i}@example.com"]);
    }

    private function post(string $body, array $request = []): Response
    {
        return $this->handler->handle(new Request(...$request + [
            'method' => 'POST',
            'contentType' => 'application/json',
            'body' => $body,
            'origin' => self::ORIGIN,
            'clientIp' => '203.0.113.7',
            'now' => self::T0,
        ]));
    }

    private function log(): string
    {
        return (string) file_get_contents($this->logPath);
    }

    public function testSendsAValidMessage(): void
    {
        $res = $this->post($this->body());

        self::assertSame(200, $res->status);
        self::assertSame(['ok' => true], $res->body);
        self::assertCount(1, $this->mail->sent);

        $msg = $this->mail->sent[0];
        self::assertSame('[test] [SCS] New Project Inquiry | Custom Software | Jane Doe', $msg->subject);
        self::assertSame('jane@example.com', $msg->replyToAddress);
        self::assertSame('Jane Doe', $msg->replyToName);
        self::assertStringContainsString("Phone: +44 7700 900123\nWhatsApp: https://wa.me/447700900123", $msg->textBody);
        self::assertStringContainsString("PROJECT DETAILS\nHello,\nwe need a booking site", $msg->textBody);
        self::assertStringContainsString('Company: Acme Clinic', $msg->textBody);
        self::assertStringContainsString('Service: Custom software application', $msg->textBody);
        self::assertStringContainsString('Submitted: Fri, Jan 15, 2027 at 3:00 AM EST', $msg->textBody);
        self::assertStringContainsString('contact form on https://solidcodesolutionsllc.com.', $msg->textBody);
        self::assertStringContainsString('Turnstile: Verified by Cloudflare (solidcodesolutionsllc.com, action "contact")', $msg->textBody);
        self::assertStringContainsString('<!DOCTYPE html>', $msg->htmlBody);
        self::assertStringContainsString('New Project Inquiry', $msg->htmlBody);
    }

    public function testAsksCloudflareAboutTheTokenWithTheVisitorsAddress(): void
    {
        $this->post($this->body(['turnstileToken' => 'good-abc']));
        self::assertSame([['good-abc', '203.0.113.7']], $this->turnstile->calls);
    }

    public function testOmitsAnEmptyPhone(): void
    {
        $this->post($this->body(['phone' => ['digits' => '1', 'dialCode' => '1', 'display' => '+1']]));
        self::assertStringNotContainsString('Phone:', $this->mail->sent[0]->textBody);
        self::assertStringNotContainsString('wa.me', $this->mail->sent[0]->textBody . $this->mail->sent[0]->htmlBody);
        self::assertStringNotContainsString('tel:', $this->mail->sent[0]->htmlBody);
    }

    public function testRejectsOtherMethods(): void
    {
        $res = $this->post('', ['method' => 'GET']);
        self::assertSame(405, $res->status);
        self::assertSame('POST', $res->headers['Allow']);
    }

    public function testRequiresJson(): void
    {
        self::assertSame(415, $this->post($this->body(), ['contentType' => 'text/plain'])->status);
        self::assertSame(415, $this->post($this->body(), ['contentType' => 'application/x-www-form-urlencoded'])->status);
        self::assertSame(200, $this->post($this->body(), ['contentType' => 'application/json; charset=utf-8'])->status);
    }

    public function testRejectsOversizedBodies(): void
    {
        $res = $this->post(str_repeat(' ', Request::MAX_BODY_BYTES + 1));
        self::assertSame(413, $res->status);
        self::assertSame([], $this->mail->sent);
    }

    public function testAcceptsTheLongestAllowedMessageInAnyScript(): void
    {
        // 5,000 three-byte characters plus a full-size token still fit the body limit
        $body = $this->body(['message' => str_repeat('漢', 5000), 'turnstileToken' => 'good-' . str_repeat('a', 2040)]);
        self::assertLessThan(Request::MAX_BODY_BYTES, strlen($body));
        self::assertSame(200, $this->post($body)->status);
    }

    public function testRejectsUnknownOrigins(): void
    {
        self::assertSame(403, $this->post($this->body(), ['origin' => 'https://evil.example'])->status);
        self::assertSame(403, $this->post($this->body(), ['origin' => 'null'])->status);
        self::assertSame(403, $this->post($this->body(), ['origin' => ''])->status, 'no Origin and no Referer');
        self::assertSame(403, $this->post($this->body(), ['origin' => 'http://solidcodesolutionsllc.com'])->status);
        self::assertSame([], $this->mail->sent);
        self::assertSame([], $this->turnstile->calls, 'never reaches verification');
    }

    public function testFallsBackToTheReferer(): void
    {
        $res = $this->post($this->body(), ['origin' => '', 'referer' => 'https://staging.solidcodesolutionsllc.com/contact?x=1']);
        self::assertSame(200, $res->status);
    }

    public function testRejectsMalformedJson(): void
    {
        self::assertSame(400, $this->post('{"name":')->status);
        self::assertSame(400, $this->post('"just a string"')->status);
    }

    public function testAFilledHoneypotIsDeliveredFlaggedNotDropped(): void
    {
        // A password manager can fill the hidden field for a real person, so
        // the message arrives, labelled for review, instead of vanishing
        $res = $this->post($this->body(['website' => 'https://autofilled.example']));

        self::assertSame(['ok' => true], $res->body);
        self::assertCount(1, $this->mail->sent);
        self::assertStringContainsString('[SCS POSSIBLE SPAM]', $this->mail->sent[0]->subject);
        self::assertStringContainsString('Hidden anti-spam field was filled in', $this->mail->sent[0]->textBody);
        self::assertMatchesRegularExpression('/ sent_flagged client=\S+ ref:\S+,score:\d+,rules:[a-z_.]*honeypot/', (string) file_get_contents($this->logPath));
    }

    public function testAFilledHoneypotNeverOutweighsGenuineSigns(): void
    {
        // However strongly the message reads as a real inquiry
        $res = $this->post($this->body(['website' => 'x', 'message' => 'We need a booking system for our clinic. Our staff track appointments in spreadsheets. Could you send a quote?']));
        self::assertSame(200, $res->status);
        self::assertStringContainsString('POSSIBLE SPAM', $this->mail->sent[0]->subject);
    }

    public function testAFilledHoneypotStillNeedsAValidToken(): void
    {
        foreach (['forged', ''] as $token) {
            $res = $this->post($this->body(['website' => 'https://spam.example', 'turnstileToken' => $token]));
            self::assertSame(403, $res->status);
        }
        self::assertSame([], $this->mail->sent);
    }

    public function testAnEmptyHoneypotIsNotASignal(): void
    {
        foreach (['', '   ', null] as $empty) {
            $this->post($this->distinct(1, ['website' => $empty]));
        }
        self::assertCount(1, $this->mail->sent, 'the repeats are duplicates');
        self::assertStringNotContainsString('POSSIBLE SPAM', $this->mail->sent[0]->subject);
        self::assertStringNotContainsString('Hidden anti-spam field', $this->mail->sent[0]->textBody);
    }

    public function testAFastSubmissionAddsToTheScoreButIsNotRejected(): void
    {
        // Pasted text and autofill can be quicker than a bot threshold
        $res = $this->post($this->body(['elapsedMs' => 900]));

        self::assertSame(200, $res->status);
        self::assertCount(1, $this->mail->sent);
        $msg = $this->mail->sent[0];
        self::assertStringNotContainsString('POSSIBLE SPAM', $msg->subject, 'speed alone never flags');
        self::assertStringContainsString('Indicators: Sent within seconds of the form opening', $msg->textBody);
    }

    public function testSpeedTipsABorderlineMessageIntoReview(): void
    {
        // A mild pitch scores under the threshold on its own; sent in under a second, it reaches it
        $pitch = 'Hello, we offer web design services and would love to work with you.';
        $this->post($this->distinct(1, ['message' => $pitch]));
        $this->post($this->distinct(2, ['message' => $pitch . ' Today.', 'elapsedMs' => 400]));

        self::assertStringNotContainsString('POSSIBLE SPAM', $this->mail->sent[0]->subject);
        self::assertStringContainsString('POSSIBLE SPAM', $this->mail->sent[1]->subject);
    }

    public function testMissingTimingIsNotTreatedAsABot(): void
    {
        $body = json_decode($this->body(), true);
        unset($body['elapsedMs']);
        self::assertSame(200, $this->post((string) json_encode($body))->status);
        self::assertCount(1, $this->mail->sent);
    }

    public function testReturnsFieldErrors(): void
    {
        $res = $this->post($this->body(['name' => "Jane\r\nBcc: x@example.com", 'email' => 'bad']));

        self::assertSame(422, $res->status);
        self::assertSame('validation', $res->body['error']);
        self::assertSame(['name', 'email'], array_keys($res->body['fields']));
        self::assertSame([], $this->mail->sent);
    }

    public function testADirectPostCannotSkipTheFieldsTheFormRequires(): void
    {
        // What a script posting straight to the endpoint might send: the old
        // three-field shape, with a perfectly good token
        $res = $this->post((string) json_encode([
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'message' => 'We need a booking site for our clinic.',
            'turnstileToken' => 'good-direct',
        ]));

        self::assertSame(422, $res->status);
        self::assertSame(['service', 'confirm'], array_keys($res->body['fields']));

        foreach (['true', 1, 'on', null] as $notTrue) {
            self::assertArrayHasKey('confirm', $this->post($this->body(['confirm' => $notTrue]))->body['fields']);
        }
        self::assertArrayHasKey('service', $this->post($this->body(['service' => 'seo-services']))->body['fields']);
        self::assertSame([], $this->mail->sent);
    }

    // --- Turnstile -----------------------------------------------------------

    public function testAValidFormWithoutATokenIsRefused(): void
    {
        $body = json_decode($this->body(), true);
        unset($body['turnstileToken']);

        foreach ([$body, ['turnstileToken' => ''] + $body, ['turnstileToken' => ['good-1']] + $body, ['turnstileToken' => true] + $body] as $attempt) {
            $res = $this->post((string) json_encode($attempt));
            self::assertSame(403, $res->status);
            self::assertSame(['ok' => false, 'error' => 'verification'], $res->body);
        }
        self::assertSame([], $this->mail->sent);
        self::assertStringContainsString('turnstile_failed client=', $this->log());
        self::assertStringContainsString('missing_token', $this->log());
    }

    public function testAnInvalidOrForgedTokenIsRefused(): void
    {
        $res = $this->post($this->body(['turnstileToken' => 'made-up-token']));

        self::assertSame(403, $res->status);
        self::assertSame('verification', $res->body['error']);
        self::assertSame([], $this->mail->sent);
        self::assertStringContainsString('invalid-input-response', $this->log());
    }

    public function testAnExpiredTokenIsRefused(): void
    {
        $this->turnstile->always = TurnstileResult::failed('timeout-or-duplicate');
        self::assertSame(403, $this->post($this->body())->status);
        self::assertSame([], $this->mail->sent);
    }

    public function testATokenWorksOnlyOnce(): void
    {
        self::assertSame(200, $this->post($this->distinct(1, ['turnstileToken' => 'good-once']))->status);
        // Replaying the token with a new message: Cloudflare has already spent it
        $replay = $this->post($this->distinct(2, ['turnstileToken' => 'good-once']));

        self::assertSame(403, $replay->status);
        self::assertCount(1, $this->mail->sent);
        self::assertStringContainsString('timeout-or-duplicate', $this->log());
    }

    public function testATokenForAnotherSiteOrActionIsRefused(): void
    {
        foreach (['hostname_mismatch', 'action_mismatch'] as $reason) {
            $this->turnstile->always = TurnstileResult::failed($reason);
            self::assertSame(403, $this->post($this->body())->status);
        }
        self::assertSame([], $this->mail->sent);
    }

    public function testWhenCloudflareIsUnreachableNothingIsSent(): void
    {
        $this->turnstile->always = TurnstileResult::unavailable('network');
        $res = $this->post($this->body());

        self::assertSame(503, $res->status);
        self::assertSame(['ok' => false, 'error' => 'unavailable'], $res->body);
        self::assertSame([], $this->mail->sent);
        self::assertStringContainsString('turnstile_unavailable client=', $this->log());
    }

    public function testFailedVerificationsCountAsAttempts(): void
    {
        for ($i = 0; $i < 20; $i++) {
            self::assertSame(403, $this->post($this->body(['turnstileToken' => 'forged']))->status);
        }
        self::assertSame(429, $this->post($this->body())->status);
        self::assertSame([], $this->mail->sent);
    }

    // --- Solicitations -------------------------------------------------------

    public function testASolicitationIsDeliveredWithTheSpamSubject(): void
    {
        $pitch = (require __DIR__ . '/fixtures/messages.php')['solicitation']['seo audit'];
        $res = $this->post($this->body(['name' => 'David Miller', 'message' => $pitch]));

        self::assertSame(['ok' => true], $res->body, 'the sender is told nothing different');
        self::assertCount(1, $this->mail->sent, 'never discarded for its content');
        $msg = $this->mail->sent[0];
        self::assertSame('[test] [SCS POSSIBLE SPAM] Contact Form Submission | David Miller', $msg->subject);
        self::assertStringContainsString('Suspected Solicitation', $msg->htmlBody);
        self::assertStringContainsString('Classification: Suspected solicitation', $msg->textBody);
        self::assertMatchesRegularExpression('/ sent_flagged client=[0-9a-f]{12} ref:SCS-20270115-[0-9A-Z]{6},score:\d+,rules:[a-z_.]+$/m', $this->log());
    }

    public function testFormerlyRejectedContentIsNowDeliveredAsFlagged(): void
    {
        // A blocked term and a pile of links used to get a 422; both now arrive, labelled
        $this->post($this->body(['message' => 'Best online CASINO offers for you']));
        $this->post($this->body(['message' => 'Look: https://a.example https://b.example https://c.example https://d.example https://e.example we offer SEO services']));

        self::assertCount(2, $this->mail->sent);
        foreach ($this->mail->sent as $msg) {
            self::assertStringContainsString('[SCS POSSIBLE SPAM]', $msg->subject);
        }
    }

    public function testTheSamePitchFromSeveralSendersIsFlagged(): void
    {
        // Mild enough to pass once; the repetition is what gives it away
        $message = 'Good day. We offer vendor partnerships. Kindly advise who handles them at your company.';
        self::assertStringNotContainsString('POSSIBLE SPAM', $this->postAndGetSubject(['message' => $message, 'email' => 'a@one.example']));
        // Reworded only in punctuation and case, from two more addresses
        $this->post($this->body(['message' => strtoupper($message), 'email' => 'b@two.example']), ['clientIp' => '198.51.100.2']);
        $third = $this->postAndGetSubject(['message' => str_replace('.', '!!', $message), 'email' => 'c@three.example', 'service' => 'website']);

        self::assertCount(3, $this->mail->sent);
        self::assertStringContainsString('Same message already received from another sender', $this->mail->sent[2]->textBody);
        self::assertStringNotContainsString('New Project Inquiry', $third);
    }

    /** @param array<string, mixed> $overrides */
    private function postAndGetSubject(array $overrides): string
    {
        $this->post($this->body($overrides));
        return $this->mail->sent[array_key_last($this->mail->sent)]->subject;
    }

    // --- Duplicates ----------------------------------------------------------

    public function testARepeatedSubmissionIsAnsweredOkButSentOnce(): void
    {
        self::assertSame(200, $this->post($this->body())->status);
        // A double click, a retry after a slow response, a resend an hour later
        self::assertSame(['ok' => true], $this->post($this->body(), ['now' => self::T0 + 1])->body);
        self::assertSame(['ok' => true], $this->post($this->body(['message' => "HELLO,   we need a booking site for our clinic!"]), ['now' => self::T0 + 3600])->body);

        self::assertCount(1, $this->mail->sent);
        self::assertSame(2, substr_count($this->log(), ' duplicate client='));
    }

    public function testDuplicatesDoNotUseUpTheSendLimit(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->post($this->body());
        }
        self::assertSame(200, $this->post($this->distinct(1))->status);
        self::assertCount(2, $this->mail->sent);
    }

    public function testTheSameMessageIsAcceptedAgainAfterTheWindow(): void
    {
        $this->post($this->body());
        $this->post($this->body(), ['now' => self::T0 + RateLimiter::DAY + 1]);
        self::assertCount(2, $this->mail->sent);
    }

    public function testAFailedSendCanBeRetriedAndIsNotADuplicate(): void
    {
        $this->mail->failWith = 'smtp_connect';
        self::assertSame(503, $this->post($this->body())->status);

        $this->mail->failWith = null;
        self::assertSame(200, $this->post($this->body(), ['now' => self::T0 + 30])->status);
        self::assertCount(1, $this->mail->sent);
    }

    // --- Rate limits ---------------------------------------------------------

    public function testRateLimitsTheSixthMessageInAnHour(): void
    {
        for ($i = 0; $i < 5; $i++) {
            self::assertSame(200, $this->post($this->distinct($i), ['now' => self::T0 + $i])->status);
        }
        $res = $this->post($this->distinct(5), ['now' => self::T0 + 600]);

        // Five per 15 minutes: a slot frees up when the first send is 900 s old
        self::assertSame(429, $res->status);
        self::assertSame(['ok' => false, 'error' => 'rate_limited', 'retryAfter' => 300], $res->body);
        self::assertSame('300', $res->headers['Retry-After']);
        self::assertCount(5, $this->mail->sent);

        $other = $this->post($this->distinct(6), ['now' => self::T0 + 600, 'clientIp' => '198.51.100.2']);
        self::assertSame(200, $other->status);

        // The limited message was not delivered, so it is not a duplicate later
        self::assertSame(200, $this->post($this->distinct(5), ['now' => self::T0 + 3700])->status);
    }

    public function testInvalidSubmissionsDoNotUseUpTheSendLimit(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->post($this->body(['email' => 'bad']));
        }
        self::assertSame(200, $this->post($this->body())->status);
    }

    public function testRepeatedInvalidRequestsHitTheAttemptLimit(): void
    {
        for ($i = 0; $i < 20; $i++) {
            self::assertSame(422, $this->post($this->body(['email' => 'bad']), ['now' => self::T0 + $i])->status);
        }
        $res = $this->post($this->body(), ['now' => self::T0 + 30]);

        self::assertSame(429, $res->status, 'even a valid message waits once attempts are used up');
        self::assertSame(570, $res->body['retryAfter']);
        self::assertSame([], $this->mail->sent);
        self::assertStringContainsString('attempts_limited', $this->log());

        self::assertSame(200, $this->post($this->body(), ['now' => self::T0 + 600])->status);
    }

    public function testEveryKindOfRejectedPostCountsAsAnAttempt(): void
    {
        $abuse = [
            [$this->body(), ['origin' => 'https://evil.example']],
            ['{"name":', []],
            [$this->body(), ['contentType' => 'text/plain']],
            [str_repeat(' ', Request::MAX_BODY_BYTES + 1), []],
            [$this->body(['turnstileToken' => 'forged']), []],
        ];
        for ($i = 0; $i < 20; $i++) {
            [$body, $request] = $abuse[$i % count($abuse)];
            $this->post($body, $request);
        }
        self::assertSame(429, $this->post($this->body())->status);
    }

    public function testNonPostRequestsAreNotStored(): void
    {
        for ($i = 0; $i < 30; $i++) {
            $this->post('', ['method' => 'GET']);
        }
        self::assertSame(200, $this->post($this->body())->status);
    }

    public function testSmtpFailuresUseUpTheSendLimit(): void
    {
        $this->mail->failWith = 'smtp_connect';
        for ($i = 0; $i < 5; $i++) {
            self::assertSame(503, $this->post($this->distinct($i), ['now' => self::T0 + $i])->status);
        }
        $this->mail->failWith = null;
        self::assertSame(429, $this->post($this->body(), ['now' => self::T0 + 10])->status);
        self::assertSame([], $this->mail->sent);
    }

    public function testThreeMessagesPerSenderAddressPerHour(): void
    {
        // From three different connections, so only the per-sender limit applies
        foreach (['198.51.100.1', '198.51.100.2', '198.51.100.3'] as $i => $ip) {
            self::assertSame(200, $this->post($this->distinct($i, ['email' => 'pat@example.com']), ['clientIp' => $ip, 'now' => self::T0 + $i])->status);
        }
        // The address in other letter case is the same sender
        $res = $this->post($this->distinct(4, ['email' => 'PAT@Example.com']), ['clientIp' => '198.51.100.4', 'now' => self::T0 + 60]);

        self::assertSame(429, $res->status);
        self::assertSame(3540, $res->body['retryAfter']);
        self::assertCount(3, $this->mail->sent);
        self::assertStringContainsString('sender_limited client=', $this->log());
        self::assertStringNotContainsString('pat@example.com', $this->log());

        // Someone else on that same connection is unaffected, and pat can write again after the hour
        self::assertSame(200, $this->post($this->distinct(5), ['clientIp' => '198.51.100.4', 'now' => self::T0 + 61])->status);
        self::assertSame(200, $this->post($this->distinct(4, ['email' => 'pat@example.com']), ['clientIp' => '198.51.100.4', 'now' => self::T0 + 3601])->status);
    }

    public function testASenderLimitedMessageCanBeSentLaterAndIsNotADuplicate(): void
    {
        for ($i = 0; $i < 3; $i++) {
            $this->post($this->distinct($i, ['email' => 'pat@example.com']), ['clientIp' => "198.51.100.{$i}"]);
        }
        // Each attempt carries a fresh token, as the form gets one per send
        self::assertSame(429, $this->post($this->distinct(9, ['email' => 'pat@example.com']), ['clientIp' => '198.51.100.9'])->status);
        self::assertSame(200, $this->post($this->distinct(9, ['email' => 'pat@example.com']), ['clientIp' => '198.51.100.9', 'now' => self::T0 + 3601])->status);
        self::assertCount(4, $this->mail->sent);
    }

    // --- Failures and logging ------------------------------------------------

    public function testReportsSendFailuresAsUnavailable(): void
    {
        $this->mail->failWith = 'smtp_auth';
        $res = $this->post($this->body());

        self::assertSame(503, $res->status);
        self::assertSame(['ok' => false, 'error' => 'unavailable'], $res->body);
        self::assertStringContainsString('send_failed client=', $this->log());
        self::assertStringContainsString('smtp_auth', $this->log());
    }

    public function testLogsOutcomesWithoutPersonalData(): void
    {
        $this->post($this->body());
        $this->post($this->body(['email' => 'bad']));
        $this->post($this->body(), ['origin' => 'https://evil.example']);
        $this->post($this->body(['turnstileToken' => 'forged']));

        $log = $this->log();
        self::assertMatchesRegularExpression('/^2027-01-15T\S+Z sent client=[0-9a-f]{12} ref:SCS-20270115-[0-9A-Z]{6},score:0$/m', $log);
        self::assertStringContainsString('invalid client=', $log);
        self::assertStringContainsString('forbidden_origin client=', $log);
        self::assertStringContainsString('turnstile_failed client=', $log);
        foreach (['Jane', 'jane@example.com', 'booking', '203.0.113.7', '7700', 'Acme', 'good-', 'forged'] as $private) {
            self::assertStringNotContainsString($private, $log);
        }
    }

    public function testErrorResponsesNeverContainExceptionDetails(): void
    {
        $this->mail->failWith = 'smtp_connect';
        $json = (string) json_encode($this->post($this->body())->body);
        self::assertSame('{"ok":false,"error":"unavailable"}', $json);
    }
}
