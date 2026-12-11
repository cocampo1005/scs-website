<?php

/**
 * Copy to config.php IN THE SERVER FOLDER (never in git, never under
 * public_html) and fill in the values there:
 *
 *   cp config.example.php config.php && chmod 600 config.php
 *
 * Staging and production each have their own server folder and config.php.
 */

return [
    // 'smtp' sends through the mailbox below; 'file' writes messages to
    // var/outbox/ instead (local development only)
    'transport' => 'smtp',

    'smtp' => [
        'host' => 'smtp.hostinger.com',
        'port' => 465,
        'encryption' => 'smtps', // 'smtps' (port 465) or 'starttls' (port 587)
        'username' => 'christian@solidcodesolutionsllc.com',
        'password' => '', // the mailbox password, set on the server only
        'timeout' => 10,
    ],

    // Must be the authenticated mailbox, so SPF and DKIM align
    'from' => ['address' => 'christian@solidcodesolutionsllc.com', 'name' => 'Solid Code Solutions website'],
    'to' => ['address' => 'christian@solidcodesolutionsllc.com', 'name' => 'Christian Ocampo'],

    // Exact scheme://host of the pages allowed to post. Staging:
    //   ['https://staging.solidcodesolutionsllc.com']
    'allowed_origins' => [
        'https://solidcodesolutionsllc.com',
        'https://www.solidcodesolutionsllc.com',
    ],

    // Cloudflare Turnstile. The endpoint refuses to run without a secret, and
    // refuses Cloudflare's test secrets when the transport is 'smtp'.
    'turnstile' => [
        // The widget's SECRET key (Cloudflare dashboard → Turnstile → the
        // widget → Settings). Type it here on the server, or leave this line
        // as it is and provide a TURNSTILE_SECRET_KEY environment variable.
        // The public SITE key is not used here: it is built into the site
        // from VITE_TURNSTILE_SITE_KEY (see .env.example).
        'secret_key' => getenv('TURNSTILE_SECRET_KEY') ?: '',
        // Hostnames a token may be issued for. Defaults to the hosts of
        // allowed_origins, which is right unless the widget lives elsewhere.
        // 'hostnames' => ['solidcodesolutionsllc.com', 'www.solidcodesolutionsllc.com'],
        'action' => 'contact', // must match the widget's action in the form
        'timeout' => 8, // seconds to wait for Cloudflare before answering 503
    ],

    // Random secret for hashing IP addresses and message fingerprints (64 hex
    // characters). Generate with:
    //   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
    'ip_salt' => '',

    // Leave null unless the probe shows a CDN or proxy in front of PHP; then
    // the $_SERVER key carrying the visitor IP, e.g. 'HTTP_X_FORWARDED_FOR'.
    // The header is used only when the connecting address (REMOTE_ADDR) is in
    // trusted_proxies (IPs or CIDRs of that proxy); otherwise REMOTE_ADDR is.
    'client_ip_header' => null,
    'trusted_proxies' => [],

    // Every subject starts "[SCS] …" or "[SCS POSSIBLE SPAM] …"; mail filters
    // route on those two strings
    'subject_tag' => 'SCS',
    // e.g. '[staging] ' so test messages are easy to tell apart
    'subject_prefix' => '',
    'timezone' => 'America/New_York',
    // Where the notification email's logo and footer link point
    'site_url' => 'https://solidcodesolutionsllc.com',

    'limits' => [
        // Messages that passed every check and were handed to SMTP (SMTP
        // failures included), per connection (IP) ...
        'sends_per_client' => 5,
        'sends_window' => 900, // seconds
        // ... per sender email address, so people behind one shared office or
        // mobile-carrier IP don't use up each other's allowance ...
        'sends_per_email' => 3,
        'sends_email_window' => 3600,
        // ... and for the whole site
        'site_per_day' => 30,
        // Every POST, whatever the outcome (invalid, failed verification,
        // wrong origin, ...): a flood guard, looser than the send limits so a
        // visitor who corrects a field or retries an expired check isn't locked out
        'attempts_per_client' => 20,
        'attempts_window' => 600, // seconds
        'attempts_site_per_hour' => 300,
        // Sent sooner than this after the form opened adds to the spam score
        // (never rejects on its own: pasted text and autofill are fast too)
        'min_fill_ms' => 3000,
    ],

    'duplicates' => [
        // The same message from the same sender within this many seconds is
        // answered as sent without being emailed again
        'window' => 86400,
        // How long hashed message fingerprints are kept, to notice one pitch
        // arriving from several senders
        'memory_days' => 7,
    ],

    // Solicitation scoring. Messages are never dropped for their score: at or
    // above the threshold they are delivered as "[SCS POSSIBLE SPAM] …".
    // The rules and their default weights are in src/Spam/SpamRules.php.
    'spam' => [
        'threshold' => 6,
        // Senders flagged outright: full addresses, or domains (subdomains included)
        'blocked_senders' => [
            // 'pitch@agency.example',
            // 'seo-agency.example',
        ],
        // Phrases that flag a message outright (matched after normalization)
        'blocked_terms' => [
            'casino',
            'viagra',
            'crypto airdrop',
        ],
        // Extra phrases with a weight each, for pitches the built-in rules miss
        'phrases' => [
            // 'press release distribution' => 3,
        ],
        // Re-weight a built-in rule by id; 0 switches it off
        'weights' => [
            // 'seo_mention' => 0,
        ],
        'max_links' => 3, // more links than this adds to the score
    ],
];
