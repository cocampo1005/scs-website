import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import SiteHeader from "../layout/SiteHeader";
import SiteFooter from "../layout/SiteFooter";
import Privacy from "../../pages/Privacy";
import Terms from "../../pages/Terms";
import { Accordion } from "../ui/Accordion";

const inRouter = (ui: ReactElement, url = "/") => render(<MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>);

describe("SiteHeader", () => {
  it("marks the current section and links the primary CTA to contact", () => {
    inRouter(<SiteHeader />, "/services");
    const primary = screen.getByRole("navigation", { name: "Primary" });
    expect(primary.querySelector('[aria-current="page"]')).toHaveTextContent("Services");
    expect(screen.getAllByRole("link", { name: "Discuss your project" })[0]).toHaveAttribute("href", "/contact");
  });

  it("exposes the mobile menu state and hides the collapsed panel", async () => {
    const { container } = inRouter(<SiteHeader />);
    const toggle = screen.getByRole("button", { name: "Open menu" });
    const panel = container.querySelector("#mobile-nav");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveAttribute("hidden");

    await userEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveAttribute("hidden");

    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
  });
});

describe("SiteFooter", () => {
  it("labels each social link with its own network", () => {
    inRouter(<SiteFooter />);
    for (const name of ["LinkedIn", "Instagram", "Facebook", "X (Twitter)"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });

  it("links the two services and the legal pages", () => {
    inRouter(<SiteFooter />);
    for (const id of ["custom", "websites"]) {
      expect(document.querySelector(`a[href="/services#${id}"]`)).not.toBeNull();
    }
    expect(document.querySelector('a[href="/services#automation"]')).toBeNull();
    expect(screen.getByRole("link", { name: /Privacy Policy/ })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: /Terms/ })).toHaveAttribute("href", "/terms");
    // The analytics choice can be changed or withdrawn from every page
    expect(screen.getByRole("button", { name: "Privacy settings" })).toBeInTheDocument();
  });

  it("gives the email and a plain phone number, not WhatsApp", () => {
    inRouter(<SiteFooter />);
    expect(screen.getByRole("link", { name: "christian@solidcodesolutionsllc.com" })).toHaveAttribute("href", "mailto:christian@solidcodesolutionsllc.com");
    expect(screen.getByRole("link", { name: "+1 (954) 559-2944" })).toHaveAttribute("href", "tel:+19545592944");
    expect(screen.queryByText(/WhatsApp/)).toBeNull();
  });
});

describe("Accordion", () => {
  const items = [
    { q: "First?", a: "One." },
    { q: "Second?", a: "Two." },
    { q: "Third?", a: "Three." },
  ];

  it("opens one answer at a time and keeps closed answers inert", async () => {
    render(<Accordion items={items} />);
    const [first, second] = screen.getAllByRole("button");
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(second!.getAttribute("aria-controls")!)).toHaveAttribute("inert");
    await userEvent.click(second!);
    expect(second).toHaveAttribute("aria-expanded", "true");
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById(first!.getAttribute("aria-controls")!)).toHaveAttribute("inert");
    expect(first!.closest("li")).toHaveAttribute("data-open", "false");
    expect(second!.closest("li")).toHaveAttribute("data-open", "true");
  });

  it("moves between questions with the arrow keys", async () => {
    render(<Accordion items={items} />);
    const buttons = screen.getAllByRole("button");
    buttons[0]!.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(buttons[1]).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    expect(buttons[2]).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(buttons[0]).toHaveFocus();
  });
});

