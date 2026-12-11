// Website case studies: custom-coded sites with real functionality built in.
// The secondary service, so these follow the software studies in work.ts.
//
// All four sites are live. Two have a planned next phase: anything not built
// yet lives in `status.planned` and is labelled as planned wherever else it is
// mentioned; it is never described as finished. Screens with listings,
// subscribers or form answers were captured from local copies with fictional data.
import type { CaseStudy, Device, Screenshot } from "./types";

import westonHome from "../assets/projects/weston/weston-home.webp";
import westonCommercial from "../assets/projects/weston/weston-commercial.webp";
import westonAreas from "../assets/projects/weston/weston-areas.webp";
import westonSearch from "../assets/projects/weston/weston-search.webp";
import westonMap from "../assets/projects/weston/weston-map.webp";
import westonSaved from "../assets/projects/weston/weston-saved.webp";
import westonListing from "../assets/projects/weston/weston-listing.webp";
import westonListingInquiry from "../assets/projects/weston/weston-listing-inquiry.webp";
import westonMobileSearch from "../assets/projects/weston/weston-mobile-search.webp";
import westonMobileListing from "../assets/projects/weston/weston-mobile-listing.webp";

import mapHome from "../assets/projects/mercury-arts-press/mercury-arts-press-home.webp";
import mapBook from "../assets/projects/mercury-arts-press/mercury-arts-press-book.webp";
import mapIllustrations from "../assets/projects/mercury-arts-press/mercury-arts-press-illustrations.webp";
import mapAbout from "../assets/projects/mercury-arts-press/mercury-arts-press-about.webp";
import mapSignup from "../assets/projects/mercury-arts-press/mercury-arts-press-signup.webp";
import mapContact from "../assets/projects/mercury-arts-press/mercury-arts-press-contact.webp";
import mapOverview from "../assets/projects/mercury-arts-press/mercury-arts-press-portal-overview.webp";
import mapSubscribers from "../assets/projects/mercury-arts-press/mercury-arts-press-portal-subscribers.webp";
import mapSubscribersConfirmed from "../assets/projects/mercury-arts-press/mercury-arts-press-portal-subscribers-confirmed.webp";
import mapSubscriber from "../assets/projects/mercury-arts-press/mercury-arts-press-portal-subscriber.webp";
import mapInquiries from "../assets/projects/mercury-arts-press/mercury-arts-press-portal-inquiries.webp";
import mapAnnouncement from "../assets/projects/mercury-arts-press/mercury-arts-press-portal-announcement.webp";
import mapPreview from "../assets/projects/mercury-arts-press/mercury-arts-press-portal-preview.webp";
import mapMobileBook from "../assets/projects/mercury-arts-press/mercury-arts-press-mobile-book.webp";

import aronsonHome from "../assets/projects/aronson/aronson-home.webp";
import aronsonServices from "../assets/projects/aronson/aronson-services.webp";
import aronsonAudiences from "../assets/projects/aronson/aronson-audiences.webp";
import aronsonService from "../assets/projects/aronson/aronson-service.webp";
import aronsonProjects from "../assets/projects/aronson/aronson-projects.webp";
import aronsonGallery from "../assets/projects/aronson/aronson-gallery.webp";
import aronsonLightbox from "../assets/projects/aronson/aronson-lightbox.webp";
import aronsonFaq from "../assets/projects/aronson/aronson-faq.webp";
import aronsonContact from "../assets/projects/aronson/aronson-contact.webp";
import aronsonMobileHome from "../assets/projects/aronson/aronson-mobile-home.webp";
import aronsonMobileGallery from "../assets/projects/aronson/aronson-mobile-gallery.webp";

import bciHome from "../assets/projects/bci/bci-home.webp";
import bciPracticeAreas from "../assets/projects/bci/bci-practice-areas.webp";
import bciHabitational from "../assets/projects/bci/bci-habitational.webp";
import bciForms from "../assets/projects/bci/bci-forms.webp";
import bciIntakeCards from "../assets/projects/bci/bci-intake-cards.webp";
import bciServiceRequests from "../assets/projects/bci/bci-service-requests.webp";
import bciDirectory from "../assets/projects/bci/bci-directory.webp";
import bciIntake from "../assets/projects/bci/bci-intake.webp";
import bciIntakeHelp from "../assets/projects/bci/bci-intake-help.webp";
import bciIntakeValidation from "../assets/projects/bci/bci-intake-validation.webp";
import bciMobileHome from "../assets/projects/bci/bci-mobile-home.webp";
import bciMobileIntake from "../assets/projects/bci/bci-mobile-intake.webp";

const screen = (src: string, title: string, alt: string, caption: string): Screenshot => ({ src, title, alt, caption });
const key = (label: string, image: Screenshot, device: Device = "desktop") => ({ label, title: image.title ?? image.alt, image, device });

/* -------------------------------------------------------------------------- */
/* Weston International Realty                                                */
/* -------------------------------------------------------------------------- */

