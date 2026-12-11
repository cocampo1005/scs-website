import { StrictMode } from "react";
import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAnalyticsConsent } from "../analytics";
import { PageViewTracker, TITLE_WAIT_MS } from "../PageViewTracker";
import { gtagEvents, resetAnalytics, serveAnalyticsMeta } from "./helpers";

function Page({ title }: { title: string }) {
  return (
    <>
      <title>{title}</title>
      <PageViewTracker />
    </>
  );
}

const views = () => gtagEvents("page_view").map((e) => e[2] as { page_location: string; page_title: string; page_referrer: string });

function renderRouter(initial = "/") {
  const router = createMemoryRouter(
    [
      { path: "/", element: <Page title="Home | SCS" /> },
      { path: "/work", element: <Page title="Work | SCS" /> },
      { path: "/contact", element: <Page title="Contact | SCS" /> },
    ],
    { initialEntries: [initial] },
  );
  render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
  return router;
}

beforeEach(() => {
  resetAnalytics();
  document.title = "";
  serveAnalyticsMeta();
  setAnalyticsConsent(true);
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
  resetAnalytics();
});

const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(TITLE_WAIT_MS + 50)));

describe("PageViewTracker", () => {
  it("reports the first page once under StrictMode, with its title", async () => {
    renderRouter("/");
    await settle();
    expect(views()).toEqual([{ page_location: "http://localhost:3000/", page_title: "Home | SCS", page_referrer: "" }]);
  });

  it("reports each client-side navigation once, after the new title, and not hash-only changes", async () => {
    const router = renderRouter("/");
    await settle();
    await act(() => router.navigate("/work"));
    await settle();
    await act(() => router.navigate("/work#websites"));
    await settle();
    await act(() => router.navigate("/contact?intent=start-similar&project=meowmax&utm_source=x#form"));
    await settle();
    expect(views()).toEqual([
      { page_location: "http://localhost:3000/", page_title: "Home | SCS", page_referrer: "" },
      // Later pages name the previous page of the visit as their referrer
      { page_location: "http://localhost:3000/work", page_title: "Work | SCS", page_referrer: "http://localhost:3000/" },
      { page_location: "http://localhost:3000/contact?utm_source=x", page_title: "Contact | SCS", page_referrer: "http://localhost:3000/work" },
    ]);
  });

  it("sends nothing without consent, then reports the current page when consent arrives", async () => {
    setAnalyticsConsent(false);
    const router = renderRouter("/");
    await settle();
    await act(() => router.navigate("/work"));
    await settle();
    expect(views()).toEqual([]);
    setAnalyticsConsent(true);
    expect(views()).toEqual([{ page_location: "http://localhost:3000/work", page_title: "Work | SCS", page_referrer: "" }]);
  });
});
