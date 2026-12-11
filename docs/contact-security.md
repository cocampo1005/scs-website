# Contact form: verification, filtering and notification email

Implemented 10 Dec 2026 in PHP; ported to Node.js on 11 Dec 2026. The port is
faithful: the check order, response shapes, scoring, duplicate handling,
limits and email design below did not change, and the PHP tests were ported
to Vitest. This is the reference for how a message gets from the form to the
inbox. How the server is hosted and deployed is in `docs/deployment.md`.

The endpoint lives in the same Node process that serves the site
(`server/index.js`, `server/app.js`); the contact code is in `server/contact/`.

```
React form ──POST JSON──▶ /api/contact (Node, same origin)
  + Turnstile token          │ method · attempt limit · type · size · origin · JSON
                             │ field validation
                             │ Turnstile ──HTTPS──▶ Cloudflare Siteverify
                             │ duplicate check · send limits
                             │ solicitation score (labels, never rejects)
                             ▼
       InquiryEmail (HTML + text) ──▶ SmtpTransport (Nodemailer) ──▶ smtp.hostinger.com
```

Nothing here costs money or calls a paid service. Turnstile is free; scoring
is plain JavaScript on our own server.

## The request

`POST /api/contact`, `Content-Type: application/json`, at most 32 KB:

```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "company": "Acme Clinic",
  "service": "custom-software",
  "message": "…",
  "phone": { "digits": "13055550142", "dialCode": "1", "display": "+1 (305) 555-0142" },
  "confirm": true,
  "turnstileToken": "…",
  "website": "",
  "elapsedMs": 45000
}
```

`company` and `phone` are optional. `service` is one of the ids in
`src/content/contactForm.ts` and `server/contact/services.js` (a test keeps
the two lists equal). `confirm` must be the JSON value `true`.

## Checks, in order

The first failure answers. Steps 1–8 are security validation and reject the
request. Step 11 is content scoring and never rejects anything.

| # | Check | Failure |
|---|---|---|
| 1 | Method is POST | 405 |
| 2 | Attempt limit: every POST counts (20 per client per 10 min, 300 per hour site-wide) | 429 `rate_limited` |
| 3 | `Content-Type` is JSON | 415 |
| 4 | Body is at most 32 KB | 413 |
| 5 | `Origin` (or `Referer`) is in `ALLOWED_ORIGINS` (default: `SITE_URL` and its www twin) | 403 `forbidden` |
| 6 | Body is a JSON object | 400 |
| 7 | Field validation (`validator.js`) | 422 `validation` with `fields` |
| 8 | Turnstile token (`SiteverifyClient`, `turnstile.js`) | 403 `verification`; 503 `unavailable` if Cloudflare can't be asked |
| 9 | Same sender and same message within 24 h (`SubmissionHistory`) | 200 `{ok:true}`, not sent again |
| 10 | Send limits: 5 per client per 15 min, 3 per sender address per hour, 30 per day site-wide | 429 `rate_limited` |
| 11 | Solicitation score (`SolicitationClassifier`) | none: decides the subject tag and template variant |
| 12 | Send (`SmtpTransport`) | 503 `unavailable` |

The order lives in `server/contact/handler.js` (`ContactHandler`). The hidden
honeypot field and a fill time under 3 s are scoring signals (step 11), not
rejections: a password manager can fill the hidden field for a real person,
so such a message still arrives, labelled.

Responses carry `{ok:true}` or `{ok:false, error, …}` and never an exception
message. A flagged message gets the same `{ok:true}` as any other, so a sender
learns nothing from the reply. If the configuration is invalid, every request
answers 503 `unavailable` (see Configuration). Any other path under `/api/`
answers 404 with `{ok:false, error:"not_found"}`.

The "client" in the limits is a keyed hash of the visitor's IP address
(`client-ip.js`): the right-most `X-Forwarded-For` hop when the connection
comes from a trusted proxy (loopback and private ranges by default;
`CLIENT_IP_HEADER`, `TRUSTED_PROXIES`), otherwise the connection's own
address, so a request reaching the app directly can't spoof it.

## Cloudflare Turnstile