const weston = {
  home: screen(
    westonHome,
    "Home page",
    "Weston International Realty home page with the headline “Real Estate Insight. Investment Confidence.” and tabs for investment properties, residential and property management.",
    "A commercial-led home page that sends each kind of visitor to the right search.",
  ),
  commercial: screen(
    westonCommercial,
    "Commercial services",
    "Weston International Realty commercial real estate services page with buttons to discuss a property and view commercial listings.",
    "The commercial practice, with a direct route into commercial listings.",
  ),
  areas: screen(
    westonAreas,
    "Regional explorer",
    "A map of Palm Beach, Broward and Miami-Dade counties with Broward highlighted and Fort Lauderdale selected, beside an aerial photo of the city, a short description, links to explore the city and view its listings, and buttons for the other Broward cities.",
    "Selecting a county or city on the map updates the guide beside it and links to the listings there.",
  ),
  search: screen(
    westonSearch,
    "Property search",
    "Property search filtered to commercial listings, with filters for offer type, location, property type, price, building size and units above a grid of sample listings.",
    "Filters change with the category: units and building size for commercial, bedrooms and bathrooms for residential.",
  ),
  map: screen(
    westonMap,
    "Map view",
    "Search results as a numbered list beside a map of South Florida with matching numbered pins.",
    "Each result has a numbered pin on a custom-drawn map of the three counties; the list is the keyboard-accessible equivalent.",
  ),
  saved: screen(
    westonSaved,
    "Saved properties and searches",
    "Saved properties page showing three saved sample listings and a saved search named Commercial.",
    "Properties and searches are kept in the visitor's own browser. No account, and nothing is sent to a server.",
  ),
  listing: screen(
    westonListing,
    "Listing page",
    "A listing page with a back-to-listings link, a save button and a photo gallery.",
    "A listing's photos in a gallery with a full-screen view. Controls sit beside the photos, never on top of them.",
  ),
  listingInquiry: screen(
    westonListingInquiry,
    "Details and inquiry",
    "A sample listing's price, unit count and size, a description and highlights, beside a form to request information or schedule a tour.",
    "Price, key figures and highlights, with a form to request information or a tour of that property.",
  ),
  mobileSearch: screen(
    westonMobileSearch,
    "Search on a phone",
    "Property search on a phone showing the result count, a save-search button, sorting and the first sample listing.",
    "The same search on a phone, one listing per row.",
  ),
  mobileListing: screen(
    westonMobileListing,
    "Listing on a phone",
    "A sample listing on a phone with a swipeable gallery, price and key figures, and a bar with call and request-information buttons.",
    "A call and request-information bar stays within reach while the visitor reads.",
  ),
};

const westonInternationalRealty: CaseStudy = {
  slug: "weston-international-realty",
  legacyKeys: [],
  kind: "website",
  name: "Weston International Realty",
  client: "Weston International Realty",
  category: "Real estate website · live MLS search",
  title: "A brokerage website with the MLS built in.",
  summary:
    "Weston International Realty is a South Florida brokerage working in commercial and residential property. We rebuilt its site as a custom-coded property search: listings come live from the MLS, and visitors filter, map, save and ask about them without leaving the brokerage's own website.",
  headline: "A custom-coded real estate website with a live MLS integration: search, a map view, listing pages, saved properties and inquiries.",
  teaser: "Live MLS search, a map view and saved properties.",
  meta: [
    { label: "Client", value: "Weston International Realty" },
    { label: "Type", value: "Custom-coded website · MLS integration" },
    { label: "Users", value: "Buyers, tenants and investors" },
    { label: "Status", value: "Live" },
  ],
  cover: { ...weston.search, device: "desktop", caption: "Property search on the brokerage's own site." },
  problem: {
    title: "A brochure can't answer “what's available?”",
    points: [
      "The earlier site described the brokerage, but property search was not part of the site itself.",
      "Commercial and residential visitors search differently: units and building size on one side, bedrooms and bathrooms on the other.",
      "Listings change every day. Entering them by hand, and keeping them current, was never going to work.",
      "MLS data comes with display rules: who is credited, which notices appear, and where and for how long the data may be shown.",
    ],
  },
  approach: {
    title: "Treat the MLS rules as design requirements.",
    text: "We designed the whole property experience against fictional sample listings first, so search, the map and the listing pages could be built and tested without touching licensed data. The live MLS was then connected as a single source behind the same screens. Its display rules shaped the interface from the start: every listing credits its listing firm and carries the required notices, nothing is drawn over listing photos, and data is requested when a visitor needs it instead of being copied and stored.",
  },
  built: {
    title: "A property search that belongs to the brokerage.",
    points: [
      "Live listings from the MIAMI REALTORS® MLS through the Bridge API: commercial and residential, for sale and for lease.",
      "Search with filters that change by category, sorting, and every search held in the page address so it can be shared or saved.",
      "A map view with numbered pins on a custom-drawn map of Miami-Dade, Broward and Palm Beach.",
      "Listing pages with a photo gallery, highlights, specifications, location and related properties.",
      "Saved properties and saved searches, kept in the visitor's browser with no account to create.",
      "An inquiry and tour-request form on every listing, delivered to the brokerage's own mailbox.",
      "Area guides with an interactive regional explorer, and a portfolio of completed transactions.",
    ],
  },
  highlights: [
    { title: "Live MLS search", text: "Current listings come straight from the MLS, so the brokerage never re-keys a property." },
    { title: "Commercial and residential", text: "One search, with the filters each kind of buyer or tenant actually uses." },
    { title: "Map view", text: "Results appear as numbered pins across the three counties, in step with the list." },
    { title: "Saved properties and searches", text: "Visitors keep a shortlist and their searches without signing up for anything." },
    { title: "Inquiries from any listing", text: "A request for information or a tour reaches the brokerage with the property attached." },
    { title: "Careful with the data source", text: "Answers are reused for a few minutes and repeat requests are combined, so the site stays fast and within the provider's limits." },
  ],
  benefit: "Visitors search current listings on the brokerage's own site, and the brokerage never enters a listing by hand.",
  keyScreens: [key("Search", weston.search), key("Map view", weston.map)],
  notes: [
    {
      label: "The client",
      text: "A South Florida brokerage covering Miami-Dade, Broward and Palm Beach counties, leading with commercial property alongside residential sales and property management.",
    },
    {
      label: "How the integration works",
      text: "When a visitor searches, the site asks the MLS for matching listings through the Bridge API and requests only the details that page needs. Answers are kept briefly so repeat searches are instant. If the data source can't be reached, the page says so plainly; it never falls back to old or invented listings.",
    },
    {
      label: "About these screens",
      text: "MLS listings and photos may only be displayed on the brokerage's licensed website, so this case study shows a local copy of the site with fictional sample listings.",
    },
  ],
  outcomes: [
    "The site went from describing the brokerage to answering what is available now, with listings supplied by the MLS and no manual entry.",
    "Commercial and residential visitors each get filters that match how they search.",
    "A visitor can save properties and searches and come back to them without creating an account.",
    "Every listing has a direct inquiry path to the brokerage.",
  ],
  tech: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Bridge API (RESO Web API)", "SMTP email", "Vitest"],
  links: [{ label: "Visit Weston International Realty", url: "https://wirealty.us" }],
  status: {
    label: "Live",
    launched: true,
    summary: "The site and its MLS search are live at wirealty.us.",
    built: [
      "Live MLS search, map view and listing pages",
      "Saved properties and saved searches",
      "Inquiry and tour-request forms",
      "Area guides and the transaction portfolio",
    ],
    planned: ["A few content items are waiting on the client's confirmation before they are published."],
  },
  tour: [
    {
      title: "The public site",
      intro: "The pages that introduce the brokerage and lead each visitor towards the right kind of property.",
      device: "desktop",
      images: [weston.home, weston.commercial, weston.areas],
    },
    {
      title: "Property search",
      intro: "The heart of the site: filter, sort, switch to the map, and keep what you find.",
      device: "desktop",
      images: [weston.search, weston.map, weston.saved],
    },
    {
      title: "Listing pages",
      intro: "Everything about one property, with a way to ask about it.",
      device: "desktop",
      images: [weston.listing, weston.listingInquiry],
    },
    {
      title: "On a phone",
      intro: "Search and listings are built for a phone first, where most property browsing happens.",
      device: "mobile",
      images: [weston.mobileSearch, weston.mobileListing],
    },
  ],
  tourNote: "Listings shown are fictional stand-ins: live MLS data may only appear on the brokerage's own site.",
  cta: {
    title: "Need your website to work with live data?",
    text: "Tell us where the information lives today and what visitors should be able to do with it. We'll map out how to connect it.",
  },
  seo: {
    title: "Weston International Realty: real estate website with MLS integration",
    description:
      "A custom-coded real estate website for a South Florida brokerage, with live MLS listings through the Bridge API, property search, a map view, saved properties and inquiry forms.",
  },
};

