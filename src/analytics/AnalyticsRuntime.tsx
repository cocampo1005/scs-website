import { useEffect } from "react";
import { installAnalyticsClicks } from "./clicks";
import { PageViewTracker } from "./PageViewTracker";

/**
 * Mounted once inside the router: reports page views and installs the
 * delegated click listener. Renders nothing, so prerendered HTML is unaffected.
 * Nothing is sent without consent (the facade checks every call).
 */
export function AnalyticsRuntime() {
  useEffect(() => installAnalyticsClicks(), []);
  return <PageViewTracker />;
}
