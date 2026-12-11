# Contact form: verification, filtering and notification email

Implemented 10 Dec 2026. This is the reference for how a message gets from the
form to the inbox. The original endpoint design (SMTP, server layout, rate
limits) is in `docs/contact-smtp-plan.md` and still holds; this document
covers what was added on top and replaces that plan's "Endpoint behaviour"
section.

```
React form ──POST JSON──▶ /api/contact (PHP, same origin)
  + Turnstile token          │ method · attempt limit · type · size · origin · JSON
                             │ honeypot / timing · field validation
                             │ Turnstile ──HTTPS──▶ Cloudflare Siteverify
                             │ duplicate check · send limit
                             │ solicitation score (labels, never rejects)
                             ▼
                    InquiryEmail (HTML + text) ──▶ SmtpTransport ──▶ smtp.hostinger.com
```

Nothing here costs money or calls a paid service. Turnstile is free; scoring
is plain PHP on our own server.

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
`src/content/contactForm.ts` and `server/src/Services.php` (a test keeps the
two lists equal). `confirm` must be the JSON value `true`.

## Checks, in order

The first failure answers. Steps 1–8 are security validation and reject the
request. Step 11 is content scoring and never rejects anything.

| # | Check | Failure |
|---|---|---|
| 1 | Method is POST | 405 |
| 2 | Attempt limit: every POST counts (20 per client per 10 min, 300 per hour site-wide) | 429 `rate_limited` |
| 3 | `Content-Type` is JSON | 415 |
| 4 | Body is at most 32 KB | 413 |
| 5 | `Origin` (or `Referer`) is in `allowed_origins` | 403 `forbidden` |
| 6 | Body is a JSON object | 400 |
| 7 | Honeypot empty and form not filled in under 3 s | 200 `{ok:true}`, nothing sent |
| 8 | Field validation (`ContactValidator`) | 422 `validation` with `fields` |
| 9 | Turnstile token (`SiteverifyClient`) | 403 `verification`; 503 `unavailable` if Cloudflare can't be asked |
| 10 | Same sender and same message within 24 h (`SubmissionHistory`) | 200 `{ok:true}`, not sent again |
| 11 | Send limit: 5 per client per hour, 30 per day site-wide | 429 `rate_limited` |
| 12 | Solicitation score (`SolicitationClassifier`) | none: decides the subject tag and template variant |
| 13 | Send (`SmtpTransport`) | 503 `unavailable` |

Responses carry `{ok:true}` or `{ok:false, error, …}` and never an exception
message. A flagged message gets the same `{ok:true}` as any other, so a sender
learns nothing from the reply.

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
- **Server.** `Turnstile\SiteverifyClient` posts the token, the secret and the
  visitor's IP to `https://challenges.cloudflare.com/turnstile/v0/siteverify`
  and passes a message only when Cloudflare says `success` **and** the
  token's `hostname` is one of ours **and** its `action` is `contact`.
  - Missing, malformed, expired, already-used or foreign tokens: 403.
  - Cloudflare unreachable, a non-JSON reply, or Cloudflare rejecting our
    secret: 503. The endpoint fails closed; there is no "allow if the check
    is down" path.
- **Configuration fails closed.**
  - The server refuses to start (503 on every request, `config_invalid:turnstile.secret_key`
    in the log) when `transport` is `smtp` and the secret is missing or is one
    of Cloudflare's test secrets.
  - A production build without `VITE_TURNSTILE_SITE_KEY` shows "The form can't
    accept messages right now" with the email address instead of a form that
    would be rejected. `npm run build:release` and `npm run package:release`
    refuse to build without the key, or with a test key.