- **Browser.** `components/contact/TurnstileWidget` loads Cloudflare's script
  only on the contact page and renders the widget with action `contact` and
  `appearance: interaction-only`. The check is shown as a row of the form
  itself (same border and surface as the inputs: "Checking your browser…",
  then "Verified", with the Cloudflare mark on the right), because the
  colours of Cloudflare's own iframe cannot be changed. That iframe (dark
  theme, `flexible` size, `compact` on screens too narrow for it) appears
  under the row only when Cloudflare needs the visitor to do something. The
  widget mode (Managed) is set on the widget in the Cloudflare dashboard, not
  in code. The token goes into the JSON body. A token works
  once and expires after five minutes, so the form resets the widget after
  every response and the widget refreshes an expired token on its own.
- **Server.** `SiteverifyClient` (`server/contact/turnstile.js`) posts the token, the secret and the
  visitor's IP to `https://challenges.cloudflare.com/turnstile/v0/siteverify`
  and passes a message only when Cloudflare says `success` **and** the
  token's `hostname` is one of ours **and** its `action` is `contact`.
  - Missing, malformed, expired, already-used or foreign tokens: 403.
  - Cloudflare unreachable, a non-JSON reply, or Cloudflare rejecting our
    secret: 503. The endpoint fails closed; there is no "allow if the check
    is down" path.
- **Configuration fails closed.**
  - The contact form does not start (the site is still served, the form
    answers 503 to every request, and the startup log line names
    `TURNSTILE_SECRET_KEY`) when the secret is missing, or is one of
    Cloudflare's test secrets while the transport is `smtp` or `NODE_ENV` is
    `production`. Production also refuses a missing site key or a test one.
  - The page reads the site key from `<meta name="scs-turnstile-site-key">`,
    which the server injects into `index.html` at runtime from
    `VITE_TURNSTILE_SITE_KEY`, and falls back to the key Vite compiled in
    (`src/utils/turnstile.ts`). With neither, it shows "The form can't accept
    messages right now" with the email address instead of a form that would
    be rejected.
