import { useRef, type PointerEvent } from "react";
import { useReducedMotion } from "../hooks/useMediaQuery";
import { BlockField } from "./BlockField";
import { ArrowIcon, LinkButton } from "./ui/Button";
import { Container, Eyebrow } from "./ui/Section";
import { useInView } from "../hooks/useInView";
import "./closing-cta.css";

// The pointer spotlight is written straight to CSS variables: no state, no re-render
function trackPointer(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
  e.currentTarget.dataset.pointer = "true";
}

/**
 * The closing invitation at the end of most pages: a full-width panel whose
 * engineering grid lights up under the pointer and fills with pieces that
 * snap into its cells, with two actions.
 */
export function ClosingCta({
  eyebrow = "Let's build your solution",
  title = "What could your business accomplish with software built just for it?",
  text = "Whether you have a complete idea or simply a problem you'd like to solve, let's explore what the right application could look like for your business.",
  primary = { label: "Discuss your project", to: "/contact" },
  secondary = { label: "Explore our work", to: "/work" },
}: {
  eyebrow?: string;
  title?: string;
  text?: string;
  primary?: { label: string; to: string };
  secondary?: { label: string; to: string } | null;
}) {
  const reducedMotion = Boolean(useReducedMotion());
  const [ref, inView] = useInView<HTMLElement>();
  const panelRef = useRef<HTMLDivElement>(null);
  return (
    <section ref={ref} aria-labelledby="cta-heading" className="pb-16 md:pb-24 lg:pb-[100px]">
      <Container>
        <div
          ref={panelRef}
          className="cta-panel relative isolate overflow-hidden rounded-[var(--radius-tile)] border border-[rgb(232_121_249/0.3)] px-5 py-14 text-center sm:px-10 sm:py-20 lg:py-24"
          onPointerMove={reducedMotion ? undefined : trackPointer}
          onPointerLeave={(e) => {
            e.currentTarget.dataset.pointer = "false";
          }}
        >
          <div aria-hidden="true" className="cta-glow absolute inset-0 -z-10" />
          <div aria-hidden="true" className="grid-motif absolute inset-0 -z-10 opacity-60 [mask-image:radial-gradient(ellipse_70%_90%_at_50%_50%,#000,transparent)]" />
          {/* The same grid, lit in a patch around the pointer */}
          <div aria-hidden="true" className="cta-grid-lit grid-motif absolute inset-0 -z-10" />
          <BlockField hostRef={panelRef} active={inView && !reducedMotion} still={inView && reducedMotion} className="cta-blocks absolute inset-0 h-full w-full" />
          <div className="relative mx-auto flex max-w-[760px] flex-col items-center gap-5">
            <Eyebrow rule tone="fuchsia">
              {eyebrow}
            </Eyebrow>
            <h2 id="cta-heading" className="display m-0 text-[30px] leading-[1.08] sm:text-[40px] lg:text-[48px]">
              {title}
            </h2>
            <p className="m-0 max-w-[600px] text-base leading-relaxed text-ink-muted sm:text-lg">{text}</p>
            <div className="mt-3 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
              <LinkButton to={primary.to} cta="closing_primary" ctaLocation="closing">
                {primary.label} <ArrowIcon />
              </LinkButton>
              {secondary && (
                <LinkButton to={secondary.to} variant="secondary" cta="closing_secondary" ctaLocation="closing">
                  {secondary.label}
                </LinkButton>
              )}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
