import { DEFAULT_OG_IMAGE, LOCALE, SITE_NAME, absoluteUrl } from "../constants/seo";
import { SOCIAL_LINKS } from "../content/site";
import type { PageMeta } from "../seo/pages";
import { graph, webPage } from "../seo/schema";
import JsonLd from "./JsonLd";

const INDEX = "index, follow, max-snippet:-1, max-image-preview:large";
const NOINDEX = "noindex, follow";
// The X profile's handle, for twitter:site
const X_HANDLE = (() => {
  const handle = SOCIAL_LINKS.find((s) => /x\.com|twitter\.com/.test(s.url))?.url.split("/").pop();
  return handle ? `@${handle}` : undefined;
})();

type SEOProps = {
  /** The page's entry from src/seo/pages.ts */
  meta: PageMeta;
  /** Extra structured-data nodes for this page (the business, website and page nodes are added) */
  schema?: Record<string, unknown>[];
  /** Options for the page node: a breadcrumb in `schema`, the page's main subject */
  page?: Parameters<typeof webPage>[1];
};

/**
 * Title, description, canonical, robots, Open Graph and Twitter tags, plus the
 * page's structured-data graph. React 19 hoists the tags into <head>; the build
 * prerenders the same output into each page's HTML (scripts/prerender.mjs).
 */
export default function SEO({ meta, schema = [], page }: SEOProps) {
  const title = meta.exactTitle ? meta.title : `${meta.title} | ${SITE_NAME}`;
  const url = absoluteUrl(meta.path);
  const image = meta.image ?? DEFAULT_OG_IMAGE;
  const imageUrl = absoluteUrl(image.url);

  return (
    <>
      <title>{title}</title>
      <meta name="description" content={meta.description} />
      <meta name="robots" content={meta.noindex ? NOINDEX : INDEX} />
      {!meta.noindex && <link rel="canonical" href={url} />}

      <meta property="og:type" content={meta.ogType ?? "website"} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content={LOCALE} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={imageUrl} />
      <meta property="og:image:width" content={String(image.width)} />
      <meta property="og:image:height" content={String(image.height)} />
      <meta property="og:image:alt" content={image.alt} />

      <meta name="twitter:card" content="summary_large_image" />
      {X_HANDLE && <meta name="twitter:site" content={X_HANDLE} />}
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={meta.description} />
      <meta name="twitter:image" content={imageUrl} />
      <meta name="twitter:image:alt" content={image.alt} />

      {!meta.noindex && <JsonLd data={graph(webPage({ ...meta, image }, page), ...schema)} />}
    </>
  );
}
