<?php

declare(strict_types=1);

namespace Scs\Contact\Spam;

/** The classifier's answer: a score, the threshold it was held to, and why. */
final class SpamVerdict
{
    /**
     * @param list<array{id: string, label: string, weight: int}> $hits
     *        Every rule that matched, strongest first; negative weights are
     *        signs of a genuine inquiry
     */
    public function __construct(
        public readonly int $score,
        public readonly int $threshold,
        public readonly array $hits = [],
    ) {
    }

    public function isSuspected(): bool
    {
        return $this->score >= $this->threshold;
    }

    /** @return list<string> Labels of the rules that raised the score */
    public function indicators(): array
    {
        return array_values(array_map(
            static fn (array $hit): string => $hit['label'],
            array_filter($this->hits, static fn (array $hit): bool => $hit['weight'] > 0),
        ));
    }

    /** @return list<string> Rule ids that raised the score (safe to log) */
    public function indicatorIds(): array
    {
        return array_values(array_map(
            static fn (array $hit): string => $hit['id'],
            array_filter($this->hits, static fn (array $hit): bool => $hit['weight'] > 0),
        ));
    }
}