/* -------------------------------------------------------------------------- */
/* Mercury Arts Press                                                         */
/* -------------------------------------------------------------------------- */

const press = {
  home: screen(
    mapHome,
    "Home page",
    "Mercury Arts Press home page: the imprint's winged emblem and name on a dark textured background, with a line announcing The Unhuman Five as coming soon.",
    "A title page for the imprint, built from the publisher's own sketches.",
  ),
  book: screen(
    mapBook,
    "The book's page",
    "The Unhuman Five page, led by the book's red and yellow logo and the line that the novel is coming.",
    "The upcoming title gets a page of its own, led by its artwork.",
  ),
  illustrations: screen(
    mapIllustrations,
    "Illustrations",
    "A row of black and white ink illustrations from The Unhuman Five.",
    "Illustrations sit in rows on a desktop and become a swipeable carousel on a phone.",
  ),
  about: screen(
    mapAbout,
    "About the press",
    "About Us page with covers of earlier publications on either side of a short history of the press.",
    "The press's history, with earlier publications that open in a full-size viewer.",
  ),
  signup: screen(
    mapSignup,
    "Release sign-up",
    "A sign-up panel titled “Be first to know” with an email field, a consent checkbox and a Notify Me button.",
    "Readers ask to be told when the book is released. Consent is explicit, and the address counts only after it is confirmed by email.",
  ),
  contact: screen(
    mapContact,
    "Contact form",
    "Contact Mercury Arts Press form with name, email address and message fields.",
    "Messages arrive in the portal's inbox and notify the publisher by email.",
  ),
  overview: screen(
    mapOverview,
    "Portal overview",
    "Publisher portal overview with counts of confirmed subscribers, sign-ups awaiting confirmation and new inquiries, a 30-day sign-up chart, the draft announcement, the email queue and recent activity. All data is fictional.",
    "One screen for the state of the list: who has confirmed, who hasn't yet, what's new in the inbox and whether email is flowing. Demonstration data.",
  ),
  subscribers: screen(
    mapSubscribers,
    "Subscribers",
    "Subscriber list with search, a status filter, sorting, export buttons, and each address with its status and dates. All addresses are fictional.",
    "Search by email, filter by status, sort, and export the current view or the confirmed list as a spreadsheet file.",
  ),
  subscribersConfirmed: screen(
    mapSubscribersConfirmed,
    "Filtered to confirmed",
    "Subscriber list filtered to confirmed subscribers, showing sign-up and confirmation dates. All addresses are fictional.",
    "Only confirmed subscribers receive announcements, so that is the list that matters on release day.",
  ),
  subscriber: screen(
    mapSubscriber,
    "A subscriber's record",
    "One subscriber's record with status, source, the consent wording and version they agreed to, and dates, beside actions to unsubscribe, suppress or delete. The address is fictional.",
    "Each record keeps what the reader agreed to and when. Unsubscribe, suppress or delete on request from the same page.",
  ),
  inquiries: screen(
    mapInquiries,
    "Inquiries inbox",
    "Inquiries inbox listing contact-form messages with unread markers and notification status. All messages are fictional.",
    "Contact-form messages in one inbox: read, archive, and reply from the publisher's own mailbox.",
  ),
  announcement: screen(
    mapAnnouncement,
    "Release announcement",
    "Announcement editor with subject, preview text, heading and message fields, a test-send panel and a notice that sending to subscribers is switched off.",
    "The release announcement is written and tested here. Sending to the list stays switched off until the publisher is ready.",
  ),
  preview: screen(
    mapPreview,
    "Email preview",
    "Preview of the announcement email in the site's dark, red and gold style, with tabs for desktop, mobile and plain text.",
    "The email matches the site and can be checked as it will look on a desktop, on a phone and as plain text.",
  ),
  mobileBook: screen(
    mapMobileBook,
    "The book's page on a phone",
    "The Unhuman Five page on a phone, with the book's logo above its tagline and credits.",
    "The artwork-led layout holds up on a small screen.",
  ),
};

