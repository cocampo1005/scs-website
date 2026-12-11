import { useCallback, useSyncExternalStore } from "react";

/**
 * Whether a media query matches, kept up to date. The prerender and hydration
 * see `false` (the markup was rendered without a window), then the browser's
 * real answer follows straight after hydration.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The visitor asked for less motion; `false` during the prerender and hydration */
export function useReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
