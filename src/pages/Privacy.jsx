import { PAGE_META } from "../seo/pages";
import SEO from "../components/SEO";
import { useConsent } from "../consent/useConsent";
import { CONSENT_KEY, CONSENT_MAX_AGE_DAYS } from "../consent/consent";
import {
  CONTACT_EMAIL,
  PRIVACY_LAST_UPDATED,
  formatLegalDate,
} from "../constants/legal";

const H2 = "display text-xl sm:text-2xl mt-12 mb-3 text-ink scroll-mt-28";
const H3 = "display text-lg mt-8 mb-2 text-ink";
const LINK = "text-link underline underline-offset-2 hover:text-white";
const CODE = "font-mono text-[0.9em] text-ink-soft";
const LIST = "mt-3 list-disc pl-6 space-y-2";

// Official pages of the providers named below (checked 11 Dec 2026)
const URLS = {
  hostinger: "https://www.hostinger.com/legal/privacy-policy",
  googlePrivacy: "https://policies.google.com/privacy",
  googlePartners: "https://policies.google.com/technologies/partner-sites",
  gaSafeguards: "https://support.google.com/analytics/answer/6004245",
  gaOptOut: "https://tools.google.com/dlpage/gaoptout",
  // The address the Clarity Terms of Use ask sites to link (redirects to microsoft.com)
  microsoftPrivacy: "https://privacy.microsoft.com/en-us/privacystatement",
  clarityTerms: "https://clarity.microsoft.com/terms",
  clarityRetention: "https://learn.microsoft.com/en-us/clarity/setup-and-installation/data-retention",
  clarityCookies: "https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-cookies",
  clarityFaq: "https://learn.microsoft.com/en-us/clarity/faq",
  cloudflarePrivacy: "https://www.cloudflare.com/privacypolicy/",
  turnstileAddendum: "https://www.cloudflare.com/turnstile-privacy-policy/",
  gpc: "https://globalprivacycontrol.org/",
};

function Email() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>
      {CONTACT_EMAIL}
    </a>
  );
}

