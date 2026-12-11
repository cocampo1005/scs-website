<?php

declare(strict_types=1);

namespace Scs\Contact\Tests;

use PDO;
use PHPUnit\Framework\TestCase;
use Scs\Contact\ContactSubmission;
use Scs\Contact\RateLimiter;
use Scs\Contact\SubmissionHistory;

final class SubmissionHistoryTest extends TestCase
{
    private const T0 = 1_800_000_000;

    private PDO $db;
    private SubmissionHistory $history;

    protected function setUp(): void
    {
        $this->db = new PDO('sqlite::memory:');
        $this->history = new SubmissionHistory($this->db, str_repeat('k', 64), 7 * RateLimiter::DAY);
    }

    private static function submission(string $email = 'jane@example.com', string $message = 'We need a booking system for our clinic.'): ContactSubmission
    {
        return new ContactSubmission('Jane Doe', $email, $message);
    }

    public function testClaimsANewMessageAndRefusesItsRepeat(): void
    {
        self::assertIsInt($this->history->claim(self::submission(), self::T0, 3600));
        self::assertNull($this->history->claim(self::submission(), self::T0 + 5, 3600));
        self::assertNull($this->history->claim(self::submission('JANE@Example.com', "we NEED a booking-system for our clinic!!"), self::T0 + 10, 3600), 'same sender and wording');

        self::assertIsInt($this->history->claim(self::submission(message: 'A different question entirely.'), self::T0 + 10, 3600));
        self::assertIsInt($this->history->claim(self::submission('sam@example.com'), self::T0 + 10, 3600), 'another sender');
        self::assertIsInt($this->history->claim(self::submission(), self::T0 + 3601, 3600), 'after the window');
    }

    public function testAReleasedClaimCanBeMadeAgain(): void
    {
        $id = $this->history->claim(self::submission(), self::T0, 3600);
        self::assertIsInt($id);
        $this->history->release($id);
        self::assertIsInt($this->history->claim(self::submission(), self::T0 + 1, 3600));
    }

    public function testAZeroWindowNeverCallsAnythingADuplicate(): void
    {
        self::assertIsInt($this->history->claim(self::submission(), self::T0, 0));
        self::assertIsInt($this->history->claim(self::submission(), self::T0, 0));
    }

    public function testCountsOtherSendersOfTheSameMessageAndThisSendersRecentMessages(): void
    {
        self::assertSame(['otherSenders' => 0, 'senderRecent' => 0], $this->history->signals(self::submission(), self::T0));

        $this->history->claim(self::submission('a@one.example'), self::T0, 60);
        $this->history->claim(self::submission('b@two.example'), self::T0 + 60, 60);
        $this->history->claim(self::submission('b@two.example', 'Something else from the same person.'), self::T0 + 120, 60);

        self::assertSame(['otherSenders' => 2, 'senderRecent' => 0], $this->history->signals(self::submission('c@three.example'), self::T0 + 200));
        self::assertSame(['otherSenders' => 1, 'senderRecent' => 2], $this->history->signals(self::submission('b@two.example'), self::T0 + 200));
        // "Recent" is one day; the fingerprint memory is seven
        self::assertSame(['otherSenders' => 1, 'senderRecent' => 0], $this->history->signals(self::submission('b@two.example'), self::T0 + 2 * RateLimiter::DAY));
        self::assertSame(['otherSenders' => 0, 'senderRecent' => 0], $this->history->signals(self::submission('c@three.example'), self::T0 + 8 * RateLimiter::DAY));
    }

    public function testStoresOnlyKeyedHashesAndPrunesOldRows(): void
    {
        $this->history->claim(self::submission(), self::T0, 60);

        $rows = $this->db->query('SELECT sender, content FROM submissions')->fetchAll(PDO::FETCH_NUM);
        self::assertCount(1, $rows);
        foreach ($rows[0] as $value) {
            self::assertMatchesRegularExpression('/^[0-9a-f]{32}$/', $value);
        }
        // A different secret gives different hashes: they can't be matched across sites
        $other = new SubmissionHistory(new PDO('sqlite::memory:'), str_repeat('z', 64));
        self::assertIsInt($other->claim(self::submission(), self::T0, 60));

        $this->history->claim(self::submission('sam@example.com'), self::T0 + 7 * RateLimiter::DAY + 1, 60);
        self::assertSame(1, (int) $this->db->query('SELECT COUNT(*) FROM submissions')->fetchColumn());
    }

    public function testSharesADatabaseWithTheRateLimiter(): void
    {
        $limiter = RateLimiter::sends($this->db, 5, RateLimiter::HOUR, 30);
        self::assertSame(0, $limiter->consume('client', self::T0));
        self::assertIsInt($this->history->claim(self::submission(), self::T0, 60));
        self::assertSame(0, $limiter->consume('client', self::T0 + 1));
    }
}
