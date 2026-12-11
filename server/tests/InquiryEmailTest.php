<?php

declare(strict_types=1);

namespace Scs\Contact\Tests;

use DOMDocument;
use DOMXPath;
use PHPUnit\Framework\TestCase;
use Scs\Contact\ContactSubmission;
use Scs\Contact\Inquiry;
use Scs\Contact\Mail\ContactMessage;
use Scs\Contact\Mail\InquiryEmail;
use Scs\Contact\Mail\Template\EmailKit;
use Scs\Contact\Mail\Template\EmailTheme;
use Scs\Contact\Spam\SolicitationClassifier;
use Scs\Contact\Spam\SpamRules;
use Scs\Contact\Turnstile\TurnstileResult;

final class InquiryEmailTest extends TestCase
{
    private const T0 = 1_800_000_000;

    /** @param array<string, mixed> $input */
    private static function compose(array $input = [], ?TurnstileResult $turnstile = null, string $prefix = ''): ContactMessage
    {
        $submission = ContactSubmission::fromInput($input + [
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'company' => 'Acme Clinic',
            'service' => 'custom-software',
            'message' => "We need a booking system.\n\nIt should send reminders.",
            'phone' => ['digits' => '13055550142', 'dialCode' => '1', 'display' => '+1 (305) 555-0142'],
            'confirm' => true,
        ]);
        $email = new InquiryEmail(new EmailKit(EmailTheme::solidCodeSolutions('https://solidcodesolutionsllc.com')), 'America/New_York', $prefix);

        return $email->compose(new Inquiry(
            $submission,
            (new SolicitationClassifier(SpamRules::defaults()))->classify($submission),
            $turnstile ?? TurnstileResult::passed('solidcodesolutionsllc.com', 'contact'),
            'SCS-20270115-ABC123',
            self::T0,
            'https://solidcodesolutionsllc.com',
        ));
    }

    private static function pitch(): string
    {
        return (require dirname(__DIR__) . '/tools/email-fixtures.php')['suspected-solicitation']['input']['message'];
    }

    private static function xpath(string $html): DOMXPath
    {
        $dom = new DOMDocument();
        // Real parse errors would be a template bug; HTML5 tags only produce warnings
        @$dom->loadHTML($html);
        return new DOMXPath($dom);
    }

    /** @return list<string> */
    private static function hrefs(string $html): array
    {
        $hrefs = [];
        foreach (self::xpath($html)->query('//a/@href') as $attr) {
            $hrefs[] = $attr->nodeValue;
        }
        return array_values(array_unique($hrefs));
    }

    // --- Subject lines -------------------------------------------------------

    public function testSubjectNamesTheServiceAndTheSender(): void
    {
        self::assertSame('[SCS] New Project Inquiry | Custom Software | Jane Doe', self::compose()->subject);
        self::assertSame('[SCS] New Project Inquiry | Website Development | John Smith', self::compose(['service' => 'website', 'name' => 'John Smith'])->subject);
        self::assertSame('[staging] [SCS] New Project Inquiry | General | Jane Doe', self::compose(['service' => 'not-sure'], prefix: '[staging] ')->subject);
    }

    public function testSolicitationsGetTheFilterableSubject(): void
    {
        self::assertSame('[SCS POSSIBLE SPAM] Contact Form Submission | Jane Doe', self::compose(['message' => self::pitch()])->subject);
    }

    public function testSubjectIsOneBoundedLine(): void
    {
        $subject = self::compose(['name' => str_repeat('Wolfeschlegelstein ', 5) . 'x'])->subject;
        self::assertLessThanOrEqual(150, mb_strlen($subject));
        self::assertStringEndsWith('…', $subject);
        self::assertStringStartsWith('[SCS] New Project Inquiry | Custom Software | Wolfeschlegelstein', $subject);

        // The validator rejects these long before this point; the template still must not pass them on
        $hostile = self::compose(['name' => "Jane\r\nBcc: victim@example.com\u{2028}X-Injected: 1"]);
        self::assertDoesNotMatchRegularExpression('/[\r\n\x{2028}\x{2029}]/u', $hostile->subject);
        self::assertDoesNotMatchRegularExpression('/[\r\n]/', $hostile->replyToName);
    }