- **Test credentials** (Cloudflare's published dummies) are used automatically
  by `npm run dev` (site key `1x00000000000000000000AA`), by the `file`
  transport (secret `1x0000000000000000000000000000000AA`) and by the e2e
  build (`.env.e2e`). Dummy secrets return `hostname: example.com` and no
  action, so the hostname and action checks apply only to real keys.

## Solicitation scoring

`server/src/Spam/`: `TextNormalizer`, `SpamRules`, `SolicitationClassifier`,
`SpamVerdict`. Deterministic PHP; no AI, no API, no third party.

1. **Normalize.** Lower-case; strip zero-width characters; fold accents,
   full-width forms and look-alike Cyrillic letters to ASCII; replace links
   with a placeholder; drop apostrophes; turn all other punctuation into
   spaces; join spaced-out letters (`s e o` → `seo`).
2. **Match rules.** Each rule that matches adds its weight once. Rules look
   for the *direction* of an offer rather than for keywords: "we need SEO for
   our new site" is a client, "we offer SEO services" is a vendor.
3. **Add signals** the classifier works out itself: links, repeats, blocklists.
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
| | `blocked_sender` | = threshold | address or domain in `blocked_senders` |
| | `blocked_term` | = threshold | phrase in `blocked_terms` |
| Genuine inquiry | `client_need` | −2 | "we need / are looking for / would like …" |
| | `own_operations` | −1 | "our current process / staff / spreadsheets", named tools |
| | `asks_for_quote` | −1 | "can you build …", "how much would …", "do you offer …" |
| | `similar_project` | −3 | the message a "Start a similar project" link prefills |

A link, a price, the word SEO, or asking for a call is never enough alone.
`server/tests/fixtures/messages.php` holds 16 genuine and 16 solicitation
samples; the tests require every genuine one to score 3 or less and every
solicitation to reach 6.

**Tuning** is done in the server's `config.php`, without a release:

```php
'spam' => [
    'threshold' => 6,
    'blocked_senders' => ['pitch@agency.example', 'seo-agency.example'],
    'blocked_terms' => ['casino', 'viagra'],
    'phrases' => ['press release distribution' => 3],   // extra phrases
    'weights' => ['seo_mention' => 0, 'free_offer' => 2], // re-weight or disable a rule
    'max_links' => 3,
],
```

New built-in rules go in the `PATTERNS` table of `SpamRules.php`; add a sample
to the fixtures with them.

**What changed from before.** The old screen rejected a message with more than
three links or a blocked term (422). Both now feed the score instead, so such
a message arrives labelled rather than bouncing.

## Duplicates

`SubmissionHistory` keeps, in the rate limiter's SQLite file, a keyed hash of
each delivered message's sender address and normalized wording. It stores no
text.

- The same sender sending the same message within `duplicates.window` (24 h)
  gets `{ok:true}` and no second email. A send that failed is not recorded, so
  a retry after an error goes through.
- The same wording from other senders, and repeated messages from one sender,
  are scoring signals. Fingerprints are pruned after `duplicates.memory_days`
  (7).

In the browser, the submit button is disabled while sending, a second submit
during a send is ignored, and a 12 s guard follows a success.

## Notification email

`server/src/Mail/`:

| File | Responsibility |
|---|---|
| `Template/EmailTheme.php` | Brand tokens: names, logo URL, colours, font stacks, radii. `solidCodeSolutions()` mirrors `src/index.css`. |
| `Template/EmailKit.php` | Reusable blocks: `document`, `card`, `header`, `notice`, `section`, `rows`, `prose`, `tags`, `buttons`, `meta`, `footer`. Escapes everything it is given. |
| `Template/SafeHtml.php` | Marks markup the kit built; the only thing output unescaped. |
| `InquiryEmail.php` | This site's notification: subject, HTML and text, in two variants. |
| `ContactMessage.php` | Subject, HTML body, text body, Reply-To. No recipient: From and To belong to the transport and come from `config.php`. |
| `SmtpTransport.php` / `FileTransport.php` | Delivery. |

No templating library is used. The alternatives were MJML or React Email
(both need Node at build or run time, and the endpoint is PHP on shared
hosting) and Twig (a runtime dependency for one template). A theme object and
a dozen small functions cover the need and stay testable.

**Subjects**

```
[SCS] New Project Inquiry | Custom Software | Jane Doe
[SCS] New Project Inquiry | Website Development | John Smith
[SCS POSSIBLE SPAM] Contact Form Submission | Sender Name
```

The tag comes from `subject_tag`; `subject_prefix` (e.g. `[staging] `) goes in
front. The name is cut to 60 characters, the whole subject to 150, and control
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
  PHPMailer encodes headers.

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

**Previews.** `npm run email:preview` renders the four mock submissions in
`server/tools/email-fixtures.php` to `server/var/previews/index.html`, each at
desktop and phone width with its subject and text alternative. Nothing is
sent. In local development every form submission also lands in
`server/var/outbox/` as `.txt` and `.html`.

## Configuration

| Where | Name | Purpose |
|---|---|---|
| Build machine: `.env.production.local` or the shell | `VITE_TURNSTILE_SITE_KEY` | Public site key, compiled into the bundle |
| Server: `scs-server/config.php` → `turnstile.secret_key`, or a `TURNSTILE_SECRET_KEY` environment variable | Turnstile secret | Never in git, never in a `VITE_` variable |
| Server: `config.php` | `site_url`, `subject_tag`, `spam`, `duplicates` | Optional; defaults in `config.example.php` |

`config.php` is preferred for the secret on Hostinger: it sits outside the web
root with mode 600. `SetEnv` in `.htaccess` would work but puts the secret in
a file under `public_html`.

## Cloudflare setup (once)

1. dash.cloudflare.com → **Turnstile** → **Add widget**.
2. Name: `Solid Code Solutions contact form`. Hostnames:
   `solidcodesolutionsllc.com` and `www.solidcodesolutionsllc.com`. Do **not**
   add `localhost`.
3. Widget mode: **Managed**. Pre-clearance: off.
4. Copy the **site key** into `.env.production.local` on the machine that
   builds releases, and the **secret key** into `scs-server/config.php` on the
   server.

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
`config.php`).

## Google Ads: removed

The site no longer loads or calls anything from Google. Removed on 10 Dec
2026: the gtag loader and Consent Mode code (`src/consent/`, which existed
only for the Ads tag), the conversion call after a successful send, the cookie
banner and settings dialog, the footer's "Cookie settings" button, their
tests, and the two documents that described them. A unit test
(`src/__tests__/contactStack.test.ts`) and an e2e test fail if a Google tag,
a `dataLayer` or a request to a Google ad host reappears.

Kept on purpose: the SEO metadata and JSON-LD, `robots.txt`, `sitemap.xml`,
and `/.well-known/gpc.json` (the site sells and shares nothing, so the
statement holds). There was no Google Analytics, Tag Manager container or
Search Console verification tag in the repository to keep or remove.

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