- **Test credentials** (Cloudflare's published dummies) are used automatically
  by `npm run dev` (site key `1x00000000000000000000AA`), by `npm run dev:api`
  (the `file` transport outside production; secret
  `1x0000000000000000000000000000000AA`) and by the e2e build (`.env.e2e`). Dummy secrets return `hostname: example.com` and no
  action, so the hostname and action checks apply only to real keys.

## Solicitation scoring

`server/contact/spam/`: `normalizer.js`, `rules.js` (`SpamRules`),
`classifier.js` (`SolicitationClassifier`), `verdict.js` (`SpamVerdict`).
Deterministic JavaScript; no AI, no API, no third party.

1. **Normalize.** Lower-case; strip zero-width characters; fold accents,
   full-width forms and look-alike Cyrillic letters to ASCII; replace links
   with a placeholder; drop apostrophes; turn all other punctuation into
   spaces; join spaced-out letters (`s e o` → `seo`).
2. **Match rules.** Each rule that matches adds its weight once. Rules look
   for the *direction* of an offer rather than for keywords: "we need SEO for
   our new site" is a client, "we offer SEO services" is a vendor.
3. **Add signals** the classifier works out itself: links, repeats, blocklists,
   and the form's honeypot and fill time.
4. **Subtract** up to 4 points for signs of a genuine inquiry.
5. A score of **6 or more** is a suspected solicitation.

| Category | Rule id | Weight | What it catches |
|---|---|---|---|
| SEO and marketing | `seo_pitch` | 3 | "SEO services / agency / packages / audit" |
| | `search_ranking` | 3 | first page of Google, rankings, organic traffic |
| | `link_building` | 4 | backlinks, guest posts, sponsored posts, link insertions |
| | `marketing_services` | 2 | digital / social media / email marketing services, Google Ads management |
| | `seo_mention` | 1 | the word "SEO" on its own |
| Website pitches | `site_reviewed` | 3 | "I reviewed / noticed / audited your website" |
| | `site_found` | 1 | "I came across / found your website" |
| | `site_problems` | 3 | "your website has issues / is slow / isn't ranking" |
| | `free_offer` | 3 | free audit, mockup, proposal, quote, consultation |
| | `redesign_offer` | 3 | "redesign / improve / optimize your website" |
| | `growth_promise` | 2 | "boost your sales", "get more leads" |
| Vendor offers | `offer_to_you` | 3 | "we can help / build / design … you", "businesses like yours" |
| | `states_offer` | 2 | "we offer / provide / specialize in", "our services / team of" |
| | `vendor_intro` | 2 | "we are a … agency / development company", "I am a freelance …" |
| | `outsourcing` | 3 | outsourcing, white label, dedicated developers, virtual assistants |
| | `lead_gen` | 3 | lead generation, email lists, appointment setting, cold outreach |
| | `unrelated_service` | 2 | explainer videos, content writing, reviews, loans, domain renewals |
| | `scam_terms` | 6 | casino, pharma, crypto and get-rich content |
| Product promotion | `product_promo` | 3 | "introducing our platform", "our tool helps …" |
| | `demo_signup` | 2 | book a demo, sign up today, get started free |
| | `ai_hype` | 1 | "AI-powered", "AI agents" |
| Trials and pricing | `free_trial` | 3 | free trial, no credit card, subscription plans, lifetime deal |
| | `promo_pricing` | 2 | "$29/month", "starting at $…", "40% off", "affordable prices" |
| Calls to action | `reply_optin` | 3 | "reply YES", unsubscribe, opt out |
| | `permission_to_send` | 2 | "can I send you …", "I'd be happy to share our portfolio" |
| | `interest_check` | 2 | "are you interested", "open to a quick chat", "quick question" |
| | `link_push` | 2 | "click here", "visit our website", "WhatsApp me" |
| | `sales_call` | 1 | "schedule a quick 15 minute call" |
| Tone | `generic_greeting` | 2 | "Dear business owner / webmaster / sir" |
| | `cold_opener` | 1 | "I hope this finds you well", "I'm reaching out to introduce" |
| | `hype_claims` | 2 | guarantees, "10 years of experience", "trusted by 500 clients" |
| Sender | `vendor_name` | 1 | name or company containing SEO, marketing, leads, web design |
| Signals | `links_with_promo` | 2 | any link together with promotional language |
| | `several_links` | 2 | three or more links |
| | `too_many_links` | 3 | more than `max_links` (default 3) |
| | `short_link` | 3 | bit.ly and similar, or `utm_`/`ref`/`aff` tracking parameters |
| | `repeated_message` | 4 | the same message already came from another sender (7 days) |
| | `repeat_sender` | 2 | third or later message from one sender in a day |
| | `blocked_sender` | = threshold | address or domain in `blocked_senders` (none by default) |
| | `blocked_term` | = threshold | phrase in `SPAM_BLOCKED_TERMS` |
| | `honeypot` | = threshold | the hidden form field came back filled in (a bot, or browser autofill) |
| | `too_fast` | 3 | sent less than 3 s after the form opened |
| Genuine inquiry | `client_need` | −2 | "we need / are looking for / would like …" |
| | `own_operations` | −1 | "our current process / staff / spreadsheets", named tools |
| | `asks_for_quote` | −1 | "can you build …", "how much would …", "do you offer …" |
| | `similar_project` | −3 | the message a "Start a similar project" link prefills |

A link, a price, the word SEO, or asking for a call is never enough alone.
`server/contact/spam/fixtures.js` holds 23 genuine and 16 solicitation
samples; the tests require every genuine one to score 3 or less and every
solicitation to reach 6.

**Tuning.** Blocked terms are an environment variable, changed in the Web
App's dashboard and picked up on the next restart, without a code change:

```
SPAM_BLOCKED_TERMS=casino,viagra,press release distribution
```

Everything else is a code change, released by a push to `main`: rules and
their weights are the `PATTERNS` table (and `SIGNALS`, `DEFAULT_THRESHOLD`) in
`server/contact/spam/rules.js`; add a sample to `fixtures.js` with every rule
change. `SpamRules.fromConfig()` still accepts the old overrides (`threshold`,
`weights`, `phrases`, `blocked_senders`, `max_links`), but `config.js` passes
only the blocked terms to it.

**What changed from before.** The old screen rejected a message with more than
three links or a blocked term (422). Both now feed the score instead, so such
a message arrives labelled rather than bouncing.

## Duplicates

`SubmissionHistory` (`server/contact/store.js`) keeps, in the rate limiter's
SQLite file (`contact.sqlite` in `DATA_DIR`, default `var/`, never inside
`dist/`; Node's built-in `node:sqlite`), a hash of each delivered message's
sender address and normalized wording, keyed with `CONTACT_IP_SALT`. It stores
no text. A redeploy may start the file fresh; that only resets the limits and
this memory.

- The same sender sending the same message within 24 h gets `{ok:true}` and
  no second email. A send that failed is not recorded, so a retry after an
  error goes through.
- The same wording from other senders, and repeated messages from one sender,
  are scoring signals. Fingerprints are pruned after 7 days.

In the browser, the submit button is disabled while sending, a second submit
during a send is ignored, and a 12 s guard follows a success.

## Notification email

`server/contact/mail/`:

| File | Responsibility |
|---|---|
| `template/theme.js` | `EmailTheme`. Brand tokens: names, logo URL, colours, font stacks, radii. `solidCodeSolutions()` mirrors `src/index.css`. |
| `template/kit.js` | `EmailKit`. Reusable blocks: `document`, `card`, `header`, `notice`, `section`, `rows`, `prose`, `tags`, `buttons`, `meta`, `footer`. Escapes everything it is given. |
| `template/safe-html.js` | `SafeHtml`. Marks markup the kit built; the only thing output unescaped. |
| `inquiry-email.js` | `InquiryEmail`. This site's notification: subject, HTML and text, in two variants. |
| `../inquiry.js` | `ContactMessage` (a type): subject, HTML body, text body, Reply-To. No recipient: From and To belong to the transport and come from `MAIL_FROM` and `CONTACT_TO_EMAIL`. |
| `transports.js` | Delivery: `SmtpTransport` (Nodemailer) or `FileTransport` (local development). |
| `fixtures.js` | The mock submissions for the previews. |

No templating library is used. The template was written by hand for the PHP
endpoint and ported to JavaScript unchanged, so the design that was reviewed is
the one that ships. Now that the server is Node, MJML or React Email would be
possible, but each adds a build step or a server-side rendering dependency for
one template; a theme object and a dozen small functions cover the need and
stay testable. Nodemailer does only the delivery: MIME structure, encoding and
SMTP.

**Subjects**

```
[SCS] New Project Inquiry | Custom Software | Jane Doe
[SCS] New Project Inquiry | Website Development | John Smith
[SCS POSSIBLE SPAM] Contact Form Submission | Sender Name
```

The tag comes from `SUBJECT_TAG` (default `SCS`); `SUBJECT_PREFIX` (e.g.
`[local] `, which `npm run dev:api` uses) goes in front. The name is cut to 60 characters, the whole subject to 150, and control
characters and line breaks are removed.

**Variants.** One template. A suspected solicitation differs in: the subject
tag, an amber bar and warning with the score and matched indicators, the
section title "Message as received", no WhatsApp or Call button, a secondary
"Reply to sender" button, the sender's email and phone shown as text, and
every link in what the sender typed de-fanged (`hxxps://example[.]com`) in
both the HTML and the text part.

**Safety**

- Every visitor-supplied value is HTML-escaped. The template never creates a
  link from visitor content; the only links are the site, `mailto:` to the
  validated address (local part percent-encoded), `tel:` and `wa.me` built
  from validated digits.
- No images or attachments from a message are ever fetched or embedded. The
  one image is our logo.
- Line breaks and control characters are rejected in name, company and
  email before the template runs, and removed again when the subject is built.
  Nodemailer encodes headers.

**Email-client compatibility**

- Table layout, inline styles, no scripts, no external CSS, no web fonts, no
  CSS grid or flex. One `<style>` block holds a phone breakpoint that stacks
  rows and makes buttons full width; clients that drop it still get a usable
  two-column layout.
- Fonts name the site's faces first and fall back to Segoe UI / Helvetica /
  Arial and Menlo / Consolas.
- Gradients (top bar, primary button) sit on a solid `bgcolor` fallback.
  Outlook for Windows shows the solid colour and square corners.
- The design is dark, like the site, and declares `color-scheme: dark`.
  Clients that auto-invert light emails leave an already-dark one alone.
- The logo is a 132 px PNG shown at 44 px, served over HTTPS from
  `/email/scs-logo.png`, with alt text; the brand name is live text beside it.
- Messages are sent as `multipart/alternative` with a complete plain-text
  part, quoted-printable encoded so no line exceeds SMTP's limit. The largest
  preview is under 25 KB; Gmail clips at 102 KB.
- No tracking pixel, no remote fonts.

**Previews.** `npm run email:preview` (`server/tools/preview-emails.js`)
renders the four mock submissions in `server/contact/mail/fixtures.js` to
`server/var/previews/index.html`, each at desktop and phone width with its
subject and text alternative. Nothing is sent. In local development
(`npm run dev:api`) every form submission also lands in `var/outbox/` as
`.txt` and `.html`.

## Configuration

Environment variables only, set in the Hostinger Web App's Environment
Variables panel. `.env.example` is the contract and documents each one;
`server/contact/config.js` reads nothing else (a test keeps the two lists
equal). Hostinger's settings and the production values are in
`docs/deployment.md`.

| Name | Purpose |
|---|---|
| `NODE_ENV` | `production` refuses Cloudflare's test keys and the `file` transport |
| `SITE_URL` | The site's address; the default for the allowed origins and Turnstile hostnames (it and its www twin) |
| `VITE_TURNSTILE_SITE_KEY` | Public site key. The server puts it in the page at runtime; Vite also compiles it in if the build sees it |
| `TURNSTILE_SECRET_KEY` | **Secret.** Turnstile verification |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | Delivery through the Hostinger mailbox. `SMTP_PASSWORD` is **secret** |
| `CONTACT_TO_EMAIL` | Where notifications go |
| `CONTACT_IP_SALT` | **Secret.** Keys the hashes of client addresses, sender addresses and message fingerprints (at least 32 characters; changing it only forgets current limit and duplicate records) |
| Optional: `MAIL_FROM`, `MAIL_FROM_NAME`, `ALLOWED_ORIGINS`, `TURNSTILE_HOSTNAMES`, `DATA_DIR`, `CLIENT_IP_HEADER`, `TRUSTED_PROXIES`, `TIMEZONE`, `SUBJECT_TAG`, `SUBJECT_PREFIX`, `SPAM_BLOCKED_TERMS`, `MAIL_TRANSPORT` | Defaults in `.env.example`. `MAIL_TRANSPORT=file` is for local development only |

The server validates the variables at startup and logs the **names** of any
missing or invalid ones, never their values. Until they are fixed and the app
restarted, the site is served and the form answers 503 `unavailable`.

Secrets live only in the host's environment: never in git, never in a file in
the repository, never with a `VITE_` prefix. `npm run build` runs
`scripts/check-dist.mjs`, which fails the build if a `VITE_` variable looks
like a secret or if the value of any secret appears anywhere in `dist/`.

**Logs.** Each request to the form writes one line to stdout, which Hostinger
keeps as the Web App's runtime log (`log.js`):

```
2026-12-11T15:04:05Z contact sent client=3f9a1c0b7d2e ref:…,score:0
```

The format is `contact <outcome> client=<first 12 hex of the keyed hash> <reason>`.
It never holds names, addresses, message text or credentials.

## Cloudflare setup (once)

1. dash.cloudflare.com → **Turnstile** → **Add widget**.
2. Name: `Solid Code Solutions contact form`. Hostnames:
   `solidcodesolutionsllc.com` and `www.solidcodesolutionsllc.com`. Do **not**
   add `localhost`.
3. Widget mode: **Managed**. Pre-clearance: off.
4. Copy the **site key** into `VITE_TURNSTILE_SITE_KEY` and the **secret
   key** into `TURNSTILE_SECRET_KEY` in the Web App's environment variables
   (hPanel), then restart or redeploy the app.

The domain does not have to use Cloudflare for DNS or proxying.

## Gmail filters

The mailbox forwards to Gmail. Two filters (Settings → Filters and Blocked
Addresses → Create a new filter):

1. **Suspected solicitations**
   - *Subject:* `"SCS POSSIBLE SPAM"`
   - Create filter → **Skip the Inbox (Archive it)**, **Apply the label:**
     `SCS/Possible spam` (create it), and **Never send it to Spam** so Gmail's
     own filter doesn't hide them where you won't review them.
2. **Project inquiries**
   - *Has the words:* `subject:"New Project Inquiry" -subject:"POSSIBLE SPAM"`
   - **Apply the label:** `SCS/Inquiries`, **Never send it to Spam**, and
     **Always mark it as important** if you use Priority Inbox.

Gmail ignores the square brackets when matching, which is why the filters use
the words inside them. Check the `SCS/Possible spam` label weekly at first:
anything genuine in there is a rule to loosen (lower its weight in
`server/contact/spam/rules.js`, with the message added to `fixtures.js`).

## Google Ads: removed

The site no longer loads Google Ads or any advertising tag. (Google Analytics
4 and Microsoft Clarity were added on 11 Dec 2026, only after a visitor's
consent and with advertising signals denied; see `docs/seo-and-analytics.md`.)
Removed on 10 Dec 2026: the gtag loader and Consent Mode code (`src/consent/`, which existed
only for the Ads tag), the conversion call after a successful send, the cookie
banner and settings dialog, the footer's "Cookie settings" button, their
tests, and the two documents that described them. A unit test
(`src/__tests__/contactStack.test.ts`), `scripts/check-dist.mjs` and an e2e
test fail if an Ads tag, a conversion or a request to a Google ad host
reappears; gtag and the `dataLayer` are allowed only in `src/analytics/ga4.ts`.

Kept on purpose: the SEO metadata and JSON-LD, `robots.txt`, `sitemap.xml`,
and `/.well-known/gpc.json` (the site sells and shares nothing, so the
statement holds). There was no Tag Manager container or Search Console
verification tag in the repository to keep or remove.

Outside the repository, to check by hand:

1. **Google Ads** (ads.google.com, the account that owned the tag):
   Campaigns → confirm none is enabled; Goals → Conversions → Summary → the
   contact-form conversion action → remove it or leave it (it will show
   "Inactive"/"No recent conversions"); Tools → Data manager / Audience
   manager → remove website-visitor segments if any; Billing → confirm no
   charges and remove the payment method or cancel the account if you are
   done with it.
2. **Google Tag Manager** (tagmanager.google.com): if a container was ever
   created for this domain, it is not referenced by the site; delete it or
   leave it unpublished.
3. **Hostinger / WordPress-style integrations**: hPanel → Websites → the
   domain → check that no "Google Ads" or "Google Site Kit" integration
   injects a tag at the server level.
4. **The live site, after release**: DevTools → Network, filter `google`,
   reload `/` and `/contact` and send a test message. No request should
   appear. Google's Tag Assistant should report no tags.
5. **Search Console** verification, if you use it, is by DNS record or a file
   Google gave you; neither is in this repository, so nothing here affects it.

## Known limits

- The scoring rules are English. A pitch in another language scores low and
  arrives as an ordinary inquiry. Turnstile, the confirmation checkbox and the
  rate limits still apply to it.
- A person can pass Turnstile and tick the confirmation. Scoring exists for
  that case; it sorts mail, it does not stop it.
- A browser and a real mail client differ. The previews are the design check;
  one real message through Gmail (web and phone) and one through Outlook is
  still worth sending after the first release.
- Web fonts do not load in most mail clients, so headings appear in the
  fallback sans-serif unless the fonts are installed on the device.
- If Cloudflare is unreachable from the server, the form answers 503 until it
  is back. That is the intended trade: no check, no message.
- Whether Turnstile needs consent under EU rules is a legal question. It is a
  security measure, loaded only on the contact page and disclosed in the
  privacy policy; confirm with an adviser if you target the EU.