describe("Privacy page", () => {
  const text = () => (document.body.textContent ?? "").replace(/\s+/g, " ");

  it("identifies the business and the scope, with a summary and a fixed date", () => {
    inRouter(<Privacy />);
    expect(screen.getByText(/Last updated:/)).toHaveTextContent("December 11, 2026");
    expect(screen.getByRole("heading", { name: "At a glance" })).toBeInTheDocument();
    expect(text()).toContain("based in Florida, United States");
    expect(text()).toContain("we are the “controller”");
    expect(text()).toMatch(/does not cover the software, websites or apps we build for our clients/);
    // The 14 sections, linked from the table of contents
    const toc = screen.getByRole("navigation", { name: "On this page" });
    expect(toc.querySelectorAll("a")).toHaveLength(14);
    for (const a of toc.querySelectorAll("a")) expect(document.getElementById(a.getAttribute("href")!.slice(1))).not.toBeNull();
  });

  it("describes the contact form, its processing and its protections without operational secrets", () => {
    inRouter(<Privacy />);
    expect(text()).toMatch(/you need to give your name, your email address, the kind of help/);
    expect(text()).toMatch(/Your company or organization and a phone number are optional/);
    expect(text()).toContain("Please don’t include passwords");
    expect(text()).toContain("does not sign you up for a newsletter");
    expect(text()).toMatch(/comply with legal obligations, and establish or defend legal claims/);
    // Delivery and storage: Hostinger and Google both hold it; no claim that providers never do
    expect(text()).toMatch(/both Hostinger and Google store it/);
    expect(text()).toMatch(/may keep its own logs and backups/);
    // Security records: pseudonymous, and deletion depends on the next use of the form
    expect(text()).toMatch(/pseudonymous identifiers rather than anonymous/);
    expect(text()).toMatch(/can stay stored for longer than that/);
    expect(text()).toMatch(/isn’t rejected because of that label alone/);
    expect(text()).toMatch(/A message can still be refused/);
    expect(text()).toMatch(/for as long as that provider retains them/);
    // No thresholds, hidden-field or timing details for spammers
    expect(text()).not.toMatch(/hidden field|how quickly|per hour|d+ (messages|requests)|overwritten/);
    for (const link of screen.getAllByRole("link", { name: /Turnstile Privacy Addendum/ })) expect(link).toHaveAttribute("href", "https://www.cloudflare.com/turnstile-privacy-policy/");
  });

  it("describes analytics as they run: consent first, what each tool gets, Microsoft's own use", () => {
    inRouter(<Privacy />);
    expect(screen.getByRole("heading", { name: "5. Analytics and session recordings" })).toBeInTheDocument();
    expect(text()).toMatch(/Neither is loaded until you choose “Accept”/);
    expect(text()).toContain("it is not anonymous");
    expect(text()).toMatch(/never what you wrote or your contact details/);
    expect(text()).toMatch(/Your browser’s connection gives Google your IP address/);
    expect(text()).toMatch(/Google keeps event-level data in our account for 14 months/);
    expect(screen.getByRole("link", { name: /How Google uses information from sites or apps/ })).toHaveAttribute("href", "https://policies.google.com/technologies/partner-sites");
    expect(text()).toMatch(/Heatmaps show/);
    expect(text()).toMatch(/Session recordings replay an individual visit/);
    expect(text()).toMatch(/Masking applies to text, not to what appears inside images or to web addresses/);
    expect(text()).toMatch(/standard session recordings are kept for 30 days/);
    expect(text()).toMatch(/may use it for its own purposes, including improving its products and creating user profiles for purposes that include advertising/);
    expect(screen.getByRole("link", { name: /Microsoft Clarity Terms of Use/ })).toHaveAttribute("href", "https://clarity.microsoft.com/terms");
    // The disclosures the Clarity Terms of Use (section 4.4) ask for
    expect(text()).toMatch(/Microsoft collects or receives this data in part to provide Microsoft Advertising/);
    expect(text()).toMatch(/Microsoft and we each decide independently how we use it/);
    for (const link of screen.getAllByRole("link", { name: /Microsoft Privacy Statement/ })) expect(link).toHaveAttribute("href", "https://privacy.microsoft.com/en-us/privacystatement");
    // CalOPPA: other parties collecting across sites over time
    expect(text()).toMatch(/other parties, namely Google and Microsoft, may collect information about your online activities over time and across different websites/);
  });

  it("explains choices, withdrawal, GPC and Do Not Track consistently with the site", () => {
    inRouter(<Privacy />);
    expect(screen.getAllByRole("button", { name: "Privacy settings" }).length).toBeGreaterThan(0);
    expect(text()).toMatch(/We remember your choice in your browser for 182 days/);
    expect(text()).toMatch(/stop collecting information from that point: the page reloads without them/);
    expect(text()).toMatch(/Withdrawing doesn’t delete information already collected/);
    expect(text()).toMatch(/can’t be turned on while the signal is on, even if you accepted them before/);
    expect(text()).toMatch(/does not respond to the older “Do Not Track”/);
    // Inventory: every entry, with provider and whether consent is needed
    for (const name of [/^scs:consent-v2/, /^scs:hero-solved/, /^Cloudflare Turnstile/, /^_ga, _ga_/, /^_clck, _clsk/, /^_cltk/, /^CLID, ANONCHK/]) {
      expect(screen.getByRole("rowheader", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("columnheader", { name: "Needs consent" })).toBeInTheDocument();
    expect(text()).toContain("Functional (remembers your own action)");
    expect(text()).toContain("also used by Microsoft for its own purposes, including advertising");
  });

  it("makes no blanket claims about selling, sharing, compliance or security", () => {
    inRouter(<Privacy />);
    expect(text()).toMatch(/Some U\.S\. state laws define “selling” and “sharing” broadly/);
    expect(text()).toMatch(/can’t guarantee absolute security/);
    expect(text()).toMatch(/may not immediately remove copies held in our providers’ backups/);
    expect(text()).not.toMatch(/We do none of those|do not sell or share personal information|no advertising or cross-site tracking|fully compliant|GDPR compliant|we are certified/i);
    expect(text()).toMatch(/Solid Code Solutions LLC is not certified under any data transfer framework/);
    expect(text()).toMatch(/We have not independently confirmed how these arrangements apply to each service we use/);
    // Corrections of 11 Dec 2026
    expect(text()).not.toContain("Unlike our other providers");
    expect(text()).not.toContain("No masking is perfect");
    expect(text()).toContain("no technical protection is infallible. Please do not submit passwords, payment information, confidential credentials, or other sensitive personal information through this website.");
    expect(text()).toMatch(/a randomly selected sample of recordings, and heatmap and click data are kept for up to 9 months/);
    expect(text()).toMatch(/does not necessarily limit the other uses Microsoft’s terms allow/);
    expect(text()).toMatch(/intended for adult business and professional audiences, and the website is not directed to minors/);
    expect(text()).toMatch(/If you contact us for an organization, as an employee or representative, our legitimate interest/);
    expect(screen.getByRole("heading", { name: "12. Children’s privacy" })).toBeInTheDocument();
    expect(text()).toMatch(/not directed to children under 13/);
  });
});

describe("Terms page", () => {
  it("restricts the contact form to genuine inquiries, with a fixed date", () => {
    inRouter(<Terms />);
    expect(screen.getByText(/Last updated/)).toHaveTextContent("December 10, 2026");
    expect(screen.getByRole("heading", { name: "Contact Form and Unsolicited Messages" })).toBeInTheDocument();
    expect(screen.getByText(/You agree not to use it to send unsolicited commercial messages/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  });
});