function External({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

const SECTIONS = [
  ["scope", "Who we are and what this policy covers"],
  ["collect", "Information we collect"],
  ["use", "How we use information"],
  ["security-checks", "How the contact form is protected"],
  ["analytics", "Analytics and session recordings"],
  ["choices", "Cookies and your privacy choices"],
  ["providers", "Service providers and other disclosures"],
  ["retention", "How long we keep information"],
  ["transfers", "International data transfers"],
  ["security", "Data security"],
  ["rights", "Your privacy rights"],
  ["children", "Children’s privacy"],
  ["changes", "Changes to this policy"],
  ["contact", "Contact us"],
];

// What the site can leave in a browser. Keep in sync with src/consent,
// src/analytics, src/hooks/useHomeHero.ts and the Turnstile widget. Durations
// "observed" were measured in Chrome on 11 Dec 2026; providers can change them.
const STORAGE = [
  {
    name: CONSENT_KEY,
    type: "Local storage",
    provider: "Solid Code Solutions",
    purpose: "Remembers your privacy choice, when you made it and which version of this notice it answered.",
    duration: `${CONSENT_MAX_AGE_DAYS} days, then we ask again`,
    category: "Necessary",
    consent: "No",
  },
  {
    name: "scs:hero-solved",
    type: "Session storage",
    provider: "Solid Code Solutions",
    purpose: "Set only after you solve the homepage puzzle, so it stays solved while you browse in that tab. Never sent anywhere.",
    duration: "Until the tab is closed",
    category: "Functional (remembers your own action)",
    consent: "No",
  },
  {
    name: "Cloudflare Turnstile",
    type: "Contact page only",
    provider: "Cloudflare (third party)",
    purpose: "Runs the security check on the contact form, in a frame served by Cloudflare. Cloudflare does not document any cookies or storage for this kind of check.",
    duration: "Controlled by Cloudflare",
    category: "Security (necessary)",
    consent: "No",
  },
  {
    name: "_ga, _ga_<ID>",
    type: "Cookies on this site",
    provider: "Google",
    purpose: "Google Analytics: tells browsers and visits apart so pages and events can be counted.",
    duration: "Google sets 2 years; browsers may shorten it (Chrome caps cookies at 400 days). Deleted if you withdraw consent",
    category: "Analytics",
    consent: "Yes",
  },
  {
    name: "_clck, _clsk",
    type: "Cookies on this site",
    provider: "Microsoft",
    purpose: "Microsoft Clarity: _clck keeps a random visitor ID and Clarity’s settings; _clsk joins the pages of one visit into a single recording.",
    duration: "Not published by Microsoft; observed about 1 year (_clck) and 1 day (_clsk). Deleted if you withdraw consent",
    category: "Analytics",
    consent: "Yes",
  },
  {
    name: "_cltk",
    type: "Session storage",
    provider: "Microsoft",
    purpose: "Used by Microsoft Clarity during your visit (Microsoft does not document it).",
    duration: "Until the tab is closed. Removed if you withdraw consent",
    category: "Analytics",
    consent: "Yes",
  },
  {
    name: "CLID, ANONCHK, MR, MUID, SM",
    type: "Cookies on Microsoft’s domains",
    provider: "Microsoft (third party)",
    purpose:
      "Set by Microsoft when Clarity runs. Microsoft says CLID records the first time Clarity saw your browser on any site using Clarity, and MUID identifies browsers across Microsoft’s sites for purposes including advertising and analytics; the others support MUID.",
    duration: "Controlled by Microsoft; your browser may block them. We cannot remove them; you can in your browser’s settings",
    category: "Analytics; also used by Microsoft for its own purposes, including advertising",
    consent: "Yes",
  },
];

const FIELDS = [
  ["name", "Name"],
  ["provider", "Provider"],
  ["purpose", "Purpose"],
  ["duration", "How long"],
  ["category", "Category"],
  ["consent", "Needs consent"],
];

function StorageInventory() {
  return (
    <>
      {/* Phones: one card per entry */}
      <ul className="mt-4 flex list-none flex-col gap-3 p-0 md:hidden" aria-label="Cookies and browser storage">
        {STORAGE.map((row) => (
          <li key={row.name} className="tile p-4">
            <p className="m-0">
              <span className={CODE}>{row.name}</span>
              <span className="block text-[12px] text-ink-subtle">{row.type}</span>
            </p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              {FIELDS.slice(1).map(([key, label]) => (
                <div key={key} className="contents">
                  <dt className="label text-ink-subtle">{label}</dt>
                  <dd className="m-0">{row[key]}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      {/* Wider screens: a table */}
      <div className="mt-4 hidden overflow-x-auto md:block" role="region" aria-label="Cookies and browser storage" tabIndex={0}>
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Cookies and browser storage used by this website</caption>
          <thead>
            <tr className="border-b border-line text-left">
              {FIELDS.map(([key, label]) => (
                <th key={key} scope="col" className="label py-2 pr-4 font-medium text-ink-subtle">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {STORAGE.map((row) => (
              <tr key={row.name} className="border-b border-line align-top">
                <th scope="row" className="py-3 pr-4 text-left font-normal">
                  <span className={CODE}>{row.name}</span>
                  <span className="block text-[12px] text-ink-subtle">{row.type}</span>
                </th>
                <td className="py-3 pr-4">{row.provider}</td>
                <td className="py-3 pr-4">{row.purpose}</td>
                <td className="py-3 pr-4">{row.duration}</td>
                <td className="py-3 pr-4">{row.category}</td>
                <td className="py-3">{row.consent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function Privacy() {
  const { openSettings } = useConsent();
  const settingsButton = (
    <button type="button" onClick={openSettings} className={`${LINK} cursor-pointer bg-transparent p-0`}>
      Privacy settings
    </button>
  );

  return (
    <>
      <SEO meta={PAGE_META["/privacy"]} />

      <div className="min-h-screen">
        <article className="max-w-3xl mx-auto px-4 sm:px-6 pb-20 pt-28 lg:pt-40 text-ink-muted leading-relaxed">
          <h1 className="display text-[34px] sm:text-5xl leading-tight mb-3 text-ink">
            Privacy Policy
          </h1>
          <p className="label text-ink-subtle">
            Last updated:{" "}
            <time dateTime={PRIVACY_LAST_UPDATED}>
              {formatLegalDate(PRIVACY_LAST_UPDATED)}
            </time>
          </p>

          <section aria-labelledby="summary" className="tile mt-8 p-5 sm:p-6">
            <h2 id="summary" className="display m-0 text-lg text-ink">
              At a glance
            </h2>
            <ul className={LIST}>
              <li>We collect the information you choose to send us when you ask about our services.</li>
              <li>Google Analytics and Microsoft Clarity run only if you allow them.</li>
              <li>You can change that choice at any time in {settingsButton}.</li>
              <li>We use security tools to protect the contact form from spam and abuse.</li>
              <li>
                You can contact us at <Email /> about your personal information.
              </li>
            </ul>
          </section>

          <nav aria-label="On this page" className="mt-8">
            <p className="label m-0 text-ink-subtle">On this page</p>
            <ol className="mt-2 list-decimal pl-6 space-y-1 text-[15px]">
              {SECTIONS.map(([id, title]) => (
                <li key={id}>
                  <a href={`#${id}`} className={LINK}>
                    {title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <h2 id="scope" className={H2}>1. Who we are and what this policy covers</h2>
          <p>
            Solid Code Solutions LLC (“we”, “us”) is a software development
            business based in Florida, United States. We are responsible for
            the personal information collected through our website,{" "}
            <a href="https://solidcodesolutionsllc.com" className={LINK}>solidcodesolutionsllc.com</a>,
            and through the business inquiries it leads to; where data
            protection law uses the term, we are the “controller” of that
            information. Questions about this policy can be sent to <Email />.
          </p>
          <p className="mt-3">
            This policy covers our own website and inquiries only. It does not
            cover the software, websites or apps we build for our clients;
            those have their own privacy policies and data arrangements, set
            by each client.
          </p>

          <h2 id="collect" className={H2}>2. Information we collect</h2>
          <h3 className={H3}>Information you send through the contact form</h3>
          <p>
            To send an inquiry, you need to give your name, your email address,
            the kind of help you are looking for and a description of your
            project, and confirm that your message is about our services rather
            than a sales offer. Your company or organization and a phone number
            are optional. Please don’t include passwords, payment or financial
            details, login credentials or other sensitive personal information
            in the form.
          </p>
          <h3 className={H3}>Information you give us directly</h3>
          <p>
            If you email or call us, or become a client, we receive the details
            you choose to share in that correspondence.
          </p>
          <h3 className={H3}>Technical information</h3>
          <p>
            Like any website, ours receives your IP address and basic
            information about your browser and device when you visit. Our host
            uses it to deliver pages and keep its servers secure, and the
            contact form’s security check uses it as described in section 4.
          </p>
          <h3 className={H3}>Optional analytics</h3>
          <p>
            Only if you allow it, Google Analytics and Microsoft Clarity
            collect information about how you use the site, as described in
            section 5.
          </p>

          <h2 id="use" className={H2}>3. How we use information</h2>
          <p>We use the information described above to:</p>
          <ul className={LIST}>
            <li>
              respond to your inquiry and follow up on it, for example to ask
              about your project, arrange a call (if you gave a phone number,
              we may call you about it) or send a proposal;
            </li>
            <li>provide our services, if you become a client;</li>
            <li>keep ordinary business, accounting and tax records;</li>
            <li>protect the website and the contact form from spam and abuse;</li>
            <li>comply with legal obligations, and establish or defend legal claims;</li>
            <li>with your permission, understand how the site is used so we can improve it.</li>
          </ul>
          <p className="mt-3">
            Sending an inquiry does not sign you up for a newsletter or any
            marketing list, and we don’t give your inquiry to anyone for their
            own marketing.
          </p>

          <h2 id="security-checks" className={H2}>4. How the contact form is protected</h2>
          <p>
            Contact forms attract automated spam, so ours uses the following
            protections. If you would rather not use the form, you can email or
            call us instead.
          </p>
          <h3 className={H3}>Security check (Cloudflare Turnstile)</h3>
          <p>
            The contact page loads Cloudflare Turnstile, which tells people
            from automated software. Cloudflare receives your IP address and
            technical information about your browser and device to make that
            decision. When you send the form, our server asks Cloudflare to
            confirm the result, again sharing your IP address. We do not send
            Cloudflare your name, email address or message. Cloudflare
            processes this information on our behalf to run the check, and
            also, as an independent controller, to improve its bot detection.
            It does so under its{" "}
            <External href={URLS.cloudflarePrivacy}>Privacy Policy</External> and
            the <External href={URLS.turnstileAddendum}>Turnstile Privacy Addendum</External>.
          </p>
          <h3 className={H3}>Limits and duplicate detection</h3>
          <p>
            To limit repeated or automated sending, and to avoid delivering the
            same message twice, our server keeps short-lived security records.
            They contain keyed hashes (scrambled codes) derived from your IP
            address, your email address and the wording of your message, plus
            the time, but not the address, IP address or message itself. These
            codes are still pseudonymous identifiers rather than anonymous
            information. Records about requests are used for 24 hours and
            records about delivered messages for seven days. Expired records
            are deleted the next time the form is used, so they can stay stored
            for longer than that if the form isn’t used for a while.
          </p>
          <h3 className={H3}>Automated screening</h3>
          <p>
            Our own server checks each message against a predefined set of
            rules for unsolicited sales offers and signs of automated sending.
            No outside service or artificial-intelligence tool is involved. A
            message that looks like a solicitation is still delivered to us,
            marked for a person to review; it isn’t rejected because of that
            label alone. A message can still be refused if the security check
            fails, required information is missing, it is a duplicate, or too
            many messages are sent in a short time; the form tells you when
            that happens.
          </p>
          <h3 className={H3}>Technical log</h3>
          <p>
            For each form request, our server writes one line to a technical
            log: the time, the outcome, part of the scrambled connection code
            and a short reason. It never contains your name, email address,
            phone number or message. The log is kept by our hosting provider as
            part of the website’s application logs, for as long as that
            provider retains them.
          </p>

          <h2 id="analytics" className={H2}>5. Analytics and session recordings</h2>
          <p>
            With your permission, we use two analytics tools to understand how
            visitors use the site and where it could work better. Neither is
            loaded until you choose “Accept” in the privacy banner or turn
            analytics on in {settingsButton}. If you don’t, the site works
            exactly the same. Analytics information is pseudonymous: it uses
            random identifiers rather than your name, but it is not anonymous.
            We don’t run advertising campaigns, and we don’t use either tool to
            advertise to you.
          </p>
          <h3 className={H3}>Google Analytics</h3>
          <p>
            Google Analytics 4, provided by Google, records the pages you view
            (their title and address, keeping campaign labels such as{" "}
            <span className={CODE}>utm_source</span> and removing other address
            details), the site you came from (without its query string), and
            interactions such as starting the contact form, clicking our email
            address or phone number, opening a project walkthrough or
            completing one of the site’s puzzles. When a message is sent
            successfully, Google receives an event saying so, never what you
            wrote or your contact details. As with any website request, the
            Google Analytics code also sends standard technical information,
            such as your browser and device type, screen size and language, and
            a random identifier stored in a cookie.
          </p>
          <p className="mt-3">
            Your browser’s connection gives Google your IP address, which
            Google uses to estimate your approximate location (such as country
            or city); Google{" "}
            <External href={URLS.gaSafeguards}>
              states that Google Analytics does not log or store IP addresses
            </External>
            . Google processes Google Analytics data on our behalf. We have
            set up Google Analytics with Google signals and ad
            personalization turned off and the advertising consent settings
            denied. Google keeps event-level data in our account for 14 months;
            reports made from aggregated data are not limited by that setting.
            Learn more in{" "}
            <External href={URLS.googlePartners}>
              How Google uses information from sites or apps that use its
              services
            </External>{" "}
            and the <External href={URLS.googlePrivacy}>Google Privacy Policy</External>.
          </p>
          <h3 className={H3}>Microsoft Clarity</h3>
          <p>
            Microsoft Clarity, provided by Microsoft, is a behavioral analytics
            tool: it captures how pages are used, including clicks, taps,
            scrolling, mouse movement, the pages you view and how long you stay,
            along with your browser and device type and your approximate
            location, which Microsoft works out from your IP address. Clarity
            gives each browser a random ID. We use it in two ways. Heatmaps show, across many visits,
            where people click and how far they scroll. Session recordings
            replay an individual visit so we can see where the site is
            confusing or broken.
          </p>
          <p className="mt-3">
            Clarity masks what you type into form fields. On our site the
            whole contact form, including its messages, and our contact details
            are also marked for masking, which according to Microsoft keeps
            that content from being uploaded to Clarity. Masking applies to
            text, not to what appears inside images or to web addresses. While
            Clarity runs, we remove from the page address anything the site
            does not recognize, such as information another website added to a
            link. Clarity can still see the address of the site you came from.
            Although we use masking and other privacy safeguards, no technical
            protection is infallible. Please do not submit passwords, payment
            information, confidential credentials, or other sensitive personal
            information through this website.
          </p>
          <p className="mt-3">
            Microsoft sets how long Clarity data is kept. According to
            Microsoft’s{" "}
            <External href={URLS.clarityRetention}>data retention documentation</External>{" "}
            and <External href={URLS.clarityFaq}>Clarity FAQ</External>, standard
            session recordings are kept for 30 days; recordings that are
            labeled or marked as favorites, a randomly selected sample of
            recordings, and heatmap and click data are kept for up to 9 months.
            Microsoft says data, including backups, is deleted after its
            retention period. Microsoft may change these periods.
          </p>
          <p className="mt-3">
            <strong>Microsoft’s own use.</strong> Through Clarity, Microsoft
            collects personal data from visitors to our site, and Microsoft and
            we each decide independently how we use it. Under the{" "}
            <External href={URLS.clarityTerms}>Microsoft Clarity Terms of Use</External>,
            Microsoft collects or receives this data in part to provide
            Microsoft Advertising, and may use it for its own purposes,
            including improving its products and creating user profiles for
            purposes that include advertising, as described in the{" "}
            <External href={URLS.microsoftPrivacy}>Microsoft Privacy Statement</External>.
            Some cookies Clarity sets on Microsoft’s own domains recognize your
            browser across websites and, according to Microsoft, serve purposes
            that include advertising (
            <External href={URLS.clarityCookies}>Clarity cookies</External>).
            We don’t use Microsoft Advertising. When you allow analytics, our
            site tells Clarity that advertising storage is denied, which
            according to Microsoft means Clarity does not share data with
            Microsoft Ads; that setting does not necessarily limit the other
            uses Microsoft’s terms allow. If you don’t allow analytics, Clarity
            is not loaded at all.
          </p>

          <h2 id="choices" className={H2}>6. Cookies and your privacy choices</h2>
          <h3 className={H3}>Your analytics choice</h3>
          <p>
            The first time you visit, a banner lets you accept or reject
            analytics; both options are equally easy, and rejecting changes
            nothing about how the site works. You can change your mind at any
            time in {settingsButton}, which is also linked from the footer of
            every page. We remember your choice in your browser for{" "}
            {CONSENT_MAX_AGE_DAYS} days, then ask again.
          </p>
          <p className="mt-3">
            If you withdraw your permission, Google Analytics and Microsoft
            Clarity stop collecting information from that point: the page
            reloads without them, and their cookies and stored data on our
            site are removed from your browser. Cookies Clarity set on
            Microsoft’s own domains can’t be removed by our site; you can clear
            them in your browser’s settings. Withdrawing doesn’t delete
            information already collected; to ask about that, see section 11.
            Google also offers a{" "}
            <External href={URLS.gaOptOut}>browser add-on to opt out of Google Analytics</External>{" "}
            on all websites.
          </p>
          <h3 className={H3}>Global Privacy Control and Do Not Track</h3>
          <p>
            If your browser sends a{" "}
            <External href={URLS.gpc}>Global Privacy Control</External> (GPC)
            signal, we treat it as a refusal of optional analytics: the banner
            is not shown, Google Analytics and Microsoft Clarity do not run, and
            they can’t be turned on while the signal is on, even if you
            accepted them before. We state that we honor GPC at{" "}
            <span className={CODE}>/.well-known/gpc.json</span>. Our site does
            not respond to the older “Do Not Track” browser setting, which has
            no agreed standard; GPC and Privacy settings are the ways to opt
            out here. If you allow analytics, other parties, namely Google and
            Microsoft, may collect information about your online activities
            over time and across different websites through their tools and
            cookies; if you don’t, they don’t collect it through our site.
          </p>
          <h3 className={H3}>What the site stores in your browser</h3>
          <p>
            The analytics entries below appear only if you accept analytics.
            Durations are set by each provider and can be shortened by your
            browser.
          </p>
          <StorageInventory />

          <h2 id="providers" className={H2}>7. Service providers and other disclosures</h2>
          <p>
            We use these providers to run the website, its analytics and our
            email. Each processes information under its own terms and privacy
            policy, and may keep its own logs and backups.
          </p>
          <ul className={LIST}>
            <li>
              <strong>Hostinger</strong> hosts the website, runs the server that
              processes the contact form, and provides our business mailbox.
              Its servers keep access logs (such as IP address, time and page
              requested) for security and operation. (
              <External href={URLS.hostinger}>Hostinger Privacy Policy</External>)
            </li>
            <li>
              <strong>Google</strong> provides the Gmail account we use to read,
              answer and keep our business email, and, with your permission,
              Google Analytics. (
              <External href={URLS.googlePrivacy}>Google Privacy Policy</External>)
            </li>
            <li>
              <strong>Cloudflare</strong> provides the contact form’s security
              check. (
              <External href={URLS.turnstileAddendum}>Turnstile Privacy Addendum</External>)
            </li>
            <li>
              <strong>Microsoft</strong> provides, with your permission,
              Microsoft Clarity. Microsoft acts as an independent controller of
              Clarity data and may use it for its own purposes as well, as
              described in section 5. (
              <External href={URLS.microsoftPrivacy}>Microsoft Privacy Statement</External>)
            </li>
          </ul>
          <p className="mt-3">
            When you send the contact form, our server delivers your message
            over an encrypted, authenticated email connection to our Hostinger
            mailbox, and we read and answer it through our Gmail account, so
            both Hostinger and Google store it. Our web server keeps no copy of
            the message after delivery, apart from the security records in
            section 4. The site’s fonts are served from our own server, so no
            font service receives your details. Links to LinkedIn, Instagram,
            Facebook, X and client websites take you to services with their
            own privacy policies.
          </p>
          <p className="mt-3">
            We may also disclose information if the law requires it, or if it
            is needed to protect our rights, our clients or others, for
            example in response to fraud or a legal claim.
          </p>
          <h3 className={H3}>Selling and sharing personal information</h3>
          <p>
            We don’t sell the information you send us, and we don’t use
            personal information to target advertising. Some U.S. state laws
            define “selling” and “sharing” broadly, to include allowing third
            parties to collect information through a website for their own
            purposes. If you allow analytics, Microsoft may use information
            collected through Clarity for its own purposes, including some
            advertising-related purposes. Analytics run only with your
            permission, and you can refuse or withdraw it at any time or use
            GPC, as described in section 6.
          </p>

          <h2 id="retention" className={H2}>8. How long we keep information</h2>
          <ul className={LIST}>
            <li>
              <strong>Inquiries and correspondence:</strong> for as long as we
              need them to respond to you and follow up, to deliver any work
              that results, and for our business, accounting and tax records,
              contractual obligations, legal requirements, security needs and
              the resolution of disputes.
            </li>
            <li>
              <strong>Security records:</strong> used for 24 hours or seven days
              and deleted the next time the form is used after that (section
              4).
            </li>
            <li>
              <strong>Technical and access logs:</strong> kept by our hosting
              provider according to its own retention practices.
            </li>
            <li>
              <strong>Google Analytics:</strong> event-level data for 14 months;
              aggregated reports may be kept longer.
            </li>
            <li>
              <strong>Microsoft Clarity</strong> (set by Microsoft): standard
              recordings for 30 days; labeled or favorite recordings, a random
              sample of recordings, and heatmap and click data for up to 9
              months.
            </li>
            <li>
              <strong>Browser storage:</strong> as listed in the table in section
              6, unless you clear it sooner.
            </li>
          </ul>

          <h2 id="transfers" className={H2}>9. International data transfers</h2>
          <p>
            We are based in the United States, and our providers operate data
            centers in many countries. If you contact us or visit from outside
            the United States, your information will be processed in the United
            States and may be processed in other countries whose data
            protection laws differ from those where you live. According to
            their own public disclosures, Google LLC, Microsoft Corporation and
            Cloudflare, Inc. participate in the EU-U.S. Data Privacy Framework
            and its UK and Swiss extensions, and Hostinger, which is based in
            the European Union, uses the European Commission’s standard
            contractual clauses for transfers outside the European Economic
            Area. We have not independently confirmed how these arrangements
            apply to each service we use, and a provider’s arrangements do not
            by themselves cover transfers we make ourselves. Solid Code
            Solutions LLC is not certified under any data transfer framework.
            You can ask us for more information about transfers using the
            contact details below.
          </p>

          <h2 id="security" className={H2}>10. Data security</h2>
          <p>
            We use reasonable technical and organizational measures to protect
            information, including encrypted connections to the website,
            encrypted and authenticated delivery of contact form messages,
            validation and abuse protection on the contact form, and access to
            our business email limited to the people who handle it. No website,
            transmission or storage system is completely secure, so we can’t
            guarantee absolute security.
          </p>

          <h2 id="rights" className={H2}>11. Your privacy rights</h2>
          <p>
            Depending on where you live, you may have the right to ask what
            personal information we hold about you and to get a copy of it, to
            have it corrected or deleted, to restrict or object to how we use
            it, to withdraw consent, and to opt out of the sale or sharing of
            personal information or its use for targeted advertising. We are
            happy to answer any of these requests from anyone, whether or not a
            particular law requires it, and we won’t treat you differently for
            making one.
          </p>
          <p className="mt-3">
            To make a request, email <Email />. We may ask for enough
            information to confirm that a request is about your own
            information, but no more than we need. We reply within the time
            the law that applies to you allows. Some information may have to
            be kept, for example for legal, tax or security reasons, and
            deleting an inquiry from our mailbox and email account may not
            immediately remove copies held in our providers’ backups or
            recovery systems. Analytics information is linked to random
            identifiers, not to your name, so we usually can’t find it from a
            request; withdrawing consent stops further collection. If we
            decline a request and the law where you live gives you a right to
            appeal, reply to our decision to ask us to reconsider it.
          </p>
          <h3 className={H3}>Visitors in the European Economic Area, United Kingdom and Switzerland</h3>
          <p>
            Where the GDPR, UK GDPR or Swiss data protection law applies, we
            rely on these legal bases:
          </p>
          <ul className={LIST}>
            <li>
              <strong>Inquiries and client work:</strong> if you contact us for
              yourself, processing necessary to take the steps you ask for
              before a contract, or to perform a contract with you. If you
              contact us for an organization, as an employee or representative,
              our legitimate interest in answering and managing business
              communications with that organization.
            </li>
            <li>
              <strong>Business records, protecting the contact form and
              handling legal claims:</strong> our legitimate interests in
              running our business securely; legal obligations where records
              must be kept.
            </li>
            <li>
              <strong>Google Analytics and Microsoft Clarity:</strong> your
              consent, which you can withdraw at any time without affecting
              processing that happened before.
            </li>
          </ul>
          <p className="mt-3">
            You may object to processing based on legitimate interests, ask
            for your information in a portable format where that right
            applies, and complain to your data protection authority. We don’t
            make decisions about you based solely on automated processing that
            have legal or similarly significant effects; the automated
            screening in section 4 only labels messages for a person to review.
          </p>

          <h2 id="children" className={H2}>12. Children’s privacy</h2>
          <p>
            Our website and services are intended for adult business and
            professional audiences, and the website is not directed to minors.
            In particular, it is not directed to children under 13,
            and we do not knowingly collect personal information from them. If
            you believe a child has given us personal information, please
            contact us at <Email /> and we will delete it.
          </p>

          <h2 id="changes" className={H2}>13. Changes to this policy</h2>
          <p>
            This policy is effective from the “Last updated” date at the top.
            If we change it, we will publish the new version on this page with
            a new date. If a change materially affects how analytics work, we
            will ask for your choice again.
          </p>

          <h2 id="contact" className={H2}>14. Contact us</h2>
          <p>
            Solid Code Solutions LLC, Florida, United States. For questions
            about this policy, privacy requests or concerns about how we handle
            information, email <Email />.
          </p>
        </article>
      </div>
    </>
  );
}
