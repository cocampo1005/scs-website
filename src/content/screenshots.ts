// Screenshots for the case studies (fictional demo data). Every image needs alt text.
import type { Screenshot } from "./types";

// Street Cat Clinic Screenshots
import sccScreenshot1 from "../assets/projects/street-cat/street-cat-clinic-new-entry-form.webp";
import sccScreenshot2 from "../assets/projects/street-cat/street-cat-clinic-edit-record.webp";
import sccScreenshot3 from "../assets/projects/street-cat/street-cat-clinic-settings-chart.webp";
import sccScreenshot4 from "../assets/projects/street-cat/street-cat-clinic-settings-options.webp";
import sccScreenshot5 from "../assets/projects/street-cat/street-cat-clinic-trappers-list.webp";
import sccScreenshot6 from "../assets/projects/street-cat/street-cat-clinic-add-new-trapper.webp";
import sccScreenshot7 from "../assets/projects/street-cat/street-cat-clinic-forms-filtered.webp";
import sccScreenshot8 from "../assets/projects/street-cat/street-cat-clinic-forms-page.webp";
import sccScreenshot9 from "../assets/projects/street-cat/street-cat-clinic-profile-page.webp";
import sccScreenshot10 from "../assets/projects/street-cat/street-cat-clinic-records-details.webp";
import sccScreenshot11 from "../assets/projects/street-cat/street-cat-clinic-records-filtered.webp";

// MeowMax Desktop Screenshots
import mmScreenshot1 from "../assets/projects/meowmax/meowmax-accounts-manager.webp";
import mmScreenshot2 from "../assets/projects/meowmax/meowmax-appointments-manager-daily.webp";
import mmScreenshot3 from "../assets/projects/meowmax/meowmax-manage-appointments.webp";
import mmScreenshot4 from "../assets/projects/meowmax/meowmax-manager-appointment.webp";
import mmScreenshot5 from "../assets/projects/meowmax/meowmax-edit-capacity-modal.webp";

// MeowMax Mobile Screenshots
import mmMob1 from "../assets/projects/meowmax/meowmax-home-dashboard.webp";
import mmMob2 from "../assets/projects/meowmax/meowmax-book-appointment.webp";
import mmMob3 from "../assets/projects/meowmax/meowmax-appointment-confirmation.webp";
import mmMob4 from "../assets/projects/meowmax/meowmax-upcoming-appointments.webp";
import mmMob5 from "../assets/projects/meowmax/meowmax-appointment-details.webp";
import mmMob6 from "../assets/projects/meowmax/meowmax-upcoming-appointments-release-all.webp";
import mmMob7 from "../assets/projects/meowmax/meowmax-confirm-release-all.webp";
import mmMob8 from "../assets/projects/meowmax/meowmax-fully-booked.webp";
import mmMob9 from "../assets/projects/meowmax/meowmax-appointments-history.webp";
import mmMob10 from "../assets/projects/meowmax/meowmax-user-profile.webp";

// SolidBooks Screenshots (a fictional company, "Example Design Studio")
import sbDashboard from "../assets/projects/solidbooks/solidbooks-dashboard.webp";
import sbInvoices from "../assets/projects/solidbooks/solidbooks-invoices.webp";
import sbInvoiceEditor from "../assets/projects/solidbooks/solidbooks-invoice-editor.webp";
import sbInvoiceHistory from "../assets/projects/solidbooks/solidbooks-invoice-history.webp";
import sbEstimateBillingPlan from "../assets/projects/solidbooks/solidbooks-estimate-billing-plan.webp";
import sbRecurringSchedule from "../assets/projects/solidbooks/solidbooks-recurring-schedule.webp";
import sbRecurringPreview from "../assets/projects/solidbooks/solidbooks-recurring-preview.webp";
import sbCardAuthorization from "../assets/projects/solidbooks/solidbooks-card-authorization.webp";
import sbPaymentPage from "../assets/projects/solidbooks/solidbooks-payment-page.webp";
import sbBankReview from "../assets/projects/solidbooks/solidbooks-bank-review.webp";
import sbProfitAndLoss from "../assets/projects/solidbooks/solidbooks-profit-and-loss.webp";
import sbBalanceSheet from "../assets/projects/solidbooks/solidbooks-balance-sheet.webp";
import sbMobilePaymentPage from "../assets/projects/solidbooks/solidbooks-mobile-payment-page.webp";
import sbMobileDashboard from "../assets/projects/solidbooks/solidbooks-mobile-dashboard.webp";

