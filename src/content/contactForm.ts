// The contact form's "What do you need?" choices. They describe the kind of
// project a visitor has in mind, grouped under the two services the business
// offers (content/services.ts): custom software first, websites second.
// The server accepts exactly these ids (server/src/Services.php); keep them in sync.

export type InquiryServiceId =
  | "custom-software"
  | "process-automation"
  | "internal-tools"
  | "dashboards"
  | "integrations"
  | "website"
  | "not-sure";

export type InquiryServiceGroup = {
  /** Omitted for choices that stand on their own */
  label?: string;
  options: readonly { id: InquiryServiceId; label: string }[];
};

export const INQUIRY_SERVICES: readonly InquiryServiceGroup[] = [
  {
    label: "Custom software",
    options: [
      { id: "custom-software", label: "Custom software application" },
      { id: "process-automation", label: "Business process automation" },
      { id: "internal-tools", label: "Internal tools" },
      { id: "dashboards", label: "Dashboards & reporting" },
      { id: "integrations", label: "System integrations" },
    ],
  },
  {
    label: "Websites",
    options: [{ id: "website", label: "Business website" }],
  },
  {
    options: [{ id: "not-sure", label: "Not sure yet" }],
  },
];

export const INQUIRY_SERVICE_IDS: readonly string[] = INQUIRY_SERVICES.flatMap((group) => group.options.map((option) => option.id));
