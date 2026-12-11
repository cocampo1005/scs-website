// Titles, descriptions and social images for every page, in one place. Pages
// pass their entry to <SEO>; the build prerenders the same tags into each
// page's HTML. A test checks every route has unique, well-formed metadata.
import type { OgImage } from "../constants/seo";
import type { CaseStudy } from "../content/types";
import { workPath } from "../content/work";
import type { TOP_LEVEL_PATHS } from "../routes";

/** schema.org type of the page itself (src/seo/schema.ts) */
export type PageType = "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage";

export type PageMeta = {
  path: string;
  /** Shown before " | Solid Code Solutions"; keep the whole title under ~65 characters */
  title: string;
  /** 70–160 characters; describes what is on the page */
  description: string;
  pageType?: PageType;
  ogType?: "website" | "article";
  image?: OgImage;
  /** Kept out of search results and the sitemap */
  noindex?: boolean;
  /** Use `title` as the whole <title>, without the site name appended */
  exactTitle?: boolean;
};

type TopLevelPath = (typeof TOP_LEVEL_PATHS)[number];

export const PAGE_META: Record<TopLevelPath, PageMeta> = {
  "/": {
    path: "/",
    title: "Custom Software Development in South Florida",
    description:
      "Solid Code Solutions designs and builds custom software for businesses in South Florida and beyond: records systems, scheduling, portals, finance tools, dashboards and the websites to go with them.",
  },
  "/services": {
    path: "/services",
    title: "Custom Software & Website Development Services",
    description:
      "Custom software development designed around your processes, from records systems and scheduling to portals, finance tools and dashboards, plus custom-coded websites with real functionality built in.",
  },
  "/work": {
    path: "/work",
    title: "Case Studies: Custom Software & Websites",
    description:
      "Custom software in daily use, from a clinic records platform and a scheduling platform to our own financial management system, plus custom-coded websites with live data, portals and guided forms.",
    pageType: "CollectionPage",
  },
  "/about": {
    path: "/about",
    title: "About Solid Code Solutions",
    exactTitle: true,
    description:
      "A South Florida software company that builds custom applications around each business's people and processes, for local and remote clients, guided by the SOLID principles.",
    pageType: "AboutPage",
  },
  "/contact": {
    path: "/contact",
    title: "Contact Us About Your Software Project",
    description:
      "Tell Solid Code Solutions about the project, problem or idea you have in mind. Reach us through the form, by email or by phone; we work with businesses in South Florida and remotely.",
    pageType: "ContactPage",
  },
  "/privacy": {
    path: "/privacy",
    title: "Privacy Policy",
    description:
      "What information the Solid Code Solutions website collects, how the contact form is protected, which analytics run only with your consent, and how to reach us about your data.",
  },
  "/terms": {
    path: "/terms",
    title: "Terms of Service",
    description: "The terms for using the Solid Code Solutions website, its content and its contact form.",
  },
};

/** The social preview generated for each case study (scripts/og-images.mjs) */
export const caseStudyOgImage = (study: Pick<CaseStudy, "slug" | "name">): OgImage => ({
  url: `/og/work/${study.slug}.jpg`,
  width: 1200,
  height: 630,
  alt: `${study.name}: a project by Solid Code Solutions`,
});

export function caseStudyMeta(study: CaseStudy): PageMeta {
  return {
    path: workPath(study.slug),
    title: study.seo.title,
    description: study.seo.description,
    ogType: "article",
    image: caseStudyOgImage(study),
  };
}

export const NOT_FOUND_META: PageMeta = {
  path: "/404",
  title: "Page not found",
  description: "The page you were looking for does not exist. Find custom software services, case studies and contact details from the Solid Code Solutions home page.",
  noindex: true,
};
