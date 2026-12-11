// The privacy banner's entrance and exit, as data: a grid sized to the banner's
// actual box, tiled exactly with tetrominoes that fall into place and, when a
// choice is made, fall on down off the screen. Deterministic (same size, same
// pieces) and free of any DOM, so it is unit-tested on its own.
import { rotations, TETROMINOES, type Cell, type TetrominoType } from "../motion/tetrominoes";

/** Milliseconds. The CSS (src/styles/motion.css, "Privacy banner") reads them as custom properties */
export const BANNER_TIMING = {
  /** Time to take in the page before anything appears */
  delay: 1000,
  /** One piece's fall, accelerating, until it locks */
  fall: 400,
  /** From the first piece's start to the last's */
  stagger: 480,
  /** Seams fade as the finished surface comes in */
  blend: 220,
  /** Heading, text and controls rise in, one after another */
  reveal: 200,
  revealStep: 40,
  /** Content starts revealing this far into the blend */
  revealAt: 100,
  /** The whole exit after Accept or Reject: the banner breaks into its pieces and they drop away */
  exit: 380,
  /** One piece's drop off the screen, accelerating */
  drop: 260,
} as const;

/** Entrance length after the delay: last landing, then the blend and reveal */
export const ASSEMBLY_MS = BANNER_TIMING.stagger + BANNER_TIMING.fall;
export const SETTLE_MS = Math.max(BANNER_TIMING.blend, BANNER_TIMING.revealAt + 2 * BANNER_TIMING.revealStep + BANNER_TIMING.reveal);

/** Rows are about this tall; the grid is fitted to the real box */
const TARGET_CELL = 30;

export type Grid = { cols: number; rows: number; cellW: number; cellH: number };

const even = (n: number) => Math.max(2, 2 * Math.round(n / 2));

/**
 * The grid for a banner of this size: an even number of rows and columns of
 * near-square cells that fill the box exactly, so the pieces form its
 * silhouette whatever the screen.
 */
export function assemblyGrid(width: number, height: number): Grid {
  const rows = even(height / TARGET_CELL);
  const cellH = height / rows;
  const cols = even(width / cellH);
  return { cols, rows, cellW: width / cols, cellH };
}

export type Piece = { type: TetrominoType; cells: Cell[] };

type Orientation = { type: TetrominoType; cells: Cell[]; anchor: Cell };

/** A small, stable integer hash, so "random" choices are the same every time */
function mix(a: number, b: number, c: number): number {
  let h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}

const SEARCH_BUDGET = 40_000;

/**
 * Covers a cols × rows grid (both even) exactly with tetrominoes. Cells are
 * filled in order along the short side first (columns of a wide banner, rows
 * of a tall one), trying the least-used kind of piece first so the mix stays
 * varied; a backtracking search guarantees an exact fit. If it ever ran out
 * of budget, squares fill the grid (always possible with even sides).
 */
export function tileGrid(cols: number, rows: number, seed = 1): Piece[] {
  const byColumn = cols >= rows;
  const order = (x: number, y: number) => (byColumn ? x * rows + y : y * cols + x);
  const orientations: Orientation[] = TETROMINOES.flatMap(({ type, cells }) =>
    rotations(cells).map((shape) => {
      const anchor = shape.reduce((best, c) => (order(c[0], c[1]) < order(best[0], best[1]) ? c : best));
      return { type, cells: shape, anchor };
    }),
  );

  const taken = new Uint8Array(cols * rows);
  const at = (x: number, y: number) => y * cols + x;
  const placed: Piece[] = [];
  const used = new Map<TetrominoType, number>();
  let steps = 0;

  const firstEmpty = (): Cell | null => {
    const total = cols * rows;
    for (let i = 0; i < total; i++) {
      const x = byColumn ? Math.floor(i / rows) : i % cols;
      const y = byColumn ? i % rows : Math.floor(i / cols);
      if (!taken[at(x, y)]) return [x, y];
    }
    return null;
  };

  const search = (): boolean => {
    if (++steps > SEARCH_BUDGET) return false;
    const empty = firstEmpty();
    if (!empty) return true;
    const [ex, ey] = empty;
    const candidates = orientations
      .map((o, i) => ({ o, rank: (used.get(o.type) ?? 0) * 1e10 + mix(seed, order(ex, ey), i) }))
      .sort((a, b) => a.rank - b.rank);
    for (const { o } of candidates) {
      const dx = ex - o.anchor[0];
      const dy = ey - o.anchor[1];
      const cells = o.cells.map(([x, y]) => [x + dx, y + dy] as const);
      if (!cells.every(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && !taken[at(x, y)])) continue;
      for (const [x, y] of cells) taken[at(x, y)] = 1;
      placed.push({ type: o.type, cells });
      used.set(o.type, (used.get(o.type) ?? 0) + 1);
      if (search()) return true;
      placed.pop();
      used.set(o.type, (used.get(o.type) ?? 1) - 1);
      for (const [x, y] of cells) taken[at(x, y)] = 0;
    }
    return false;
  };

  if (search()) return placed;
  // Fallback: 2 × 2 squares
  const squares: Piece[] = [];
  for (let y = 0; y < rows; y += 2)
    for (let x = 0; x < cols; x += 2)
      squares.push({ type: "O", cells: [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]] });
  return squares;
}

export type Arrival = Piece & {
  /** ms after the assembly starts */
  delay: number;
  /** Grid bounds of the piece */
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * When each piece falls: the lowest pieces first (a stack building up, or
 * collapsing on the way out), with a stable shuffle within each level so it
 * feels natural, spread evenly over `span` ms.
 */
export function arrivals(pieces: readonly Piece[], seed = 1, span: number = BANNER_TIMING.stagger): Arrival[] {
  const bounds = pieces.map((p) => {
    const xs = p.cells.map(([x]) => x);
    const ys = p.cells.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    return { ...p, left, top, width: Math.max(...xs) - left + 1, height: Math.max(...ys) - top + 1 };
  });
  const sorted = bounds
    .map((p, i) => ({ p, bottom: p.top + p.height, shuffle: mix(seed, p.left, i) }))
    .sort((a, b) => b.bottom - a.bottom || a.shuffle - b.shuffle)
    .map(({ p }) => p);
  const last = Math.max(1, sorted.length - 1);
  return sorted.map((p, i) => ({ ...p, delay: Math.round((i / last) * span) }));
}
