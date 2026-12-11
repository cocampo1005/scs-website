// Build-time prerender (scripts/prerender.mjs): renders one route of the site to
// HTML with React's own server API, so every page's content and metadata are in
// the initial HTML for crawlers and link previews. The browser then hydrates it
// (src/main.tsx). Never shipped to the browser, so Fast Refresh rules don't apply.
/* eslint-disable react-refresh/only-export-components */
import { StrictMode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { StaticRouter } from "react-router-dom";
import { SiteRoutes } from "./App";

export { PAGE_PATHS } from "./routes";
export { ORIGIN } from "./constants/seo";

/** The app's HTML for `url`, with React's hoisted head tags (title, meta, link) first */
export async function render(url: string): Promise<string> {
  const { prelude } = await prerenderToNodeStream(
    <StrictMode>
      <StaticRouter location={url}>
        <SiteRoutes />
      </StaticRouter>
    </StrictMode>,
  );
  let html = "";
  for await (const chunk of prelude) html += chunk;
  return html;
}