export const sccScreenshots: Screenshot[] = [
  {
    src: sccScreenshot1,
    alt: "Street Cat Clinic new record entry form.",
    title: "Street Cat Clinic – Record Entry Form",
    caption:
      "Admins and staff can create or edit records directly in the interface that mirrors their physical patient forms, featuring autofill logic for standard fields.",
  },
  {
    src: sccScreenshot2,
    alt: "Street Cat Clinic edit record screen of auto-generated MDAS TIP PDFs with preview buttons.",
    title: "Street Cat Clinic – Edit Record View",
    caption:
      "The Edit Record interface allows staff to update patient details, dosage data, and vaccination records, with auto-generated MDAS TIP PDFs for qualifying cats.",
  },
  {
    src: sccScreenshot3,
    alt: "Street Cat Clinic settings page displaying dosage chart configuration and dropdown options.",
    title: "Admin Settings – Dosage Chart Configuration",
    caption:
      "Admins can manage dosage charts and dropdown presets for procedures, breeds, and outcomes, ensuring consistency across all records and form entries.",
  },
  {
    src: sccScreenshot4,
    alt: "Street Cat Clinic settings panel for customizing dropdown options such as services, surgeries, and colors.",
    title: "Admin Settings – Customizable Dropdown Options",
    caption:
      "All dropdown menus throughout the app are dynamically managed, allowing staff to add, edit, or remove service types, surgeries, and other predefined options.",
  },
  {
    src: sccScreenshot5,
    alt: "Street Cat Clinic trappers list view showing names, addresses, and codes for each registered trapper.",
    title: "Trappers Directory – Record Overview",
    caption:
      "The Trappers directory provides admins with a searchable list of all active trappers, including contact information, unique codes, and assigned IDs. (Trapper info is mock data)",
  },
  {
    src: sccScreenshot6,
    alt: "Street Cat Clinic add trapper form with fields for name, contact information, address, and signature upload.",
    title: "Add New Trapper – Registration Form",
    caption:
      "Admins can onboard new trappers using a simple registration form that captures all necessary contact details and verifies eligibility for TIP participation. Trapper info and signatures are used for filling out and signing the auto-generated MDAS TIP forms.",
  },
  {
    src: sccScreenshot7,
    alt: "Street Cat Clinic TIP forms page with filters for month and year, and batch export options.",
    title: "TIP Forms – Filtered and Export View",
    caption:
      "The TIP Forms page allows staff to filter by date and export multiple MDAS TIP PDFs at once, streamlining monthly reporting and compliance tasks.",
  },
  {
    src: sccScreenshot8,
    alt: "Street Cat Clinic TIP forms table view showing list of generated PDF files and batch download options.",
    title: "TIP Forms – Batch Management",
    caption:
      "Staff can browse, filter, and batch-download generated MDAS TIP forms directly from the web interface for recordkeeping and submission.",
  },
  {
    src: sccScreenshot9,
    alt: "Street Cat Clinic user profile page displaying account information and password reset option.",
    title: "User Profile – Account Management",
    caption:
      "Each user has access to a profile section with role-based details, contact information, and secure password reset functionality.",
  },
  {
    src: sccScreenshot10,
    alt: "Street Cat Clinic records page displaying detailed patient information with TIP qualification and outcome status.",
    title: "Records Dashboard – Patient Details",
    caption:
      "The Records dashboard consolidates patient data, vaccination history, outcomes, and TIP qualification status into a unified, easy-to-review layout.",
  },
  {
    src: sccScreenshot11,
    alt: "Street Cat Clinic records filter interface with month and year filters for viewing cat entries by intake date.",
    title: "Records Dashboard – Search and Filter",
    caption:
      "Staff can quickly filter records by date range, trapper, or service type, making data retrieval fast and efficient for reporting and audits. Records can also be batch exported for external storage.",
  },
];

