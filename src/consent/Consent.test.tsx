import { render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConsentProvider } from "./ConsentProvider";
import { reloadPage } from "./reload";

vi.mock("./reload", () => ({ reloadPage: vi.fn() }));
import { useConsent } from "./useConsent";
import { CONSENT_KEY, readConsent, writeConsent } from "./consent";
import { clarityCalls, clarityScripts, gtagCalls, gtagScripts, resetAnalytics, serveAnalyticsMeta, TEST_GA4_ID } from "../analytics/__tests__/helpers";

function Footer() {
  const { openSettings, consent } = useConsent();
  return (
    <footer>
      <p>analytics: {String(consent?.analytics ?? "undecided")}</p>
      <button type="button" onClick={openSettings}>
        Privacy settings
      </button>
    </footer>
  );
}

const tree = (
  <MemoryRouter>
    <ConsentProvider>
      <main>
        <h1>Page</h1>
      </main>
      <Footer />
    </ConsentProvider>
  </MemoryRouter>
);
const renderApp = () => render(tree);

const banner = () => screen.queryByRole("region", { name: "Privacy choices" });
const settings = () => screen.queryByRole("dialog", { name: "Choose what this site may use" });
const setGpc = (value: boolean | undefined) => Object.defineProperty(navigator, "globalPrivacyControl", { value, configurable: true });

beforeEach(() => {
  localStorage.clear();
  vi.mocked(reloadPage).mockClear();
  resetAnalytics();
  // Analytics are configured, as in production: only consent stands in the way
  serveAnalyticsMeta();
});
afterEach(() => {
  setGpc(undefined);
  resetAnalytics();
});

describe("consent banner", () => {
  it("is not in the server-rendered HTML (prerender and hydration agree)", () => {
    const html = renderToString(tree);
    expect(html).toContain("Page");
    expect(html).not.toMatch(/Solid privacy|cookie-banner/);
  });

  it("appears after mount with equal Accept and Reject, and loads nothing before a choice", async () => {
    renderApp();
    const dialog = await screen.findByRole("region", { name: "Privacy choices" });
    expect(dialog).toHaveAttribute("aria-describedby", "cookie-banner-text");
    const accept = within(dialog).getByRole("button", { name: "Accept" });
    const reject = within(dialog).getByRole("button", { name: "Reject" });
    expect(accept.className).toBe(reject.className);
    expect(within(dialog).getByRole("button", { name: "Customize" })).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/privacy");
    // The wording names both tools and what they are for
    expect(document.getElementById("cookie-banner-text")).toHaveTextContent(
      "We like building great software, not collecting unnecessary data. With your permission, Google Analytics and Microsoft Clarity help us understand what works and what could work better.",
    );
    // The shield icon is decorative: the heading's name is just its text
    const heading = within(dialog).getByRole("heading", { name: "Solid code. Solid privacy." });
    expect(heading.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    // The banner never takes focus, and comes first in the page for keyboard users
    await new Promise((r) => setTimeout(r, 300));
    expect(document.activeElement).toBe(document.body);
    expect(dialog.compareDocumentPosition(screen.getByRole("main")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(gtagScripts()).toHaveLength(0);
    expect(clarityScripts()).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
    expect(readConsent()).toBeNull();
  });

  it("Reject records the choice, hides the banner and loads nothing", async () => {
    renderApp();
    await userEvent.click(await screen.findByRole("button", { name: "Reject" }));
    // Applied at once; the banner's pieces drop away, then it goes
    expect(readConsent()).toMatchObject({ analytics: false, method: "reject_all" });
    expect(banner()).toHaveAttribute("data-phase", "exit");
    await waitFor(() => expect(banner()).toBeNull());
    expect(gtagScripts()).toHaveLength(0);
    expect(clarityScripts()).toHaveLength(0);
    expect(screen.getByText("analytics: false")).toBeInTheDocument();
  });

  it("assembles after a pause, without delaying anything, and plays the entrance only once", async () => {
    renderApp();
    const region = await screen.findByRole("region", { name: "Privacy choices" });
    expect(region).toHaveAttribute("data-phase", "wait");
    // The pieces are decorative and hidden from assistive technology
    await waitFor(() => expect(region).toHaveAttribute("data-phase", "assemble"), { timeout: 2000 });
    expect(region.querySelector(".consent-assembly")).toHaveAttribute("aria-hidden", "true");
    expect(gtagScripts()).toHaveLength(0);
    await waitFor(() => expect(region).toHaveAttribute("data-phase", "done"), { timeout: 3000 });
    expect(region.querySelector(".consent-assembly")).toBeNull();
    // Customize, then close without choosing: the banner comes back finished
    await userEvent.click(within(region).getByRole("button", { name: "Customize" }));
    await userEvent.keyboard("{Escape}");
    expect(banner()).toHaveAttribute("data-phase", "done");
  });

  it("under reduced motion, shows the finished banner at once and leaves without the falling pieces", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes("reduce") })) as typeof window.matchMedia;
    try {
      renderApp();
      const region = await screen.findByRole("region", { name: "Privacy choices" });
      expect(region).toHaveAttribute("data-phase", "done");
      expect(region.querySelector(".consent-assembly")).toBeNull();
      await userEvent.click(within(region).getByRole("button", { name: "Reject" }));
      expect(banner()).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  }, 10_000);

  it("Accept loads GA4 and Clarity once each", async () => {
    renderApp();
    await userEvent.click(await screen.findByRole("button", { name: "Accept" }));
    // The choice does not wait for the exit animation
    expect(readConsent()).toMatchObject({ analytics: true, method: "accept_all" });
    expect(gtagScripts()).toHaveLength(1);
    expect(clarityScripts()).toHaveLength(1);
    expect(banner()).toHaveAttribute("data-phase", "exit");
    await waitFor(() => expect(banner()).toBeNull());
  });

  it("stays away while a valid choice is stored, and applies it", async () => {
    writeConsent({ analytics: true }, "accept_all");
    renderApp();
    expect(await screen.findByText("analytics: true")).toBeInTheDocument();
    expect(banner()).toBeNull();
    expect(gtagScripts()).toHaveLength(1);
  });

  it("treats a Global Privacy Control signal as a rejection, and says so in the settings", async () => {
    setGpc(true);
    renderApp();
    await screen.findByText("analytics: undecided");
    await new Promise((r) => setTimeout(r, 0));
    expect(banner()).toBeNull();
    expect(gtagScripts()).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Privacy settings" }));
    const dialog = settings()!;
    expect(within(dialog).getByText(/Global Privacy Control signal/)).toBeInTheDocument();
    expect(within(dialog).getByRole("switch", { name: "Analytics" })).not.toBeChecked();
    // While the signal is on, analytics can't be turned on here
    expect(within(dialog).getByRole("switch", { name: "Analytics" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Accept" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save preferences" }));
    expect(JSON.parse(localStorage.getItem(CONSENT_KEY)!)).toMatchObject({ analytics: false, gpc: true });
    expect(gtagScripts()).toHaveLength(0);
  });
});

