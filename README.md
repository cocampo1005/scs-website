<div align="center">

<img src="public/scs-logo-small.svg" alt="Solid Code Solutions logo" width="72" height="72" />

# Solid Code Solutions

**Custom software, built around your business.**

The website of [Solid Code Solutions LLC](https://solidcodesolutionsllc.com), a studio that designs and builds custom web applications for businesses, plus the professional websites that go with them.

[**Visit the live site →**](https://solidcodesolutionsllc.com) &nbsp;·&nbsp; [Case studies](https://solidcodesolutionsllc.com/work) &nbsp;·&nbsp; [Start a project](https://solidcodesolutionsllc.com/contact)

![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&labelColor=0b0a10)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white&labelColor=0b0a10)
![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white&labelColor=0b0a10)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?logo=tailwindcss&logoColor=white&labelColor=0b0a10)
![Three.js](https://img.shields.io/badge/React_Three_Fiber-3D-ffffff?logo=threedotjs&logoColor=white&labelColor=0b0a10)
![Playwright](https://img.shields.io/badge/Tested_with-Playwright-2EAD33?logo=playwright&logoColor=white&labelColor=0b0a10)

<img src="docs/readme/home-hero.jpg" alt="The homepage hero: the headline 'Custom Software. Built Around Your Business.' beside a glowing 3D logo cube on an engineering grid" width="100%" />

</div>

## About this project

This repository is the company's own website, and it doubles as a working sample of how we build software. It is held to the same standard we deliver to clients:

- **Fully typed and tested**, with unit, component, server and end-to-end tests.
- **Accessible**, with an automated accessibility audit on every page.
- **Fast**, with compressed 3D models and self-hosted fonts.
- **Privacy-respecting**: no advertising; Google Analytics and Microsoft Clarity run only after a visitor accepts them.

The site presents two services. Custom software development is the core of the business, and business websites are the secondary offering. Each case study walks through a real client project, from the problem to what was built and how it is used today.

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/readme/about-solid-puzzle.jpg" alt="The SOLID puzzle on the About page: block pieces fitting into a wall, with a panel describing the brand piece" />
      <p><strong>Interactive SOLID puzzle.</strong> On the About page, visitors drag seven 3D pieces into a wall to learn the SOLID design principles behind the studio's work. Each placed piece explains one principle. Finishing the wall plays a retro arcade victory.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/readme/case-study.jpg" alt="The MeowMax case study page: headline, client details and the start of the product walkthrough" />
      <p><strong>Case studies that tell the whole story.</strong> Each project goes from the problem to the approach and what was built. A screen-by-screen product walkthrough supports swipe, arrow keys and a full-screen view. "Start a similar project" pre-fills the contact form.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/readme/services.jpg" alt="The Services page, opening with 'Digital solutions designed around your business.'" />
      <p><strong>A clear, typed content model.</strong> Services, case studies, FAQs and screenshots live in typed data files. Content tests reject unsourced statistics and leftover drafting placeholders before they reach production.</p>
    </td>
    <td width="50%" valign="top" align="center">
      <img src="docs/readme/mobile-home.jpg" alt="The homepage on a phone after the puzzle is solved: the assembled cube and the line 'Your business is unique. Your software should be too.'" width="58%" />
      <p align="left"><strong>Designed for every screen.</strong> The layout adapts across phone, tablet and desktop. The hero puzzle works by touch. Anyone who prefers reduced motion gets a calm, static version.</p>
    </td>
  </tr>
</table>

### What's under the hood

- **A playable hero.** The homepage opens with a 3D cube puzzle built in React Three Fiber. When it's solved, a circuit animation runs across the grid, and a spotlight follows the pointer. The 3D canvas pauses off-screen, and the page falls back to a static image when WebGL isn't available.
- **Optimised 3D assets.** Models are compressed with meshopt through glTF Transform. A custom script keeps full-precision vertex positions so the geometry stays exact.
- **Accessibility built in.** The site has keyboard-operable puzzles, focus management in dialogs and a full reduced-motion mode. axe checks every page in the end-to-end suite. The last Lighthouse audit scored 100 for accessibility, best practices and SEO.
- **Privacy by default.** No advertising. Google Analytics and Microsoft Clarity stay off until a visitor accepts them in an accessible banner (Accept and Reject side by side, Privacy settings in the footer to change it later; a Global Privacy Control signal counts as a rejection). Fonts are self-hosted, and the only other third-party script is the Cloudflare security check, which only the contact page loads.
- **A secure contact form.** A small Node.js server serves the site and the contact endpoint, which sends mail over SMTP with Nodemailer. Every message must pass a Cloudflare Turnstile check that the server verifies, plus rate limiting, origin checks and server-side validation that mirrors the client. A deterministic, weighted scoring module (which also weighs honeypot and timing signals) labels unsolicited sales pitches without discarding anything, and inquiries arrive as a branded HTML email with a plain-text alternative. Credentials live only in the host's environment variables, are checked at startup, and never enter the repository or the public build.
- **SEO handled per page, in the first HTML.** Every page is prerendered at build time with its own title, description, canonical URL, Open Graph image and JSON-LD structured data, then hydrated in the browser. The build generates the sitemap and fails if a page's tags are missing or duplicated; the server gives each page one address (301s for www, trailing slashes and old links) and a real 404 for anything else. See `docs/seo-and-analytics.md`.

## Tech stack

| Area               | Tools                                                              |
| ------------------ | ------------------------------------------------------------------ |
| Front end          | React 19, TypeScript (strict), React Router 7, Vite 6              |
| Styling and motion | Tailwind CSS v4 design tokens, Framer Motion                       |
| 3D                 | three.js, React Three Fiber, drei, glTF Transform with meshopt     |
| Back end           | Node.js 22, Nodemailer over SMTP, `node:sqlite` rate limiting      |
| Testing            | Vitest, Testing Library, Playwright, axe-core, Lighthouse          |
| Quality            | ESLint with typescript-eslint, a public-build check on every build |
| Hosting            | Hostinger Web App hosting, deployed from GitHub on push to `main`  |

## Getting started

You need Node.js 22.13 or newer. Nothing else: local development needs no environment file.

```bash
npm install

npm run dev        # the site, with hot reload
npm run dev:api    # the contact endpoint on port 8787 (writes messages to var/outbox/; nothing is sent)
```

Open the address Vite prints, usually http://localhost:5173.

In production the same server runs with `npm run build && npm start` and reads its settings from environment variables. `.env.example` lists every one of them; never put real credentials in a local `.env` file.

### Deploying

Hostinger's GitHub integration builds and deploys the site on every push to `main`. There is no CI workflow and nothing is uploaded by hand. The settings, environment variables, release checklist and rollback are in [docs/deployment.md](docs/deployment.md).

### Useful scripts

| Command                              | What it does                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `npm run dev`                        | Starts the development server                                                             |
| `npm run dev:api`                    | Starts the contact endpoint locally; messages go to `var/outbox/`, nothing is sent        |
| `npm run build`                      | Builds the production site into `dist/` and checks it holds no server files or secrets    |
| `npm start`                          | Runs the production server: the built site and the contact endpoint                       |
| `npm run preview`                    | Serves the production build locally                                                       |
| `npm run lint` / `npm run typecheck` | Runs ESLint and the TypeScript compiler                                                   |
| `npm test`                           | Runs the unit, component and server tests                                                 |
| `npm run e2e`                        | Runs the Playwright suite against a production build, including the accessibility audit   |
| `npm run email:preview`              | Renders the notification emails from mock submissions for review; sends nothing           |
| `npm run check`                      | Runs lint, typecheck, tests, build and e2e in sequence                                    |
| `npm run lighthouse`                 | Audits the build on desktop and mobile against score budgets                              |
| `npm run models:optimize`            | Re-compresses the 3D models from their source files                                       |

## Project structure

```text
src/
  pages/            One component per route: Home, Services, Work, CaseStudy, About, Contact, legal pages
  components/
    ui/             Shared building blocks: buttons, sections, bento tiles, accordion
    layout/         Header, mobile menu, footer, page header
    hero/, hero3d/  The homepage hero and its 3D cube puzzle
    about/, about3d/  The About page hero and its 3D layered visual
    solid3d/        The 3D scene for the About page SOLID puzzle (its panels sit in components/)
    work/           Featured projects and the case-study product walkthrough
  content/          Typed site content: services, case studies, screenshots, contact details
  hooks/, utils/    Shared hooks, contact form validation and the API client
server/             The Node.js server: static site, redirects, and the contact endpoint (validation, Turnstile, spam scoring, email templates) with its tests
public/             Static files: 3D models, fonts, robots.txt, social preview images
e2e/                Playwright end-to-end and accessibility tests
scripts/            Local contact endpoint, public-build check, model optimisation, Lighthouse
docs/               Design decisions, deployment and privacy notes
```

## Documentation

- [Design review](docs/design-review.md) covers the visual direction and the decisions behind it.
- [Deployment](docs/deployment.md) covers the Hostinger setup, environment variables, the release checklist and rollback.
- [Contact form security](docs/contact-security.md) covers the endpoint's checks and response formats, Turnstile, solicitation scoring, the notification email and the settings they need.

## Work with us

Have a process that generic tools don't handle well? We'd like to hear about it.

**[solidcodesolutionsllc.com/contact](https://solidcodesolutionsllc.com/contact)**

---

© Solid Code Solutions LLC. All rights reserved.
