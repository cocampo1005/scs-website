// One delegated click listener for the whole document, installed once:
//   - mailto: and tel: links              -> contact_click
//   - "Start a similar project" links      -> start_similar_project
//     (any link to /contact?intent=start-similar)
//   - elements marked data-cta="<id>"      -> cta_click
// The location is the nearest data-cta-location / data-analytics-location
// attribute, else the page path. Links that leave the site are not reported
// here: GA4's enhanced measurement already collects outbound clicks.
import { track } from "./analytics";

function locationOf(el: Element): string {
  const marked = el.closest("[data-cta-location],[data-analytics-location]");
  return marked?.getAttribute("data-cta-location") || marked?.getAttribute("data-analytics-location") || window.location.pathname;
}

export function handleAnalyticsClick(event: MouseEvent) {
  try {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const link = target.closest<HTMLAnchorElement>("a[href]");
    const href = link?.getAttribute("href") ?? "";

    if (link && /^mailto:/i.test(href)) return track("contact_click", { method: "email", cta_location: locationOf(link) });
    if (link && /^tel:/i.test(href)) return track("contact_click", { method: "phone", cta_location: locationOf(link) });

    if (link && href.includes("intent=start-similar")) {
      const url = new URL(href, window.location.origin);
      if (url.origin === window.location.origin) {
        const project = url.searchParams.get("project") ?? "";
        return track("start_similar_project", { project_id: project, cta_location: locationOf(link) });
      }
    }

    const cta = target.closest("[data-cta]");
    const id = cta?.getAttribute("data-cta");
    if (cta && id) track("cta_click", { cta_id: id, cta_location: locationOf(cta) });
  } catch {
    // Never let measurement get in the way of a click
  }
}

let installed = 0;

/** Installs the listener (once, however many callers); returns the uninstaller */
export function installAnalyticsClicks(): () => void {
  if (typeof document === "undefined") return () => {};
  if (installed++ === 0) document.addEventListener("click", handleAnalyticsClick, { capture: true });
  return () => {
    if (--installed === 0) document.removeEventListener("click", handleAnalyticsClick, { capture: true });
  };
}
