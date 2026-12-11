import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// The consent banner removed on 10 Dec 2026 stored its choice under this key;
// the current one uses its own (src/consent), so forget the old answer.
try {
  window.localStorage.removeItem("scs:consent");
} catch {
  // Storage blocked: there is nothing to remove
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

// The build prerenders every page (scripts/prerender.mjs). Its head tags are
// marked so they can go before hydrating: <SEO> renders its own, which React
// hoists into <head>, and keeping both would duplicate them. The dev server
// has no prerendered markup, so it renders from scratch.
if (root.firstElementChild) {
  document.head.querySelectorAll("[data-prerendered]").forEach((el) => el.remove());
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
