<?php

declare(strict_types=1);

namespace Scs\Contact;

use Scs\Contact\Mail\FileTransport;
use Scs\Contact\Mail\InquiryEmail;
use Scs\Contact\Mail\MailFailure;
use Scs\Contact\Mail\MailTransport;
use Scs\Contact\Mail\SmtpTransport;
use Scs\Contact\Mail\Template\EmailKit;
use Scs\Contact\Mail\Template\EmailTheme;
use Scs\Contact\Spam\SolicitationClassifier;
use Scs\Contact\Spam\SpamRules;
use Scs\Contact\Turnstile\SiteverifyClient;
use Scs\Contact\Turnstile\TurnstileResult;
use Scs\Contact\Turnstile\TurnstileVerifier;

/**
 * POST /api/contact. Checks run in this order; the first failure answers:
 * method → attempt limit → content type → size → origin → JSON →
 * validation → Turnstile → duplicate → send limits (connection, sender) → send.
 *
 * Everything up to and including Turnstile is security validation and
 * rejects the request. The origin check is defence in depth against other
 * sites posting from a visitor's browser, not authentication: any script can
 * send any Origin header, which is what Turnstile is for.
 *
 * Spam scoring is different: it never rejects, it only decides which subject
 * tag and template variant the delivered email gets. The hidden honeypot
 * field and the fill time feed it as signals rather than deciding on their
 * own, so a person whose browser autofilled the hidden field, or who pasted
 * a prepared message, still reaches the inbox (labelled for review).
 *
 * The attempt limit counts every POST, so invalid or abusive requests are
 * capped too; the send limits protect the mailbox, per connection and per
 * sender address (people behind one shared IP don't use up each other's).
 * Response shapes are documented in docs/contact-security.md.
 */
final class ContactHandler
{
    public function __construct(
        private readonly Config $config,
        private readonly RateLimiter $attempts,
        private readonly RateLimiter $sends,
        private readonly RateLimiter $senders,
        private readonly MailTransport $transport,
        private readonly ContactLog $log,
        private readonly TurnstileVerifier $turnstile,
        private readonly SolicitationClassifier $classifier,
        private readonly SubmissionHistory $history,
        private readonly InquiryEmail $email,
    ) {
    }

    /** Wires the real collaborators; $varDir holds the rate-limit store, log and dev outbox. */
    public static function create(Config $config, string $varDir, ContactLog $log): self
    {
        if (!is_dir($varDir)) {
            @mkdir($varDir, 0700, true);
        }
        $transport = $config->transport === 'file'
            ? new FileTransport($varDir . '/outbox')
            : new SmtpTransport($config->smtp, $config->from, $config->to);

        $db = RateLimiter::database($varDir . '/ratelimit.sqlite');

        return new self(
            $config,
            RateLimiter::attempts($db, $config->attemptsPerClient, $config->attemptsWindow, $config->attemptsSitePerHour),
            RateLimiter::sends($db, $config->sendsPerClient, $config->sendsWindow, $config->sitePerDay),
            RateLimiter::senders($db, $config->sendsPerEmail, $config->sendsEmailWindow),
            $transport,
            $log,
            new SiteverifyClient(
                $config->turnstileSecret,
                $config->turnstileHostnames,
                $config->turnstileAction,
                timeout: $config->turnstileTimeout,
            ),
            new SolicitationClassifier(SpamRules::fromConfig($config->spam)),
            new SubmissionHistory($db, $config->ipSalt, $config->historyDays * RateLimiter::DAY),
            new InquiryEmail(
                new EmailKit(EmailTheme::solidCodeSolutions($config->siteUrl)),
                $config->timezone,
                $config->subjectPrefix,
                $config->subjectTag,
            ),
        );
    }

