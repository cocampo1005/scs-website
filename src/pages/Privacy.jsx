import JsonLd from "../components/JsonLd";
import SEO from "../components/SEO";
import {
  CONTACT_EMAIL,
  PRIVACY_LAST_UPDATED,
  formatLegalDate,
} from "../constants/legal";

const H2 = "display text-xl sm:text-2xl mt-12 mb-3 text-ink";
const H3 = "display text-lg mt-8 mb-2 text-ink";
const LINK = "text-link underline underline-offset-2 hover:text-white";
const CODE = "font-mono text-[0.9em] text-ink-soft";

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
    </a>
  );
}

// What ends up in the browser. Keep in sync with src/hooks/useHomeHero.ts and
// the contact form's Turnstile widget; the privacy policy must describe what runs.
const STORAGE = [
  {
    name: "scs:hero-solved",
    kind: "Session storage",
    purpose: "Remembers that you completed the homepage puzzle, so it stays solved while you browse.",
    setBy: "This site",
    duration: "Until the tab is closed",
    category: "Strictly necessary",
  },
  {
    name: "Cloudflare Turnstile",
    kind: "Contact page only",
    purpose: "The security check on the contact form. Cloudflare may keep a small amount of data in your browser while it runs the check.",
    setBy: "Cloudflare, Inc.",
    duration: "Set by Cloudflare; for the check only",
    category: "Security (strictly necessary)",
  },
];

