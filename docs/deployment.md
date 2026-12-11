# Deployment

The site runs on **Hostinger Web App hosting** as one Node.js app, deployed by
Hostinger's native GitHub integration: **a push to `main` builds and deploys
production**. There is no GitHub Actions workflow and nothing is uploaded by
hand. Production releases need the owner's approval before they are pushed.

## What runs

`npm run build` makes the static site in `dist/` (Vite) and checks it
(`scripts/check-dist.mjs`). `npm start` then runs `server/index.js`, a plain
Node HTTP server that:

- serves `dist/` from memory, with long-lived caching for hashed assets,
  Brotli/gzip compression and security headers;
- answers every page in the built `sitemap.xml` with the app, and anything
  else with a real 404 (and the app's Not Found page);
- redirects old addresses (`/projects?case=…`, retired case studies) with 301s;
- handles `POST /api/contact` (Turnstile, spam scoring, rate limits, branded
  HTML email over Hostinger SMTP; design in `docs/contact-security.md`);
- puts the public Turnstile site key in the page from its environment.

It never serves dotfiles (except `.well-known/`), server code or
configuration, and reads no files at request time.

## Hostinger settings

hPanel → Websites → the Web App → Settings / Deployments:

| Setting | Value |
|---|---|
| Source | GitHub, repository `cocampo1005/scs-website`, branch `main`, automatic deployment on push |
| Framework preset | Express.js (or "Other" / custom Node.js app) |
| Node.js version | **22.x** (22.13 or newer; `package.json` `engines`) |
| Root directory | `/` (the repository root) |
| Package manager | npm |
| Install | Hostinger's default (`npm install` / `npm ci`). The committed `.npmrc` (`include=dev`) makes it install the build tools even though Hostinger installs with `NODE_ENV=production` |
| Build command | `npm run build` |
| Start command / entry file | `npm start` (entry file: `server/index.js`) |
| Output directory | not used (the server serves `dist/` itself); if the preset insists, `dist` |
| Port | set by Hostinger in `PORT`; the server listens on it |

### Environment variables

Set in the Web App's Environment Variables panel. `.env.example` is the
contract and documents each one; the server reads nothing else.

| Variable | Value | Secret |
|---|---|---|
| `NODE_ENV` | `production` | |
| `SITE_URL` | `https://solidcodesolutionsllc.com` | |
| `VITE_TURNSTILE_SITE_KEY` | Turnstile site key | public |
| `TURNSTILE_SECRET_KEY` | Turnstile secret key | yes |
| `SMTP_HOST` | `smtp.hostinger.com` | |
| `SMTP_PORT` | `465` | |
| `SMTP_SECURE` | `true` | |
| `SMTP_USER` | `christian@solidcodesolutionsllc.com` | |
| `SMTP_PASSWORD` | the mailbox's app password | yes |
| `CONTACT_TO_EMAIL` | `christian@solidcodesolutionsllc.com` | |
| `CONTACT_IP_SALT` | 64 random hex characters | yes |
| `VITE_GA4_MEASUREMENT_ID` | `G-82SWBNDSBB` | public |
| `VITE_ENABLE_ANALYTICS` | `true` to turn Google Analytics on (after visitor consent); anything else keeps it off. Turn on only after the remaining items under "Before turning analytics on" in `docs/seo-and-analytics.md` are done (the dashboard fixes were made and verified on 11 Dec 2026) and a fresh `npm run analytics:verify` passes | |
| `VITE_CLARITY_PROJECT_ID` | `zrara4mylv` | public |
| `VITE_ENABLE_CLARITY` | `true` to turn Microsoft Clarity on (after visitor consent) | |

Optional ones (sender name, extra origins, data folder, proxy header,
timezone…) have defaults; see `.env.example`.

The variables are needed at **runtime**. The build needs none of them: if
Hostinger also exposes them to the build, Vite compiles the site key in and
`check-dist` confirms no secret value reached `dist/`; if not, the server
supplies the site key at runtime. The same goes for the analytics IDs: the
server writes them into every page at startup, so turning a switch on or off
needs only a restart. Secrets never have a `VITE_` prefix (the
build fails if one does).

### Startup check

The server validates the configuration when it starts and logs one line:

- `Contact form ready (SMTP smtp.hostinger.com:465, origins …)`, or
- `Contact form configuration is incomplete or invalid: CONTACT_IP_SALT (at least 32 characters), …`
  naming the variables, never their values. The site is still served; the
  form answers "unavailable" until the variables are fixed and the app
  restarted.

Each request to the form logs one line (`contact sent`, `contact invalid`,
`contact rate_limited`, …) with a hashed client and a reason code; never names,
addresses, message text or credentials. These appear in the Web App's runtime
logs.

### Data

Rate-limit and duplicate records (keyed hashes only) live in a SQLite file in
`var/` (`DATA_DIR`), outside `dist/`. A redeploy may start it fresh; that only
resets the limits. If the folder isn't writable the form reports itself
unavailable and the log says why.

## Release checklist

1. On a branch: `npm ci`, then `npm run check` (lint, typecheck, unit tests,
   build with its public-build check, Playwright e2e). E2E builds its own copy
   with Cloudflare's test key (`.env.e2e`) and never contacts Cloudflare or
   sends mail.
2. Optional local smoke test: `npm run dev:api` and `npm run dev`; a message
   sent from `/contact` lands in `var/outbox/` (`.txt` and `.html`).
   `npm run email:preview` renders the email designs to
   `server/var/previews/index.html`.
3. Merge to `main` and push (with the owner's approval). Hostinger builds and
   restarts the app; watch the build log, then the runtime log for the
   startup line above.
4. Smoke test the live site: pages load, an unknown address returns 404,
   `/projects?case=meowmax` redirects, `https://www.solidcodesolutionsllc.com/work/`
   redirects in one hop to `https://solidcodesolutionsllc.com/work`,
   `view-source:` of a case study shows its own title and content, and
   `BASE_URL=https://solidcodesolutionsllc.com npx playwright test` passes
   (its contact tests are mocked, so nothing is sent). Then send one real
   message through the form and check it arrives.

Search Console, Bing, analytics and the other checks outside the repository
are in `docs/seo-and-analytics.md`, whose "Release checklist" is the full list
for this release, including what must be fixed in the GA4 and Google Ads
dashboards before `VITE_ENABLE_ANALYTICS` is turned on.

## Rollback

Redeploy the previous commit: in hPanel's deployment history, redeploy the last
good deployment, or `git revert` the bad commit on `main` and push. Nothing
outside the repository and the environment variables needs restoring.

## Cloudflare Turnstile

The widget's allowed hostnames must include `solidcodesolutionsllc.com` and
`www.solidcodesolutionsllc.com`. Tokens issued for any other hostname, or for
another action than `contact`, are rejected by the server.