    public function testKeepsInternationalNames(): void
    {
        $msg = self::compose(['name' => 'Zoë Ångström-Nuñez 山田太郎', 'company' => 'Ødegård & Søn A/S']);
        self::assertSame('[SCS] New Project Inquiry | Custom Software | Zoë Ångström-Nuñez 山田太郎', $msg->subject);
        self::assertStringContainsString('Zoë Ångström-Nuñez 山田太郎', $msg->htmlBody);
        self::assertStringContainsString('Ødegård &amp; Søn A/S', $msg->htmlBody);
        self::assertStringContainsString('Company: Ødegård & Søn A/S', $msg->textBody);
    }

    // --- Reply-To and recipients ---------------------------------------------

    public function testReplyToIsTheSenderAndTheMessageCarriesNoRecipient(): void
    {
        $msg = self::compose();
        self::assertSame('jane@example.com', $msg->replyToAddress);
        self::assertSame('Jane Doe', $msg->replyToName);
        // From and To are the transport's, from server configuration: a message cannot name them
        self::assertSame(['subject', 'textBody', 'replyToAddress', 'replyToName', 'htmlBody'], array_keys(get_object_vars($msg)));
    }

    // --- Content -------------------------------------------------------------

    public function testShowsEverySectionOfALegitimateInquiry(): void
    {
        $html = self::compose()->htmlBody;
        $text = trim((string) preg_replace('/\s+/', ' ', self::xpath($html)->query('//body')->item(0)->textContent));

        foreach ([
            'Solid Code Solutions', 'New Project Inquiry',
            'Jane Doe from Acme Clinic sent a new inquiry through the website: Custom software application.',
            'Inquiry overview', 'Name Jane Doe', 'Company Acme Clinic', 'Service Custom software application',
            'Submitted Fri, Jan 15, 2027 at 3:00 AM EST', 'Reference SCS-20270115-ABC123',
            'Contact information', 'jane@example.com', '+1 (305) 555-0142', 'wa.me/13055550142',
            'Project details', 'We need a booking system.', 'It should send reminders.',
            'Reply to Inquiry', 'Contact via WhatsApp', 'Call Sender',
            'Submission verification', 'Verified by Cloudflare (solidcodesolutionsllc.com, action "contact")',
            'Project inquiry', '0 (flagged at 6 or more)',
            'Solid Code Solutions LLC', 'Generated by the contact form on solidcodesolutionsllc.com.',
        ] as $expected) {
            self::assertStringContainsString($expected, $text);
        }
        self::assertStringNotContainsString('Suspected', $text);
    }

    public function testQuickActionsPointWhereTheySay(): void
    {
        self::assertSame([
            'https://solidcodesolutionsllc.com',
            'mailto:jane@example.com?subject=Re%3A%20Your%20inquiry%20to%20Solid%20Code%20Solutions',
            'tel:+13055550142',
            'https://wa.me/13055550142',
        ], self::hrefs(self::compose()->htmlBody));
    }

    public function testLeavesOutWhatWasNotProvided(): void
    {
        $msg = self::compose(['company' => '', 'phone' => null]);
        $html = $msg->htmlBody;

        foreach (['Company', 'Phone', 'WhatsApp', 'Call Sender', 'tel:', 'wa.me'] as $absent) {
            self::assertStringNotContainsString($absent, $html);
            self::assertStringNotContainsString($absent, $msg->textBody);
        }
        self::assertStringContainsString('Reply to Inquiry', $html);
        self::assertStringContainsString('Jane Doe sent a new inquiry', $html);
        self::assertCount(2, self::hrefs($html), 'the site and the reply link only');
    }