export const mmDesktopScreenshots: Screenshot[] = [
  {
    src: mmScreenshot2,
    alt: "MeowMax appointments manager showing daily TNVR and Foster breakdown with capacity bars.",
    title: "Appointments Manager — Daily Overview",
    caption:
      "A single view of TNVR and foster bookings for the selected day, with live capacity indicators and quick access to each trapper’s slots.",
  },
  {
    src: mmScreenshot3,
    alt: "MeowMax manager view showing appointment details with notes and Release controls.",
    title: "Manage Appointments — Details & Release",
    caption:
      "Drill into any trapper to review notes and release individual appointments directly from the manager panel.",
  },
  {
    src: mmScreenshot4,
    alt: "MeowMax modal to create a new appointment from the manager dashboard with date, trapper, and slot inputs.",
    title: "Create Appointment — Book on Behalf",
    caption:
      "Admins can book appointments on behalf of any trapper, selecting the date and allocating TNVR or foster slots from the same screen.",
  },
  {
    src: mmScreenshot5,
    alt: "MeowMax edit capacity modal for adjusting TNVR or Foster limits for a specific date.",
    title: "Edit Capacity — Adjust Daily Limits",
    caption:
      "Fine-tune daily TNVR or foster capacity in seconds to reflect real-time clinic availability.",
  },
  {
    src: mmScreenshot1,
    alt: "MeowMax accounts manager dashboard with user details, performance metrics, and searchable table.",
    title: "Accounts Manager — Admin Dashboard",
    caption:
      "Centralized admin tooling for user records, performance metrics, and regional filters across the trappers network.",
  },
];

export const mmMobileScreenshots: Screenshot[] = [
  {
    src: mmMob1,
    alt: "MeowMax mobile home screen showing upcoming TNVR and Foster appointments and a Book Appointment button.",
    title: "Home — Upcoming At-a-Glance",
    caption:
      "A lightweight dashboard surfaces the next TNVR and foster counts with a clear call to book new appointments.",
  },
  {
    src: mmMob2,
    alt: "MeowMax mobile calendar with TNVR and Foster slot inputs and optional notes field.",
    title: "Book Appointment — Calendar & Slots",
    caption:
      "Pick a date and allocate TNVR/Foster slots with live capacity bars and optional visit notes.",
  },
  {
    src: mmMob3,
    alt: "MeowMax confirmation modal showing date, clinic address, and booked slot totals.",
    title: "Confirmation — Appointments Booked",
    caption:
      "After booking, a confirmation summarizes the day, location, and slot totals for quick verification.",
  },
  {
    src: mmMob4,
    alt: "MeowMax mobile Upcoming Appointments view with expandable day cards.",
    title: "Appointments — Upcoming",
    caption:
      "Expandable cards organize daily TNVR and foster bookings so trappers can scan what’s next.",
  },
  {
    src: mmMob5,
    alt: "MeowMax appointment details card with notes and a Release Appointment action.",
    title: "Appointment Details — Notes & Release",
    caption:
      "Drill into a single booking to review notes and release it if plans change.",
  },
  {
    src: mmMob6,
    alt: "MeowMax upcoming appointments list with a Release All button for the selected date.",
    title: "Bulk Actions — Release All",
    caption:
      "When needed, release every appointment for a date with one action from the Upcoming list.",
  },
  {
    src: mmMob7,
    alt: "MeowMax modal asking to confirm releasing all appointments for a selected date.",
    title: "Confirm Bulk Release",
    caption:
      "A safety confirmation prevents accidental cancellations when releasing appointments.",
  },
  {
    src: mmMob8,
    alt: "MeowMax booking calendar showing MeowMaxed message that all slots are fully booked.",
    title: "Fully Booked — MeowMaxed",
    caption:
      "If a day reaches capacity, the app clearly communicates that no more slots are available.",
  },
  {
    src: mmMob9,
    alt: "MeowMax Appointments History tab listing previous TNVR counts by date.",
    title: "Appointments — History",
    caption:
      "Look back at previous TNVR/foster sessions to track participation over time.",
  },
  {
    src: mmMob10,
    alt: "MeowMax user profile with contact info, region, and appointment metrics.",
    title: "Profile — Trapper Information",
    caption:
      "Profile centralizes contact details, region, language, and booking metrics with quick access to edit.",
  },
];

