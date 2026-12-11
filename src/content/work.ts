import type { CaseStudy } from "./types";
import { WEBSITE_STUDIES } from "./websites";
import {
  mmDesktopScreenshots,
  mmMobileScreenshots,
  sbDesktopScreenshots,
  sbMobileScreenshots,
  sccScreenshots,
} from "./screenshots";

// Pick a screenshot by index; the arrays are fixed content, so a miss is a bug
function shot<T>(list: readonly T[], i: number): T {
  const item = list[i];
  if (!item) throw new Error(`Missing screenshot ${i}`);
  return item;
}
const shots = <T>(list: readonly T[], indexes: readonly number[]) => indexes.map((i) => shot(list, i));

const streetCatClinic: CaseStudy = {
  slug: "street-cat-clinic",
  legacyKeys: ["street-cat-clinic"],
  kind: "software",
  name: "Street Cat Clinic",
  client: "Street Cat Clinic",
  category: "Custom records management platform",
  title: "From spreadsheets and hand-filled forms to one records platform.",
  summary:
    "Street Cat Clinic tracks every cat it treats and files state TIP forms for those that qualify. We built a desktop-first system that holds the records, applies the clinic's rules and produces the forms.",
  headline:
    "A custom platform that brings patient records, staff workflows and document generation together in one system, replacing fragmented spreadsheets and manual paperwork.",
  teaser: "Patient records, staff roles and generated state forms in one system.",
  meta: [
    { label: "Client", value: "Street Cat Clinic" },
    { label: "Type", value: "Records management platform" },
    { label: "Users", value: "Clinic staff · administrators" },
    { label: "Works on", value: "Desktop, at the clinic" },
  ],
  cover: {
    ...shot(sccScreenshots, 9),
    device: "desktop",
    caption:
      "Record detail. TIP qualification and outcome come from data the team already enters. Shown with fictional demo data.",
  },
  problem: {
    title: "Paperwork grew with every patient.",
    points: [
      "TIP forms were filled out by hand for every qualifying cat.",
      "Spreadsheets made search, filters and batch exports slow.",
      "There were no shared rules for records, forms and staff permissions.",
    ],
  },
  approach: {
    title: "Start from the forms the clinic already used.",
    text: "We started with the paperwork the clinic already used: its patient sheet and the state's TIP form. The system is organized so that entering a patient once fills in both, and the screens follow the layout of the paper sheets, so staff recognized them from the first day.",
  },
  built: {
    title: "One system shaped around the clinic's rules.",
    points: [
      "Structured records with staff and admin roles.",
      "TIP PDFs generated from each record and exported in batches.",
      "Autofill and dosage rules that cut re-typing and errors.",
      "Admin settings for charts and dropdown options, with no code changes.",
    ],
  },
  highlights: [
    { title: "Searchable records", text: "Every patient record can be searched, filtered by month and year, and exported in batches." },
    { title: "Role-based access", text: "Staff and administrators each see the tools their role needs." },
    { title: "Generated documents", text: "State TIP forms are filled from the record and exported one at a time or by the month." },
    { title: "Admin-managed settings", text: "Dosage charts and dropdown options are managed in settings, with no code changes." },
  ],
  benefit: "Staff enter each patient once. The records, the forms and the reporting all come from that one entry.",
  keyScreens: [
    { label: "Forms", title: "Batch export by month", image: shot(sccScreenshots, 6), device: "desktop" },
    { label: "Intake", title: "New entry with rule-based autofill", image: shot(sccScreenshots, 0), device: "desktop" },
  ],
  notes: [
    {
      label: "Forms without retyping",
      text: "The state TIP form is produced from each record as a ready-to-file PDF, one at a time or a whole month at once.",
    },
    {
      label: "Who sees what",
      text: "Staff and administrators sign in with their own accounts, and each sees only the tools their role needs.",
    },
    {
      label: "Why it's built for the desktop",
      text: "Staff enter records at the clinic's computers, and the screens mirror their paper sheets, so long forms and tables feel familiar.",
    },
  ],
  outcomes: [
    "TIP forms are generated from each record instead of being filled out by hand.",
    "Records can be searched, filtered by month and year, and exported in batches.",
    "Staff and admins work in one shared system, each with the access their role needs.",
  ],
  tech: ["React", "Firebase Auth", "Firestore", "Tailwind", "Vite", "PDF templates"],
  tour: [
    {
      title: "Records",
      intro: "The patient record is the heart of the system: everything else, from forms to reports, comes from what staff enter here.",
      device: "desktop",
      images: shots(sccScreenshots, [9, 10, 0, 1]),
    },
    {
      title: "TIP forms",
      intro: "The state paperwork that used to be typed by hand is now generated from the record and exported by the month.",
      device: "desktop",
      images: shots(sccScreenshots, [6, 7]),
    },
    {
      title: "Administration",
      intro: "Trappers, dosage charts, dropdown options and accounts are managed by administrators in the app, without a developer.",
      device: "desktop",
      images: shots(sccScreenshots, [4, 5, 2, 3, 8]),
    },
  ],
  cta: {
    title: "Running your operation on spreadsheets and paperwork?",
    text: "Tell us what you track and the documents you produce. We'll suggest a practical first version.",
  },
  seo: {
    title: "Street Cat Clinic: custom records platform case study",
    description:
      "How Solid Code Solutions replaced spreadsheets and hand-filled state TIP forms with a custom records management platform for Street Cat Clinic.",
  },
};

