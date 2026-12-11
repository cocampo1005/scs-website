import { useMemo, type CSSProperties } from "react";
import { BANNER_TIMING, arrivals, assemblyGrid, tileGrid } from "./assemblyLayout";

type Props = {
  /** The banner's box, in px */
  width: number;
  height: number;
  /** Pieces falling into the banner's shape, or falling on down off the screen */
  mode: "assemble" | "fall";
};

/** On the way out the surface fades for this long before the first piece drops */
const EXIT_LEAD = 40;

/** Which rounded corner of the banner a grid cell sits in, if any */
function corner(x: number, y: number, cols: number, rows: number) {
  const v = y === 0 ? "t" : y === rows - 1 ? "b" : "";
  const h = x === 0 ? "l" : x === cols - 1 ? "r" : "";
  return v && h ? v + h : undefined;
}

/**
 * The privacy banner's temporary pieces: decorative, hidden from assistive
 * technology, ignoring the pointer, and unmounted once the animation ends.
 * The same tiling serves both ways: pieces fall into the banner's shape on the
 * way in, and the banner breaks back into them and they drop off the bottom
 * of the screen on the way out. Only transform and opacity animate
 * (src/styles/motion.css, "Privacy banner").
 */
export function BannerAssembly({ width, height, mode }: Props) {
  const grid = useMemo(() => assemblyGrid(width, height), [width, height]);
  const { cols, rows, cellW, cellH } = grid;
  const pieces = useMemo(() => {
    const tiled = tileGrid(grid.cols, grid.rows);
    // Out: the lowest pieces drop first and the stack follows, all gone within BANNER_TIMING.exit
    return mode === "assemble" ? arrivals(tiled) : arrivals(tiled, 2, BANNER_TIMING.exit - BANNER_TIMING.drop - EXIT_LEAD);
  }, [mode, grid]);
  const px = (n: number) => `${n}px`;

  return (
    <div aria-hidden="true" className="consent-assembly z-0" data-mode={mode}>
      {pieces.map((p, i) => {
        const motion =
          mode === "assemble"
            ? // Starts a cell above the banner's top edge, so the fall stays close to it
              { "--drop": px(-(p.top + p.height + 1) * cellH), "--delay": `${p.delay}ms` }
            : // Falls past the banner's bottom edge and the screen's, with a slight sideways shift
              {
                "--below": px((rows - p.top) * cellH + 96),
                "--shift": px((((i * 7) % 5) - 2) * cellW * 0.12),
                "--delay": `${EXIT_LEAD + p.delay}ms`,
              };
        return (
          <span
            key={i}
            className="consent-piece"
            data-type={p.type}
            style={{ left: px(p.left * cellW), top: px(p.top * cellH), width: px(p.width * cellW), height: px(p.height * cellH), ...motion } as CSSProperties}
          >
            {p.cells.map(([x, y]) => (
              <span
                key={`${x},${y}`}
                className="consent-cell"
                data-corner={corner(x, y, cols, rows)}
                style={{ left: px((x - p.left) * cellW), top: px((y - p.top) * cellH), width: px(cellW), height: px(cellH) }}
              />
            ))}
          </span>
        );
      })}
    </div>
  );
}
