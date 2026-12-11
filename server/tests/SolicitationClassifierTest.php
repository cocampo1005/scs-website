<?php

declare(strict_types=1);

namespace Scs\Contact\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Scs\Contact\ContactSubmission;
use Scs\Contact\Spam\SolicitationClassifier;
use Scs\Contact\Spam\SpamRules;
use Scs\Contact\Spam\SpamVerdict;
use Scs\Contact\Spam\TextNormalizer;

final class SolicitationClassifierTest extends TestCase
{
    /** @param array<string, mixed> $spam Overrides, as in config.php */
    private static function classify(string $message, array $input = [], array $spam = [], int $otherSenders = 0, int $senderRecent = 0): SpamVerdict
    {
        $submission = ContactSubmission::fromInput($input + [
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'service' => 'custom-software',
            'message' => $message,
            'confirm' => true,
        ]);
        return (new SolicitationClassifier(SpamRules::fromConfig($spam)))->classify($submission, $otherSenders, $senderRecent);
    }

    /** @return iterable<string, array{string}> */
    public static function genuine(): iterable
    {
        foreach ((require __DIR__ . '/fixtures/messages.php')['genuine'] as $name => $message) {
            yield $name => [$message];
        }
    }

    /** @return iterable<string, array{string}> */
    public static function solicitations(): iterable
    {
        foreach ((require __DIR__ . '/fixtures/messages.php')['solicitation'] as $name => $message) {
            yield $name => [$message];
        }
    }

    #[DataProvider('genuine')]
    public function testGenuineInquiriesAreNotFlagged(string $message): void
    {
        $verdict = self::classify($message);
        self::assertFalse($verdict->isSuspected(), "score {$verdict->score}: " . implode(', ', $verdict->indicatorIds()));
        // Not merely under the line: a real prospect should be nowhere near it
        self::assertLessThanOrEqual(3, $verdict->score, implode(', ', $verdict->indicatorIds()));
    }

    #[DataProvider('solicitations')]
    public function testSolicitationsAreFlagged(string $message): void
    {
        $verdict = self::classify($message);
        self::assertTrue($verdict->isSuspected(), "score {$verdict->score}: " . implode(', ', $verdict->indicatorIds()));
        self::assertNotSame([], $verdict->indicators());
    }

    public function testThePreviewFixturesClassifyAsLabelled(): void
    {
        $classifier = new SolicitationClassifier(SpamRules::defaults());
        foreach (require dirname(__DIR__) . '/tools/email-fixtures.php' as $name => $fixture) {
            $verdict = $classifier->classify(ContactSubmission::fromInput($fixture['input']));
            self::assertSame(str_starts_with($name, 'suspected'), $verdict->isSuspected(), $name);
        }
    }

    public function testAKeywordAloneIsNotEnough(): void
    {
        foreach (['We need SEO.', 'Is a free trial of the app possible for our team?', 'Please send a quote for a marketing dashboard.', 'Our website has some issues.'] as $message) {
            self::assertFalse(self::classify($message)->isSuspected(), $message);
        }
    }

    public function testIsDeterministic(): void
    {
        $message = (require __DIR__ . '/fixtures/messages.php')['solicitation']['seo audit'];
        self::assertEquals(self::classify($message), self::classify($message));
    }

    public function testReportsWhyStrongestFirst(): void
    {
        $verdict = self::classify('We are an SEO agency. I noticed your website has errors. Can I send you a free audit?');

        self::assertContains('seo_pitch', $verdict->indicatorIds());
        self::assertContains('Offers a free audit, mockup or proposal', $verdict->indicators());
        $weights = array_column($verdict->hits, 'weight');
        $sorted = $weights;
        rsort($sorted);
        self::assertSame($sorted, $weights);
    }

    public function testLinksOnlyCountAgainstPromotionalMessages(): void
    {
        $plain = self::classify('Our current site is https://oldsite.example and we need it rebuilt with online ordering.');
        self::assertNotContains('links_with_promo', $plain->indicatorIds());

        $promo = self::classify('We offer SEO services. See https://agency.example');
        self::assertContains('links_with_promo', $promo->indicatorIds());
    }

    public function testCountsLinksAndSpotsShorteners(): void
    {
        $four = self::classify('See https://a.example, http://b.example, www.c.example and d-site.com for what we want.');
        self::assertContains('several_links', $four->indicatorIds());
        self::assertContains('too_many_links', $four->indicatorIds());

        self::assertContains('short_link', self::classify('Details: https://bit.ly/abc123 thanks')->indicatorIds());
        self::assertContains('short_link', self::classify('Details: https://shop.example/x?utm_source=mail thanks')->indicatorIds());
        // An email address is not a link
        self::assertSame([], self::classify('Write to me at owner@smallshop.com about an inventory app please.')->indicatorIds());
    }

