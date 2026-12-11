import { ArrowUpRight } from "lucide-react";
import type { CaseStudy } from "../../content/types";
import { workPath } from "../../content/work";
import { Tile, type Span } from "../ui/Bento";
import { ArrowIcon, LinkButton } from "../ui/Button";
import { Eyebrow } from "../ui/Section";
import { cn } from "../ui/cn";

/**
 * A website project with two separate actions: read the case study, or open
 * the live site in a new tab. The card itself is not a link, so the two never
 * nest. `compact` is the narrow version used beside the Services copy.
 */
export function WebsiteCard({ study, span = { md: 6, lg: 6 }, compact = false }: { study: CaseStudy; span?: Span; compact?: boolean }) {
  const site = study.links?.[0];
  const headingId = `site-${study.slug}`;
  return (
    <Tile
      as="article"
      aria-labelledby={headingId}
      span={span}
      standalone={compact}
      className={cn("grid", compact ? "gap-4 p-4 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-center sm:p-5" : "sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]")}
    >
      {compact ? (
        <img src={study.cover.src} alt="" loading="lazy" className="screenshot aspect-[16/10] object-cover object-left-top" />
      ) : (
        <div className="overflow-hidden border-line max-sm:border-b sm:border-r">
          <img src={study.cover.src} alt="" loading="lazy" className="aspect-[1.81] h-full w-full object-cover object-left-top" />
        </div>
      )}
      <div className={cn("flex flex-col", compact ? "gap-1.5" : "gap-2 p-5 sm:p-[22px]")}>
        <Eyebrow tone="subtle">{study.category}</Eyebrow>
        <h3 id={headingId} className={cn("display m-0", compact ? "text-lg" : "text-xl sm:text-[22px]")}>
          {study.name}
        </h3>
        <p className="m-0 text-sm leading-relaxed text-ink-muted">{compact ? study.teaser : study.headline}</p>
        <div className={cn("mt-auto flex flex-wrap gap-2", compact ? "pt-2" : "pt-3")}>
          <LinkButton to={workPath(study.slug)} size="sm" variant="secondary" cta="view_case_study" ctaLocation="website_card">
            Case study <ArrowIcon className="size-3.5" />
          </LinkButton>
          {site && (
            <LinkButton to={site.url} external size="sm" variant="quiet">
              Visit site <ArrowUpRight className="size-3.5" aria-hidden />
              <span className="sr-only"> (opens in a new tab)</span>
            </LinkButton>
          )}
        </div>
      </div>
    </Tile>
  );
}