const mercuryArtsPress: CaseStudy = {
  slug: "mercury-arts-press",
  legacyKeys: [],
  kind: "website",
  name: "Mercury Arts Press",
  client: "Mercury Arts Press",
  category: "Publishing website · subscriber CRM",
  title: "A publisher's website with its own subscriber system.",
  summary:
    "Mercury Arts Press is an independent publisher of literature and illustration, preparing the release of an illustrated horror novel. We built its website and, inside it, a private publisher portal: a release list with confirmed consent, a contact inbox and the tools to announce the book, with no outside CRM or email platform.",
  headline: "A custom-coded publishing website with a subscriber CRM built in: confirmed sign-ups, a publisher portal, an inbox and release announcements.",
  teaser: "A built-in subscriber CRM and publisher portal.",
  meta: [
    { label: "Client", value: "Mercury Arts Press" },
    { label: "Type", value: "Custom-coded website · subscriber CRM" },
    { label: "Users", value: "Readers · the publisher" },
    { label: "Status", value: "Live" },
  ],
  cover: { ...press.overview, device: "desktop", caption: "The publisher portal's overview. Shown with fictional demonstration data." },
  problem: {
    title: "A book on the way, and no list of who wants it.",
    points: [
      "The press needed a home for an upcoming title and its artwork, designed from the publisher's own sketches.",
      "Readers needed a way to ask to be told when the book is released, with consent that can be shown later.",
      "The brief ruled out a separate CRM, email-marketing platform or CMS. Everything had to run on the publisher's own hosting.",
      "One person runs the press, so the list, the messages and the announcement had to be manageable without a developer.",
    ],
  },
  approach: {
    title: "Put the list where the readers already are.",
    text: "Instead of connecting the site to an outside service, we built the subscriber system into it. The public pages stay minimal and led by the artwork. Behind a sign-in, the publisher has one portal for the list, the inbox and the announcement. Every sign-up is confirmed by email before it counts, and the record of what the reader agreed to is stored with it.",
  },
  built: {
    title: "A small CRM, shaped for one publisher.",
    points: [
      "An artwork-led site: the imprint's title page, the book's page with its illustrations, and the history of the press.",
      "Release sign-up with email confirmation, a stored consent record and one-click unsubscribe.",
      "A publisher portal with an overview dashboard, a subscriber list with search, filters and sorting, and a page for each subscriber.",
      "Subscriber actions: resend the confirmation, unsubscribe, suppress with a reason, delete on request, and export to a spreadsheet file.",
      "A contact inbox, an email activity log with retry, and settings the publisher controls.",
      "Release announcements: write, preview for desktop, phone and plain text, send a test, then a guarded send to confirmed subscribers.",
    ],
  },
  highlights: [
    { title: "Confirmed sign-ups", text: "An address joins the list only after its owner confirms it by email." },
    { title: "Subscriber management", text: "Search, filter, sort and export the list, with every action available from one place." },
    { title: "Consent on record", text: "The wording each reader agreed to, its version and the time are kept with their record." },
    { title: "A dashboard for the list", text: "Confirmed, pending and unsubscribed counts, recent sign-ups and the state of outgoing email." },
    { title: "Contact inbox", text: "Messages from the site are stored in the portal as well as emailed, so none is lost in a mailbox." },
    { title: "Release announcements", text: "Composed, previewed and test-sent in the portal, with a deliberate final step before anything goes to the list." },
  ],
  benefit: "The publisher owns the list, the consent records and the tools to use them, in one place and on its own hosting.",
  keyScreens: [key("Dashboard", press.overview), key("Subscribers", press.subscribers)],
  notes: [
    {
      label: "The client",
      text: "An independent publisher of literature and illustration with a catalogue going back to the 1990s, now preparing a new illustrated novel.",
    },
    {
      label: "Why build it in",
      text: "A separate platform would mean a second sign-in, a monthly fee, a copy of the readers' addresses held by someone else, and a sign-up form that has to be kept in step with the site. Built in, the list is part of the website: one sign-in, one database, one place to look.",
    },
    {
      label: "How it runs",
      text: "The portal, the database and the email queue live with the website on the publisher's hosting. Email goes out through the publisher's own mailbox: messages are queued, sent by a scheduled job that respects the mailbox's sending limits, and retried if a send fails.",
    },
    {
      label: "About these screens",
      text: "The portal screens come from a demonstration copy with fictional subscribers and messages. No real subscriber data is shown.",
    },
  ],
  outcomes: [
    "Readers can join the release list from the book's page, and only confirmed addresses are counted.",
    "The publisher manages subscribers, inquiries and the announcement from one sign-in, with no separate CRM or email platform to pay for or keep in step.",
    "Each subscriber's consent wording, version and time are stored with the record, and removal requests are handled from the same page.",
    "Actions taken in the portal are recorded in an activity log.",
  ],
  tech: ["Next.js", "React", "TypeScript", "Tailwind CSS", "MySQL", "Drizzle ORM", "SMTP email", "Vitest"],
  links: [{ label: "Visit Mercury Arts Press", url: "https://mercuryartspress.com" }],
  status: {
    label: "Live",
    launched: true,
    summary: "The site, the release sign-up and the publisher portal are live at mercuryartspress.com.",
    built: [
      "Public site, release sign-up and contact form",
      "Publisher portal: dashboard, subscribers, inquiries, email activity and settings",
      "Announcement editor, previews and test sends",
    ],
    planned: ["Sending the announcement to the list is built and tested, and stays switched off until the publisher's sending details are confirmed."],
  },
  tour: [
    {
      title: "The public site",
      intro: "A minimal site that lets the artwork lead, built from the publisher's sketches.",
      device: "desktop",
      images: [press.home, press.book, press.illustrations, press.about],
    },
    {
      title: "Joining the list",
      intro: "The two ways a reader reaches the publisher: the release sign-up and the contact form.",
      device: "desktop",
      images: [press.signup, press.contact],
    },
    {
      title: "The publisher portal",
      intro: "The private side of the site, where the list and the inbox are managed. Shown with fictional data.",
      device: "desktop",
      images: [press.overview, press.subscribers, press.subscribersConfirmed, press.subscriber, press.inquiries],
    },
    {
      title: "Announcements",
      intro: "Writing and checking the release announcement before it is sent.",
      device: "desktop",
      images: [press.announcement, press.preview],
    },
    {
      title: "On a phone",
      intro: "The book's page on a small screen.",
      device: "mobile",
      images: [press.mobileBook],
    },
  ],
  tourNote: "Public pages as built; portal screens shown with fictional demonstration data.",
  cta: {
    title: "Want your customer list inside your own website?",
    text: "Tell us who signs up, what you need to know about them and what you send. We'll suggest what a built-in system could look like.",
  },
  seo: {
    title: "Mercury Arts Press: publishing website with a built-in subscriber CRM",
    description:
      "A custom-coded website for an independent publisher, with a built-in subscriber CRM: confirmed sign-ups, a publisher portal, a contact inbox and release announcements.",
  },
};