    public function testNormalizationDefeatsSpacingAccentsAndLookalikes(): void
    {
        self::assertSame('seo services and backlinks', TextNormalizer::normalize("S.E.O  services\tand b a c k l i n k s"));
        self::assertSame('seo services', TextNormalizer::normalize('ＳＥＯ sеrviсes')); // full-width, Cyrillic е and с
        self::assertSame('free trial', TextNormalizer::normalize("fr\u{200B}ee tri\u{00AD}al"));
        self::assertSame('dont miss our clinica', TextNormalizer::normalize('Don’t miss our clínica!'));
        self::assertSame('see urltoken now', TextNormalizer::normalize('See https://x.example/a?b=1 now'));
    }

    public function testRepeatsFromHistoryRaiseTheScore(): void
    {
        $message = 'Hello, I would like to talk about a project for my company.';
        self::assertSame(0, self::classify($message)->score);
        self::assertContains('repeated_message', self::classify($message, otherSenders: 2)->indicatorIds());
        self::assertContains('repeat_sender', self::classify($message, senderRecent: 2)->indicatorIds());
        self::assertNotContains('repeat_sender', self::classify($message, senderRecent: 1)->indicatorIds());
    }

    public function testBlockedSendersAreFlaggedWhateverTheySay(): void
    {
        $spam = ['blocked_senders' => ['Pitch@Agency.example', '@bulk.example']];
        $message = 'We need a booking system for our clinic. Could you send a quote?';

        self::assertTrue(self::classify($message, ['email' => 'pitch@agency.example'], $spam)->isSuspected());
        self::assertTrue(self::classify($message, ['email' => 'anyone@bulk.example'], $spam)->isSuspected());
        self::assertTrue(self::classify($message, ['email' => 'anyone@mail.bulk.example'], $spam)->isSuspected(), 'subdomains too');
        self::assertFalse(self::classify($message, ['email' => 'other@agency.example'], $spam)->isSuspected());
        self::assertFalse(self::classify($message, ['email' => 'someone@notbulk.example'], $spam)->isSuspected());
    }

    public function testBlockedTermsAndExtraPhrasesComeFromConfig(): void
    {
        $verdict = self::classify('Try our new VAPE flavours today', spam: ['blocked_terms' => ['vape']]);
        self::assertTrue($verdict->isSuspected());
        self::assertContains('blocked_term', $verdict->indicatorIds());

        $phrase = self::classify('We sell press-release distribution.', spam: ['phrases' => ['Press release distribution' => 9]]);
        self::assertTrue($phrase->isSuspected());
        self::assertContains('Listed phrase: press release distribution', $phrase->indicators());
    }

    public function testThresholdAndWeightsAreConfigurable(): void
    {
        $message = 'We are an SEO agency. Can I send you a free audit?';
        self::assertTrue(self::classify($message)->isSuspected());
        self::assertFalse(self::classify($message, spam: ['threshold' => 50])->isSuspected());
        self::assertSame(50, self::classify($message, spam: ['threshold' => 50])->threshold);

        $muted = self::classify($message, spam: ['weights' => ['free_offer' => 0, 'seo_pitch' => 1]]);
        self::assertNotContains('free_offer', $muted->indicatorIds());
        self::assertLessThan(self::classify($message)->score, $muted->score);
    }

    public function testGenuineSignalsLowerAScoreButOnlySoFar(): void
    {
        // Stuffing a pitch with "we need" phrases must not rescue it
        $pitch = (require __DIR__ . '/fixtures/messages.php')['solicitation']['seo audit'];
        $stuffed = $pitch . ' We need a quote for our current process. Could you send a proposal for our existing workflow? How much would it cost? I am interested in discussing a project similar to yours.';
        self::assertTrue(self::classify($stuffed)->isSuspected());
        self::assertGreaterThanOrEqual(self::classify($pitch)->score - SpamRules::MAX_CREDIT, self::classify($stuffed)->score);
    }

    public function testTheSendersNameAndCompanyAreConsidered(): void
    {
        $verdict = self::classify('Hello, please contact me about your services.', ['company' => 'TopRank SEO Marketing']);
        self::assertContains('vendor_name', $verdict->indicatorIds());
    }

    public function testEveryRuleCompiles(): void
    {
        foreach ([SpamRules::defaults()->patterns, SpamRules::defaults()->senderPatterns] as $rules) {
            foreach ($rules as $rule) {
                self::assertNotFalse(@preg_match($rule['pattern'], 'sample text'), $rule['id']);
            }
        }
        $ids = array_column(SpamRules::defaults()->patterns, 'id');
        self::assertSame($ids, array_unique($ids), 'rule ids are unique');
    }
}
