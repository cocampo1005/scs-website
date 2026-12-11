/**
 * Sample contact-form messages for the classifier tests: what genuine
 * prospects write, and the unsolicited pitches the form actually attracts
 * (SEO, redesign offers, software promotions, lead generation). All invented.
 *
 * `genuine` must stay under the threshold; `solicitation` must reach it.
 * A genuine message that mentions SEO, links, prices or a call is here on
 * purpose: those are the false positives worth guarding against.
 *
 * Ported from server/tests/fixtures/messages.php; keep the two in step.
 */

/** @type {{ genuine: Record<string, string>; solicitation: Record<string, string> }} */
export const messages = {
  genuine: {
    "booking system": "Hello,\n\nWe run three veterinary clinics and schedule surgeries in a shared spreadsheet. Double bookings happen every week. We need a booking system our staff can use from the front desk. Could you tell us what a first version might cost?",
    "vague idea": "I have an idea for a tool that tracks equipment loans at our community workshop. I'm not sure whether it should be a website or an app. Can we talk it through?",
    "website with seo": "Hi there, we're a small landscaping company and our website is ten years old. We'd like a new site that looks professional, loads fast and has good SEO so people in Fort Lauderdale can find us. Do you build WordPress sites? What would it cost?",
    "redesign request": "Our nonprofit's website needs a redesign. The current one is on Wix and donors complain that the donation page is confusing. We want to move to something we can update ourselves. Budget is around $6,000.",
    "automation": "We process about 200 purchase orders a month by copying data from emails into QuickBooks by hand. I'm looking for someone to automate that. Is this something you do?",
    "dashboard for a marketing agency": "I own a small marketing agency. We need a custom dashboard that pulls campaign numbers for each of our clients into one place, because right now my team builds the reports manually in Excel every Monday. Can you help?",
    "integration with links": "We use Shopify (https://ourstore.example) and a warehouse system from https://warehouse-vendor.example. Orders have to be typed into the second one. We want the two connected. Happy to share API docs: https://warehouse-vendor.example/docs",
    "asks for a call": "Hi Christian, a colleague recommended you. We're a 12-person accounting firm and want an internal tool to track client document requests. Could we schedule a call next week to discuss?",
    "mentions paying for software": "We currently pay $300/month for a scheduling product that our staff hates. We'd rather own something built around how our salon actually works. How do your projects usually start?",
    "we provide services": "We provide home health care services across Broward County and need a system for caregiver schedules and visit notes. Our staff uses paper today. Please let me know how you'd approach it.",
    "case study prefill": "Hello, I'm interested in discussing a custom software project similar to the Street Cat Clinic records management platform. I'd like to learn more about what you could build for our business. We are an animal rescue with about 40 volunteers.",
    "spanish": "Hola, tenemos una clínica dental en Miami y necesitamos un sistema para gestionar las citas y los recordatorios de los pacientes. ¿Podrían enviarnos una cotización? Gracias.",
    "terse": "Need an inventory app for my auto parts shop. Call me.",
    "found you on google": "I found your website on Google while searching for custom software developers in South Florida. We need a customer portal where our clients can upload documents and see the status of their cases. We're a small immigration law office.",
    "free consultation question": "Do you offer a free consultation? We want to replace our Access database with a web app but have no idea what that involves.",
    "startup with a product": "We're a startup building a scheduling app for tutors. Our developer left and we need someone to take over the React codebase and finish the booking flow. Are you taking on projects like this?",
    // Businesses that are themselves in marketing, SEO or subscriptions, asking for software
    "seo agency wants a portal": "We're a small SEO agency. We need a client portal where our clients can log in and see their monthly ranking reports and invoices, instead of us emailing PDFs. Could you build something like that?",
    "marketing team crm": "I run the marketing team at a regional credit union. We need an internal tool to track campaign requests from different departments, approvals and deadlines. Right now it's all email and a shared spreadsheet.",
    "subscription business": "We sell meal-prep subscriptions starting at $49/month. Customers pause and skip weeks by emailing us, and we update a spreadsheet by hand. We'd like a customer portal for that, connected to our Stripe account.",
    "free trial tracking": "Our software company offers a 14-day free trial. We need a dashboard that shows our sales team which trial users are active so they can follow up. Is this something you build?",
    "links to examples": "Here is our current site: https://mybakery.example and a booking page we like: https://www.calendly.com/example. We'd like online ordering for pickup orders on our own site. What would that cost?",
    "competitor mention": "A competitor of ours uses https://competitor.example/portal for customer accounts. We want something similar but built around our own process. Our customers currently call us to check on their orders.",
    "website redesign with google": "Our website looks outdated and doesn't show up on Google for our services. We'd like a redesign and better visibility in local search. We're a family-owned HVAC company in Broward.",
  },

  solicitation: {
    "seo audit": "Hello,\n\nI was reviewing your website and noticed several issues that are hurting your Google rankings. We are an SEO agency and can get you on the first page of Google. Can I send you a free audit report? Reply YES.",
    "redesign offer": "Hi, I am a web designer. I visited your website and I think it could look much better. I can redesign your website with a modern look at an affordable price. Would you be interested? I can send you some samples of my work.",
    "web dev outsourcing": "Greetings! We are a software development company based in India with 12 years of experience. We offer web development, mobile app development and dedicated developers at competitive rates. We would love to partner with your agency as your white label development partner. Let me know if you are interested.",
    "saas promo": "Our AI-powered platform helps businesses like yours automate customer support and cut costs. Start your free trial today, no credit card required: https://supportbot.example/signup",
    "lead generation": "Hi, do you want more clients? We generate qualified leads for software companies using cold email outreach. We can book 15 appointments per month for you. Are you open to a quick call this week?",
    "backlinks": "Hello Webmaster, I would like to publish a guest post on your site with one do-follow link. I can pay $50 per post. Please share your price for sponsored posts and link insertions.",
    "video pitch": "Hi there, we create explainer videos that boost your conversions. Check out our portfolio at https://vidstudio.example and let me know if you'd like a free sample for your homepage.",
    "google listing": "Dear business owner, your Google Business Profile is not optimized and you are losing customers to competitors. We offer Google Maps ranking services with guaranteed results. Reply to this email for a free quote.",
    "product launch": "I wanted to introduce our new CRM platform designed for small agencies. It lets you track leads, send invoices and automate follow-ups. Plans start at $29/month. Book a demo here: https://crm-tool.example/demo",
    "business funding": "Hello, does your business need working capital? We offer business loans up to $500k with approval in 24 hours and no upfront fees. Reply with your phone number to get started.",
    "social media": "Hi! I help businesses grow their Instagram followers and engagement. Our social media management packages are very affordable. Can I share our pricing with you?",
    "spaced-out seo": "Hello, we offer S.E.O services and b a c k l i n k s for your website at a cheap price. Contact us on WhatsApp.",
    "accessibility scare": "I noticed your website has errors that could expose you to an ADA compliance lawsuit. We can fix your website quickly. I would be happy to send you a free report.",
    "data list": "We have a verified B2B email list of 50,000 decision makers in your industry. Would you be interested in a sample? Special offer this week: 40% off.",
    "app development offer": "Hello, I'm reaching out from a mobile app development company. We specialize in iOS and Android apps and have delivered projects for 200 clients. I'd love to schedule a quick 15 minute call to show you how we can help your business.",
    "casino": "Best online casino bonuses, play now and win big!",
  },
};