export const sbDesktopScreenshots: Screenshot[] = [
  {
    src: sbDashboard,
    alt: "SolidBooks dashboard showing amounts owed, overdue and due soon, and each bank account's balance compared with the books.",
    title: "Dashboard: receivables and bank versus books",
    caption: "What is owed, overdue and due soon, with every bank account compared to the books and each difference explained in plain words.",
  },
  {
    src: sbInvoices,
    alt: "SolidBooks invoice list with unsent, sent and overdue invoices, their due dates, totals and amounts due.",
    title: "Invoices: status at a glance",
    caption: "Unpaid, draft and all invoices, with overdue amounts called out and a payment recorded from any row.",
  },
  {
    src: sbInvoiceEditor,
    alt: "SolidBooks invoice editor with the customer, payment terms and line items priced by hours and rate.",
    title: "Invoice editor",
    caption: "Items come from the catalog with hours and rates; terms set the due date; the invoice can be previewed before it is approved.",
  },
  {
    src: sbInvoiceHistory,
    alt: "SolidBooks invoice page showing when it was created and sent, the customer's private link and the email delivery record.",
    title: "Invoice history and customer link",
    caption: "Every invoice keeps its revisions, the PDF exactly as the customer received it, a private View & Pay link and a record of each email.",
  },
  {
    src: sbEstimateBillingPlan,
    alt: "SolidBooks accepted estimate with line items and a billing plan showing how much has been invoiced and collected.",
    title: "Estimates and Billing Plans",
    caption: "An accepted estimate is billed in milestones, with a running view of what has been collected, invoiced and left to invoice.",
  },
  {
    src: sbRecurringSchedule,
    alt: "SolidBooks recurring invoice editor with the schedule, what happens when an invoice is generated and how it is paid.",
    title: "Recurring invoices",
    caption: "A schedule states how often an invoice is created, whether it is approved and emailed automatically, and how the customer pays.",
  },
  {
    src: sbRecurringPreview,
    alt: "SolidBooks preview of the email, invoice page and PDF a recurring schedule will send to the customer.",
    title: "Preview what the customer receives",
    caption: "Before anything is billed, the exact email, invoice page and PDF can be read as the customer will see them.",
  },
  {
    src: sbCardAuthorization,
    alt: "Customer page for authorizing automatic card payments, with the amount, timing and plain-language terms.",
    title: "Customer-authorized automatic payment",
    caption: "Customers opt in to automatic card payments on a page that states the amount, the timing and how to change or cancel.",
  },
  {
    src: sbPaymentPage,
    alt: "Customer payment page for an invoice, with the amount due, bank transfer details and a card option.",
    title: "Customer payment page",
    caption: "Each invoice has a private page where the customer sees what is due, downloads the PDF and pays by bank transfer or card.",
  },
  {
    src: sbBankReview,
    alt: "SolidBooks bank transactions with suggested matches, confidence levels and the reason for each suggestion.",
    title: "Bank transactions, matched",
    caption: "Bank transactions arrive daily and are kept as the bank sent them. Matches are suggested with their reasons, and nothing posts until it is confirmed.",
  },
  {
    src: sbProfitAndLoss,
    alt: "SolidBooks Profit and Loss report with income and expense accounts and a notice about transactions not yet reviewed.",
    title: "Profit & Loss",
    caption: "Reports come straight from the books, and say what has not been reviewed yet before the figures are relied on.",
  },
  {
    src: sbBalanceSheet,
    alt: "SolidBooks Balance Sheet listing cash and bank accounts, accounts receivable and total assets.",
    title: "Balance Sheet",
    caption: "Assets, liabilities and equity as of any date, computed from the same entries as every other report.",
  },
];

export const sbMobileScreenshots: Screenshot[] = [
  {
    src: sbMobilePaymentPage,
    alt: "Customer payment page on a phone, showing the invoice amount due and the choice of bank transfer or card.",
    title: "Paying an invoice on a phone",
    caption: "The payment page is designed for a phone: the amount, the due date and the ways to pay, without signing in.",
  },
  {
    src: sbMobileDashboard,
    alt: "SolidBooks dashboard on a phone with amounts owed, overdue and due in the next 30 days.",
    title: "The dashboard on a phone",
    caption: "The same figures as the desktop, arranged for a small screen.",
  },
];
