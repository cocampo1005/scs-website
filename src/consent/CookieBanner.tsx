import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { Button } from "../components/ui/Button";
import { BannerAssembly } from "./BannerAssembly";
import { ASSEMBLY_MS, BANNER_TIMING, SETTLE_MS } from "./assemblyLayout";

/**
 * Entrance: a short pause, then tetrominoes fall and lock into the banner's
 * shape (assemble), the finished surface blends in over them while the
 * content rises (settle), and the pieces are removed (done). Exit: the
 * banner breaks back into its pieces, which drop off the screen (exit). Under reduced motion, or after
 * the first showing, it starts at done.
 */
type Phase = "wait" | "assemble" | "settle" | "done";

const NEXT: Record<Exclude<Phase, "done">, [Phase, number]> = {
  wait: ["assemble", BANNER_TIMING.delay],
  assemble: ["settle", ASSEMBLY_MS],
  settle: ["done", SETTLE_MS],
};

/** The timing tokens, as custom properties for the CSS in src/styles/motion.css */
const TIMING_VARS = {
  "--consent-fall": `${BANNER_TIMING.fall}ms`,
  "--consent-blend": `${BANNER_TIMING.blend}ms`,
  "--consent-reveal": `${BANNER_TIMING.reveal}ms`,
  "--consent-reveal-step": `${BANNER_TIMING.revealStep}ms`,
  "--consent-reveal-at": `${BANNER_TIMING.revealAt}ms`,
  "--consent-drop": `${BANNER_TIMING.drop}ms`,
} as CSSProperties;

type Props = {
  /** Play the entrance (first showing in this page, motion allowed) */
  intro: boolean;
  /** The visitor chose; the pieces are dropping away (the choice is already applied) */
  leaving: boolean;
  onAccept: () => void;
  onReject: () => void;
  onCustomize: () => void;
};

/**
 * First-visit notice: a compact sheet on phones, a corner card on tablets and
 * a slim bottom bar on desktops. A fixed overlay (no layout shift, no dimming)
 * that never takes focus or blocks the page. Accept and Reject are the same
 * size and style, one click each; nothing optional runs until one is pressed.
 * The animation is decoration only: the consent itself lives in
 * ConsentProvider and never waits for it.
 */
export function CookieBanner({ intro, leaving, onAccept, onReject, onCustomize }: Props) {
  const [phase, setPhase] = useState<Phase>(intro ? "wait" : "done");
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase === "done") return;
    const [next, after] = NEXT[phase];
    const t = window.setTimeout(() => setPhase(next), after);
    return () => window.clearTimeout(t);
  }, [phase]);

  // The pieces are laid out on the banner's real box, measured as each
  // animation starts (the box has its final size even while hidden)
  const animating = phase === "assemble" || leaving;
  useLayoutEffect(() => {
    if (!animating || !boxRef.current) return;
    const { width, height } = boxRef.current.getBoundingClientRect();
    setSize({ width, height });
  }, [animating]);

  const visualPhase = leaving ? "exit" : phase;
  const showPieces = phase === "assemble" || phase === "settle" || leaving;
  const reveal = (i: number) => ({ "--i": i }) as CSSProperties;

  return (
    <section
      aria-label="Privacy choices"
      aria-describedby="cookie-banner-text"
      data-testid="cookie-banner"
      data-phase={visualPhase}
      style={TIMING_VARS}
      className="consent-banner pointer-events-none fixed inset-x-0 bottom-0 z-[55] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] sm:left-5 sm:w-[440px] sm:p-0 lg:left-1/2 lg:w-[min(1180px,calc(100vw-48px))] lg:-translate-x-1/2"
    >
      <div ref={boxRef} className="relative">
        {showPieces && size && <BannerAssembly width={size.width} height={size.height} mode={leaving ? "fall" : "assemble"} />}
        <div
          inert={visualPhase !== "done"}
          className="consent-tile tile tile-feature pointer-events-auto relative z-10 overflow-hidden bg-[linear-gradient(180deg,rgb(27_21_41/0.98),rgb(14_10_22/0.98))] p-4 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)] backdrop-blur-md sm:p-6 lg:px-6 lg:py-4"
        >
          <div aria-hidden="true" className="grid-motif absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_70%_60%_at_100%_0%,#000,transparent)]" />
          <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-8">
            <div className="flex flex-col gap-1.5 lg:flex-1">
              <h2
                id="cookie-banner-heading"
                style={reveal(0)}
                className="consent-reveal display m-0 flex items-center gap-2 text-base sm:gap-2.5 sm:text-xl lg:gap-2 lg:text-base"
              >
                <ShieldCheck aria-hidden="true" strokeWidth={1.75} className="size-[18px] shrink-0 text-fuchsia sm:size-5 lg:size-[18px]" />
                Solid code. Solid privacy.
              </h2>
              <p id="cookie-banner-text" style={reveal(1)} className="consent-reveal m-0 text-[13px] leading-relaxed text-ink-muted sm:text-sm">
                We like building great software, not collecting unnecessary data. With your permission, Google Analytics and Microsoft
                Clarity help us understand what works and what could work better.
              </p>
            </div>
            <div style={reveal(2)} className="consent-reveal flex flex-col gap-2.5 lg:flex-row-reverse lg:items-center lg:gap-4">
              <div className="grid grid-cols-2 gap-2.5 lg:w-[300px]">
                <Button variant="secondary" size="sm" className="sm:min-h-12 lg:min-h-11" onClick={onReject}>
                  Reject
                </Button>
                <Button variant="secondary" size="sm" className="sm:min-h-12 lg:min-h-11" onClick={onAccept}>
                  Accept
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] lg:flex-nowrap lg:justify-end">
                <button
                  type="button"
                  onClick={onCustomize}
                  className="min-h-9 cursor-pointer border-0 bg-transparent p-0 font-sans font-medium text-link underline underline-offset-4 hover:text-white"
                >
                  Customize
                </button>
                <Link to="/privacy" className="inline-flex min-h-9 items-center whitespace-nowrap text-ink-subtle hover:text-white">
                  Privacy policy
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
