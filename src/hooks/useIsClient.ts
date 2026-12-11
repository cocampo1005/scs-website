import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False while the page is prerendered at build time and during hydration,
 * true from then on in the browser. For values only the browser knows (the
 * page's runtime config, document.body), so the prerendered HTML and the
 * first browser render agree and React never has to discard the server HTML.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
