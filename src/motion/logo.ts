import type { SyntheticEvent } from "react";

// One full run of the logo's assembly (styles/motion.css: 720 ms plus the last face's 80 ms delay)
const RUN_MS = 850;

/** Pointer-enter / focus handler for a link that holds a LogoMark: plays one complete run, never cut short */
export function playLogo(e: SyntheticEvent<Element>) {
  const mark = e.currentTarget.querySelector<SVGSVGElement>(".logo-mark");
  if (!mark || mark.dataset.play !== undefined) return;
  mark.dataset.play = "";
  window.setTimeout(() => delete mark.dataset.play, RUN_MS);
}
