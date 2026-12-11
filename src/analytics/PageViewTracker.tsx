import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "./analytics";

/** How long to wait for a lazily loaded page to set its title */
export const TITLE_WAIT_MS = 1000;

/**
 * Reports one page_view per route: the first page of the visit and each
 * client-side navigation. It waits until the new page has put its <title> in
 * the head (React hoists it once the page renders, which can follow a lazy
 * chunk), or TITLE_WAIT_MS. Hash-only changes are not new pages; the facade
 * drops repeats (StrictMode, re-renders). Renders nothing.
 */
export function PageViewTracker() {
  const { pathname, search } = useLocation();
  const lastTitle = useRef<string | null>(null);

  useEffect(() => {
    let done = false;
    let observer: MutationObserver | null = null;
    let timer = 0;
    const finish = () => {
      if (done) return;
      done = true;
      observer?.disconnect();
      window.clearTimeout(timer);
      lastTitle.current = document.title;
      trackPageView({ pathname, search, title: document.title });
    };
    const titleReady = () => Boolean(document.title) && document.title !== lastTitle.current;

    if (titleReady()) {
      finish();
      return;
    }
    try {
      observer = new MutationObserver(() => {
        if (titleReady()) finish();
      });
      observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    } catch {
      // No observer: the timeout reports the page
    }
    timer = window.setTimeout(finish, TITLE_WAIT_MS);
    return () => {
      done = true;
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, [pathname, search]);

  return null;
}
