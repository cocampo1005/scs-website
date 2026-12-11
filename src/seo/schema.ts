// Structured data (JSON-LD) as one connected graph per page. The business and
// the website are defined once, under stable @ids that every page and case
// study points to, so search engines see a single, consistent entity. Only
// facts that are on the site are stated: no ratings, prices, addresses,
// founding dates or other claims.
import { CONTACT, SOCIAL_LINKS } from "../content/site";
import { SERVICES } from "../content/services";
import { workPath } from "../content/work";
import type { CaseStudy } from "../content/types";
import { LANGUAGE, LEGAL_NAME, LOGO_PATH, ORIGIN, SERVICE_AREA, SITE_NAME, absoluteUrl } from "../constants/seo";
import type { PageMeta } from "./pages";

type Node = Record<string, unknown>;

export const IDS = {
  organization: `${ORIGIN}/#organization`,
  website: `${ORIGIN}/#website`,
  service: (id: string) => `${ORIGIN}/services#${id}`,
  page: (path: string) => `${absoluteUrl(path)}#webpage`,
  breadcrumb: (path: string) => `${absoluteUrl(path)}#breadcrumb`,
  caseStudy: (slug: string) => `${absoluteUrl(workPath(slug))}#case-study`,
};

/**
 * The business. Organization rather than a LocalBusiness type: Google requires
 * a street address for those, and this service-area business publishes none.
 */
export function organization(): Node {
  return {
    "@type": "Organization",
    "@id": IDS.organization,
    name: SITE_NAME,
    legalName: LEGAL_NAME,
    url: `${ORIGIN}/`,
    logo: { "@type": "ImageObject", url: absoluteUrl(LOGO_PATH) },
    image: absoluteUrl("/og-default.jpg"),
    description:
      "Custom software development for businesses: purpose-built web applications designed around each client's processes, plus custom-coded business websites.",
    email: CONTACT.email,
    telephone: CONTACT.phoneE164,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "sales",
      email: CONTACT.email,
      telephone: CONTACT.phoneE164,
      availableLanguage: ["English"],
    },
    areaServed: [
      { "@type": "AdministrativeArea", name: SERVICE_AREA.region },
      ...SERVICE_AREA.places.map((name) => ({ "@type": "Place", name })),
      { "@type": "Country", name: SERVICE_AREA.remote },
    ],
    knowsLanguage: ["en"],
    sameAs: SOCIAL_LINKS.map((s) => s.url),
    // Named here too, so pages without the Service nodes still say what is offered
    makesOffer: SERVICES.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", "@id": IDS.service(s.id), name: s.title } })),
  };
}

export function website(): Node {
  return {
    "@type": "WebSite",
    "@id": IDS.website,
    url: `${ORIGIN}/`,
    name: SITE_NAME,
    inLanguage: LANGUAGE,
    publisher: { "@id": IDS.organization },
  };
}

/** The two services the business offers */
export function services(): Node[] {
  return SERVICES.map((s) => ({
    "@type": "Service",
    "@id": IDS.service(s.id),
    name: s.title,
    description: s.description,
    url: IDS.service(s.id),
    serviceType: s.title,
    provider: { "@id": IDS.organization },
    areaServed: { "@type": "AdministrativeArea", name: SERVICE_AREA.region },
  }));
}

export type Crumb = { name: string; path: string };

export function breadcrumb(path: string, crumbs: readonly Crumb[]): Node {
  return {
    "@type": "BreadcrumbList",
    "@id": IDS.breadcrumb(path),
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: absoluteUrl(c.path) })),
  };
}

/** The page itself, tied to the website and, when given, its breadcrumb and main subject */
export function webPage(meta: PageMeta, extra: { breadcrumb?: boolean; mainEntity?: string; about?: string } = {}): Node {
  return {
    "@type": meta.pageType ?? "WebPage",
    "@id": IDS.page(meta.path),
    url: absoluteUrl(meta.path),
    name: meta.title,
    description: meta.description,
    inLanguage: LANGUAGE,
    isPartOf: { "@id": IDS.website },
    about: { "@id": extra.about ?? IDS.organization },
    ...(meta.image ? { primaryImageOfPage: { "@type": "ImageObject", url: absoluteUrl(meta.image.url) } } : {}),
    ...(extra.breadcrumb ? { breadcrumb: { "@id": IDS.breadcrumb(meta.path) } } : {}),
    ...(extra.mainEntity ? { mainEntity: { "@id": extra.mainEntity } } : {}),
  };
}

/** A case study: a CreativeWork by the business for its client, with its technologies */
export function caseStudy(study: CaseStudy): Node {
  return {
    "@type": "CreativeWork",
    "@id": IDS.caseStudy(study.slug),
    name: study.name,
    headline: study.title,
    description: study.summary,
    url: absoluteUrl(workPath(study.slug)),
    image: absoluteUrl(`/og/work/${study.slug}.jpg`),
    creator: { "@id": IDS.organization },
    // Our own product (SolidBooks) has no separate client
    ...(study.client && study.client !== study.name ? { sourceOrganization: { "@type": "Organization", name: study.client } } : {}),
    about: { "@id": IDS.service(study.kind === "website" ? "websites" : "custom") },
    keywords: study.tech.join(", "),
    ...(study.links?.[0] ? { sameAs: study.links[0].url } : {}),
  };
}

/** A list of the case studies, for the work page */
export function caseStudyList(path: string, studies: readonly CaseStudy[]): Node {
  return {
    "@type": "ItemList",
    "@id": `${absoluteUrl(path)}#case-studies`,
    itemListElement: studies.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: { "@type": "CreativeWork", "@id": IDS.caseStudy(c.slug), name: c.name, url: absoluteUrl(workPath(c.slug)) },
    })),
  };
}

/** The whole graph for a page: business and website first, then the page's own nodes */
export function graph(...nodes: Node[]): Record<string, unknown> {
  return { "@context": "https://schema.org", "@graph": [organization(), website(), ...nodes] };
}
