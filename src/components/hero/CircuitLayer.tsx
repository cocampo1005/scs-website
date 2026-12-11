import type { CSSProperties } from "react";
import type { CircuitState } from "../../hooks/useHomeHero";
import "./circuit.css";

/**
 * The light behind the puzzle. `playing` runs the solve flash (a burst from
 * the cube and the grid lighting outward, under BlockField's wave of pieces),
 * `ambient` keeps a faint glow breathing around the cube afterwards, `static`
 * is the lit grid shown still (reduced motion). `active` is false while the
 * hero is off-screen or the tab is hidden, which pauses the ambient loop.
 */
export function CircuitLayer({
  state,
  origin,
  active = true,
}: {
  state: CircuitState;
  origin: { x: number; y: number } | null;
  active?: boolean;
}) {
  if (!origin) return null;
  const style = { "--ox": `${origin.x}px`, "--oy": `${origin.y}px` } as CSSProperties;
  return (
    <div
      aria-hidden="true"
      // Same mask as the hero grid: faint behind the copy, full strength around the cube
      className="circuit grid-motif !bg-none [mask-image:linear-gradient(90deg,rgb(0_0_0/0.22)_0%,rgb(0_0_0/0.22)_38%,#000_60%)] max-lg:[mask-image:linear-gradient(180deg,rgb(0_0_0/0.2)_0%,rgb(0_0_0/0.2)_42%,#000_60%)]"
      data-state={state}
      data-active={active}
      style={style}
    >
      <div className="circuit-hot" />
      <div className="circuit-wave" />
    </div>
  );
}
