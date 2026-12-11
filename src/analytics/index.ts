// Public API of the analytics facade. Components import from here only.
export { track, trackPageView, setAnalyticsConsent, analyticsActive } from "./analytics";
export type { AnalyticsEvents, AnalyticsEventName } from "./events";
export { AnalyticsRuntime } from "./AnalyticsRuntime";
