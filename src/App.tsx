import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import SiteHeader from "./components/layout/SiteHeader";
import SiteFooter from "./components/layout/SiteFooter";
import { ConsentProvider } from "./consent/ConsentProvider";
import { AnalyticsRuntime } from "./analytics";
import Home from "./pages/Home";
import { slugForLegacyKey, workPath } from "./content/work";

// Home ships in the main bundle; other pages load when visited
const Services = lazy(() => import("./pages/Services"));
const Work = lazy(() => import("./pages/Work"));
const CaseStudy = lazy(() => import("./pages/CaseStudy"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const NotFound = lazy(() => import("./pages/NotFound"));

/** Old /projects?case=<key> links (the server answers these with a 301) */
function ProjectsRedirect() {
  const [params] = useSearchParams();
  const slug = slugForLegacyKey(params.get("case"));
  return <Navigate to={slug ? workPath(slug) : "/work"} replace />;
}

// New pages start at the top; hash links are handled by the page
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

// After an in-app navigation the new page settles in. The first page of a
// visit (location key "default") paints at once, so it never delays content.
function RouteFade({ children }: { children: ReactNode }) {
  const { pathname, key } = useLocation();
  return (
    <div key={pathname} className={key === "default" ? undefined : "motion-route-in"}>
      {children}
    </div>
  );
}

/**
 * The site inside a router. The browser wraps it in a BrowserRouter (App,
 * below); the build's prerender wraps it in a StaticRouter for each route
 * (src/entry-prerender.tsx), so both render the same tree.
 */
export function SiteRoutes() {
  return (
    <ConsentProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-lg focus:bg-fuchsia-strong focus:px-4 focus:py-2 focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <ScrollToTop />
      {/* Page views and delegated clicks; nothing is sent without analytics consent */}
      <AnalyticsRuntime />
      <SiteHeader />
      <main id="main" tabIndex={-1} className="min-h-[70svh] outline-none">
        <Suspense fallback={<div className="min-h-screen" />}>
          <RouteFade>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/services" element={<Services />} />
              <Route path="/work" element={<Work />} />
              <Route path="/work/:slug" element={<CaseStudy />} />
              <Route path="/projects" element={<ProjectsRedirect />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </RouteFade>
        </Suspense>
      </main>
      <SiteFooter />
    </ConsentProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SiteRoutes />
    </BrowserRouter>
  );
}
