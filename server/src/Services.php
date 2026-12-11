<?php

declare(strict_types=1);

namespace Scs\Contact;

/**
 * What the form's "What do you need?" select may send. Server-side copy of
 * INQUIRY_SERVICES in src/content/contactForm.ts; keep the ids in sync.
 */
final class Services
{
    /** id => [label shown in the email, short label for the subject line] */
    private const OPTIONS = [
        'custom-software' => ['Custom software application', 'Custom Software'],
        'process-automation' => ['Business process automation', 'Process Automation'],
        'internal-tools' => ['Internal tools', 'Internal Tools'],
        'dashboards' => ['Dashboards & reporting', 'Dashboards'],
        'integrations' => ['System integrations', 'System Integrations'],
        'website' => ['Business website', 'Website Development'],
        'not-sure' => ['Not sure yet', 'General'],
    ];

    public static function isValid(string $id): bool
    {
        return isset(self::OPTIONS[$id]);
    }

    public static function label(string $id): string
    {
        return self::OPTIONS[$id][0] ?? '';
    }

    public static function subjectLabel(string $id): string
    {
        return self::OPTIONS[$id][1] ?? '';
    }

    /** @return list<string> */
    public static function ids(): array
    {
        return array_keys(self::OPTIONS);
    }
}
