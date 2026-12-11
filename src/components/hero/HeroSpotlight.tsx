import { useEffect, type RefObject } from "react";
import "./hero-spotlight.css";

/**
 * The pointer lights a patch of the hero grid: a faint highlight before the
 * solve, wider and brighter after it (when BlockField also places pieces
 * under the pointer). The position goes straight to CSS variables on the
 * hero; nothing here re-renders while the pointer moves.
 */
export function HeroSpotlight({
  hostRef,
  solved,
  origin,
}: {
  hostRef: RefObject<HTMLElement | null>;
  solved: boolean;
  /** The grid's anchor point in the hero (px), so the lit lines match it */
  origin: { x: number; y: number } | null;
}) {
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      host.style.setProperty("--mx", `${e.clientX - r.left}px`);
      host.style.setProperty("--my", `${e.clientY - r.top}px`);
      host.dataset.pointer = "true";
    };
    const onLeave = () => {
      host.dataset.pointer = "false";
    };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointercancel", onLeave);
    return () => {
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointercancel", onLeave);
    };
  }, [hostRef]);

  const gridStyle = origin ? { backgroundPosition: `${origin.x}px ${origin.y}px` } : undefined;

  return (
    <div aria-hidden="true" className="hero-spot absolute inset-0 -z-10" data-solved={solved}>
      <div className="hero-spot-glow absolute inset-0" />
      {/* grid-motif supplies --cell; the lit lines and mask come from hero-spotlight.css */}
      <div className="hero-spot-grid grid-motif absolute inset-0" style={gridStyle} />
    </div>
  );
}
