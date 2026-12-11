// Indexable app routes. public/sitemap.xml must list the same paths (checked
// by src/__tests__/seo.test.ts); the Node server reads its pages from it.
import { CASE_STUDIES, workPath } from "./content/work";

export const TOP_LEVEL_PATHS = ["/", "/services", "/work", "/about", "/contact", "/privacy", "/terms"] as const;

export const CASE_STUDY_PATHS = CASE_STUDIES.map((c) => workPath(c.slug));

export const PAGE_PATHS: readonly string[] = [...TOP_LEVEL_PATHS, ...CASE_STUDY_PATHS];
