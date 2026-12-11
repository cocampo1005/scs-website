<?php

declare(strict_types=1);

namespace Scs\Contact\Spam;

use Scs\Contact\ContactSubmission;

/**
 * Scores a validated submission against SpamRules. Deterministic: no network,
 * no model, the same input always gives the same verdict. A verdict only
 * labels a message; nothing is discarded here.
 */
final class SolicitationClassifier
{
    public function __construct(private readonly SpamRules $rules)
    {
    }

    /**
     * @param int $otherSenders How many other senders sent this same message recently
     * @param int $senderRecent How many messages this sender sent in the last day
     * @param bool $honeypot The hidden form field came back filled in
     * @param bool $tooFast The form was sent sooner after opening than a person types
     */
    public function classify(ContactSubmission $s, int $otherSenders = 0, int $senderRecent = 0, bool $honeypot = false, bool $tooFast = false): SpamVerdict
    {
        $text = TextNormalizer::normalize($s->message);
        $sender = TextNormalizer::normalize($s->name . ' ' . $s->company);

        $hits = array_merge(
            self::matches($this->rules->patterns, $text),
            self::matches($this->rules->senderPatterns, $sender),
        );
        $promotional = array_filter(
            $hits,
            static fn (array $hit): bool => $hit['weight'] > 0 && in_array($hit['category'], SpamRules::PROMOTIONAL, true),
        ) !== [];

        $links = TextNormalizer::links($s->message);
        $signals = [
            'links_with_promo' => $links !== [] && $promotional,
            'several_links' => count($links) >= 3,
            'too_many_links' => count($links) > $this->rules->maxLinks,
            'short_link' => self::hasShortLink($links),
            'repeated_message' => $otherSenders > 0,
            'repeat_sender' => $senderRecent >= 2,
            'blocked_sender' => $this->isBlockedSender($s->email),
            'blocked_term' => $this->hasBlockedTerm($text . ' ' . $sender),
            'honeypot' => $honeypot,
            'too_fast' => $tooFast,
        ];
        foreach ($signals as $id => $present) {
            $signal = $this->rules->signals[$id];
            if ($present && $signal['weight'] !== 0) {
                $hits[] = ['id' => $id, 'category' => 'signal', 'weight' => $signal['weight'], 'label' => $signal['label']];
            }
        }

        $raised = 0;
        $credit = 0;
        foreach ($hits as $hit) {
            $hit['weight'] > 0 ? $raised += $hit['weight'] : $credit -= $hit['weight'];
        }
        // A blocklist match or a filled hidden field stands whatever else the message says
        $blocked = $signals['blocked_sender'] || $signals['blocked_term'] || $signals['honeypot'];
        $score = $blocked ? $raised : max(0, $raised - min($credit, SpamRules::MAX_CREDIT));

        usort($hits, static fn (array $a, array $b): int => $b['weight'] <=> $a['weight']);

        return new SpamVerdict(
            $score,
            $this->rules->threshold,
            array_map(static fn (array $hit): array => ['id' => $hit['id'], 'label' => $hit['label'], 'weight' => $hit['weight']], $hits),
        );
    }

    /**
     * @param list<array{id: string, category: string, weight: int, label: string, pattern: string}> $rules
     * @return list<array{id: string, category: string, weight: int, label: string}>
     */
    private static function matches(array $rules, string $text): array
    {
        $hits = [];
        foreach ($rules as $rule) {
            if (preg_match($rule['pattern'], $text) === 1) {
                unset($rule['pattern']);
                $hits[] = $rule;
            }
        }
        return $hits;
    }

    /** @param list<string> $links */
    private static function hasShortLink(array $links): bool
    {
        foreach ($links as $link) {
            $host = strtolower((string) parse_url(preg_match('~^https?://~i', $link) ? $link : 'http://' . $link, PHP_URL_HOST));
            $host = preg_replace('/^www\./', '', $host);
            if (in_array($host, SpamRules::LINK_SHORTENERS, true) || preg_match('/[?&](utm_\w+|ref|aff|affiliate|clickid)=/i', $link)) {
                return true;
            }
        }
        return false;
    }

    /** Entries are full addresses or domains; a domain also covers its subdomains. */
    private function isBlockedSender(string $email): bool
    {
        $email = mb_strtolower($email);
        $domain = substr($email, (int) strrpos($email, '@') + 1);
        foreach ($this->rules->blockedSenders as $entry) {
            if ($entry === $email || $entry === $domain || str_ends_with($domain, '.' . $entry)) {
                return true;
            }
        }
        return false;
    }

    private function hasBlockedTerm(string $text): bool
    {
        foreach ($this->rules->blockedTerms as $term) {
            if (preg_match('~\b' . preg_quote($term, '~') . '\b~', $text) === 1) {
                return true;
            }
        }
        return false;
    }
}
