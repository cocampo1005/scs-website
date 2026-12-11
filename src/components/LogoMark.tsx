import { useId } from "react";
import { LOGO_PATHS } from "./logoPaths";
import { cn } from "./ui/cn";

// The cube logo (assets/logos/scs-logo-cube.svg) inline, so its three faces can
// move on their own. On hover or keyboard focus of the link around it, the
// faces part along the cube's isometric axes and snap back together, and the
// badge brightens as they lock (styles/motion.css). Nothing moves in layout:
// the faces travel inside the badge and the SVG keeps its size.

export function LogoMark({ className }: { className?: string }) {
  const gradient = `${useId()}-logo`;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={cn("logo-mark overflow-visible", className)}>
      <defs>
        <linearGradient id={gradient} x1="11.13" y1="50" x2="88.87" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a42ea2" />
          <stop offset="1" stopColor="#6200aa" />
        </linearGradient>
      </defs>
      <path fill="#fff" d={LOGO_PATHS.outline} />
      <path fill={`url(#${gradient})`} d={LOGO_PATHS.badge} />
      <path className="logo-core" fill="rgb(255 255 255 / 0.16)" d={LOGO_PATHS.badge} />
      <path className="logo-face logo-face--right" fill="#ae6be8" d={LOGO_PATHS.right} />
      <path className="logo-face logo-face--left" fill="#d5aff9" d={LOGO_PATHS.left} />
      <path className="logo-face logo-face--top" fill="#dbd0ea" d={LOGO_PATHS.top} />
    </svg>
  );
}