/* -------------------------------------------------------------------------- */
/* Aronson Estates                                                            */
/* -------------------------------------------------------------------------- */

const aronson = {
  home: screen(
    aronsonHome,
    "Home page",
    "Aronson Estates home page with the headline “Experience Beyond Design” over a photograph of a residence at dusk.",
    "A slideshow of the practice's residential work opens the site.",
  ),
  services: screen(
    aronsonServices,
    "Services",
    "A section titled “Comprehensive Support for Residential Projects” with cards for Architectural Services, Owner's Representation and Residential Project Advisory.",
    "Each service card leads to a page of its own.",
  ),
  audiences: screen(
    aronsonAudiences,
    "Who the practice helps",
    "A section titled “Experience Tailored to Your Role in the Project” with cards for homeowners, builders, Realtors and developers.",
    "Homeowners, builders, Realtors and developers each get a page written for them.",
  ),
  service: screen(
    aronsonService,
    "A service page",
    "The Owner's Representation page with a photograph in a red drafting frame beside an overview of the service.",
    "Drafting-line frames around the photography carry the practice's identity through every page.",
  ),
  projects: screen(
    aronsonProjects,
    "Project experience",
    "Projects page with a numbered Custom Homes panel and a description of the practice's custom home experience.",
    "Project experience by category: custom homes, renovations, additions and development projects.",
  ),
  gallery: screen(
    aronsonGallery,
    "Portfolio gallery",
    "Architectural Portfolio Gallery filtered to waterfront residences, showing a grid of six photographs.",
    "Photographs filter by category, with a count on each filter.",
  ),
  lightbox: screen(
    aronsonLightbox,
    "Enlarged view",
    "An enlarged photograph of a residence's pool courtyard at twilight, with previous and next arrows and a caption.",
    "Any photograph opens in a full view that works with the keyboard as well as the mouse.",
  ),
  faq: screen(
    aronsonFaq,
    "Service questions",
    "A list of common questions about architectural services, each one expandable.",
    "Each service answers its own common questions.",
  ),
  contact: screen(
    aronsonContact,
    "Project inquiry",
    "Project Inquiry form with name, email, phone, project location, project type and description fields, beside the practice's contact details.",
    "A project inquiry form replaces the old “open your email app” link.",
  ),
  mobileHome: screen(
    aronsonMobileHome,
    "Home page on a phone",
    "Aronson Estates home page on a phone with the headline, an introduction and consultation buttons.",
    "The home page on a phone.",
  ),
  mobileGallery: screen(
    aronsonMobileGallery,
    "Gallery on a phone",
    "The portfolio gallery on a phone with its category filters above the photographs.",
    "The gallery and its filters on a small screen.",
  ),
};

