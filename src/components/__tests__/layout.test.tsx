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
    // No optional cookies are left to configure
    expect(screen.queryByRole("button", { name: /cookie/i })).toBeNull();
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
  it("discloses how the contact form is processed, protected and filtered, with a fixed date", () => {
    inRouter(<Privacy />);
    expect(screen.getByText(/Last updated/)).toHaveTextContent("December 10, 2026");
    // What is collected, why, and that it isn't a marketing sign-up
    expect(screen.getByText(/When you use the contact form, we collect/)).toHaveTextContent("your company or organization and a phone number");
    expect(screen.getByText(/When you use the contact form, we collect/)).toHaveTextContent("Please don’t include passwords");
    expect(screen.getByText(/to respond to your inquiry and to follow up/)).toBeInTheDocument();
    expect(screen.getByText(/does not sign you up for a newsletter or any marketing list/)).toBeInTheDocument();
    expect(screen.queryByText(/EmailJS|does not store information in your browser/)).toBeNull();

    // Where the message goes and who stores it: no claim that providers never hold it
    const delivery = screen.getByText(/The form is processed on our web server/);
    for (const part of ["hosted by Hostinger", "(SMTP)", "Google (Gmail)", "so Google also stores it"]) expect(delivery).toHaveTextContent(part);
    for (const provider of ["Hostinger:", "Google (Gmail):", "Cloudflare:"]) {
      expect(screen.getByText((_, el) => el?.tagName === "LI" && Boolean(el.textContent?.startsWith(provider)))).toBeInTheDocument();
    }

    // Spam prevention, disclosed accurately
    expect(screen.getByRole("heading", { name: "Security check (Cloudflare Turnstile)" })).toBeInTheDocument();
    expect(screen.getByText(/It is loaded only on the contact page/)).toHaveTextContent("We do not send Cloudflare your name, email address or message.");
    expect(screen.getByRole("link", { name: "Turnstile Privacy Addendum" })).toHaveAttribute("href", "https://developers.cloudflare.com/turnstile/reference/turnstile-privacy-addendum/");
    expect(screen.getByText(/one connection and from one email address/)).toHaveTextContent("deleted automatically once they are older than that, the next time the form is used");
    expect(screen.getByText(/checked on our own server against a fixed set of rules/)).toHaveTextContent("No message is discarded because of this check alone.");
    expect(screen.getByText(/To make a privacy request/)).toHaveTextContent("delete an inquiry");
    for (const name of [/^scs:hero-solved/, /^Cloudflare Turnstile/]) expect(screen.getByRole("cell", { name })).toBeInTheDocument();
  });

  it("no longer describes Google Ads or a cookie notice as something the site runs", () => {
    inRouter(<Privacy />);
    expect(screen.getByText(/We no longer use Google Ads/)).toHaveTextContent("The site loads nothing from Google.");
    expect(screen.queryByRole("heading", { name: /Google Ads|consent/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /cookie/i })).toBeNull();
    expect(screen.queryByText(/_gcl_au|gtag|Consent Mode|scs:consent|Accept all/)).toBeNull();
    expect(screen.getByText(/We do not sell or share/)).toHaveTextContent("Global Privacy Control");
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
