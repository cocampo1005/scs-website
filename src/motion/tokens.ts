// Motion tokens for script. The same values live as CSS custom properties in
// the @theme block of src/index.css (--duration-*, --ease-*, --stagger-*,
// --travel-*); keep the two in sync.

export const MOTION = {
  duration: {
    /** Hover and press feedback */
    fast: 150,
    /** State changes: accordions, tabs, menus */
    base: 250,
    /** Scroll reveals and screen changes */
    reveal: 540,
  },
  stagger: {
    /** Between neighbours that enter together */
    step: 60,
    /** No item waits longer than step × maxSteps */
    maxSteps: 5,
  },
} as const;