const meowMax: CaseStudy = {
  slug: "meowmax",
  legacyKeys: ["cat-solutions-305", "meowmax"],
  kind: "software",
  name: "MeowMax",
  client: "Cat Solutions 305",
  category: "Custom scheduling and management platform",
  title: "From calls and group messages to self-service clinic booking.",
  summary:
    "Cat Solutions 305 coordinates clinic appointments for a bilingual network of trappers in Miami. MeowMax lets trappers book and release their own slots from their phones, while staff manage capacity, appointments and users from one dashboard.",
  headline:
    "A scheduling platform that gives trappers a convenient way to book appointments while giving administrators centralized visibility, capacity controls and management tools.",
  teaser: "Self-service mobile booking with live capacity and an admin dashboard, in English and Spanish.",
  meta: [
    { label: "Client", value: "Cat Solutions 305" },
    { label: "Type", value: "Scheduling platform" },
    { label: "Users", value: "Trappers · clinic staff · admins" },
    { label: "Works on", value: "Phones and desktop · English & Spanish" },
  ],
  cover: {
    ...shot(mmDesktopScreenshots, 0),
    device: "desktop",
    caption: "Appointments manager. Each day's TNVR and foster bookings against capacity. Shown with fictional demo data.",
  },
  problem: {
    title: "Every booking was a conversation.",
    points: [
      "Manual coordination led to double bookings and constant back-and-forth.",
      "Admins had no central view of daily capacity or of the people booking.",
      "Trappers couldn't easily see their upcoming appointments or update their details.",
    ],
  },
  approach: {
    title: "Design for the phone in the field and the desk at the clinic.",
    text: "Trappers book from the field, so booking, cancelling and checking their history were designed for a phone first, while the staff tools were designed for the desktop. Everyone sees the same live schedule, so a slot taken on one phone disappears from every other screen immediately.",
  },
  built: {
    title: "Booking that enforces the clinic's capacity.",
    points: [
      "Mobile booking with live TNVR and foster capacity for each day.",
      "Separate trapper and admin portals, with an account for every trapper.",
      "Admin tools to create, edit and release appointments, set availability and manage users.",
      "A complete English and Spanish interface for a bilingual community.",
    ],
  },
  highlights: [
    { title: "Mobile booking", text: "Trappers book and release clinic slots from their phones, with each day's capacity shown live." },
    { title: "Capacity enforcement", text: "Daily TNVR and foster limits are enforced at booking, so a full day can't be overbooked." },
    { title: "Admin controls", text: "Staff create, edit and release appointments, adjust availability and manage accounts from one dashboard." },
    { title: "Bilingual", text: "The whole interface works in English and Spanish." },
  ],
  benefit: "Bookings that used to take calls and group messages now happen in the app, and staff see the whole day at a glance.",
  keyScreens: [
    { label: "Trappers", title: "Book on a phone, with capacity shown", image: shot(mmMobileScreenshots, 1), device: "mobile" },
    { label: "Admins", title: "Adjust a day's capacity in seconds", image: shot(mmDesktopScreenshots, 3), device: "desktop" },
  ],
  notes: [
    {
      label: "Always up to date",
      text: "A booking shows up for everyone at once, so two trappers can never take the same slot.",
    },
    {
      label: "Two kinds of account",
      text: "Trappers and clinic staff sign in separately, and each sees only what their role needs.",
    },
    {
      label: "Why phones first",
      text: "Trappers book from the field, so the booking screens are designed for a phone and the staff tools for a desktop.",
    },
  ],
  outcomes: [
    "Trappers book and release clinic appointments themselves, from their phones.",
    "Daily foster and TNR capacity is enforced at booking, so a full day can't be overbooked.",
    "Admins manage appointments, availability and users from one dashboard, in English or Spanish.",
  ],
  tech: ["React", "Firebase Auth", "Firestore", "Real-time", "Tailwind", "i18n (EN/ES)"],
  tour: [
    {
      title: "Trapper app",
      intro: "What a trapper sees on their phone: booking against live capacity, confirmations, upcoming appointments and the option to release a slot they no longer need.",
      device: "mobile",
      images: mmMobileScreenshots,
    },
    {
      title: "Admin dashboard",
      intro: "What the clinic sees on the desktop: every day's bookings against capacity, tools to book on a trapper's behalf, capacity changes and account management.",
      device: "desktop",
      images: mmDesktopScreenshots,
    },
  ],
  cta: {
    title: "Booking by phone calls and group chats?",
    text: "Tell us how appointments work today and where they break. We'll suggest a practical first version.",
  },
  seo: {
    title: "MeowMax: custom scheduling platform case study",
    description:
      "How Solid Code Solutions built MeowMax, a bilingual, capacity-aware clinic booking app for Cat Solutions 305's network of trappers.",
  },
};