    public function testKeepsParagraphsAndLineBreaks(): void
    {
        $msg = self::compose(['message' => "First line\nSecond line\n\nNew paragraph"]);
        self::assertStringContainsString("First line<br>\nSecond line<br>\n<br>\nNew paragraph", $msg->htmlBody);
        self::assertStringContainsString("PROJECT DETAILS\nFirst line\nSecond line\n\nNew paragraph\n", $msg->textBody);
    }

    public function testLongMessagesAndUnbrokenStringsCanWrap(): void
    {
        $long = (require dirname(__DIR__) . '/tools/email-fixtures.php')['inquiry-long-message']['input'];
        $msg = self::compose($long);

        self::assertStringContainsString('PM-2026-NORTHEAST-BLDG0417-UNIT22B-HVAC-EMERGENCY-AFTERHOURS-0000183742', $msg->htmlBody);
        self::assertStringContainsString('Thanks for reading all of this,', $msg->htmlBody);
        self::assertMatchesRegularExpression('/word-break:break-word;overflow-wrap:anywhere;">Hi Christian,/', $msg->htmlBody);
        self::assertStringContainsString('table-layout:fixed', $msg->htmlBody);
        // Gmail clips messages over 102 KB
        self::assertLessThan(60_000, strlen($msg->htmlBody));
    }

    public function testThePlainTextAlternativeIsComplete(): void
    {
        $text = self::compose()->textBody;

        self::assertSame(<<<'TEXT'
            NEW PROJECT INQUIRY
            Jane Doe from Acme Clinic sent a new inquiry through the website: Custom software application.

            INQUIRY OVERVIEW
            Name: Jane Doe
            Company: Acme Clinic
            Service: Custom software application
            Submitted: Fri, Jan 15, 2027 at 3:00 AM EST
            Reference: SCS-20270115-ABC123

            CONTACT INFORMATION
            Email: jane@example.com
            Phone: +1 (305) 555-0142
            WhatsApp: https://wa.me/13055550142

            PROJECT DETAILS
            We need a booking system.

            It should send reminders.

            SUBMISSION VERIFICATION
            Turnstile: Verified by Cloudflare (solidcodesolutionsllc.com, action "contact")
            Classification: Project inquiry
            Spam score: 0 (flagged at 6 or more)
            Indicators: None

            --
            Generated by the contact form on https://solidcodesolutionsllc.com.
            Replying to this email answers the sender directly.
            Solid Code Solutions LLC · https://solidcodesolutionsllc.com

            TEXT, $text);
        self::assertStringNotContainsString('<', $text);
    }

    // --- Injection -----------------------------------------------------------

    public function testUserContentIsNeverMarkup(): void
    {
        $attack = '<script>alert(1)</script><img src=x onerror=alert(2)><a href="https://evil.example">click</a>"\'&';
        $msg = self::compose([
            'name' => 'Eve <b>Bold</b> "Quote"',
            'company' => '<iframe src="https://evil.example"></iframe>',
            'message' => "Hello there, this is a test.\n" . $attack . "\n</td></tr></table><style>*{display:none}</style>",
            'email' => 'eve"onmouseover=alert(4)@example.com',
        ]);
        $html = $msg->htmlBody;
        $xpath = self::xpath($html);

        self::assertSame(0, $xpath->query('//script | //iframe | //svg | //b | //form | //object | //embed | //link | //base')->length);
        self::assertSame(1, $xpath->query('//img')->length, 'only the logo');
        self::assertSame('https://solidcodesolutionsllc.com/email/scs-logo.png', $xpath->query('//img/@src')->item(0)->nodeValue);
        self::assertSame(1, $xpath->query('//style')->length, 'only the template\'s own');
        self::assertSame(0, $xpath->query('//@*[starts-with(name(), "on")]')->length, 'no event handlers');
        foreach (self::hrefs($html) as $href) {
            self::assertStringNotContainsString('evil.example', $href);
            self::assertMatchesRegularExpression('~^(https://solidcodesolutionsllc\.com$|https://wa\.me/\d+$|mailto:|tel:\+\d+$)~', $href);
        }
        self::assertStringContainsString('&lt;script&gt;alert(1)&lt;/script&gt;', $html);
        self::assertStringContainsString('Eve &lt;b&gt;Bold&lt;/b&gt; &quot;Quote&quot;', $html);
        // The text part shows exactly what was typed
        self::assertStringContainsString($attack, $msg->textBody);
    }