export default function Privacy() {
  return (
    <>
      <SEO
        title="Privacy Policy"
        description="What information the Solid Code Solutions website collects, how the contact form is protected and filtered, which services it relies on, and how to reach us about your information."
        path="/privacy"
      >
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Privacy Policy",
            url: "https://solidcodesolutionsllc.com/privacy",
            dateModified: PRIVACY_LAST_UPDATED,
          }}
        />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: "Home",
                item: "https://solidcodesolutionsllc.com/",
              },
              {
                "@type": "ListItem",
                position: 2,
                name: "Privacy",
                item: "https://solidcodesolutionsllc.com/privacy",
              },
            ],
          }}
        />
      </SEO>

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

          <p className="mt-6">
            This policy explains what information Solid Code Solutions LLC
            (“we”, “us”) collects through solidcodesolutionsllc.com, which
            services handle it, what the site stores in your browser, and the
            choices and rights you have. Questions can be sent to <Email />.
          </p>

          <h2 className={H2}>Information you send us</h2>
          <p>
            When you use the contact form, we collect what you enter: your
            name, your email address, the kind of help you are looking for and
            your description of the project, and, if you choose to give them,
            your company or organization and a phone number. The form also
            records that you confirmed your message is about our services
            rather than a sales offer. Please don’t include passwords, payment
            details or other sensitive personal information in the form.
          </p>
          <p className="mt-3">
            If you email or call us directly, we receive the details you
            include there.
          </p>

          <h2 className={H2}>How we use it</h2>
          <p>
            We use your information to respond to your inquiry and to follow up
            on it: for example, to ask questions about your project, arrange a
            call, or send a proposal. If you give a phone number, we may call
            you about your inquiry. We use your information only to respond to
            and follow up on your inquiry, including any work that results
            from it.
          </p>
          <p className="mt-3">
            Sending an inquiry does not sign you up for a newsletter or any
            marketing list. We do not sell your information or share it for
            others’ marketing.
          </p>

          <h2 className={H2}>How your message reaches us and where it is kept</h2>
          <p>
            The form is processed on our web server, which is hosted by
            Hostinger. The server sends your message to our business mailbox,
            also provided by Hostinger, over an encrypted, authenticated email
            connection (SMTP). The message is then kept as an email: in that
            mailbox, and in the Google (Gmail) account we use to read and answer
            our business email, so Google also stores it. Our web server does
            not keep a copy of your message once it has been delivered, apart
            from the fingerprints and limits described below, which don’t
            contain its text.
          </p>
          <p className="mt-3">
            We keep inquiries and the correspondence that follows for as long
            as we need them to respond to you, to deliver any work that
            results, and for our ordinary business and tax records. You can
            ask us to delete them at any time (see “Your rights” below).
          </p>

          <h2 className={H2}>How the contact form is protected from spam</h2>
          <h3 className={H3}>Security check (Cloudflare Turnstile)</h3>
          <p>
            The contact form uses{" "}
            <External href="https://www.cloudflare.com/application-services/products/turnstile/">
              Cloudflare Turnstile
            </External>{" "}
            to tell people from automated software. It is loaded only on the
            contact page. When that page opens, your browser connects to
            Cloudflare, which receives your IP address and technical
            information about your browser and device and uses them to decide
            whether the visit looks automated. When you send the form, our
            server sends Cloudflare the result of that check, together with
            your IP address, to confirm it is genuine. A message is not
            accepted without that confirmation. We do not send Cloudflare your
            name, email address or message.
          </p>
          <p className="mt-3">
            Cloudflare processes this information under its{" "}
            <External href="https://www.cloudflare.com/privacypolicy/">privacy policy</External>{" "}
            and the{" "}
            <External href="https://developers.cloudflare.com/turnstile/reference/turnstile-privacy-addendum/">
              Turnstile Privacy Addendum
            </External>
            . If you would rather not use it, you can email or call us instead.
          </p>
          <h3 className={H3}>Limits and duplicate messages</h3>
          <p>
            To prevent abuse, the server limits how many requests and messages
            can come from one connection and from one email address. For that
            it records the time of each request with a keyed hash of your IP
            address and, for messages that are sent, of your email address:
            fingerprints from which the address itself isn’t stored or shown.
            These records are needed for at most 24 hours and are deleted
            automatically once they are older than that, the next time the form
            is used.
          </p>
          <p className="mt-3">
            To avoid delivering the same message twice, and to notice one
            message arriving from many senders, the server also keeps
            fingerprints of the email address and of the wording of each
            delivered message. They are removed automatically once they are
            older than seven days, the next time the form is used.
          </p>
          <h3 className={H3}>Automatic filtering</h3>
          <p>
            Each message is checked on our own server against a fixed set of
            rules for unsolicited advertising (for example, offers of marketing
            services or software promotions). The check also considers how
            quickly the form was sent after the page opened, and whether a
            hidden field that people never see was filled in. No outside
            service and no artificial-intelligence tool is involved. A message
            that matches is still delivered to us, labelled as a possible
            solicitation, and a person reviews it. No message is discarded
            because of this check alone.
          </p>
          <p className="mt-3">
            The server also keeps a short technical log of form requests: the
            time, the outcome, the keyed hash of the connection, a reference
            number and the result of the filtering check. It never includes
            your name, email address, phone number or message, and older
            entries are overwritten as it grows.
          </p>

          <h2 className={H2}>Cookies and browser storage</h2>
          <p>
            The site sets no cookies of its own, and uses no analytics and no
            advertising or tracking technology, so there is nothing to accept
            or decline. This is what a visit can leave in your browser:
          </p>
          <div className="mt-4 overflow-x-auto" role="region" aria-label="Cookies and browser storage" tabIndex={0}>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className="label py-2 pr-4 font-medium text-ink-subtle">Name</th>
                  <th scope="col" className="label py-2 pr-4 font-medium text-ink-subtle">Purpose</th>
                  <th scope="col" className="label py-2 pr-4 font-medium text-ink-subtle">Set by</th>
                  <th scope="col" className="label py-2 pr-4 font-medium text-ink-subtle">Lasts</th>
                  <th scope="col" className="label py-2 font-medium text-ink-subtle">Category</th>
                </tr>
              </thead>
              <tbody>
                {STORAGE.map((row) => (
                  <tr key={row.name} className="border-b border-line align-top">
                    <td className="py-3 pr-4">
                      <span className={CODE}>{row.name}</span>
                      <span className="block text-[12px] text-ink-subtle">{row.kind}</span>
                    </td>
                    <td className="py-3 pr-4">{row.purpose}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">{row.setBy}</td>
                    <td className="py-3 pr-4">{row.duration}</td>
                    <td className="py-3">{row.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4">
            Session storage is not a cookie, but we list it here because it is
            information kept in your browser. It is not sent to anyone.
          </p>
          <p className="mt-3">
            <strong>Advertising.</strong> We no longer use Google Ads
            measurement, and the cookie notice that used to ask about it has
            been removed with it. The site loads nothing from Google.
          </p>
          <p className="mt-3">
            <strong>Global Privacy Control.</strong> We do not sell or share
            personal information and do not use it for targeted advertising, so
            a{" "}
            <External href="https://globalprivacycontrol.org/">Global Privacy Control</External>{" "}
            signal from your browser is already honored without any action on
            your part. We publish this commitment at{" "}
            <span className={CODE}>/.well-known/gpc.json</span>.
          </p>

          <h2 className={H2}>Service providers</h2>
          <p>
            These companies process information on our behalf to run the site
            and our email. Each handles it under its own privacy terms.
          </p>
          <ul className="mt-3 list-disc pl-6 space-y-2">
            <li>
              <strong>Hostinger</strong>: hosts the website, runs the server
              that processes the contact form, and provides our business
              mailbox. Its servers keep standard access logs (such as IP
              address, time and page requested) for security and operation.
            </li>
            <li>
              <strong>Google (Gmail)</strong>: the email account we use to read,
              answer and keep our business email, including contact-form
              inquiries.
            </li>
            <li>
              <strong>Cloudflare</strong>: provides the security check on the
              contact form, as described above.
            </li>
            <li>
              <strong>Fonts</strong>: the site’s typefaces are served from our
              own web server; no font provider receives your details.
            </li>
            <li>
              <strong>External links</strong>: links to LinkedIn, Instagram,
              Facebook, X and client websites take you to services with their
              own privacy policies.
            </li>
          </ul>

          <h2 className={H2}>Your rights</h2>
          <p>
            Depending on where you live, you may have the right to ask what
            personal information we hold about you, to have it corrected or
            deleted, to restrict or object to how we use it, and to receive a
            copy of it. We do not sell personal information, and we do not
            share it for cross-context behavioral advertising.
          </p>
          <h3 className={H3}>European Economic Area, United Kingdom and Switzerland</h3>
          <p>
            We process the information you send us because it is needed to
            respond to your inquiry and for our legitimate interest in running
            our business. The security check, the limits and the filtering
            described above rest on our legitimate interest in keeping the
            contact form usable and free of abuse. You can also lodge a
            complaint with your data protection authority.
          </p>
          <h3 className={H3}>California and other U.S. states</h3>
          <p>
            You may have the right to know what personal information we collect
            and how we use it, to delete or correct it, and to opt out of its
            sale, sharing or use for targeted advertising. We do none of those
            three things. We will not treat you differently for exercising
            these rights.
          </p>
          <p className="mt-3">
            To make a privacy request, for example to see, correct or delete an
            inquiry you sent us, email <Email />. We may ask for enough
            information to confirm that a request concerns your own
            information, and we will reply within the time the applicable law
            allows. Deleting an inquiry removes it from our mailbox and email
            account; the hashed records described above contain no message
            text and expire on their own.
          </p>

          <h2 className={H2}>Changes</h2>
          <p>
            If this policy changes, we will update this page and the date at
            the top.
          </p>
        </article>
      </div>
    </>
  );
}