// Our own system, not client work: it follows the two client projects wherever
// software is listed. Claims here are limited to what is in production use;
// see the showcase repository's status table before adding to them.
const solidBooks: CaseStudy = {
  slug: "solidbooks",
  legacyKeys: [],
  kind: "software",
  name: "SolidBooks",
  client: "Solid Code Solutions",
  clientNote: "our own business",
  category: "Custom financial management platform",
  title: "From a patchwork of accounting tools to one system for invoicing, payments and the books.",
  summary:
    "We ran our own finances the way many service businesses do: one tool for invoices, another for card payments, bank websites for deposits, and accounting software where every transaction was matched by hand. So we built SolidBooks, the internal platform that replaced that software and now runs our invoicing, payments, banking and bookkeeping.",
  headline:
    "The internal platform we built to replace our off-the-shelf accounting software: estimates and invoices, online customer payments, bank accounts that are matched to the books every day, and full financial reports.",
  teaser: "Invoicing, customer payments, banking and the books in one application.",
  meta: [
    { label: "Client", value: "Solid Code Solutions (internal)" },
    { label: "Type", value: "Financial management platform" },
    { label: "Users", value: "The business owner · customers paying invoices" },
    { label: "Works on", value: "Desktop · phone for customers" },
  ],
  cover: {
    ...shot(sbDesktopScreenshots, 0),
    device: "desktop",
    caption:
      "The dashboard. What is owed and overdue, and every bank account compared with the books. Shown with a fictional company and fictional data.",
  },
  problem: {
    title: "The money ran through four tools that didn't talk to each other.",
    points: [
      "Invoicing, card payments, banking and bookkeeping lived in separate tools, and every hand-off was manual.",
      "Each bank deposit, payout and transfer had to be matched to an invoice or an entry by hand.",
      "Monthly retainers had to be remembered, billed and chased.",
      "A reliable picture of cash, receivables and profit took hours, and the books still had to be exactly right.",
    ],
  },
  approach: {
    title: "Get the numbers right first, then make the daily work easy.",
    text: "Books feed taxes and business decisions, so we started with the rules that keep them right: every entry has to balance, amounts are exact to the cent, and past records can't be quietly changed. A correction is added as its own entry, so the history always explains itself. With those rules built in, we added the everyday work in the order the business needed it: invoices and payments first, then the bank connection, then recurring billing and reports.",
  },
  built: {
    title: "One application, from the first estimate to books that match the bank.",
    points: [
      "Estimates that can be billed in milestones, and invoices sent by email with a PDF and a link to pay.",
      "A private, phone-friendly payment page for each invoice: bank transfer details or card.",
      "Recurring invoices on a schedule, with a preview of exactly what the customer will receive.",
      "A daily connection to the business's bank accounts that suggests what each transaction matches.",
      "Accounting reports, including Profit and Loss, the Balance Sheet and who owes what.",
    ],
  },
  highlights: [
    { title: "Invoices and estimates", text: "Estimates become invoices by milestone, with a running view of what has been invoiced and collected." },
    { title: "Customer payment page", text: "Each invoice has a private page where the customer pays by bank transfer or card, on any device." },
    { title: "Bank matching", text: "Bank transactions arrive every day and are matched to the invoices and expenses already recorded; nothing is added until it is confirmed." },
    { title: "Books that balance", text: "Every entry balances and nothing is lost or overwritten, so up-to-date reports are ready any day of the month." },
  ],
  benefit: "An invoice, its payment, the bank deposit and the bookkeeping entry are now one connected record instead of four things to keep in step.",
  keyScreens: [
    { label: "Customers", title: "Pay an invoice from a phone", image: shot(sbMobileScreenshots, 0), device: "mobile" },
    { label: "Banking", title: "Suggested matches, with the reasons", image: shot(sbDesktopScreenshots, 9), device: "desktop" },
  ],
  notes: [
    {
      label: "Payments handled safely",
      text: "Card payments are processed by Stripe, an established payment provider, so card numbers never touch our systems. Bank activity arrives through a secure, read-only bank connection.",
    },
    {
      label: "Built to stay right",
      text: "The system itself refuses an entry that doesn't balance or a change to records already closed, so mistakes can't slip into the books unnoticed.",
    },
    {
      label: "Careful updates",
      text: "Every change is checked automatically before it goes live, and any update can be undone in one step if something looks wrong.",
    },
  ],
  outcomes: [
    "Replaced our previous accounting software, with all earlier records brought over and checked against the bank.",
    "In daily use for invoicing, payments and bookkeeping since November 2026.",
    "Bank accounts sync daily and are compared with the books, with each difference explained.",
    "Customers pay from a private page, and each payment lands on the right invoice.",
  ],
  tech: ["React", "Node.js", "PostgreSQL", "Stripe", "Plaid", "Google Cloud"],
  links: [{ label: "Technical overview on GitHub", url: "https://github.com/solidcodesolutionsllc/solidbooks-showcase" }],
  tour: [
    {
      title: "Sales and billing",
      intro: "Where the money starts: estimates billed in milestones, invoices with their full history, and a list that shows what is unsent, sent and overdue.",
      device: "desktop",
      images: shots(sbDesktopScreenshots, [1, 2, 3, 4]),
    },
    {
      title: "Getting paid",
      intro: "What a customer sees: a private page for each invoice with the amount due and the ways to pay, designed for a phone as much as a desk.",
      device: "desktop",
      images: shots(sbDesktopScreenshots, [8, 7]),
    },
    {
      title: "On a phone",
      intro: "The payment page and the dashboard on a small screen.",
      device: "mobile",
      images: sbMobileScreenshots,
    },
    {
      title: "Recurring billing",
      intro: "Retainers and hosting plans are set up once as a schedule, and the email, page and PDF can be read before anything is sent.",
      device: "desktop",
      images: shots(sbDesktopScreenshots, [5, 6]),
    },
    {
      title: "Banking and the books",
      intro: "The bank and the books side by side: a dashboard that explains every difference, suggested matches for bank transactions, and reports drawn from the same entries.",
      device: "desktop",
      images: shots(sbDesktopScreenshots, [0, 9, 10, 11]),
    },
  ],
  cta: {
    title: "Juggling tools that don't talk to each other?",
    text: "Tell us where information gets re-typed or matched by hand. We'll suggest a practical first version.",
  },
  seo: {
    title: "SolidBooks: custom financial management platform case study",
    description:
      "How Solid Code Solutions built SolidBooks, its own platform for invoicing, customer payments, bank reconciliation and double-entry accounting, to replace off-the-shelf accounting software.",
  },
};