    public function handle(Request $request): Response
    {
        $now = $request->now ?? time();
        $client = $request->clientIp === ''
            ? '-'
            : hash_hmac('sha256', $request->clientIp, $this->config->ipSalt);
        $log = fn (string $outcome, string $detail = '') => $this->log->record($outcome, $client, $detail, $now);

        if ($request->method !== 'POST') {
            return Response::error(405, 'method_not_allowed', [], ['Allow' => 'POST']);
        }

        $wait = $this->attempts->consume($client, $now);
        if ($wait > 0) {
            $log('attempts_limited');
            return self::rateLimited($wait);
        }
        if (!$request->isJson()) {
            return Response::error(415, 'unsupported_media_type');
        }
        if (strlen($request->body) > Request::MAX_BODY_BYTES) {
            $log('too_large');
            return Response::error(413, 'payload_too_large');
        }

        $origin = $request->sourceOrigin();
        if (!in_array($origin, $this->config->allowedOrigins, true)) {
            $log('forbidden_origin');
            return Response::error(403, 'forbidden');
        }

        $data = json_decode($request->body, true, 8);
        if (!is_array($data)) {
            $log('bad_json');
            return Response::error(400, 'bad_request');
        }

        $submission = ContactSubmission::fromInput($data);
        $fields = (new ContactValidator())->validate($submission);
        if ($fields !== []) {
            $log('invalid', implode(',', array_keys($fields)));
            return Response::error(422, 'validation', ['fields' => $fields]);
        }

        // Nothing below runs without a token Cloudflare vouches for. If
        // Cloudflare can't be asked, nobody is let through.
        $token = is_string($data['turnstileToken'] ?? null) ? $data['turnstileToken'] : '';
        $check = $this->turnstile->verify($token, $request->clientIp);
        if ($check->status === TurnstileResult::UNAVAILABLE) {
            $log('turnstile_unavailable', $check->reason);
            return Response::error(503, 'unavailable');
        }
        if (!$check->isPassed()) {
            $log('turnstile_failed', $check->reason);
            return Response::error(403, 'verification');
        }

        // Behaviour signals: scored, never decisive on their own (see the class comment)
        $trap = $data['website'] ?? '';
        $elapsed = $data['elapsedMs'] ?? null;
        $seen = $this->history->signals($submission, $now);
        $verdict = $this->classifier->classify(
            $submission,
            $seen['otherSenders'],
            $seen['senderRecent'],
            honeypot: is_string($trap) ? trim($trap) !== '' : !empty($trap),
            tooFast: (is_int($elapsed) || is_float($elapsed)) && $elapsed >= 0 && $elapsed < $this->config->minFillMs,
        );

        // The same message from the same sender was already delivered: say so
        // again without sending it twice (a double click, a retry, a resend)
        $claim = $this->history->claim($submission, $now, $this->config->duplicateWindow);
        if ($claim === null) {
            $log('duplicate');
            return Response::ok();
        }

        // Per connection, then per sender address (a keyed hash, never the address)
        $sender = hash_hmac('sha256', mb_strtolower($submission->email), $this->config->ipSalt);
        foreach (['rate_limited' => [$this->sends, $client], 'sender_limited' => [$this->senders, $sender]] as $outcome => [$limiter, $key]) {
            $wait = $limiter->consume($key, $now);
            if ($wait > 0) {
                $this->history->release($claim);
                $log($outcome);
                return self::rateLimited($wait);
            }
        }

        $inquiry = new Inquiry($submission, $verdict, $check, Inquiry::newReference($now, $this->config->subjectTag), $now, $origin);
        try {
            $this->transport->send($this->email->compose($inquiry));
        } catch (MailFailure $e) {
            // Not delivered, so the visitor's retry must not count as a duplicate
            $this->history->release($claim);
            $log('send_failed', $e->getMessage());
            return Response::error(503, 'unavailable');
        }

        $detail = "ref:{$inquiry->reference},score:{$verdict->score}";
        $verdict->isSuspected()
            ? $log('sent_flagged', $detail . ',rules:' . implode('.', $verdict->indicatorIds()))
            : $log('sent', $detail);
        return Response::ok();
    }

    private static function rateLimited(int $wait): Response
    {
        return Response::error(429, 'rate_limited', ['retryAfter' => $wait], ['Retry-After' => (string) $wait]);
    }
}
