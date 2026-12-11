import { MOTION } from "./tokens";

// Scroll reveals for the whole site: one IntersectionObserver, CSS keyframes
// (src/styles/motion.css) and no React state. An element is hidden only after
// this script has marked it (`data-reveal`), during React's commit and before
// the first paint, so if anything here fails the content simply stays visible.
//
// Elements that enter the viewport in the same frame are staggered in document
// order: a row of three cards on a desktop assembles one after another, while
// the same cards stacked on a phone each appear on their own, with no delay.

export type RevealVariant =
  /** Text: a short rise (headings, copy) */
  | "rise"
  /** Cards: drop into place like a landing block, with a brief lock flash */
  | "drop"
  /** Panels that meet in the middle: from the start or end side, a rise on phones */
  | "slide-start"
  | "slide-end"
  /** Screens and screenshots: painted in from the top */
  | "screen";

let observer: IntersectionObserver | null = null;

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function done(el: HTMLElement) {
  delete el.dataset.reveal;
  delete el.dataset.revealed;
  el.style.removeProperty("--reveal-delay");
}

function show(el: HTMLElement, delay: number) {
  el.style.setProperty("--reveal-delay", `${delay}ms`);
  el.dataset.revealed = "";
  // Hand the element back to its own styles (hover transforms included) once it has landed
  const finish = (e?: AnimationEvent) => {
    if (e && (e.target !== el || e.pseudoElement)) return;
    el.removeEventListener("animationend", finish);
    el.removeEventListener("animationcancel", finish);
    window.clearTimeout(timer);
    done(el);
  };
  el.addEventListener("animationend", finish);
  el.addEventListener("animationcancel", finish);
  // Fallback for a missed animationend; longer than the slowest variant (screen, 700 ms)
  const timer = window.setTimeout(finish, delay + MOTION.duration.reveal + 400);
}

function getObserver() {
  if (observer) return observer;
  observer = new IntersectionObserver(
    (entries) => {
      const entering: HTMLElement[] = [];
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting) entering.push(el);
        // Already scrolled past (a jump to an anchor further down): no animation
        else if (entry.boundingClientRect.bottom < 0) done(el);
        else continue;
        observer!.unobserve(el);
      }
      entering.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      entering.forEach((el, i) => show(el, Math.min(i, MOTION.stagger.maxSteps) * MOTION.stagger.step));
    },
    { rootMargin: "0px 0px -6% 0px" },
  );
  return observer;
}

function watch(els: HTMLElement[], variant: RevealVariant) {
  if (typeof IntersectionObserver === "undefined" || reducedMotion()) return;
  const io = getObserver();
  for (const el of els) {
    el.dataset.reveal = variant;
    io.observe(el);
  }
  return () => {
    for (const el of els) {
      io.unobserve(el);
      done(el);
    }
  };
}

// Ref callbacks are cached per variant so their identity is stable across renders
const single = new Map<RevealVariant, (el: HTMLElement | null) => (() => void) | undefined>();
const group = new Map<RevealVariant, (el: HTMLElement | null) => (() => void) | undefined>();

/** `ref={reveal("rise")}`: the element reveals when it scrolls into view */
export function reveal(variant: RevealVariant) {
  let ref = single.get(variant);
  if (!ref) {
    ref = (el) => (el ? watch([el], variant) : undefined);
    single.set(variant, ref);
  }
  return ref;
}

// Decorative children (rails, glows) keep their own styling and stay put
const pieces = (el: HTMLElement) => [...el.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.hasAttribute("aria-hidden"));

/** `ref={revealGroup("drop")}`: each child reveals as it scrolls into view, staggered with its neighbours */
export function revealGroup(variant: RevealVariant) {
  let ref = group.get(variant);
  if (!ref) {
    ref = (el) => (el ? watch(pieces(el), variant) : undefined);
    group.set(variant, ref);
  }
  return ref;
}