const aronsonEstates: CaseStudy = {
  slug: "aronson-estates",
  legacyKeys: [],
  kind: "website",
  name: "Aronson Estates",
  client: "Aronson Estates",
  category: "Architecture practice website · content portal planned",
  title: "A residential architecture practice, rebuilt page by page.",
  summary:
    "Aronson Estates is a South Florida residential architecture and project-advisory practice. We replaced its single-page site with a custom-coded website that gives every service and audience its own page and presents the portfolio in a filterable gallery. The next phase is a purpose-built portal so the client can manage his own content.",
  headline: "A custom-coded website for a residential architecture practice, with a portfolio gallery and a purpose-built content portal planned next.",
  teaser: "Service pages and a portfolio gallery, with a content portal planned.",
  meta: [
    { label: "Client", value: "Aronson Estates" },
    { label: "Type", value: "Custom-coded website" },
    { label: "Users", value: "Homeowners · builders · Realtors · developers" },
    { label: "Status", value: "Live · content portal planned" },
  ],
  cover: { ...aronson.home, device: "desktop", caption: "The home page of the rebuilt site." },
  problem: {
    title: "One page for a practice that does six things.",
    points: [
      "The previous site was essentially a single page. None of the practice's six services had a page of its own.",
      "Homeowners, builders, Realtors and developers all landed on the same text, whatever they came for.",
      "The portfolio photography had no gallery, and contact meant opening an email app.",
      "The client wants to publish articles, projects and videos himself, without asking a developer each time.",
    ],
  },
  approach: {
    title: "Structure the content first, so a portal has something to manage.",
    text: "Services, audiences, questions and gallery photographs are defined as structured content, not written into page layouts. Adding a service creates its page, its place in the navigation and its search-engine information together. That same structure is the groundwork for the next phase: an administrative portal built around this client's content, instead of a general-purpose CMS full of features he would never use.",
  },
  built: {
    title: "A full site today, ready for its next phase.",
    points: [
      "A page for each of six services and four audiences, plus projects, resources, video and contact.",
      "A portfolio gallery with category filters and a keyboard-accessible enlarged view.",
      "A visual language drawn from the drafting table: a hero slideshow, red drafting-line frames and figures that count up.",
      "A project inquiry form that checks each submission on the server and screens out automated spam.",
      "Search foundations: a title and description for every page, structured data, and redirects from the old site's addresses.",
    ],
  },
  highlights: [
    { title: "A page per service and audience", text: "Each service, and each kind of client, has a page that can be found, linked and shared." },
    { title: "Portfolio gallery", text: "The practice's photography, filterable by category, with an enlarged view." },
    { title: "Structured content", text: "Pages are generated from organized content, which is what makes a management portal possible." },
    { title: "Fast, readable pages", text: "Every page is prepared in advance, so it loads quickly and search engines read it without extra work." },
    {
      title: "Content portal (planned)",
      text: "A purpose-built portal for articles, featured projects, media and video is the next phase. It is not built yet.",
    },
  ],
  benefit: "Each service and audience now has a page of its own, and the site is structured for the client to manage his content once the portal is built.",
  keyScreens: [key("Portfolio", aronson.gallery), key("Services", aronson.services)],
  notes: [
    {
      label: "The client",
      text: "A residential practice offering architecture alongside owner's representation, project advisory, builder support, lot evaluation and project rescue.",
    },
    {
      label: "Why a purpose-built portal",
      text: "A general-purpose CMS arrives with themes, plugins and settings the client would never touch, each one something to update and secure. A portal built for this site needs only the screens he will use: write an article, add a project, replace a photograph, add a video.",
    },
    {
      label: "Where it stands",
      text: "The public site is live. The portal is planned, not built: today, content changes are still made by us. This case study will be extended with the portal's screens when that phase is complete.",
    },
  ],
  outcomes: [
    "Six services and four audiences each have a dedicated page, where the previous site had one page for everything.",
    "Visitors can browse the portfolio by category and enlarge any photograph.",
    "The site's content is organized as structured data, ready for an administrative portal to edit.",
  ],
  tech: ["React", "TypeScript", "Vite", "Tailwind CSS", "Framer Motion", "Cloudflare Workers", "Static prerendering"],
  links: [{ label: "Visit Aronson Estates", url: "https://aronsonestates.com" }],
  status: {
    label: "Live · portal planned",
    launched: true,
    summary: "The public site is live at aronsonestates.com. The administrative portal is the next phase and has not been built.",
    built: [
      "Service, audience, projects, resources, video and contact pages",
      "Portfolio gallery with filters and an enlarged view",
      "Project inquiry form with server-side checks",
      "Search foundations and redirects from the old site",
    ],
    planned: [
      "Administrative portal: create, edit and publish articles",
      "Manage featured projects, with their details and media",
      "Upload and manage videos",
      "Featured Projects section: the page layout exists and stays hidden until real projects are supplied",
      "Inquiry form delivery through the client's own mailbox; until then the form points visitors to phone and email",
    ],
  },
  tour: [
    {
      title: "The public site",
      intro: "From the home page into the services and the people the practice works with.",
      device: "desktop",
      images: [aronson.home, aronson.services, aronson.audiences, aronson.service],
    },
    {
      title: "Projects and gallery",
      intro: "The practice's experience by category, and its photography in a filterable gallery.",
      device: "desktop",
      images: [aronson.projects, aronson.gallery, aronson.lightbox],
    },
    {
      title: "Questions and contact",
      intro: "Answers to common questions on each service page, and a direct way to start a conversation.",
      device: "desktop",
      images: [aronson.faq, aronson.contact],
    },
    {
      title: "On a phone",
      intro: "The same site on a small screen.",
      device: "mobile",
      images: [aronson.mobileHome, aronson.mobileGallery],
    },
  ],
  tourNote: "Pages from the live site. The administrative portal is planned and has no screens yet.",
  cta: {
    title: "Want to manage your own website content?",
    text: "Tell us what you'd change most often. We'll suggest how the site, and the tools to manage it, could be built around that.",
  },
  seo: {
    title: "Aronson Estates: architecture practice website",
    description:
      "A custom-coded website for a South Florida residential architecture practice: a page for every service and audience, a filterable portfolio gallery, and a purpose-built content portal planned next.",
  },
};

