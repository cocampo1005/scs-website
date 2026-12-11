# SEO and analytics

How the site presents itself to search engines, social previews and AI
assistants, and how visits are measured. Code is the source of truth; this
document explains it and lists what has to be done outside the repository.

## Contents

1. [How pages reach crawlers](#how-pages-reach-crawlers)
2. [Page metadata](#page-metadata)
3. [One address per page](#one-address-per-page)
4. [Sitemap](#sitemap)
5. [robots.txt and AI crawlers](#robotstxt-and-ai-crawlers)
6. [Structured data](#structured-data)
7. [Social previews](#social-previews)
8. [Local search and AI answers](#local-search-and-ai-answers)
9. [Automated checks](#automated-checks)
10. [Adding or changing a page or case study](#adding-or-changing-a-page-or-case-study)
11. [Google Search Console](#google-search-console)
12. [Bing Webmaster Tools](#bing-webmaster-tools)
13. [Performance](#performance)
14. [Analytics](#analytics): [architecture](#analytics-architecture), [events](#event-reference), [consent](#consent), [Clarity](#microsoft-clarity), [GA4 setup](#ga4-setup-and-validation)
15. [Restoring Google Ads later](#restoring-google-ads-later)
16. [Privacy policy: facts and open legal questions](#privacy-policy-facts-and-open-legal-questions)
17. [Production deployment checks](#production-deployment-checks)
18. [Release checklist](#release-checklist)
19. [Monitoring](#monitoring)

## How pages reach crawlers

The site is a React app, but every page is **prerendered at build time**:

1. `vite build` builds the browser app into `dist/`.
2. `scripts/prerender.mjs` builds `src/entry-prerender.tsx` for Node, renders
   every path in `src/routes.ts` with React's `prerenderToNodeStream` and a
   `StaticRouter`, and writes `dist/<path>/index.html` (the home page is
   `dist/index.html`) plus `dist/404.html`. Lazy routes are awaited, so the
   HTML holds the whole page: headings, copy, links, images and the page's
   JSON-LD.
3. React hoists each page's `<title>`, `<meta>` and `<link>` tags to the start
   of its output. The script moves them into `<!--app-head-->` in
   `index.html`, marked `data-prerendered`, and the markup into
   `<!--app-html-->`.
4. In the browser, `src/main.tsx` removes the `data-prerendered` tags and
   **hydrates** the markup (`hydrateRoot`). From then on `<SEO>` manages the
   head tags itself, so client-side navigation replaces them. Nothing stale is
   left behind.

The dev server (`npm run dev`) has no prerendered markup and renders from
scratch.

Browser-only values must not change the first render, or hydration
mismatches. Use `useIsClient()` (`src/hooks/useIsClient.ts`) or an effect for
anything that reads `window`, `document`, storage or consent. An e2e test
fails on any hydration error.

No framework migration was needed. Next.js or Remix would give the same
crawler-facing result at the cost of rewriting routing, data loading and the
3D scenes' lazy loading. The prerender is about 200 lines and keeps the app as
it was.

## Page metadata

- **One registry:** `src/seo/pages.ts`. `PAGE_META` holds each top-level page.
  `caseStudyMeta(study)` builds a case study's entry from its `seo` field in
  `src/content/work.ts` / `websites.ts`, and `NOT_FOUND_META` covers the 404
  page.
- **One component:** `src/components/SEO.tsx` renders each page's tags from
  its entry:
  - the title (with " | Solid Code Solutions" appended unless `exactTitle`) and the description;
  - robots `index, follow, max-snippet:-1, max-image-preview:large`, or `noindex, follow` on the 404 page;
  - the canonical (left out when noindex);
  - Open Graph: type, site name, `en_US` locale, title, description, URL, and the image with its width, height and alt text;
  - the Twitter card with `twitter:site` (the X handle from `SOCIAL_LINKS`);
  - the page's JSON-LD graph.
- **Canonical URLs** come from `absoluteUrl()` in `src/constants/seo.ts`. It
  is always `https://solidcodesolutionsllc.com` plus the path, with any query
  string or fragment dropped, so `?utm_…` links never become canonical.
- **Lengths:** full titles stay at 72 characters or fewer, and descriptions
  between 70 and 200 (tested). Every title and description is unique (tested).

## One address per page

The Node server (`server/app.js`) answers each page at exactly one address
and redirects every other spelling with a 301:

| Request | Result |
|---|---|
| `https://www.solidcodesolutionsllc.com/…` | 301 → `https://solidcodesolutionsllc.com/…` (production only; host from `SITE_URL`) |
| `/work/` (trailing slash) | 301 → `/work` (query kept) |
| `/work/index.html`, `/index.html` | 301 → `/work`, `/` |
| `/projects?case=…`, retired case studies | 301 → current page (`server/routes.js`) |
| a page in `src/routes.ts` | 200, its own prerendered HTML |
| anything else (including `/404.html`, `/about.html`) | **404** with the Not Found page (noindex, no canonical) |

- **HTTP → HTTPS** is done by Hostinger in front of the app; the live site
  already redirects. The app does not redirect to HTTPS itself, because it
  can't see the original scheme reliably and could loop.
- **Before this change** the live `www` host answered 200 (a duplicate of
  every page) and `/work/` answered 200 instead of redirecting.
- A path with leading double slashes is collapsed, so a redirect can never
  point to another host (tested).

## Sitemap

`dist/sitemap.xml` is **generated by the build** from `PAGE_PATHS` in
`src/routes.ts`, the same list the router and the prerender use. There is no
hand-kept copy in `public/`.

- **What it lists:** absolute `https://solidcodesolutionsllc.com` URLs of
  indexable pages only, so the 404 page and redirects are left out.
- **No `<lastmod>`:** the pages have no reliable modification date, and
  Google ignores dates it finds inaccurate.
- **Serving:** the server returns it as `application/xml`, a real file, not
  the app.

## robots.txt and AI crawlers

`public/robots.txt` allows everything and declares the sitemap. **It was left
as it is on purpose:** whether AI companies may use the site to train models
is the owner's decision. The options are below.

Crawlers fall into three groups, and each can be allowed or blocked separately:

| Purpose | Crawler (user agent / token) | Operator | Blocking it means |
|---|---|---|---|
| **Search** | `Googlebot` | Google | No Google Search (never block) |
| | `Bingbot` | Microsoft | No Bing, and less visibility in Copilot and DuckDuckGo, which rely on Bing's index |
| | `OAI-SearchBot` | OpenAI | Not shown or linked in ChatGPT search answers |
| | `Claude-SearchBot` | Anthropic | Not used in Claude's search answers |
| | `PerplexityBot` | Perplexity | Not shown in Perplexity answers |
| | `Applebot` | Apple | Not in Siri / Spotlight suggestions |
| | `meta-webindexer` | Meta | Not in Meta AI search answers |
| **Model training** | `GPTBot` | OpenAI | Content not used to train OpenAI models |
| | `ClaudeBot` | Anthropic | Content not used to train Anthropic models |
| | `Google-Extended` (a token, not a crawler) | Google | Not used for Gemini training or grounding; Google Search and AI Overviews are unaffected |
| | `Applebot-Extended` (token) | Apple | Not used for Apple's model training |
| | `CCBot` | Common Crawl | Not in the public dataset many models train on |
| | `meta-externalagent` | Meta | Not used for Meta's model training |
| **User-triggered fetches** | `ChatGPT-User`, `Claude-User`, `Perplexity-User` | OpenAI, Anthropic, Perplexity | A person asking an assistant to open the page gets nothing. These fetches act for a user and may not follow robots.txt rules meant for crawlers |

- **Google AI Overviews / AI Mode** are part of Google Search. They can only be
  limited per page (`nosnippet`, `max-snippet`) or in Search Console, not by
  blocking `Google-Extended`.
- **Bing / Copilot** honour `NOARCHIVE` / `NOCACHE` meta tags to limit use in
  answers. The site sets neither.

**Options:**

- **A. Allow everything (current).** The site's content is marketing copy about
  public work. Being cited in AI answers is likely worth more to a small
  service business than keeping the copy out of training sets.
- **B. Allow search and user fetches, block training.** Add `Disallow: /`
  groups for `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`,
  `CCBot` and `meta-externalagent`. AI search citations keep working. This is
  a common middle ground.
- **C. Block all AI crawlers.** Not recommended: it removes the site from AI
  search answers, which the brief counts as a goal (AEO/GEO).

> **Decision (owner, 11 Dec 2026): A.** Search, user-triggered and training
> crawlers stay allowed: the public marketing site prioritizes discoverability.
> `public/robots.txt` is unchanged (`Allow: /` for all, plus the sitemap). To
> revisit, switch to B by adding the `Disallow: /` groups listed above.

`llms.txt` was not added. No major search engine or assistant documents using
it, and the prerendered HTML already gives crawlers the full content.

## Structured data

`src/seo/schema.ts` builds one connected JSON-LD `@graph` per page. `<SEO>`
adds the business, the website and the page node; pages pass extra nodes.

| Node | `@id` | On |
|---|---|---|
| `Organization` | `https://solidcodesolutionsllc.com/#organization` | every page |
| `WebSite` | `…/#website` | every page |
| `WebPage` / `AboutPage` / `ContactPage` / `CollectionPage` | `<page URL>#webpage` | every indexable page |
| `Service` × 2 | `…/services#custom`, `…/services#websites` | `/`, `/services` |
| `ItemList` of case studies | `…/work#case-studies` | `/work` |
| `CreativeWork` (case study) | `<case study URL>#case-study` | each case study |
| `BreadcrumbList` (Home › Work › project) | `<case study URL>#breadcrumb` | each case study |

**Organization, not LocalBusiness / ProfessionalService.** Google requires a
street address for LocalBusiness types, and the business publishes none.

- **What the Organization states:**
  - legal name and logo;
  - email, phone and a sales contact point in English;
  - areas served: South Florida, Fort Lauderdale, Plantation, Miami, Broward
    County, Miami-Dade County and the United States;
  - the social profiles (`sameAs`) and its two services.
- **Each case study** names its client as `sourceOrganization` (unless it is
  our own product), links its service, lists its technologies as keywords and
  points `sameAs` at the live site.

**Never added**, because the site can't back them up (a test rejects them):

- ratings, reviews and prices;
- an address or geo coordinates;
- founding date, founder, employee count, awards and opening hours.

**FAQPage was not added.** Google retired FAQ rich results for most sites in
2026. The FAQs remain plain, crawlable HTML.

**Validate after deploy:** Google's Rich Results Test and validator.schema.org
on `/`, `/services`, `/work` and one case study.

## Social previews

- **Default image:** `public/og-default.jpg` (1200×630) for every page except
  case studies.
- **Case studies:** each has its own preview, `public/og/work/<slug>.jpg`,
  generated by `npm run og:images` (`scripts/og-images.mjs`, using `sharp`).
  It shows the real cover screenshot, the project's name and category, and the
  brand, in the site's fonts and colors.
  - The images are committed.
  - Rerun the script after adding a case study or changing a cover, name or
    category.
  - A test fails if an image is missing or over 300 KB.
- **Check after deploy:** a link preview tool such as opengraph.xyz, or the
  LinkedIn Post Inspector, then paste a link in Slack.

## Local search and AI answers

- **Location:** the business is described as **based in South Florida**,
  working with clients **locally and remotely**:
  - About page intro;
  - footer description;
  - the FAQ "Do you work with businesses outside South Florida?" on Services
    and "Where are you located?" on Contact;
  - the home page title and description.
- **Places named:** Fort Lauderdale, Plantation, Miami, Broward and Miami-Dade
  appear in one FAQ answer and in `areaServed`.
- **No location pages and no invented office:** there is no published address,
  and none was added.
- **Google Business Profile:** if one exists, keep it as a service-area
  business with the address hidden, using the same name, phone, website and
  service areas as the site. Nothing here changes external profiles.
- **For AI answers (AEO/GEO):** the same entity everywhere (name, legal name,
  contact details, `sameAs`), plain-language service descriptions, FAQs in
  HTML, and full content in the initial HTML.

## Automated checks

| Check | Where | Fails when |
|---|---|---|
| Prerender | `scripts/prerender.mjs` (part of `npm run build`) | any page has no title or more than one, or the same for description, robots, `og:title`, `og:image`, canonical or JSON-LD; a canonical that isn't the page's own clean https URL; a duplicate title; a 404 page that isn't noindex or has a canonical; unfilled placeholders. **The production build fails, so Hostinger keeps the previous release** |
| Metadata registry | `src/__tests__/seo.test.ts` | routes and metadata differ; duplicate or badly sized titles and descriptions; a missing case-study image; unsupported claims in JSON-LD; a hand-kept sitemap |
| Prerender helpers | `scripts/prerender.test.js` | the tag checks, sitemap format or file layout regress |
| Server | `server/app.test.js`, `server/public-config.test.js` | per-page HTML, 404s, 301s, the www redirect or runtime config regress |
| Browser | `e2e/site.spec.js` "routing and SEO" (also runs against the live site with `BASE_URL`) | any of the 14 sitemap pages is not 200, is noindex, lacks its own canonical, title, description, `<h1>` or a served `og:image`, or has structured data that doesn't parse or refers to an undefined `@id`; duplicate titles; hydration errors; stale tags after navigation; robots.txt or the sitemap is wrong; redirects lose the path or query; the 404 status breaks |
| Consent and analytics | `e2e/consent.spec.js` (network assertions), `npm run analytics:verify` (real tags, by hand) | see "Verifying consent with the real tags" |
| Accessibility / SEO score | `e2e/a11y.spec.js`, `npm run lighthouse` | axe violations; Lighthouse SEO or accessibility under budget |

## Adding or changing a page or case study

1. **A case study:** add it to `CASE_STUDIES` with its `seo.title` (keep it
   short: the full title must stay at 72 characters or fewer) and
   `seo.description`. Then run `npm run og:images`.
2. **A top-level page:** add its path to `TOP_LEVEL_PATHS` in `src/routes.ts`
   and its entry to `PAGE_META`, then render
   `<SEO meta={PAGE_META["/path"]} />` in the page.
3. **Run `npm run build`.** It prerenders the page, adds it to the sitemap and
   checks its tags. `npm test` checks lengths and uniqueness.
4. **After the release,** request indexing of the new URL in Search Console
   (optional; the sitemap covers it).

## Google Search Console

**Verification:** the repository holds no Search Console or Bing verification
tag or file, before or after this change, so the existing verification
(likely a DNS record) is untouched. **Do not remove DNS TXT records** that
start with `google-site-verification=` or Bing's `MS=` / CNAME records.

After the release:

1. **Property.** Use a **Domain property** (`solidcodesolutionsllc.com`,
   verified by DNS) so www, http and https are covered together. If only a
   URL-prefix property exists, add the Domain property next to it.
2. **Sitemaps:** submit `https://solidcodesolutionsllc.com/sitemap.xml`, or
   resubmit it if it was submitted before.
3. **URL Inspection:**
   - Inspect `/`, `/services`, `/work/meowmax` and `/contact` → **Test live
     URL** → View tested page. The HTML should show the page's own title and
     content.
   - **Request indexing** for each.
4. **Pages report (Indexing → Pages), over the following weeks:**
   - www and trailing-slash URLs should move to "Page with redirect";
   - `/projects?case=…` should show as redirects;
   - no "Soft 404";
   - "Duplicate without user-selected canonical" should disappear.
5. **Enhancements:** Breadcrumbs should appear for the case studies. Fix any
   errors it reports.
6. **Links to GA4:** in GA4, Admin → Product links → Search Console links →
   Link, and choose the Domain property.

## Bing Webmaster Tools

1. **Add the site,** or **import it from Search Console** (the quickest way;
   it reuses Google's verification).
2. **Submit the sitemap:** Sitemaps → `https://solidcodesolutionsllc.com/sitemap.xml`.
3. **URL Inspection:** check `/` and one case study.
4. **IndexNow:** not used (out of scope). Bing discovers changes from the
   sitemap.
5. **Copilot / Bing answers** use the same index. Site Explorer and the Search
   Performance report show what is indexed and how often the site is shown.

## Performance

**The lab numbers below are not field data.** Lighthouse runs on the
developer's machine, and its performance score depends on the machine and on
the 3D scenes falling back to software WebGL. Field data (Core Web Vitals)
appears in Search Console → Experience after enough visits.

**Measured on 11 Dec 2026.** Both runs used `npm run lighthouse`
(simulated throttling, headless Chrome, software WebGL). "Before" is the
client-rendered build (served by `vite preview`); "after" is the prerendered
build served by the Node server.

| Page | Form | Performance | FCP (ms) | LCP (ms) | TBT (ms) | CLS |
|---|---|---|---|---|---|---|
| `/` | desktop | 64 → 60 | 909 → 903 | 909 → 903 | 5256 → 9337 | 0 → 0 |
| `/` | mobile | 75 → 70 | 907 → 901 | 907 → 901 | 1391 → 4269 | 0 → 0 |
| `/services` | desktop | 76 → 75 | 910 → 752 | 4380 → 4402 | 0 → 21 | 0 → 0 |
| `/services` | mobile | 94 → 94 | 906 → 751 | 3044 → 3134 | 0 → 35 | 0 → 0 |
| `/work` | desktop | 76 → 75 | 910 → 766 | 4456 → 4470 | 0 → 4 | 0 → 0 |
| `/work` | mobile | 90 → 90 | 906 → 751 | 3644 → 3642 | 0 → 1 | 0 → 0 |
| `/work/meowmax` | desktop | 78 → 75 | 907 → 752 | 3788 → 3945 | 0 → 9 | 0 → 0 |
| `/work/meowmax` | mobile | 90 → 89 | 906 → 751 | 3641 → 3786 | 0 → 6 | 0 → 0 |
| `/about` | desktop | 43 → 42 | 907 → 766 | 4877 → 4753 | 4299 → 7543 | 0 → 0 |
| `/about` | mobile | 65 → 53 | 906 → 752 | 4866 → 4749 | 684 → 4042 | 0 → 0 |
| `/contact` | desktop | 80 → 78 | 907 → 751 | 3490 → 3540 | 0 → 10 | 0 → 0 |
| `/contact` | mobile | 91 → 91 | 906 → 752 | 3492 → 3547 | 0 → 14 | 0 → 0 |

Accessibility, best practices and SEO scored 100 on every page, before and
after.

**How to read the table:**

- **FCP improved by about 150 ms** on every page except `/`.
- **CLS stayed at 0**, so hydration causes no layout shift.
- **Most scores are within run-to-run noise.** Three repeat runs of `/`
  (desktop) ranged from 53 to 67 on each build.
- **The TBT increase on `/` and `/about` comes from the 3D scenes, not from
  prerendering.** With WebGL disabled in the same Chrome, both builds score
  80–99, and TBT is 0–191 ms before and 6–69 ms after:
  - `/`: 89–99 before, 94–96 after;
  - `/about`: 77–82 before, 80–81 after.

  With WebGL on, Lighthouse renders the hero cube and the About stack in
  software, so how many of their frames land inside its trace depends on
  timing. On a real GPU those frames are cheap.
- **LCP on the inner pages is the page's `<h1>` or intro paragraph,** which is
  in the initial HTML, and its observed render delay is under a second. The
  3–4.9 s figure is Lighthouse's CPU simulation of the main bundle. It was the
  same before.

**What changed:**

- **First paint now shows real content.** The prerendered HTML holds each
  page's content, so the browser paints it before the JavaScript has loaded,
  and crawlers that don't run JavaScript see the whole page.
- **Analytics can't slow the first paint.** Google Analytics and Clarity load
  only after consent, asynchronously, after the page has hydrated. Visitors
  who don't consent download neither.
- **The main bundle grew by 7.7 KB gzipped** (125.3 → 133.0 KB), mostly the
  consent banner, the settings dialog and the analytics facade.
- **Unchanged:** the fonts, which are self-hosted and preloaded, and the 3D
  scenes. The scenes still load lazily, and the hero's now mounts right after
  hydration.

**Remaining opportunities** (not done; each needs measuring):

- **Lazy-load the 3D code.** The 3D vendor chunk (`BufferGeometryUtils`,
  about 230 KB gzipped) dominates JavaScript on `/` and `/about`. It could
  load only after the first interaction, or not at all on small screens.
- **Split the analytics code off the main bundle.** It could be dynamically
  imported, so visitors who never consent don't download it.

## Analytics

Google Analytics 4 (GA4) and Microsoft Clarity, both behind the visitor's
consent. Added 11 Dec 2026. Google Ads stays retired (see "Restoring Google
Ads later").

### Analytics architecture

- **Consent** (`src/consent/`): one optional category, `analytics` (GA4 and
  Clarity). Everything else the site uses is strictly necessary and sets no
  cookie of ours. `ConsentProvider` (mounted in `SiteRoutes`, `src/App.tsx`)
  reads the stored choice after mount and calls `setAnalyticsConsent()`.
- **Facade** (`src/analytics/`, components import from `src/analytics/index.ts`):
  - `config.ts` decides which providers are configured (the only place that
    does). A provider is on when the page carries a valid served meta tag
    (`scs-ga4-measurement-id`, `scs-clarity-project-id`, written by the Node
    server only when `VITE_ENABLE_ANALYTICS` / `VITE_ENABLE_CLARITY` is `"true"`
    and the ID is valid), or, as a fallback, when the build compiled in
    `VITE_GA4_MEASUREMENT_ID` / `VITE_CLARITY_PROJECT_ID` with the matching
    flag `"true"` AND the page is on the production host
    (`isProductionHost()`, `src/config/runtime.ts`). Local dev, preview and
    e2e builds therefore send nothing. ID formats: GA4 `^G-[A-Z0-9]{6,20}$`,
    Clarity `^[a-z0-9]{6,20}$`.
  - `analytics.ts`: `track(event, params)`, `trackPageView()`,
    `setAnalyticsConsent(granted)`, `analyticsActive()`. Events are dropped
    (never queued) unless consent is granted and a provider is configured.
    Nothing throws; an ad blocker just means no data.
  - `events.ts`: the typed event map, the parameter allowlist
    (`page_path, project_id, project_kind, cta_id, cta_location, method,
    form_id, lead_source, error_type, interaction_type, experience, group`)
    and `cleanPageLocation()`. Any other key is dropped; so is any value that
    looks like an email address or phone number, or is longer than 100
    characters. Form field values are never passed in.
  - `ga4.ts`: gtag.js under Consent Mode "basic" (nothing from Google loads
    before consent). On grant: `consent default` (all four signals denied),
    `consent update {analytics_storage: granted}`, `js`, `config` with
    `send_page_view: false`, `allow_google_signals: false`,
    `allow_ad_personalization_signals: false`, then the script, once. On
    withdrawal: `consent update {analytics_storage: denied}`,
    `window['ga-disable-<ID>'] = true`, `_ga` and `_ga_*` cookies deleted on
    the host and the registrable domain. Only this file may name gtag or the
    dataLayer (enforced by `src/__tests__/contactStack.test.ts`).
  - `clarity.ts`: the official async loader, injected once after consent,
    then `clarity('consentv2', {ad_Storage: "denied", analytics_Storage:
    "granted"})`. On withdrawal: `consentv2` with both denied, then
    `clarity('consent', false)`, and the facade deletes `_clck`/`_clsk`
    itself. Those calls alone do **not** stop the real tag (see "Withdrawal"
    below), so the page is then reloaded. Never `identify`, no custom tags.
    While Clarity runs, the query string is reduced to recognized values
    (`history.replaceState`) before it loads and on each page, because
    Clarity records the full page URL. Only these stay:
    - `utm_*` values that pass the event-parameter filter;
    - `intent=start-similar`;
    - `project` set to a known case study;
    - `title` equal to that study's name.

    Withdrawal also removes Clarity's `_cltk` from session storage.
  - `PageViewTracker.tsx` / `AnalyticsRuntime.tsx`: one `page_view` per
    route, sent after the new page has put its `<title>` in the head (or after
    1 s), with `page_location` = origin + path + `utm_*` parameters only (no
    other query, no hash). Repeats (StrictMode, re-renders, hash-only or
    non-utm query changes) are dropped. When consent is granted mid-visit, the
    current page is reported once. `page_referrer` is cleaned too: the first
    page sends the external referrer's origin and path only (another site's
    query string can carry personal data); later pages send the previous page
    of the visit.
  - `clicks.ts`: one delegated, capturing click listener on `document`.
- **Prerendering**: nothing in the facade or the consent UI touches `window`,
  `document` or storage during render; the banner appears only after mount,
  so prerendered HTML and hydration agree. The banner and dialog are fixed
  overlays (no layout shift).

### Event reference

`page_path` is added to every event automatically. GA4 also receives
`page_location` (cleaned as above) with every event.

| Event | Trigger | Parameters | Purpose / report |
|---|---|---|---|
| `page_view` | Initial load and each client-side route change (`PageViewTracker`) | `page_location`, `page_title`, `page_referrer` | Pages and screens, landing pages, acquisition by `utm_*` |
| `generate_lead` | `sendContactMessage` resolved `{ ok: true }`; once per accepted message (`src/pages/Contact.tsx`). Never for a failed send | `form_id: "contact"`, `lead_source: "contact_form"` | Key event: inquiries. Also marked in Clarity |
| `contact_form_start` | First focus or input in the contact form, once per page view | `form_id` | Form funnel start |
| `contact_form_error` | A send that did not go through: client validation (`validation`), security check not finished (`verification`), or the server's `ContactError` (`validation`, `verification`, `rate_limited`, `unavailable`, `timeout`, `network`) | `form_id`, `error_type` | Where the form loses people |
| `contact_click` | Click on any `mailto:` or `tel:` link | `method: email \| phone`, `cta_location` (nearest `data-analytics-location`, e.g. `footer`, `contact_page`, else the path) | Direct contact outside the form |
| `cta_click` | Click on an element with `data-cta` (`LinkButton` `cta`/`ctaLocation` props) | `cta_id` (`discuss_project`, `explore_work`, `closing_primary`, `closing_secondary`, `view_case_study`), `cta_location` (`header`, `mobile_menu`, `hero`, `closing`, `featured_project`, `website_card`) | Which calls to action work |
| `start_similar_project` | Click on any link to `/contact?intent=start-similar` | `project_id`, `cta_location` (`featured_project`, `case_study_header`, `case_study_closing`, else the path) | Which projects inspire inquiries |
| `case_study_view` | A case study page is shown (once per slug per mount) | `project_id`, `project_kind: software \| website` | Interest per project (complements page_view with the kind) |
| `case_study_gallery_open` | "Full screen" in the case-study walkthrough | `project_id`, `group` (the tour group's title as a slug) | Engagement with the product tour. Also marked in Clarity |
| `hero_puzzle_started` | First grab of the hero cube in an attempt (an attempt ends with "Replay the puzzle") | `interaction_type: "drag"` | Hero engagement |
| `hero_puzzle_completed` | The hero puzzle is solved, once per attempt; not for a solve restored from the session | `method: drag \| placed` | Hero engagement. Also marked in Clarity |
| `interactive_complete` | The About page's SOLID wall is completed (last piece placed), once per attempt | `experience: "solid_puzzle"` | Engagement with the About exhibit |

Decisions:

- **No `hero_puzzle_skipped`.** "Place it for me" is the puzzle's skip, but it
  completes the puzzle; it is reported as `hero_puzzle_completed` with
  `method: "placed"`, so skips and real solves are told apart without a
  second event.
- **No `service_view`.** The page_view of `/services` and the anchor links
  (`/services#custom`, `#websites`, which are internal page views of the same
  path) already say this; a scroll-based trigger would duplicate it.
- **Left to GA4's enhanced measurement:** scrolls and file downloads (and
  video, if any is ever embedded). The owner turned outbound clicks and site
  search off on 11 Dec 2026, so clicks on "Visit site", social links and
  other links to other sites are not measured at all. WebsiteCard's "Visit
  site" is deliberately not a `cta_click`; it would need a new event.
- **No name shared with an automatic event.** The form event is
  `contact_form_start`, not `form_start`, which enhanced measurement's "Form
  interactions" also sends. Google doesn't document how two events with one
  name combine, so the names never meet. Page views likewise come only from
  the site: GA4's history-based page views must be off in the stream (see
  "GA4 setup").

### Consent

Approved by the owner on 11 Dec 2026: the 182-day duration and treating GPC
as a rejection of optional analytics.

- **Storage:** `localStorage` under `scs:consent-v2` (the retired
  `scs:consent` from the Google Ads banner is deleted by `src/main.tsx`), as
  `{ analytics, version, decidedAt, expiresAt, method, gpc }`.
- **Duration:** kept for **182 days** (`CONSENT_MAX_AGE_DAYS`, the CNIL's
  recommended maximum of six months), then the banner asks again. Expiry is
  checked when a page loads and again on every navigation, so a choice that
  expires during a visit is treated as no choice: analytics stop (see
  Withdrawal) and the banner returns. Bumping `CONSENT_VERSION` re-asks
  everyone; do it when the categories or the notice change materially.
- **Banner and dialog:**
  - **The banner:** "Solid code. Solid privacy." It is a region labelled
    "Privacy choices", placed first in the DOM so keyboard and screen-reader
    users meet it early. It never takes focus, never dims or blocks the page,
    and never dismisses itself.
  - **Entrance:** after a 1 s pause, tetrominoes fall and lock into the
    banner's measured box (about 0.9 s). The finished surface then blends in
    over them while the heading, text and controls rise (about 0.4 s).
    - The controls are `inert` until the banner is finished.
    - It plays once per page load; client-side navigation keeps the
      finished banner.
    - Under reduced motion the banner simply appears.
  - **Exit:** Accept and Reject apply the choice immediately. The banner
    then breaks back into its pieces, which drop off the bottom of the screen,
    accelerating, lowest first (about 380 ms, identical for both).
  - **Animation code:**
    - layout and timing: `src/consent/assemblyLayout.ts` (`BANNER_TIMING`,
      `assemblyGrid`, a deterministic backtracking `tileGrid`, `arrivals`);
    - the temporary pieces: `BannerAssembly.tsx`;
    - CSS: "Privacy banner" in `src/styles/motion.css`;
    - shapes: shared with `BlockField` (`src/motion/tetrominoes.ts`).
  - "Accept" and "Reject" are the same size and style; "Customize" opens the
    settings dialog.
  - The dialog (focus trap, Escape, focus returns to the opener) is reachable
    at any time from "Privacy settings" in the footer and on `/privacy`.
  - Rejecting changes nothing about how the site works.
- **Global Privacy Control** (`analyticsAllowed(record, gpc)`): while the
  browser sends the signal, analytics never run (strict since 11 Dec 2026,
  the owner's conservative preference).
  - The banner is not shown, and nothing loads.
  - A stored acceptance doesn't count, whenever it was made.
  - The settings dialog says why, and disables the Analytics switch and
    Accept. To allow analytics, the visitor turns the signal off.
  - CCPA regulation §7025(c)(3) would permit asking for consent after a GPC
    signal; the site deliberately doesn't.
- **Other tabs:** a choice made, changed or cleared in one tab reaches the
  others through the `storage` event and is applied there the same way.
- **Withdrawal** (Reject in the dialog, switching Analytics off, an expired
  choice, GPC, or a change in another tab):
  1. The providers are told: GA4 gets `consent update {analytics_storage:
     denied}` and `ga-disable-<ID>`; Clarity gets `consentv2` denied, then
     `consent(false)`.
  2. Their first-party cookies are deleted.
  3. If either tag had loaded, **the page reloads**. The stored choice means
     the new page loads neither tag, so nothing that was queued or running
     survives.

  The reload is needed because a loaded script can't be unloaded. Microsoft's
  documentation says `consent(false)` "prevent[s] further tracking", yet also
  that a rejection "restarts tracking in no-consent mode". The real tag
  settled it: after `consentv2` denied and `consent(false)` without a reload,
  it kept sending `j.clarity.ms/collect` requests. After the site's reload,
  nothing is sent (`npm run analytics:verify`, and e2e with network
  assertions).
- **Cookies the site can't delete:** cookies Clarity sets on Microsoft's own
  domains (`CLID` on `www.clarity.ms` and others) are third-party, so a page
  can't remove them. The privacy policy tells visitors to clear them in their
  browser.

### Microsoft Clarity

Code: `src/analytics/clarity.ts`.

**Masking modes** (project settings > Masking; learn.microsoft.com/clarity,
"Clarity masking"):

| Mode | What Microsoft masks | Always masked |
|---|---|---|
| **Strict** | all text on the page | input boxes and dropdowns |
| **Balanced** (Clarity's default) | "sensitive content": numbers and email addresses | input boxes and dropdowns |
| **Relaxed** | nothing beyond inputs | input boxes and dropdowns |

`data-clarity-mask="true"` masks an element and everything inside it,
whatever the mode, and masked content "isn't uploaded to Clarity". The site
never uses `data-clarity-unmask`, and never unmasks anything globally.

**Masked in the source code** (`data-clarity-mask="true"`):

| Element | Covers |
|---|---|
| `<form id="form">` on `/contact` (`src/pages/Contact.tsx`) | every field (including the phone number and its country list, the message, and the start-similar-project text prefilled from the URL); field-level validation messages; the success confirmation (`role="status"`) and error message (`role="alert"`); the security check |
| The email and phone tiles on `/contact` (`ContactDetail`) | the business's contact details (public, but masked as dynamic contact information) |

**Not masked, on purpose:** headings, service and case-study copy,
navigation, CTA labels, the footer, and the consent banner. They are public
marketing text and hold nothing a visitor entered. The site has no other
user-generated content: no accounts, comments or search.

**URL parameters:** Clarity records the full page URL, and masks query
parameters only on request to Microsoft. While it runs, the site removes
parameters it doesn't use from the address bar before Clarity loads and on
each page (`stripUntrackedParams`, `src/analytics/analytics.ts`). Values
are checked, not just names, so an address another site added (`?email=…`),
free text in `title`, or an email in `utm_term` is not recorded. What stays
is the site's own: `utm_*` values that pass the event-parameter filter,
`intent=start-similar`, `project` set to a known case study, and `title`
equal to that study's name. Referrer and clicked-link URLs are outside the
site's control; Microsoft does not mask those either.

**Images:** masking text does not hide what is inside an image. Microsoft
does not document whether Clarity uploads image pixels; its data
documentation lists only element attributes. Every image on the site is a
published asset: case-study screenshots show fictional demonstration data
(their captions say so) or public pages. A recording therefore shows nothing
the public site doesn't. A future screenshot with real personal data must
not be published at all; masking is not the protection for it.

**Decision (owner, 11 Dec 2026): Balanced, with the code-level masking above,
once masking has been checked.** Start in **Strict** until then:

1. Deploy with Strict and record a few test visits. Include `/contact` with
   a typed message and a failed send (for example, an empty required
   field).
2. In Clarity > Recordings, confirm that the form, its messages and the
   contact tiles show as masked blocks, and that the URL shows no stray
   parameters.
3. Then switch to Balanced and repeat step 2. Balanced additionally shows
   page text, but still hides numbers, email addresses, inputs and everything
   masked in the code.

Masking changes apply only to new recordings.

**Dashboard** (clarity.microsoft.com, project settings):

1. **Masking:** Strict first, then Balanced as above.
2. **Cookie consent / Consent mode:** turn on the setting that requires
   cookie consent, so Clarity relies on the `consentv2` signal the site
   sends. Since 31 Oct 2025 Clarity requires a consent signal for visits from
   the EEA, UK and Switzerland; the site always sends one.
3. **Google Analytics integration:** leave it off. It lets Clarity pull GA4
   data into Clarity (it sends nothing to GA4); the privacy policy doesn't
   describe it.
4. **Retention** (Microsoft's, not configurable): playback data 30 days;
   heatmaps, click data and labeled or favorited sessions 9 months. To delete
   one visitor's data, the whole project has to be deleted.

Custom events sent to Clarity (name only, no data): `generate_lead`,
`case_study_gallery_open`, `hero_puzzle_completed`.

### GA4 setup and validation

#### Dashboard blockers: found and resolved on 11 Dec 2026

`npm run analytics:verify` runs the real `gtag.js` for `G-82SWBNDSBB`
locally, with every data request intercepted. Its first run found two
problems in the property's configuration, which comes from the dashboard,
not the code:

1. **Page views were doubled.** Each in-app navigation sent two `page_view`
   events: the site's own, plus one from enhanced measurement's "Page changes
   based on browser history events". Google documents that this happens even
   with `send_page_view: false`, and that only the stream setting stops it.
2. **A Google Ads conversion was attached to the Google tag.** After consent,
   the tag sent an event named `ads_conversion_Request_quote_1` to GA4 and to
   `pagead2.googlesyndication.com`, an advertising host. The advertising
   consent types were denied, so these were cookieless pings, but they were
   still advertising measurement. It was the legacy Ads setup: a "Request
   quote" conversion delivered to the Ads account (`AW-17675252735`) linked
   with this tag.

**Fixed by the owner the same day.** In the GA4 / Google tag dashboards:

- history-based page views, form interactions, outbound clicks and site
  search turned off in enhanced measurement;
- the Google Ads account unlinked from GA4;
- the `ads_conversion_Request_quote_1` event removed;
- `generate_lead` created as a key event.

The Google tag now appears as a Tag Manager container whose only visible
destination is the GA4 stream `G-82SWBNDSBB`.

**Re-verified after the fix,** with the real tags and every data request
answered locally:

- `npm run analytics:verify`: **all 7 checks pass**, with 3 page views for 3
  pages.
- A detailed run listed every request after consent: Accept on `/`, a fresh
  load of `/services` with consent stored, then in-app navigations to `/work`
  and `/contact`.
  - **Google hosts contacted:** only `www.googletagmanager.com` (the script)
    and `www.google-analytics.com` (data).
  - **GA4 events:** exactly one `page_view` per page (`/`, `/services`,
    `/work`, `/contact`) and a `scroll` from enhanced measurement. No `ads_*`
    or conversion events.
  - **No requests to** `googlesyndication.com`, `doubleclick.net` or
    `googleadservices.com`.
  - **Microsoft hosts:** `www.clarity.ms` and `scripts.clarity.ms` (scripts),
    `s.clarity.ms/collect` (recordings) and `c.clarity.ms/c.gif`. The last is
    Clarity's cookie sync for the Microsoft-domain cookies (`MUID`, `CLID`),
    already disclosed in the privacy policy.

Run `npm run analytics:verify` again after any change in the GA4, Google tag,
Tag Manager or Google Ads dashboards: a destination or a tag added there
reaches the site without any code change.

#### Checking and removing Google Ads destinations

- **The Google tag's destinations.** In GA4: Admin > Data collection and
  modification > Data streams > the web stream > Configure tag settings (or,
  from any Google product, Admin > Google tag management > Manage your Google
  tag).
  - The tag's page lists its **Destinations**. Only `G-82SWBNDSBB` should be
    there.
  - If an `AW-…` destination is listed, remove it with the "Remove
    destination" icon (administrators only).
  - If the tag was **combined** with the Ads tag, combining can't be undone.
    Remove the AW destination, or in Google Ads create a separate tag for
    Ads.
- **The conversion itself.** Google Ads (ads.google.com) > Goals >
  Conversions > Summary.
  - Find "Request quote" (and any other website conversion). Open it to see
    its source ("Google tag", "page load", URL rules).
  - Remove the conversion action. Pausing campaigns does not stop the tag
    from sending the event.
  - Also check Tools > Data manager > Google tag > Manage for event rules.
- **GA4 product links.** Admin > Product links > Google Ads links. Delete any
  link (Ads Admin or Analytics Editor).
- **Check afterwards.** Run `npm run analytics:verify` again: "No advertising
  host or Google Ads conversion is contacted" must pass. Alternatively, on the
  live site with analytics on, in DevTools > Network filter
  `googlesyndication|doubleclick|googleadservices|ads_conversion` after
  accepting and visiting `/contact`. Nothing should appear.

#### GA4 property settings

In the GA4 property (analytics.google.com, Admin):

1. **Data streams > the web stream > Enhanced measurement** (done 11 Dec
   2026):
   - **off:** "Page changes based on browser history events" (the site sends
     its own `page_view` per route; leaving it on doubles them);
   - **off:** "Form interactions" (its `form_submit` would also fire for
     failed sends; the site sends `contact_form_start` and `generate_lead`
     itself);
   - **off:** outbound clicks and site search;
   - **on:** scrolls, file downloads and video.
2. **Admin > Data collection:** keep **Google signals off**. Google documents
   the property switch as the way to disable it; the tag's
   `allow_google_signals: false` is a second guard.
3. **Admin > Data retention:** 14 months, with "Reset user data on new
   activity" **off** (owner's decision, 11 Dec 2026). The setting affects
   explorations and user-level data, not standard aggregated reports. The
   privacy policy says so.
4. **Admin > Events / Key events:** `generate_lead` is a key event (created
   by name on 11 Dec 2026).
5. **Admin > Product links > Search Console:** link the verified
   `solidcodesolutionsllc.com` property.
6. Do **not** link Google Ads, enable ads personalization or turn on
   user-provided data collection (see "Restoring Google Ads later").

#### Verifying consent with the real tags

`npm run build && npm run analytics:verify`
(`scripts/verify-analytics.mjs`) starts the production server with the real
IDs and drives Chrome with the real tags. Only their script files are
downloaded; every other request to Google or Microsoft is answered locally
and recorded, so nothing is sent. It checks:

- nothing loads before a choice;
- both tags load after Accept;
- no advertising host or Ads conversion is contacted;
- exactly one `page_view` per page;
- nothing is sent after a withdrawal, which reloads the page;
- the analytics cookies on this site are gone.

The e2e suite checks the same behaviour on every run, with stand-ins for the
two tags that act like them on the network (`e2e/analytics.js`: a gtag that
sends a collect request per event and honours consent and `ga-disable`, and a
Clarity that keeps uploading until `consent(false)`). Its tests cover:

- no requests before consent or after Reject;
- one hit per page view;
- withdrawal by reload, including events queued before `gtag.js` arrived;
- an expired choice;
- GPC switched on after an acceptance;
- a withdrawal in another tab;
- clean `dl` and `dr` values and stripped parameters;
- one `generate_lead` for a sent message, and none for a failed one.

After a deploy with analytics on, also check by hand:

1. **Before a choice.** In a private window the banner shows. DevTools >
   Network shows no request to `googletagmanager.com`, `google-analytics.com`
   or `clarity.ms`.
2. **After Accept.** Exactly one `gtag/js?id=G-…` and one `clarity.ms/tag/…`
   request appear. In GA4 > Admin > DebugView (with Tag Assistant), one
   `page_view` per navigation appears.
3. **A lead.** Send one test message: one `generate_lead` in DebugView.
4. **Withdrawal.** Footer > Privacy settings > Reject. The page reloads,
   after which no request to either host appears and the `_ga` and `_cl`
   cookies are gone.

## Restoring Google Ads later

Google Ads was removed on 10 Dec 2026. The retired IDs, kept here for
reference only (they must never appear in code without the steps below):

- Conversion ID: `AW-17675252735`
- Conversion (contact form lead): `AW-17675252735/cPPICNvM37QbEP_nm-xB`

The site's code sends nothing to them: no Ads script, conversion, enhanced
conversions or remarketing, and `scripts/check-dist.mjs` and
`src/__tests__/contactStack.test.ts` fail if Ads markers return. The Google
tag's dashboard configuration also carried a "Request quote" conversion until
11 Dec 2026, when the owner removed it and unlinked the Ads account.
`npm run analytics:verify` confirms that no Ads event or advertising host is
reached (see "Dashboard blockers: found and resolved"). The checklist for closing out the Ads account is in
`docs/contact-security.md`.

The previous implementation is in git history at `03b730c`
(`src/consent/googleTag.ts`, `docs/privacy-consent.md`). Bringing Ads back
requires, in this order:

1. Owner approval.
2. A **new consent category** ("Advertising"), separate from Analytics, off
   by default, and a bump of `CONSENT_VERSION` so every visitor is asked
   again.
3. An updated privacy policy (what Google Ads stores, `_gcl_*` cookies,
   sharing for advertising, GPC handling) and an updated cookie notice.
4. Code: grant `ad_storage` / `ad_user_data` only under the advertising
   choice (never `ad_personalization` unless remarketing is approved), the
   `AW-` config, and a `conversion` event with `send_to` fired only after a
   successful send. Update the guards that forbid these today:
   `src/__tests__/contactStack.test.ts` ("no Google Ads integration
   remains") and `scripts/check-dist.mjs` (Ads markers in the build).

## Privacy policy: facts and open legal questions

`src/pages/Privacy.jsx` was restructured on 11 Dec 2026 (date in
`src/constants/legal.js`; change it by hand when a revision is published). It
was checked against the code, a run of the real tags, and the providers' own
documents, fetched that day:

- Google: Privacy Policy, "How Google uses information from sites or apps
  that use our services", Analytics Terms of Service §7, "Safeguarding your
  data" and cookie usage.
- Microsoft: Clarity Terms of Use (v5), Privacy Statement, and the Clarity
  pages on privacy disclosure, data collected, masking, cookies, consent,
  retention and the FAQ.
- Cloudflare: Privacy Policy and the Turnstile Privacy Addendum.
- Hostinger: Privacy Policy.
- dataprivacyframework.gov.
- Statutes and regulations: GDPR Art. 3, 13 and 27; WP29 Opinion 04/2012;
  ICO guidance on storage exemptions; CCPA §1798.140 and 11 CCR §7025;
  CalOPPA §22575; Florida §501.702; COPPA 16 CFR 312.

**Structure:**
1. scope;
2. information collected;
3. uses;
4. contact form protection;
5. analytics and session recordings;
6. cookies and choices (with a table on wide screens and cards on phones);
7. providers and disclosures, including selling and sharing;
8. retention;
9. transfers;
10. security;
11. rights, including the EEA/UK/Swiss legal bases;
12. children;
13. changes;
14. contact.

An "At a glance" summary and a table of contents come first.

**Facts the policy relies on, and where they come from:**

| Statement | Source |
|---|---|
| Required fields: name, email, kind of help, description, confirmation; optional: company, phone | `src/utils/contactValidation.ts` |
| Messages go by authenticated, encrypted SMTP to the Hostinger mailbox and are read in Gmail; the server keeps no copy | `server/contact/mail/transports.js`, owner |
| Security records: keyed hashes of IP, email and wording, with times; used for 24 h (requests) or 7 days (delivered messages); deleted when the form is next used | `server/contact/store.js`, `DEFAULT_LIMITS` |
| Technical log: one line per request (time, outcome, 12 characters of the hashed client, reason); goes to stdout, so Hostinger's runtime log, whose retention is Hostinger's | `server/contact/log.js` |
| Solicitation rules label messages and never reject them; refusals come from validation, Turnstile, duplicates and limits | `server/contact/spam/`, `handler.js` |
| GA4 receives cleaned page addresses (`utm_*` only, values checked), the external referrer's origin and path, the events, and gtag's standard technical fields. Google is a processor for GA4. Google says GA doesn't log or store IP addresses | `src/analytics/`, Google |
| Clarity collects interactions, device and IP-based location, and a random user ID. Microsoft is an **independent controller** and may use the data, including for advertising profiles. Retention: playback 30 days; click data, heatmaps and favorites 9 months; deleted from backups after that | Clarity Terms §4.4, Clarity docs |
| Cookie and storage lifetimes: `_ga` and `_ga_<ID>` are 2 years per Google, 400 days observed (Chrome's cap); `_clck` about 1 year and `_clsk` about 1 day observed (Microsoft publishes none); Clarity also writes `_cltk` to session storage; `CLID` was blocked as a third-party cookie in the test browser | real-tag run, 11 Dec 2026 |
| Turnstile: Cloudflare is a processor for the check and a controller for improving bot detection; it documents no cookies or storage for a plain widget | Turnstile Privacy Addendum |
| Google, Microsoft and Cloudflare are active in the EU-U.S. DPF and its UK and Swiss extensions; Hostinger is an EU company and uses SCCs | dataprivacyframework.gov, provider policies |

**Changes made to match the policy to the site** (11 Dec 2026):

1. **Clarity's session storage (`_cltk`)** wasn't removed on withdrawal. It
   now is, and `npm run analytics:verify` checks it.
2. **URL parameters reaching Clarity:** recognized parameter names used to
   keep any value, so a free-text `title` or an email in `utm_term` could be
   recorded. Values are now checked too:
   - `utm_*` values must pass the same filter as event parameters (no
     emails, phone numbers or long text);
   - `intent` must equal `start-similar`;
   - `project` must be a known case study;
   - `title` must equal that study's name.
3. **GPC is now strict** (the owner's stated preference). While the signal is
   on, analytics can't run, and the settings dialog disables the switch and
   Accept. Before this change, a deliberate opt-in made with GPC on was
   honored. CCPA regulation §7025(c)(3) would allow asking for consent after a
   GPC signal; the site chooses not to.
4. **Storage categories:**
   - `scs:hero-solved` is now classed as **functional** ("remembers your own
     action", session only, never sent), not strictly necessary. It qualifies
     for the user-input exemption (WP29 Opinion 04/2012; the ICO's "recording
     information or selections the user makes"), so it still needs no consent.
   - The Microsoft-domain cookies are classed as "analytics; also used by
     Microsoft for its own purposes, including advertising".
5. **Consent text:** the banner and the settings dialog now say that Clarity
   records visits and that Microsoft may use the data for its own purposes,
   including advertising. This was missing from the banner.
6. **Wording fixes:** the technical log is not "overwritten as it grows" (that
   was the old PHP log); deletion of security records depends on the next use
   of the form; and deleting an inquiry may not remove provider backups at
   once.

**Targeted corrections** (second review, 11 Dec 2026):

1. **Consent banner.**
   - **Final wording (owner's choice):** heading "Solid code. Solid
     privacy."; text "We like building great software, not collecting
     unnecessary data. With your permission, Google Analytics and Microsoft
     Clarity help us understand what works and what could work better." The
     same text appears on every screen size.
   - **Icon:** a decorative `ShieldCheck` (fuchsia, `aria-hidden`) sits
     before the heading.
   - **Where the detail lives:** session recordings and Microsoft's own use
     of Clarity data are described in Privacy settings ("Customize", one
     click from the banner) and the privacy policy, both linked from the
     banner.
   - **Buttons:** Accept and Reject are unchanged and equal.
2. **Consent signals, verified in code and tests:**
   - GA4: `consent default` all denied, then `update {analytics_storage:
     granted}` only after Accept; `ad_storage`, `ad_user_data` and
     `ad_personalization` are never granted.
   - Clarity: `consentv2 {ad_Storage: "denied", analytics_Storage:
     "granted"}` only after Accept, matching the parameter names Microsoft
     documents.

   According to Microsoft's consent-management page, `ad_storage` denied
   means "Clarity does not share any data with Microsoft Ads". The policy
   says this does **not** necessarily limit the other uses the Clarity Terms
   of Use allow (§4.4(c)(iii)).
3. **Clarity retention (sections 5 and 8), attributed to Microsoft:**
   - standard recordings: 30 days;
   - labeled or favorite recordings, a random sample of recordings, and
     heatmap and click data: up to 9 months;
   - deleted with backups afterwards.
4. **Provider roles.** "Unlike our other providers" was removed from section
   7. Cloudflare (bot-detection improvement) and Microsoft (Clarity) are both
   described as independent controllers for those purposes. Google is the
   processor for GA4, per its documentation. Hostinger's role is stated only
   as described in its own policy.
5. **The sensitive-information warning** now uses the owner's wording. The
   masking sentence attributes the "not uploaded" effect to Microsoft rather
   than guaranteeing it.
6. **Transfers.** The policy names the legal entities (Google LLC, Microsoft
   Corporation, Cloudflare, Inc.) and their DPF and UK/Swiss participation,
   and Hostinger's SCCs. It says we haven't confirmed how these apply to each
   service, that a provider's arrangements don't cover our own transfers, and
   that we aren't certified.
7. **Children.** The policy now names an adult business and professional
   audience and says the site is not directed to minors, keeping the under-13
   paragraph. Microsoft's Clarity FAQ says Clarity "shouldn't be used on any
   websites/apps targeting users under the age of 18"; the site doesn't
   target them. No age gate was added.
8. **Legal bases.** Contract and pre-contract steps apply to individuals
   contacting us for themselves. Legitimate interests apply to employees or
   representatives writing for an organization.

**Decision for the owner: separate choices for Google Analytics and
Microsoft Clarity?**

- **The case for splitting.** The two tools serve different purposes, and
  only Microsoft processes data independently, including for advertising
  profiles. EU-style consent should be specific to each purpose, and a single
  "Analytics" switch bundles a processor-based tool (GA4) with an
  independent-controller one (Clarity).
- **Recommendation: split them.** Two switches in Privacy settings,
  "Analytics (Google Analytics)" and "Session recordings (Microsoft
  Clarity)". The banner's Accept and Reject would still apply to both.
- **What it changes:**
  - the consent record (`analytics` becomes two fields, with a
    `CONSENT_VERSION` bump so everyone is asked again);
  - the facade's grant and revoke per provider;
  - the policy's choice text;
  - the tests.
- **Not implemented, because it changes the consent architecture and needs
  the owner's approval.** The present single category is clearly described,
  so it isn't misleading meanwhile.

**Settings the owner must confirm** (they can't be seen from the code):

- **GA4, Google signals off.** The tag also sends `allow_google_signals:
  false`.
- **GA4 data retention: 14 months, with "Reset user data on new activity"
  off.**
- **GA4 user-provided data collection off.** No code sends it.
- **Clarity masking:** Strict at launch, Balanced after review. The policy
  doesn't depend on the mode.
- **Clarity cookie consent required.**
- **How long Hostinger keeps the Web App runtime logs and access logs.** The
  policy defers to Hostinger.
- **Which region the Hostinger Web App and mailbox run in.**

**For a privacy attorney** (material first):

1. **Microsoft as an independent controller.**
   - Facts: under Clarity's Terms §4.4(c), Microsoft is an independent
     controller and may create user profiles for advertising. In California
     and other states, enabling Clarity may therefore be a "sale" or "sharing".
   - Question: if a state law applies, is a "Do Not Sell or Share" link and
     notice required? The site is consent-first and honors GPC, but that
     doesn't settle it. Today the CCPA's business thresholds (revenue over
     $28,488,750 from 1 Jan 2027, 100,000 consumers, or 50% of revenue from
     selling or sharing) appear not to be met. That depends on figures the
     owner holds.
   - Alternative: drop Clarity, or keep it only if counsel is comfortable.
2. **GDPR applicability and an EU representative (Art. 3(2), Art. 27).**
   Recording EU visitors' sessions could be "monitoring of behaviour". If the
   GDPR applies, Art. 27 may require an EU representative unless the
   "occasional / low-risk" exception fits. Alternatives: rely on the
   exception, appoint a representative, or limit Clarity to non-EU traffic.
   Each needs advice.
3. **Transfers by the business itself.** The policy states the providers'
   frameworks but claims none for Solid Code Solutions. Confirm whether EU
   and UK visitors writing directly to a U.S. business needs a stated
   mechanism.
4. **Clarity disclosure wording.** The policy adapts Microsoft's sample
   rather than copying it, because the site doesn't advertise, and includes
   the "Microsoft Advertising" disclosure that Terms §4.4(b) requires.
   Confirm this satisfies the terms.
5. **CalOPPA.** The policy now covers the required elements:
   - categories of information and of third parties;
   - review and change process;
   - change notices;
   - effective date;
   - Do Not Track response;
   - cross-site collection by others.

   Confirm.
6. **Florida Digital Bill of Rights.** It applies only to controllers with
   over $1 billion in revenue, so it doesn't appear to apply. No action unless
   the facts change.
7. **COPPA and Clarity's under-18 restriction.** The site isn't directed to
   children or minors; the policy says so and offers deletion. No age gate
   was added. Confirm that this statement, with no age verification, meets
   Clarity's "not on sites targeting users under 18" restriction. Since the
   site targets businesses, it likely does.
7a. **Transfers to Solid Code Solutions itself, and the Hostinger entity.**
   - Which Hostinger company holds the account (Hostinger UAB in Lithuania,
     or Hostinger International Ltd in Cyprus), and whether its SCCs cover
     the Web App and mailbox.
   - Whether a mechanism must be stated for EU and UK visitors writing
     directly to a U.S. business.
8. **Optional:** a fixed retention period for inquiries. This is a business
   decision; the policy uses criteria, not a period.

## Production deployment checks

What the Hostinger Web App must be, and how to tell it is:

| Setting | Value | Why it matters |
|---|---|---|
| App type / preset | Node.js app (Express.js or "Other"), **not** a static or "Vite" site | A static host would serve `dist/` with an SPA fallback. Unknown URLs would return 200 (soft 404s), there would be no 301s, and no runtime meta tags, so analytics IDs and the Turnstile key would come only from the build |
| Node.js | 22.x, 22.13 or newer (`engines`) | `node:sqlite`, `react-dom/static` |
| Install | default; `.npmrc` `include=dev` | the build needs Vite and the prerender's dependencies |
| Build command | `npm run build` | runs `vite build`, then `scripts/prerender.mjs` (the 14 pages, `404.html`, `sitemap.xml`), then `check-dist`. A failure in any step fails the deploy and keeps the previous release |
| Start command | `npm start` (`server/index.js`, no arguments, so it serves `dist/`) | the server reads `dist/<path>/index.html` for each page |
| Output directory | none (or `dist` if the form insists); the server serves it | |
| Environment | `.env.example`; `NODE_ENV=production`, `SITE_URL=https://solidcodesolutionsllc.com` | `SITE_URL` sets the canonical host for the www redirect |

The live site already runs the Node server behind Hostinger's CDN (`server:
hcdn`): `/nope` answers 404 with the server's `X-Frame-Options: DENY` and
`Permissions-Policy` headers. Check that again after the release (see the
checklist).

**Host header and canonical redirects:**

- `www.` + the `SITE_URL` host is redirected to `https://` + the `SITE_URL`
  host, path and query kept, in production only.
- The `Host` header is only **compared** with that one exact name. The
  redirect target is built from `SITE_URL`, never from the request, and
  `X-Forwarded-Host` is ignored. A forged `Host` therefore can't steer a
  redirect, and any other host is simply served.
- Paths are normalised so a redirect can't become `//other-host`
  (`server/app.test.js`).
- HTTPS is enforced by Hostinger in front of the app. The app never
  redirects to `http`.
- **If Hostinger's proxy doesn't pass the original hostname** (for example,
  it rewrites `Host` to an internal name), the www redirect silently does
  nothing and `www` keeps answering 200. Every page's canonical tag still
  points to the bare domain, so search engines consolidate on it. To fix it,
  add a www → bare-domain redirect in hPanel (Domains > the domain >
  Redirects), or point `www` at the bare domain in DNS. Don't add trust for
  `X-Forwarded-Host` without confirming Hostinger sets it and strips any
  client copy.
- 301s are sent with `Cache-Control: public, max-age=86400`, so the CDN may
  keep one for a day. HTML is `no-cache`, so a new release shows at once.

## Release checklist

Before merging to `main`:

- [ ] `npm run check` passes: lint, typecheck, unit tests, the production
  build with its prerender and dist checks, and e2e.
- [ ] `npm run lighthouse`: accessibility, best practices and SEO budgets met.
- [ ] Hostinger environment: everything in `.env.example`, with
  `VITE_ENABLE_ANALYTICS=false` and `VITE_ENABLE_CLARITY=false` for this
  release. The IDs can already be set.

After the deploy (no analytics yet):

- [ ] Build log: "Prerendered 14 pages…" and "Build check OK"; runtime log:
  "Contact form ready".
- [ ] `curl -I https://solidcodesolutionsllc.com/nope` gives 404.
  `curl -I https://solidcodesolutionsllc.com/work/` gives 301 to `/work`.
  `curl -I https://www.solidcodesolutionsllc.com/work/` gives 301 to
  `https://solidcodesolutionsllc.com/work`. If it gives 200, see "Production
  deployment checks".
- [ ] `view-source:https://solidcodesolutionsllc.com/work/meowmax` shows its
  own `<title>`, canonical, `og:image` and content.
  `/sitemap.xml` lists 14 URLs. `/robots.txt` allows all and names the
  sitemap.
- [ ] `BASE_URL=https://solidcodesolutionsllc.com npx playwright test -g
  "routing and SEO"` passes. It checks all 14 pages' tags, images and
  structured data.
- [ ] Send one real message through the form; it arrives.
- [ ] Search Console and Bing: submit the sitemap; inspect `/`, `/services`
  and one case study.

Before turning analytics on:

- [x] GA4 enhanced measurement: history-based page views, form interactions,
  outbound clicks and site search off (11 Dec 2026).
- [x] `generate_lead` created as a key event (11 Dec 2026).
- [ ] GA4: Google signals off (Admin > Data collection); data retention 14
  months with "Reset user data on new activity" off. Not yet reported as
  done.
- [x] Google tag and Google Ads: only the `G-82SWBNDSBB` destination visible
  in the Google tag (now a Tag Manager container); the
  `ads_conversion_Request_quote_1` event removed; the Google Ads link in GA4
  removed (11 Dec 2026).
- [x] `npm run build && npm run analytics:verify`: all 7 checks pass (11 Dec
  2026, after the dashboard fixes). Run it again after any later dashboard
  change, and just before turning analytics on.
- [ ] Clarity: masking **Strict**, cookie consent required, GA integration off.
- [ ] GA4: user-provided data collection off (Admin > Data collection).
- [ ] Hostinger: how long the Web App runtime and access logs are kept, and
  which region the app and mailbox run in (the policy defers to Hostinger).
- [ ] Privacy policy legal questions above reviewed; then set
  `PRIVACY_LAST_UPDATED` (`src/constants/legal.js`) to the publication date.
- [ ] Set `VITE_ENABLE_CLARITY=true` and/or `VITE_ENABLE_ANALYTICS=true` in
  Hostinger and restart (no rebuild needed). Then run the four manual checks
  in "Verifying consent with the real tags".
- [ ] After reviewing a few Clarity recordings, switch masking to Balanced
  (see "Microsoft Clarity").

## Monitoring

| When | Where | What to look at |
|---|---|---|
| Right after a release | the live site | `view-source:` of a case study shows its own title and content; `/sitemap.xml` loads; `https://www.solidcodesolutionsllc.com/work/` redirects in one hop to `https://solidcodesolutionsllc.com/work` |
| Weekly at first, then monthly | Search Console → Performance | queries, clicks, CTR by page; new queries mentioning South Florida, Fort Lauderdale, Miami |
| Monthly | Search Console → Pages, Sitemaps, Enhancements | indexed count close to the sitemap's 14 URLs; no soft 404s; breadcrumbs valid |
| Monthly | Search Console → Core Web Vitals | "Good" URLs on mobile and desktop once there is enough traffic |
| Monthly | Bing Webmaster → Search Performance, Site Explorer | indexed pages; crawl errors |
| Weekly at first | GA4 → Reports → Engagement → Events; Key events | `generate_lead` count against inquiries actually received (they should match); `contact_form_error` by `error_type`; `cta_click` by `cta_id` |
| Monthly | GA4 → Acquisition → Traffic acquisition; Pages and screens | where visitors come from (Organic Search, Bing, referrals, AI assistants such as chatgpt.com in referrals); which case studies are read |
| Monthly | Clarity → Dashboard, Heatmaps, Recordings (filter: `generate_lead`, rage clicks, dead clicks) | friction on `/contact` and the case studies; check that recordings show masked text only |
| Quarterly | GA4 → Admin → Data streams → Enhanced measurement | history-based page views and form interactions are still off (no doubled page views) |
| After any design change | `npm run lighthouse` | accessibility, best practices and SEO budgets; compare performance with the table above |
