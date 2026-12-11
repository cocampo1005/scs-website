import { useEffect, useImperativeHandle, type Ref } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendContactMessage } from "../../utils/contactApi";
import Contact from "../Contact";
import { track } from "../../analytics";

vi.mock("../../utils/contactApi", () => ({ sendContactMessage: vi.fn() }));
const send = vi.mocked(sendContactMessage);

vi.mock("../../analytics", async (orig) => ({ ...(await orig<typeof import("../../analytics")>()), track: vi.fn() }));
const tracked = vi.mocked(track);
const leads = () => tracked.mock.calls.filter(([name]) => name === "generate_lead");
const formErrors = () => tracked.mock.calls.filter(([name]) => name === "contact_form_error").map(([, p]) => (p as { error_type: string }).error_type);

// Stands in for Cloudflare's widget: hands the form a fresh token on mount and
// after every reset, as the real one does. `turnstile.issue = false` models a
// check that hasn't finished.
const turnstile = vi.hoisted(() => ({ issue: true, issued: 0, resets: 0 }));
vi.mock("../../components/contact/TurnstileWidget", () => ({
  TurnstileWidget: ({ onToken, error, ref }: { onToken: (t: string | null) => void; error?: string; ref?: Ref<{ reset: () => void }> }) => {
    const issue = () => onToken(turnstile.issue ? `token-${++turnstile.issued}` : null);
    useImperativeHandle(ref, () => ({
      reset: () => {
        turnstile.resets += 1;
        issue();
      },
    }));
    useEffect(() => {
      issue();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div data-testid="turnstile">{error}</div>;
  },
}));

const renderContact = (url = "/contact") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Contact />
    </MemoryRouter>,
  );

const messageBox = () => screen.getByRole("textbox", { name: /What would you like to build or improve/ });
const serviceSelect = () => screen.getByRole("combobox", { name: /What do you need/ }) as HTMLSelectElement;
const confirmBox = () => screen.getByRole("checkbox", { name: /I'm submitting a service inquiry, not a sales or marketing offer/ });
const sendButton = () => screen.getByRole("button", { name: "Send inquiry" });

async function fillValidForm() {
  await userEvent.type(screen.getByRole("textbox", { name: /^Name/ }), "Jane Doe");
  await userEvent.type(screen.getByRole("textbox", { name: /^Email/ }), "jane@example.com");
  await userEvent.selectOptions(serviceSelect(), "Internal tools");
  await userEvent.type(messageBox(), "We need a booking site.");
  await userEvent.click(confirmBox());
}

beforeEach(() => {
  turnstile.issue = true;
  turnstile.issued = 0;
  turnstile.resets = 0;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Contact page", () => {
  it("shows the email and phone details above the form", () => {
    renderContact();
    expect(screen.getByRole("link", { name: /christian@solidcodesolutionsllc.com/ })).toHaveAttribute("href", "mailto:christian@solidcodesolutionsllc.com");
    expect(screen.getByRole("link", { name: /\+1 \(954\) 559-2944/ })).toHaveAttribute("href", "tel:+19545592944");
    expect(screen.queryByText(/WhatsApp/)).toBeNull();
  });

  it("says what happens after a message is sent, beside the form", () => {
    renderContact();
    expect(screen.getByRole("heading", { level: 2, name: "What happens next" })).toBeInTheDocument();
    for (const step of ["We reply by email", "A short call", "A written proposal"]) {
      expect(screen.getByRole("heading", { level: 3, name: step })).toBeInTheDocument();
    }
  });

  it("shows field errors and does not send an incomplete form", async () => {
    renderContact();
    await userEvent.click(sendButton());
    expect(await screen.findByText("Please enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Please choose what you need help with.")).toBeInTheDocument();
    expect(screen.getByText("Please confirm that your message is about our services.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /^Name/ })).toHaveAttribute("aria-invalid", "true");
    expect(serviceSelect()).toHaveAttribute("aria-describedby", "err-service");
    expect(confirmBox()).toHaveAttribute("aria-invalid", "true");
    expect(send).not.toHaveBeenCalled();
  });

  it("sends the whole inquiry, with the security token, to the contact endpoint", async () => {
    send.mockResolvedValue({ ok: true });
    renderContact();
    await fillValidForm();
    await userEvent.type(screen.getByRole("textbox", { name: /Company or organization/ }), "Rivera Dental");
    await userEvent.click(sendButton());

    expect(await screen.findByText(/we'll be in touch shortly/)).toBeInTheDocument();
    const payload = send.mock.calls[0]![0];
    expect(payload).toMatchObject({
      name: "Jane Doe",
      email: "jane@example.com",
      company: "Rivera Dental",
      service: "internal-tools",
      message: "We need a booking site.",
      phone: null,
      confirm: true,
      turnstileToken: "token-1",
      website: "",
    });
    expect(payload.elapsedMs).toBeGreaterThanOrEqual(0);
    // The form is cleared for a possible next message
    expect(serviceSelect().value).toBe("");
    expect(confirmBox()).not.toBeChecked();
  });

  it("lists custom software work first and websites second", () => {
    renderContact();
    const select = serviceSelect();
    expect([...select.querySelectorAll("optgroup")].map((g) => g.label)).toEqual(["Custom software", "Websites"]);
    expect([...select.options].map((o) => o.textContent)).toEqual([
      "Choose one…",
      "Custom software application",
      "Business process automation",
      "Internal tools",
      "Dashboards & reporting",
      "System integrations",
      "Business website",
      "Not sure yet",
    ]);
    expect(select).toBeRequired();
  });

  it("keeps the phone and company optional, with no extra notices under the confirmation", () => {
    renderContact();
    expect(screen.queryByText(/filtered automatically/)).toBeNull();
    expect(messageBox()).toHaveAttribute("placeholder", "Describe your project, goals, or business challenges...");
    expect(screen.getByRole("textbox", { name: /Company or organization/ })).not.toBeRequired();
    expect(screen.getAllByText("(optional)")).toHaveLength(2);
    expect(screen.queryByRole("textbox", { name: /Tools/ })).toBeNull();
    expect(confirmBox()).toBeRequired();
  });

  it("does not send until the security check has produced a token", async () => {
    turnstile.issue = false;
    renderContact();
    await fillValidForm();
    await userEvent.click(sendButton());

    expect(await screen.findByText("Please wait for the security check to finish, then send again.")).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it("asks for a new token after every attempt, because a token works once", async () => {
    send.mockResolvedValueOnce({ ok: false, error: "verification" }).mockResolvedValueOnce({ ok: true });
    renderContact();
    await fillValidForm();
    await userEvent.click(sendButton());

    expect(await screen.findByText(/couldn't verify your browser/)).toBeInTheDocument();
    expect(turnstile.resets).toBe(1);

    await userEvent.click(sendButton());
    expect(await screen.findByText(/we'll be in touch shortly/)).toBeInTheDocument();
    expect(send.mock.calls.map(([p]) => p.turnstileToken)).toEqual(["token-1", "token-2"]);
    expect(turnstile.resets).toBe(2);
  });

  it("ignores a second submit while the first is still being sent", async () => {
    let finish: (value: { ok: true }) => void = () => {};
    send.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderContact();
    await fillValidForm();
    const form = document.getElementById("form") as HTMLFormElement;

    await userEvent.click(sendButton());
    await waitFor(() => expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled());
    // Enter in a field submits the form even though the button is disabled
    form.requestSubmit();
    form.requestSubmit();
    finish({ ok: true });

    expect(await screen.findByText(/we'll be in touch shortly/)).toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("shows server field errors", async () => {
    send.mockResolvedValue({ ok: false, error: "validation", fields: { message: "Please keep your message under 5,000 characters." } });
    renderContact();
    await fillValidForm();
    await userEvent.click(sendButton());

    expect(await screen.findByText("Please keep your message under 5,000 characters.")).toBeInTheDocument();
    expect(screen.getByText("Please fix the highlighted fields.")).toBeInTheDocument();
    await waitFor(() => expect(messageBox()).toHaveFocus());
  });

  it("keeps everything the visitor typed when a send fails, and announces the problem", async () => {
    send.mockResolvedValue({ ok: false, error: "unavailable" });
    renderContact();
    await fillValidForm();
    await userEvent.click(sendButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(/Couldn't send the message right now/);
    expect(screen.getByRole("textbox", { name: /^Name/ })).toHaveValue("Jane Doe");
    expect(screen.getByRole("textbox", { name: /^Email/ })).toHaveValue("jane@example.com");
    expect(serviceSelect().value).toBe("internal-tools");
    expect(messageBox()).toHaveValue("We need a booking site.");
    expect(confirmBox()).toBeChecked();
  });

  it("links each field to its guidance and its error, and moves focus to the first problem", async () => {
    renderContact();
    expect(messageBox()).toHaveAccessibleDescription("No technical details needed. Please avoid sensitive information.");
    expect(confirmBox()).toHaveAccessibleDescription("");

    await userEvent.type(screen.getByRole("textbox", { name: /^Name/ }), "Jane Doe");
    await userEvent.click(sendButton());

    // Name is fine, so the first problem is the email
    await waitFor(() => expect(screen.getByRole("textbox", { name: /^Email/ })).toHaveFocus());
    expect(screen.getByRole("textbox", { name: /^Email/ })).toHaveAccessibleDescription("Enter a valid email address.");
    expect(messageBox()).toHaveAccessibleDescription(/avoid sensitive information.*Tell us a bit more/s);
    expect(confirmBox()).toHaveAccessibleDescription("Please confirm that your message is about our services.");
    expect(screen.getByRole("alert")).toHaveTextContent("Please fix the highlighted fields.");
  });

  it("states how contact details are used, with a link to the privacy policy, under the button", () => {
    renderContact();
    const notice = screen.getByText(/only use your information to respond to and follow up on your inquiry/);
    expect(notice).toHaveTextContent("We'll only use your information to respond to and follow up on your inquiry. See our Privacy Policy.");
    expect(within(notice).getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    // Below the button, and no extra consent box to tick
    expect(sendButton().compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  });

  it("hides the honeypot from people, keyboards and screen readers, and lets the server judge it", async () => {
    send.mockResolvedValue({ ok: true });
    const { container } = renderContact();
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]')!;

    expect(screen.queryByRole("textbox", { name: /Leave this field empty/ })).toBeNull();
    expect(trap.closest("[aria-hidden='true']")).toHaveAttribute("inert");
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap).toHaveAttribute("autocomplete", "off");
    expect(trap).toHaveAttribute("data-1p-ignore");
    expect(trap).toHaveAttribute("data-lpignore", "true");

    // Autofill can fill it for a real person: the form still sends, and the server decides
    fireEvent.change(trap, { target: { value: "https://autofilled.example" } });
    await fillValidForm();
    await userEvent.click(sendButton());
    await screen.findByText(/we'll be in touch shortly/);
    expect(send.mock.calls[0]![0].website).toBe("https://autofilled.example");
  });

  it("explains the rate limit", async () => {
    send.mockResolvedValue({ ok: false, error: "rate_limited", retryAfter: 1200 });
    renderContact();
    await fillValidForm();
    await userEvent.click(sendButton());
    expect(await screen.findByText(/Too many attempts/)).toBeInTheDocument();
  });

  it("reports nothing to Google when a message is sent", async () => {
    send.mockResolvedValue({ ok: true });
    renderContact();
    await fillValidForm();
    await userEvent.click(sendButton());
    await screen.findByText(/we'll be in touch shortly/);

    const w = window as unknown as { dataLayer?: unknown; gtag?: unknown };
    expect(w.dataLayer).toBeUndefined();
    expect(w.gtag).toBeUndefined();
    expect(document.querySelector('script[src*="google"]')).toBeNull();
  });

  describe("analytics", () => {
    it("reports generate_lead exactly once, only when the server accepted the message, and never the form's contents", async () => {
      send.mockResolvedValueOnce({ ok: false, error: "unavailable" }).mockResolvedValueOnce({ ok: true });
      renderContact();
      await userEvent.click(sendButton());
      await screen.findByText("Please enter your name.");
      expect(leads()).toHaveLength(0);

      await fillValidForm();
      await userEvent.click(sendButton());
      await screen.findByText(/Couldn't send the message right now/);
      expect(leads()).toHaveLength(0);

      await userEvent.click(sendButton());
      await screen.findByText(/we'll be in touch shortly/);
      expect(leads()).toEqual([["generate_lead", { form_id: "contact", lead_source: "contact_form" }]]);
      expect(formErrors()).toEqual(["validation", "unavailable"]);
      expect(JSON.stringify(tracked.mock.calls)).not.toMatch(/Jane|jane@example|booking site/);

      // The resend guard right after a success reports nothing
      await fillValidForm();
      await userEvent.click(sendButton());
      await screen.findByText(/Please wait a moment/);
      expect(leads()).toHaveLength(1);
    });

    it("reports no lead for a double submit, a verification failure, a rate limit or server field errors", async () => {
      let finish: (value: { ok: true }) => void = () => {};
      send
        .mockResolvedValueOnce({ ok: false, error: "verification" })
        .mockResolvedValueOnce({ ok: false, error: "rate_limited" })
        .mockResolvedValueOnce({ ok: false, error: "validation", fields: { message: "Please keep your message under 5,000 characters." } })
        .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      renderContact();
      await fillValidForm();
      await userEvent.click(sendButton());
      await screen.findByText(/couldn't verify your browser/);
      await userEvent.click(sendButton());
      await screen.findByText(/Too many attempts/);
      await userEvent.click(sendButton());
      await screen.findByText("Please keep your message under 5,000 characters.");
      expect(leads()).toHaveLength(0);
      expect(formErrors()).toEqual(["verification", "rate_limited", "validation"]);

      await userEvent.click(sendButton());
      const form = document.getElementById("form") as HTMLFormElement;
      form.requestSubmit();
      form.requestSubmit();
      finish({ ok: true });
      await screen.findByText(/we'll be in touch shortly/);
      expect(leads()).toHaveLength(1);
    });

    it("reports contact_form_start once, on the first focus in the form", async () => {
      renderContact();
      expect(tracked).not.toHaveBeenCalledWith("contact_form_start", expect.anything());
      await userEvent.click(screen.getByRole("textbox", { name: /^Name/ }));
      await userEvent.type(screen.getByRole("textbox", { name: /^Email/ }), "a");
      expect(tracked.mock.calls.filter(([name]) => name === "contact_form_start")).toEqual([["contact_form_start", { form_id: "contact" }]]);
    });

    it("masks the form and the contact details in session recordings", () => {
      renderContact();
      expect(document.getElementById("form")).toHaveAttribute("data-clarity-mask", "true");
      expect(screen.getByRole("link", { name: /christian@solidcodesolutionsllc.com/ })).toHaveAttribute("data-clarity-mask", "true");
      expect(screen.getByRole("link", { name: /\+1 \(954\) 559-2944/ })).toHaveAttribute("data-clarity-mask", "true");
    });
  });

  it("prefills an editable, project-specific message and the service for a similar-project link", async () => {
    renderContact("/contact?intent=start-similar&project=street-cat-clinic&title=Street%20Cat%20Clinic#form");
    const box = messageBox() as HTMLTextAreaElement;
    expect(box.value).toBe(
      "Hello, I'm interested in discussing a custom software project similar to the Street Cat Clinic records management platform. I'd like to learn more about what you could build for our business.",
    );
    expect(serviceSelect().value).toBe("custom-software");
    await userEvent.type(box, " We run a clinic too.");
    expect(box.value).toMatch(/We run a clinic too\.$/);
  });

  it("falls back to the title for an unknown project", () => {
    renderContact("/contact?intent=start-similar&project=unknown&title=Some%20Project");
    expect((messageBox() as HTMLTextAreaElement).value).toMatch(/similar to Some Project/);
    expect(serviceSelect().value).toBe("");
  });

  it("uses a real accordion for the FAQ", async () => {
    renderContact();
    const question = screen.getByRole("button", { name: /Do I need technical specifications/ });
    expect(question).toHaveAttribute("aria-expanded", "false");
    const answer = document.getElementById(question.getAttribute("aria-controls")!);
    expect(answer).toHaveAttribute("inert");
    await userEvent.click(question);
    expect(question).toHaveAttribute("aria-expanded", "true");
    expect(answer).not.toHaveAttribute("inert");
  });
});