/* -------------------------------------------------------------------------- */
/* BCI Insurance                                                              */
/* -------------------------------------------------------------------------- */

const bci = {
  home: screen(
    bciHome,
    "Home page",
    "BCI Insurance home page with the headline “Independent Commercial Insurance. Personal Attention. Proven Expertise.” and buttons to speak with an advisor or explore practice areas.",
    "The new home page: an established brokerage with a personal tone.",
  ),
  practiceAreas: screen(
    bciPracticeAreas,
    "Practice areas",
    "A section titled “Insurance Solutions Across a Range of Risks” with large cards for Habitational and Real Estate insurance.",
    "Five practice areas, each with a page of its own.",
  ),
  habitational: screen(
    bciHabitational,
    "A practice page",
    "Habitational Insurance page with a description of coverage for apartment buildings and buttons to request a coverage review.",
    "Each practice page explains who it protects and leads to a conversation.",
  ),
  forms: screen(
    bciForms,
    "Forms & Applications",
    "Forms & Applications page with an “On this page” list: start online, applications and forms, service requests, send documents and pay online.",
    "One hub for everything a client might need to send, request or pay.",
  ),
  intakeCards: screen(
    bciIntakeCards,
    "Starting online",
    "Two cards, Commercial Insurance Intake and Personal Insurance Intake, each about ten questions, with a notice that online submission isn't available yet.",
    "Two short intake forms. The page is plain about the fact that online submission isn't switched on yet.",
  ),
  serviceRequests: screen(
    bciServiceRequests,
    "Service requests",
    "Cards for requesting a certificate, a policy change or reporting a claim, each listing what to have ready, with email and phone buttons.",
    "Certificates, policy changes and claims: what to have ready, and the fastest way to send it.",
  ),
  directory: screen(
    bciDirectory,
    "Forms directory",
    "A searchable directory of application forms with category filters; each form is marked “Available soon”.",
    "A searchable directory, ready for the brokerage's own forms once they are supplied.",
  ),
  intake: screen(
    bciIntake,
    "Commercial intake",
    "The commercial intake form's first sections filled with fictional details: contact information and the type of business and property.",
    "Numbered sections keep a ten-question form easy to follow. Shown with fictional answers.",
  ),
  intakeHelp: screen(
    bciIntakeHelp,
    "Questions that adapt",
    "The “How we can help” section with coverage options ticked and “A review of an existing policy or upcoming renewal” selected.",
    "Later questions appear only when an earlier answer calls for them.",
  ),
  intakeValidation: screen(
    bciIntakeValidation,
    "Checked before it continues",
    "The intake form showing a summary that ten answers need attention, with messages under the email and phone fields explaining the expected format.",
    "Mistakes are caught on the spot: a summary at the top, a plain explanation under each field, and the cursor moved to the first one.",
  ),
  mobileHome: screen(
    bciMobileHome,
    "Home page on a phone",
    "BCI Insurance home page on a phone with the headline and buttons to speak with an advisor or explore practice areas.",
    "The home page on a phone.",
  ),
  mobileIntake: screen(
    bciMobileIntake,
    "Intake on a phone",
    "The commercial intake form on a phone, showing the business and property section with fictional answers.",
    "The intake form is comfortable to fill in on a phone.",
  ),
};