    public function testTheReplyLinkCannotBeExtendedThroughTheAddress(): void
    {
        // Valid per RFC 5322, and would add a recipient if dropped into a mailto: as is
        $href = self::hrefs(self::compose(['email' => 'eve?cc=victim@elsewhere.example&x@example.com', 'phone' => null])->htmlBody)[1];
        self::assertStringStartsWith('mailto:eve%3Fcc%3Dvictim%40elsewhere.example%26x@example.com?subject=', $href);
    }

    public function testNeverEmbedsImagesOrAttachmentsFromTheMessage(): void
    {
        $msg = self::compose(['message' => 'Our logo is at https://cdn.example/logo.png and the brief is https://files.example/brief.pdf please look.']);
        self::assertSame(1, self::xpath($msg->htmlBody)->query('//img')->length);
        self::assertStringNotContainsString('cdn.example', implode(' ', self::hrefs($msg->htmlBody)));
    }

    // --- Suspected solicitations ---------------------------------------------

    public function testTheSolicitationVariantWarnsAndShowsWhy(): void
    {
        $msg = self::compose(['message' => self::pitch(), 'name' => 'David Miller', 'company' => 'RankBoost Digital Marketing']);
        $text = trim((string) preg_replace('/\s+/', ' ', self::xpath($msg->htmlBody)->query('//body')->item(0)->textContent));

        foreach ([
            'Suspected Solicitation', 'Flagged', 'This looks like an unsolicited sales or marketing message.',
            'messages scoring 6 or more are flagged', 'SEO services pitch', 'Offers a free audit, mockup or proposal',
            'Message as received', 'Hello Business Owner,', 'Reply YES and I will share our price list.',
            'Reply to sender', 'Suspected solicitation', 'Nothing was discarded.',
        ] as $expected) {
            self::assertStringContainsString($expected, $text);
        }
        foreach (['New Project Inquiry', 'Reply to Inquiry', 'Contact via WhatsApp', 'Call Sender'] as $absent) {
            self::assertStringNotContainsString($absent, $text);
        }
        self::assertStringContainsString("SUSPECTED SOLICITATION\n", $msg->textBody);
        self::assertStringContainsString('Indicators: SEO services pitch; ', $msg->textBody);
    }

    public function testSuspiciousLinksAreNeverClickable(): void
    {
        $msg = self::compose(['message' => self::pitch(), 'company' => 'Visit rankboost-digital.com and www.spam-tools.example']);

        // Nothing the sender supplied is a link: only the site, and a reply to the address they gave
        self::assertSame(
            ['https://solidcodesolutionsllc.com', 'mailto:jane@example.com?subject=Re%3A%20Your%20inquiry%20to%20Solid%20Code%20Solutions'],
            self::hrefs($msg->htmlBody),
        );
        // And nothing is left for a mail client to auto-link
        foreach ([$msg->htmlBody, $msg->textBody] as $part) {
            self::assertStringContainsString('hxxps://rankboost-digital[.]example/portfolio?utm_source=contact', $part);
            self::assertStringContainsString('hxxp://bit[.]ly/3xAmPlE', $part);
            self::assertStringContainsString('rankboost-digital[.]com', $part);
            self::assertStringContainsString('www[.]spam-tools[.]example', $part);
            self::assertStringNotContainsString('https://rankboost', $part);
            self::assertStringNotContainsString('bit.ly', $part);
            self::assertStringNotContainsString('wa.me', $part);
            self::assertStringNotContainsString('tel:', $part);
        }
    }

    public function testLinksInAGenuineInquiryAreLeftAsTyped(): void
    {
        $msg = self::compose(['message' => 'Our current site is https://oldsite.example and we need it rebuilt.']);
        self::assertStringContainsString('https://oldsite.example', $msg->htmlBody);
        self::assertStringNotContainsString('hxxp', $msg->htmlBody . $msg->textBody);
        self::assertNotContains('https://oldsite.example', self::hrefs($msg->htmlBody), 'shown, but not turned into a link by us');
    }