const longMessage = `Hi Christian,

I run operations for a regional property-maintenance company (about 45 field technicians across three offices). I found Solid Code Solutions through the Street Cat Clinic case study and I think we have a similar problem at a bigger scale, so I'm going to give you more detail than you probably want.

How the work runs today:
- Tenants and property managers call or email a shared inbox. A dispatcher copies each request into a Google Sheet with about 30 columns.
- Each morning the dispatcher sorts the sheet by zip code and texts technicians their jobs one by one.
- Technicians write notes and parts on paper. Someone types them in at the end of the week, and that is what our invoices are built from.
- Property managers call us to ask for status, because they have no way to look it up.

What keeps going wrong:
1. Requests get lost when two people edit the sheet at once. We had 14 of those last quarter that we know about.
2. Invoices go out seven to ten days after the work, because of the paper step.
3. Nobody can say how many open jobs a technician has without counting rows.
4. Our biggest client asked for a monthly report by building. It takes my office manager most of two days to assemble.

What I think we need (tell me if I'm wrong):
- An intake form and an internal screen that replace the sheet, with one record per job and a clear status.
- A phone-friendly view for technicians: today's jobs, notes, photos and parts used.
- A simple portal where a property manager sees their own buildings and nothing else.
- Invoices generated from the completed job, exported to QuickBooks Online. We are not looking to replace QuickBooks.
- The monthly report by building, without the two days.

Things you should know before you say yes:
- We tried an off-the-shelf field-service product last year and dropped it after four months. It assumed one technician per job and we often send two. That is the kind of detail I'm worried about.
- Our current sheet is here if it helps you size this, with the tenant names removed: https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKL/edit?usp=sharing&ouid=110234567890123456789&rtpof=true&sd=true
- The internal job code format is fixed by our largest client and looks like this: PM-2026-NORTHEAST-BLDG0417-UNIT22B-HVAC-EMERGENCY-AFTERHOURS-0000183742. It has to survive whatever we build.
- We would want to start with one office (the smallest, eleven technicians) and add the other two once it works.
- I have budget approved for this fiscal year, and I'd rather do a small first version properly than everything at once.

Could we set up a call the week of the 14th? Mornings Eastern are best. I can bring our dispatcher and our office manager, since they will be the ones living in it.

Thanks for reading all of this,
Priya`;