/** Software first (client work, then our own SolidBooks), then websites (docs/design-review.md, decision 8) */
export const CASE_STUDIES: readonly CaseStudy[] = [streetCatClinic, meowMax, solidBooks, ...WEBSITE_STUDIES];

/** Case studies that were taken down; their old addresses lead to the work page (also in public/.htaccess) */
export const RETIRED_SLUGS: readonly string[] = ["let-me-style-your-career", "bio-coatings-blast-it-off"];

export const SOFTWARE_CASES = CASE_STUDIES.filter((c) => c.kind === "software");
export const WEBSITE_CASES = CASE_STUDIES.filter((c) => c.kind === "website");

export function findCaseStudy(slug: string | undefined): CaseStudy | undefined {
  return CASE_STUDIES.find((c) => c.slug === slug);
}

/** `/projects?case=<key>` → the case study's new slug */
export function slugForLegacyKey(key: string | null): string | undefined {
  if (!key) return undefined;
  return CASE_STUDIES.find((c) => c.legacyKeys.includes(key))?.slug;
}

export function nextCaseStudy(slug: string): CaseStudy {
  const i = CASE_STUDIES.findIndex((c) => c.slug === slug);
  return CASE_STUDIES[(i + 1) % CASE_STUDIES.length] ?? streetCatClinic;
}

export const workPath = (slug: string) => `/work/${slug}`;