describe("privacy settings", () => {
  it("opens as a modal, and withdrawing stops analytics: consent denied, ga-disable, Clarity erased, cookies gone", async () => {
    writeConsent({ analytics: true }, "accept_all");
    renderApp();
    await screen.findByText("analytics: true");
    document.cookie = "_ga=GA1.1.1.1; path=/";
    const opener = screen.getByRole("button", { name: "Privacy settings" });
    await userEvent.click(opener);
    const dialog = settings()!;
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const necessary = within(dialog).getByRole("switch", { name: /Strictly necessary/ });
    expect(necessary).toBeChecked();
    expect(necessary).toBeDisabled();
    const analytics = within(dialog).getByRole("switch", { name: "Analytics" });
    expect(analytics).toBeChecked();

    await userEvent.click(analytics);
    expect(analytics).not.toBeChecked();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save preferences" }));
    expect(settings()).toBeNull();
    expect(readConsent()).toMatchObject({ analytics: false, method: "custom" });
    expect(screen.getByText("analytics: false")).toBeInTheDocument();
    expect(gtagCalls().filter((c) => c[0] === "consent").at(-1)).toEqual(["consent", "update", { analytics_storage: "denied" }]);
    expect((window as unknown as Record<string, unknown>)[`ga-disable-${TEST_GA4_ID}`]).toBe(true);
    expect(clarityCalls().at(-1)).toEqual(["consent", false]);
    expect(document.cookie).not.toContain("_ga");
    // The tags had loaded, so the page reloads without them (exactly once)
    expect(reloadPage).toHaveBeenCalledTimes(1);
    expect(opener).toHaveFocus();
  });

  it("does not reload for a rejection made before anything loaded", async () => {
    renderApp();
    await userEvent.click(await screen.findByRole("button", { name: "Reject" }));
    expect(readConsent()).toMatchObject({ analytics: false });
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("traps focus, closes with Escape and returns focus", async () => {
    writeConsent({ analytics: false }, "reject_all");
    renderApp();
    await screen.findByText("analytics: false");
    const opener = screen.getByRole("button", { name: "Privacy settings" });
    await userEvent.click(opener);
    const dialog = settings()!;
    await waitFor(() => expect(within(dialog).getByRole("heading", { name: "Choose what this site may use" })).toHaveFocus());
    for (let i = 0; i < 12; i++) await userEvent.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(settings()).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("Customize from the banner opens the settings with analytics off", async () => {
    renderApp();
    await userEvent.click(await screen.findByRole("button", { name: "Customize" }));
    expect(banner()).toBeNull();
    expect(within(settings()!).getByRole("switch", { name: "Analytics" })).not.toBeChecked();
  });
});
