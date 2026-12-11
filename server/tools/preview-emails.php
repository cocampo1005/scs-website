<?php

/**
 * Development only: renders the notification email for each mock submission
 * in tools/email-fixtures.php, exactly as the endpoint would, and writes the
 * results where a browser can open them. Nothing is sent and no network is
 * used.
 *
 *   npm run email:preview            (or: php server/tools/preview-emails.php)
 *
 * Output, in server/var/previews/ (gitignored):
 *   index.html        every email side by side at desktop and phone width,
 *                     with its subject line and plain-text alternative
 *   <name>.html       one email on its own, as the mail client receives it
 *   <name>.txt        its plain-text alternative
 */

declare(strict_types=1);

use Scs\Contact\ContactSubmission;
use Scs\Contact\ContactValidator;
use Scs\Contact\Inquiry;
use Scs\Contact\Mail\InquiryEmail;
use Scs\Contact\Mail\Template\EmailKit;
use Scs\Contact\Mail\Template\EmailTheme;
use Scs\Contact\Spam\SolicitationClassifier;
use Scs\Contact\Spam\SpamRules;
use Scs\Contact\Turnstile\TurnstileResult;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$server = dirname(__DIR__);
require $server . '/vendor/autoload.php';

$out = $server . '/var/previews';
if (!is_dir($out) && !mkdir($out, 0700, true)) {
    fwrite(STDERR, "Could not create {$out}\n");
    exit(1);
}

// The deployed logo URL only works once the site is live with it, so previews
// read the same file from the working tree
$logo = 'file:///' . ltrim(str_replace('\\', '/', (string) realpath($server . '/../public/email/scs-logo.png')), '/');
$email = new InquiryEmail(
    new EmailKit(EmailTheme::solidCodeSolutions('https://solidcodesolutionsllc.com', $logo)),
    'America/New_York',
);
$classifier = new SolicitationClassifier(SpamRules::defaults());
$validator = new ContactValidator();
$now = time();

$cards = '';
foreach (require __DIR__ . '/email-fixtures.php' as $name => $fixture) {
    $submission = ContactSubmission::fromInput($fixture['input']);
    $errors = $validator->validate($submission);
    if ($errors !== []) {
        fwrite(STDERR, "Fixture {$name} is not a valid submission: " . implode(', ', array_keys($errors)) . "\n");
        exit(1);
    }

    $verdict = $classifier->classify($submission);
    $message = $email->compose(new Inquiry(
        $submission,
        $verdict,
        TurnstileResult::passed('solidcodesolutionsllc.com', 'contact'),
        Inquiry::newReference($now),
        $now,
        'https://solidcodesolutionsllc.com',
    ));

    file_put_contents("{$out}/{$name}.html", $message->htmlBody);
    file_put_contents("{$out}/{$name}.txt", "Subject: {$message->subject}\nReply-To: {$message->replyToName} <{$message->replyToAddress}>\n\n{$message->textBody}");

    $esc = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $cards .= sprintf(
        <<<'HTML'
            <section>
              <h2>%s</h2>
              <dl>
                <dt>Subject</dt><dd>%s</dd>
                <dt>Reply-To</dt><dd>%s &lt;%s&gt;</dd>
                <dt>Score</dt><dd>%d of %d &rarr; %s</dd>
                <dt>HTML size</dt><dd>%s KB</dd>
              </dl>
              <div class="frames">
                <figure><figcaption>Desktop &middot; 720px</figcaption><iframe title="%s, desktop" src="%s.html" width="720" height="900" loading="lazy"></iframe></figure>
                <figure><figcaption>Phone &middot; 375px</figcaption><iframe title="%s, phone" src="%s.html" width="375" height="900" loading="lazy"></iframe></figure>
              </div>
              <details><summary>Plain-text alternative</summary><pre>%s</pre></details>
              <p><a href="%s.html">Open this email on its own</a></p>
            </section>

            HTML,
        $esc($fixture['title']),
        $esc($message->subject),
        $esc($message->replyToName),
        $esc($message->replyToAddress),
        $verdict->score,
        $verdict->threshold,
        $verdict->isSuspected() ? 'suspected solicitation' : 'project inquiry',
        number_format(strlen($message->htmlBody) / 1024, 1),
        $esc($fixture['title']),
        $name,
        $esc($fixture['title']),
        $name,
        $esc($message->textBody),
        $name,
    );
    printf("%-26s score %2d/%d  %s\n", $name, $verdict->score, $verdict->threshold, $message->subject);
}

file_put_contents($out . '/index.html', <<<HTML
    <!doctype html>
    <html lang="en">
    <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Contact notification emails: previews</title>
    <style>
      body { margin: 0; padding: 32px; background: #1f2430; color: #e6e8ee; font: 15px/1.5 system-ui, sans-serif; }
      h1 { margin: 0 0 4px; font-size: 22px; }
      h2 { margin: 0 0 12px; font-size: 18px; }
      section { margin-top: 40px; padding-top: 28px; border-top: 1px solid #3a4152; }
      dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0 0 16px; }
      dt { color: #9aa3b5; } dd { margin: 0; font-family: ui-monospace, Consolas, monospace; font-size: 13px; overflow-wrap: anywhere; }
      .frames { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
      figure { margin: 0; } figcaption { margin-bottom: 6px; color: #9aa3b5; font-size: 13px; }
      iframe { display: block; max-width: 100%; border: 1px solid #3a4152; border-radius: 8px; background: #fff; }
      pre { padding: 16px; border-radius: 8px; background: #151922; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; }
      a { color: #9db7ff; } summary { cursor: pointer; margin: 16px 0 8px; }
    </style>
    </head>
    <body>
    <h1>Contact notification emails</h1>
    <p>Rendered from mock submissions by <code>npm run email:preview</code>. Nothing here was sent. A browser is more forgiving than a mail client, so treat this as the design check and send yourself a real one before trusting a client-specific detail.</p>
    {$cards}
    </body>
    </html>

    HTML);

echo "\nOpen {$out}" . DIRECTORY_SEPARATOR . "index.html\n";