const bciInsurance: CaseStudy = {
  slug: "bci-insurance",
  legacyKeys: [],
  kind: "website",
  name: "BCI Insurance",
  client: "BCI Insurance",
  category: "Insurance brokerage website · online intake",
  title: "An insurance brokerage's website, rebuilt around its forms.",
  summary:
    "BCI Insurance is an independent commercial insurance brokerage. We rebuilt its website as a custom-coded site with a client-service hub and guided intake forms that adapt to each answer and check themselves. Delivering those submissions and turning them into completed PDF documents is the next phase.",
  headline: "A custom-coded brokerage website with guided intake forms. Form delivery and automatic PDF documents are the next phase.",
  teaser: "Guided intake forms, with delivery and PDF documents planned.",
  meta: [
    { label: "Client", value: "BCI Insurance" },
    { label: "Type", value: "Custom-coded website · online intake" },
    { label: "Users", value: "Property owners · businesses · brokerage staff" },
    { label: "Status", value: "Live · form delivery planned" },
  ],
  cover: { ...bci.home, device: "desktop", caption: "The rebuilt home page." },
  problem: {
    title: "Service pages that led nowhere.",
    points: [
      "On the previous site, the pages for requesting a certificate, changing a policy and reporting a claim were empty.",
      "Much of the inner content was template filler that had never been replaced.",
      "Starting a conversation meant a phone call or an email, with the same opening questions asked every time.",
      "The brokerage works in forms and documents, and wants submitted answers turned into completed paperwork instead of being retyped.",
    ],
  },
  approach: {
    title: "Get the questions right before wiring the delivery.",
    text: "Each form is described once: every question, when it should appear and what makes an answer valid. That one description drives what the visitor sees and the checks that run, and it is written so the server can reuse it when submissions are switched on. Until then the site is honest about it. A form never claims to have been sent.",
  },
  built: {
    title: "The site and its forms are built; delivery comes next.",
    points: [
      "A complete brokerage website: five practice areas, the agency, contact and legal pages.",
      "Commercial and personal intake forms of about ten questions each, with questions that appear only when earlier answers call for them.",
      "Checks as the visitor goes, an error summary, and the cursor moved to the first problem.",
      "A client-service hub: a searchable forms directory, request cards for certificates, policy changes and claims, and a place to send documents.",
      "A link to the brokerage's existing online payment portal.",
    ],
  },
  highlights: [
    { title: "Guided intake forms", text: "Short forms in numbered sections that ask only what applies to each client." },
    { title: "Answers that check themselves", text: "Problems are explained beside the field, before the visitor moves on." },
    { title: "A client-service hub", text: "Certificates, policy changes, claims, documents and payment, organized on one page." },
    { title: "Honest about what's sent", text: "Until delivery is switched on, each form says plainly that nothing was sent and offers to email the answers." },
    { title: "Form delivery (planned)", text: "Submissions will be validated on the server and delivered to the brokerage. Not built yet." },
    {
      title: "PDF documents (planned)",
      text: "Submitted answers will fill the brokerage's own PDF forms automatically. Not built yet; it depends on the brokerage supplying its blank forms.",
    },
  ],
  benefit: "Clients can organize what the brokerage needs in one guided form. Delivering those answers, and turning them into completed PDFs, is the next phase.",
  keyScreens: [key("Guided intake", bci.intake), key("Validation", bci.intakeValidation)],
  notes: [
    {
      label: "The client",
      text: "A boutique, independent commercial insurance brokerage focused on habitational and commercial real estate risks, with business, hospitality and personal lines.",
    },
    {
      label: "How form processing is designed",
      text: "When delivery is added, the server will check each submission against the same form description the page uses, send it to the brokerage, store any documents the client attaches, and fill the matching PDF form with the answers, so nobody retypes them.",
    },
    {
      label: "About these screens",
      text: "The screens come from a local copy of the site, with fictional answers. No form data leaves the visitor's browser today, and there are no customer records to show.",
    },
  ],
  outcomes: [
    "The empty service pages are replaced by a hub that says what to have ready for a certificate, a policy change or a claim.",
    "Two intake forms collect a consistent set of answers and catch mistakes before the visitor continues.",
    "The groundwork for form delivery and PDF documents is in place: the forms are defined in a way the server can reuse.",
  ],
  tech: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Schema-driven forms"],
  links: [{ label: "Visit BCI Insurance", url: "https://bci-ins.com" }],
  status: {
    label: "Live · delivery planned",
    launched: true,
    summary: "The rebuilt site is live at bci-ins.com. Delivering form submissions to the brokerage and producing PDF documents from them is the next phase.",
    built: [
      "The full public site and its practice-area pages",
      "Commercial and personal intake forms with adaptive questions and validation",
      "Forms directory, service-request cards and the document upload screen",
    ],
    planned: [
      "Delivery of form submissions to the brokerage",
      "Document uploads and storage",
      "Automatic PDF documents filled from submitted answers",
      "Downloadable application forms, once the brokerage supplies them",
    ],
  },
  tour: [
    {
      title: "The public site",
      intro: "The brokerage's new front door: who it serves and how to start a conversation.",
      device: "desktop",
      images: [bci.home, bci.practiceAreas, bci.habitational],
    },
    {
      title: "The client-service hub",
      intro: "One page for everything a client sends, requests or pays.",
      device: "desktop",
      images: [bci.forms, bci.intakeCards, bci.serviceRequests, bci.directory],
    },
    {
      title: "Guided intake",
      intro: "The commercial intake form, from the first question to the checks before it continues. Shown with fictional answers.",
      device: "desktop",
      images: [bci.intake, bci.intakeHelp, bci.intakeValidation],
    },
    {
      title: "On a phone",
      intro: "The same site and forms on a small screen.",
      device: "mobile",
      images: [bci.mobileHome, bci.mobileIntake],
    },
  ],
  tourNote: "Captured from a local copy of the site, with fictional answers. Form delivery and PDF documents are planned and have no screens yet.",
  cta: {
    title: "Still retyping what clients send you?",
    text: "Tell us which forms and documents your team handles most. We'll show how a website can collect, check and prepare them.",
  },
  seo: {
    title: "BCI Insurance: brokerage website with guided intake forms",
    description:
      "A custom-coded website for an independent insurance brokerage, with a client-service hub and guided intake forms. Form delivery and automatic PDF documents are the planned next phase.",
  },
};

/** In the order they appear on /work */
export const WEBSITE_STUDIES: readonly CaseStudy[] = [westonInternationalRealty, mercuryArtsPress, aronsonEstates, bciInsurance];
