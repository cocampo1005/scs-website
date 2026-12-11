import { createRef } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TurnstileOptions } from "../../utils/turnstile";
import { TurnstileWidget, type TurnstileHandle } from "./TurnstileWidget";

// Vitest runs in Vite's dev mode, so the site key falls back to Cloudflare's test key
const TEST_KEY = "1x00000000000000000000AA";
const SCRIPT = 'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]';

/** A stand-in for window.turnstile that records what the component asks of it */
function installTurnstile() {
  const api = {
    options: undefined as TurnstileOptions | undefined,
    render: vi.fn((_el: HTMLElement, options: TurnstileOptions) => {
      api.options = options;
      return "widget-1";
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  window.turnstile = api;
  return api;
}

afterEach(() => {
  delete window.turnstile;
  document.querySelectorAll(SCRIPT).forEach((s) => s.remove());
  vi.unstubAllEnvs();
});

describe("TurnstileWidget", () => {
  it("renders Cloudflare's widget for the contact action, in the dark theme", async () => {
    const api = installTurnstile();
    render(<TurnstileWidget onToken={() => {}} />);

    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
    expect(api.render.mock.calls[0]![0]).toBe(screen.getByTestId("turnstile"));
    expect(api.options).toMatchObject({
      sitekey: TEST_KEY,
      action: "contact",
      theme: "dark",
      // Cloudflare's own box stays hidden unless it needs the visitor to act
      appearance: "interaction-only",
      "refresh-expired": "auto",
      "response-field": false,
    });
    expect(screen.getByRole("group", { name: "Security check" })).toBeInTheDocument();
  });

  it("reports the token, and withdraws it when it expires or the check fails", async () => {
    const api = installTurnstile();
    const onToken = vi.fn();
    render(<TurnstileWidget onToken={onToken} />);
    await waitFor(() => expect(api.options).toBeDefined());

    act(() => api.options!.callback!("token-abc"));
    expect(onToken).toHaveBeenLastCalledWith("token-abc");

    act(() => api.options!["expired-callback"]!());
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("status")).toHaveTextContent("The security check expired and is being refreshed.");

    act(() => api.options!.callback!("token-def"));
    expect(onToken).toHaveBeenLastCalledWith("token-def");
    expect(screen.getByRole("status")).toHaveTextContent("Verified");

    let handled: boolean | void;
    act(() => {
      handled = api.options!["error-callback"]!("300030");
    });
    expect(handled!).toBe(true);
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("status")).toHaveTextContent("The security check didn't complete.");
  });

  it("offers a retry and the email address when the check fails", async () => {
    const api = installTurnstile();
    render(<TurnstileWidget onToken={() => {}} />);
    await waitFor(() => expect(api.options).toBeDefined());
    act(() => api.options!["timeout-callback"]!());

    expect(screen.getByRole("link", { name: "christian@solidcodesolutionsllc.com" })).toHaveAttribute("href", "mailto:christian@solidcodesolutionsllc.com");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(api.reset).toHaveBeenCalledWith("widget-1");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("lets the form reset it, which discards the spent token", async () => {
    const api = installTurnstile();
    const onToken = vi.fn();
    const ref = createRef<TurnstileHandle>();
    render(<TurnstileWidget ref={ref} onToken={onToken} />);
    await waitFor(() => expect(api.options).toBeDefined());
    act(() => api.options!.callback!("token-abc"));

    act(() => ref.current!.reset());
    expect(api.reset).toHaveBeenCalledWith("widget-1");
    expect(onToken).toHaveBeenLastCalledWith(null);
  });

  it("shows the form's own message until a token arrives", async () => {
    const api = installTurnstile();
    const { rerender } = render(<TurnstileWidget onToken={() => {}} error="Please wait for the security check to finish, then send again." />);
    await waitFor(() => expect(api.options).toBeDefined());
    expect(screen.getByRole("status")).toHaveTextContent("Checking your browser…");
    expect(screen.getByText(/Please wait for the security check to finish/)).toBeInTheDocument();

    act(() => api.options!.callback!("token-abc"));
    rerender(<TurnstileWidget onToken={() => {}} error="Please wait for the security check to finish, then send again." />);
    expect(screen.queryByText(/Please wait for the security check to finish/)).toBeNull();
  });

  it("shows Cloudflare's widget, and says so, only when a challenge needs the visitor", async () => {
    const api = installTurnstile();
    render(<TurnstileWidget onToken={() => {}} />);
    await waitFor(() => expect(api.options).toBeDefined());

    act(() => api.options!["before-interactive-callback"]!());
    expect(screen.getByRole("status")).toHaveTextContent("Please complete the check below.");
    act(() => api.options!["after-interactive-callback"]!());
    expect(screen.getByRole("status")).toHaveTextContent("Checking your browser…");
    act(() => api.options!.callback!("token-abc"));
    expect(screen.getByRole("status")).toHaveTextContent("Verified");
  });

  it("removes the widget when the page is left", async () => {
    const api = installTurnstile();
    const { unmount } = render(<TurnstileWidget onToken={() => {}} />);
    await waitFor(() => expect(api.options).toBeDefined());
    unmount();
    expect(api.remove).toHaveBeenCalledWith("widget-1");
  });

  it("loads Cloudflare's script on demand, and says so when it is blocked", async () => {
    render(<TurnstileWidget onToken={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading the security check…");

    const script = document.querySelector<HTMLScriptElement>(SCRIPT)!;
    expect(script.src).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
    act(() => script.dispatchEvent(new Event("error")));

    expect(await screen.findByText(/The security check couldn't load/)).toBeInTheDocument();
    expect(document.querySelector(SCRIPT)).toBeNull();

    // "Try again" requests the script afresh; this time it arrives
    const api = installTurnstile();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
  });

  it("fails closed in a production build that has no site key", () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "");
    const api = installTurnstile();
    render(<TurnstileWidget onToken={() => {}} />);

    expect(screen.getByRole("alert")).toHaveTextContent("The form can't accept messages right now.");
    expect(api.render).not.toHaveBeenCalled();
    expect(document.querySelector(SCRIPT)).toBeNull();
  });

  it("uses the configured site key in production", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", " 0x4AAAAAAA-site-key ");
    const api = installTurnstile();
    render(<TurnstileWidget onToken={() => {}} />);
    await waitFor(() => expect(api.options?.sitekey).toBe("0x4AAAAAAA-site-key"));
  });

  it("prefers the site key the server puts in the page", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "");
    const meta = document.createElement("meta");
    meta.name = "scs-turnstile-site-key";
    meta.content = "0x4AAAAAAA-served-key";
    document.head.appendChild(meta);
    try {
      const api = installTurnstile();
      render(<TurnstileWidget onToken={() => {}} />);
      await waitFor(() => expect(api.options?.sitekey).toBe("0x4AAAAAAA-served-key"));
    } finally {
      meta.remove();
    }
  });
});
