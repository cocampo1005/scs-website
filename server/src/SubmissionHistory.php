<?php

declare(strict_types=1);

namespace Scs\Contact;

use PDO;
use Scs\Contact\Spam\TextNormalizer;
use Throwable;

/**
 * Remembers recent submissions as keyed hashes (never the text or the
 * address), in the rate limiter's SQLite file. It answers two questions:
 *
 * - is this the same message from the same sender again? Then it was already
 *   delivered, and sending it twice helps nobody (claim());
 * - has this message arrived from other senders, or has this sender written
 *   several times today? Both are spam-scoring signals (signals()).
 *
 * Rows are pruned after $memory seconds.
 */
final class SubmissionHistory
{
    public function __construct(
        private readonly PDO $db,
        private readonly string $secret,
        private readonly int $memory = 7 * RateLimiter::DAY,
    ) {
        $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->db->exec('CREATE TABLE IF NOT EXISTS submissions (id INTEGER PRIMARY KEY, sender TEXT NOT NULL, content TEXT NOT NULL, at INTEGER NOT NULL)');
        $this->db->exec('CREATE INDEX IF NOT EXISTS submissions_content_at ON submissions (content, at)');
        $this->db->exec('CREATE INDEX IF NOT EXISTS submissions_sender_at ON submissions (sender, at)');
    }

    /** @return array{otherSenders: int, senderRecent: int} */
    public function signals(ContactSubmission $s, int $now): array
    {
        [$sender, $content] = $this->keys($s);

        $others = $this->db->prepare('SELECT COUNT(DISTINCT sender) FROM submissions WHERE content = ? AND sender <> ? AND at > ?');
        $others->execute([$content, $sender, $now - $this->memory]);

        $recent = $this->db->prepare('SELECT COUNT(*) FROM submissions WHERE sender = ? AND at > ?');
        $recent->execute([$sender, $now - RateLimiter::DAY]);

        return ['otherSenders' => (int) $others->fetchColumn(), 'senderRecent' => (int) $recent->fetchColumn()];
    }

    /**
     * Records the submission unless the same sender sent the same message in
     * the last $window seconds.
     *
     * @return int|null The new record's id (pass it to release() if the send
     *                  fails), or null for a duplicate
     */
    public function claim(ContactSubmission $s, int $now, int $window): ?int
    {
        [$sender, $content] = $this->keys($s);

        // IMMEDIATE takes the write lock up front, so check-and-insert is atomic
        $this->db->exec('BEGIN IMMEDIATE');
        try {
            $this->db->prepare('DELETE FROM submissions WHERE at <= ?')->execute([$now - $this->memory]);

            $seen = $this->db->prepare('SELECT 1 FROM submissions WHERE sender = ? AND content = ? AND at > ? LIMIT 1');
            $seen->execute([$sender, $content, $now - $window]);
            if ($seen->fetchColumn() !== false) {
                $this->db->exec('COMMIT');
                return null;
            }

            $this->db->prepare('INSERT INTO submissions (sender, content, at) VALUES (?, ?, ?)')->execute([$sender, $content, $now]);
            $id = (int) $this->db->lastInsertId();
            $this->db->exec('COMMIT');
            return $id;
        } catch (Throwable $e) {
            $this->db->exec('ROLLBACK');
            throw $e;
        }
    }

    /** Forgets a claim whose message was never delivered, so the visitor can retry. */
    public function release(int $id): void
    {
        $this->db->prepare('DELETE FROM submissions WHERE id = ?')->execute([$id]);
    }

    /** @return array{string, string} Keyed hashes of the sender address and the message wording */
    private function keys(ContactSubmission $s): array
    {
        return [
            $this->hash(mb_strtolower($s->email)),
            $this->hash(TextNormalizer::normalize($s->message)),
        ];
    }

    private function hash(string $value): string
    {
        return substr(hash_hmac('sha256', $value, $this->secret), 0, 32);
    }
}