    // --- Verification details ------------------------------------------------

    public function testSaysWhenADevelopmentTestKeyWasUsed(): void
    {
        $msg = self::compose(turnstile: TurnstileResult::passed('example.com', '', true));
        self::assertStringContainsString('Turnstile: Passed with a Cloudflare TEST key (development only)', $msg->textBody);
        self::assertStringContainsString('TEST key', $msg->htmlBody);
    }

    // --- Email-client constraints --------------------------------------------

    public function testIsBuiltForMailClientsNotBrowsers(): void
    {
        foreach ([self::compose()->htmlBody, self::compose(['message' => self::pitch()])->htmlBody] as $html) {
            $xpath = self::xpath($html);

            self::assertStringStartsWith('<!DOCTYPE html>', $html);
            self::assertSame(0, $xpath->query('//script | //link | //video | //audio | //form | //input | //button')->length);
            self::assertDoesNotMatchRegularExpression('/@import|@font-face|url\(|display:\s*(grid|flex)|position:\s*(fixed|absolute)|var\(--|\bclass="[^"]*\b(flex|grid|p-\d|text-)/i', $html);
            self::assertStringNotContainsString('rgba(', $html);

            // Layout tables are presentational, and every one carries its own background
            $tables = $xpath->query('//table');
            self::assertGreaterThan(5, $tables->length);
            foreach ($tables as $table) {
                self::assertSame('presentation', $table->getAttribute('role'));
            }
            self::assertSame('#08060d', $xpath->query('//body/table/@bgcolor')->item(0)->nodeValue);

            // Dark by design, declared so clients don't invert it
            self::assertSame('dark', $xpath->query('//meta[@name="color-scheme"]/@content')->item(0)->nodeValue);

            // The one image has dimensions and alt text, and loads over HTTPS
            $img = $xpath->query('//img')->item(0);
            self::assertSame('Solid Code Solutions logo', $img->getAttribute('alt'));
            self::assertSame('44', $img->getAttribute('width'));
            self::assertStringStartsWith('https://', $img->getAttribute('src'));

            // Every link is absolute and none is a tracker
            foreach (self::hrefs($html) as $href) {
                self::assertMatchesRegularExpression('~^(https://|mailto:|tel:)~', $href);
            }
            // Gradients sit on a solid fallback
            self::assertSame(substr_count($html, 'background-image:linear-gradient'), preg_match_all('/background-color:#[0-9a-f]{6};background-image:linear-gradient/', $html));
            // No line is long enough to be broken mid-tag by a mail server
            foreach (explode("\n", $html) as $line) {
                self::assertLessThan(990, strlen($line));
            }
        }
    }

    public function testThemeAndKitAreNotTiedToThisSite(): void
    {
        $theme = new EmailTheme(
            brandName: 'Other Client',
            legalName: 'Other Client Inc.',
            siteUrl: 'https://other.example',
            logoUrl: 'https://other.example/logo.png',
            colors: EmailTheme::solidCodeSolutions('https://x.example')->colors,
            fonts: EmailTheme::solidCodeSolutions('https://x.example')->fonts,
        );
        $kit = new EmailKit($theme);
        $html = $kit->document('Subject', 'Preheader', EmailKit::html(
            $kit->card('brand', $kit->header('Eyebrow', 'Title', 'Summary <not markup>'), $kit->section('Rows', $kit->rows(['A' => 'B & C'])))->html,
            $kit->footer('A line')->html,
        ));

        self::assertStringContainsString('Other Client Inc.', $html);
        self::assertStringContainsString('https://other.example/logo.png', $html);
        self::assertStringContainsString('Summary &lt;not markup&gt;', $html);
        self::assertStringContainsString('B &amp; C', $html);
        self::assertStringNotContainsString('Solid Code', $html);
    }
}