/**
 * The mock submissions behind the email previews (server/tools/email-fixtures.php),
 * in the JSON shape the form posts. Names starting "suspected" must be flagged.
 *
 * @type {Record<string, { title: string; input: Record<string, unknown> }>}
 */
export const previewFixtures = {
  "inquiry-custom-software": {
    title: "Legitimate custom software inquiry",
    input: {
      name: "María Fernández",
      email: "maria.fernandez@coastalvetgroup.example",
      company: "Coastal Veterinary Group",
      service: "custom-software",
      message: "Hello,\n\nWe run three veterinary clinics and schedule surgeries in a shared spreadsheet. Double bookings happen every week, and the front desk can't see which rooms are free.\n\nWe need a booking system our staff can use from the front desk and from their phones, with a waiting list and reminders for clients. It should work alongside the records software we already have.\n\nCould you tell us how you would approach this and what a first version might cost?",
      phone: { digits: "13055550142", dialCode: "1", display: "+1 (305) 555-0142" },
      confirm: true,
    },
  },

  "inquiry-minimal": {
    title: "Legitimate inquiry with optional information missing",
    input: {
      name: "Sam Lee",
      email: "samlee.builds@gmail.example",
      company: "",
      service: "not-sure",
      message: "I have an idea for a tool that tracks equipment loans at our community workshop. I'm not sure whether it should be a website or an app. Can we talk it through?",
      phone: null,
      confirm: true,
    },
  },

  "suspected-solicitation": {
    title: "Suspected marketing solicitation",
    input: {
      name: "David Miller",
      email: "david.miller.seo@outreachmail.example",
      company: "RankBoost Digital Marketing",
      service: "website",
      message: "Hello Business Owner,\n\nI hope this message finds you well. I was reviewing your website solidcodesolutionsllc.com and noticed several issues that are hurting your Google rankings.\n\nWe are a digital marketing agency with 10 years of experience. We can get you on the first page of Google with our affordable SEO packages, starting at $199/month, with guaranteed results.\n\nCan I send you a free website audit report? See our work at https://rankboost-digital.example/portfolio?utm_source=contact and http://bit.ly/3xAmPlE\n\nReply YES and I will share our price list.",
      phone: { digits: "919876543210", dialCode: "91", display: "+91 98765-43210" },
      confirm: true,
    },
  },

  "inquiry-long-message": {
    title: "Submission containing a lengthy message",
    input: {
      name: "Priya Raghunathan",
      email: "priya.r@northeastpropertycare.example",
      company: "Northeast Property Care",
      service: "internal-tools",
      message: longMessage,
      phone: { digits: "16175550117", dialCode: "1", display: "+1 (617) 555-0117" },
      confirm: true,
    },
  },
};
