// What the form's "What do you need?" select may send. Server-side copy of
// INQUIRY_SERVICES in src/content/contactForm.ts; a test keeps the ids in sync.

/** id → [label shown in the email, short label for the subject line] */
const OPTIONS = {
  "custom-software": ["Custom software application", "Custom Software"],
  "process-automation": ["Business process automation", "Process Automation"],
  "internal-tools": ["Internal tools", "Internal Tools"],
  dashboards: ["Dashboards & reporting", "Dashboards"],
  integrations: ["System integrations", "System Integrations"],
  website: ["Business website", "Website Development"],
  "not-sure": ["Not sure yet", "General"],
};

/** @param {string} id */
export const isValidService = (id) => Object.hasOwn(OPTIONS, id);

/** @param {string} id */
export const serviceLabel = (id) => (isValidService(id) ? OPTIONS[/** @type {keyof typeof OPTIONS} */ (id)][0] : "");

/** @param {string} id */
export const serviceSubjectLabel = (id) => (isValidService(id) ? OPTIONS[/** @type {keyof typeof OPTIONS} */ (id)][1] : "");

export const SERVICE_IDS = Object.keys(OPTIONS);
