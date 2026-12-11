import { describe, expect, it } from "vitest";
import { ASSEMBLY_MS, BANNER_TIMING, SETTLE_MS, arrivals, assemblyGrid, tileGrid } from "./assemblyLayout";
import { rotations, TETROMINOES } from "../motion/tetrominoes";

// Real banner boxes: phone sheet, tablet card, desktop bar (wide and narrow), and odd ones
const SIZES: [number, number][] = [
  [343, 286],
  [358, 300],
  [440, 254],
  [1180, 112],
  [976, 128],
  [1392, 104],
  [300, 600],
  [64, 64],
];

/** The shape a piece makes, moved to the origin, as one of the tetromino rotations */
const shapeKey = (cells: readonly (readonly [number, number])[]) => {
  const minX = Math.min(...cells.map(([x]) => x));
  const minY = Math.min(...cells.map(([, y]) => y));
  return JSON.stringify(cells.map(([x, y]) => [x - minX, y - minY]).sort((a, b) => a[1]! - b[1]! || a[0]! - b[0]!));
};
const SHAPES = new Map(TETROMINOES.flatMap(({ type, cells }) => rotations(cells).map((r) => [JSON.stringify(r), type] as const)));

describe("banner assembly grid", () => {
  it("fits the real box exactly with an even number of near-square cells", () => {
    for (const [w, h] of SIZES) {
      const g = assemblyGrid(w, h);
      expect(g.cols % 2, `${w}x${h}`).toBe(0);
      expect(g.rows % 2, `${w}x${h}`).toBe(0);
      expect(g.cols * g.cellW).toBeCloseTo(w);
      expect(g.rows * g.cellH).toBeCloseTo(h);
      expect(g.cellW / g.cellH).toBeGreaterThan(0.7);
      expect(g.cellW / g.cellH).toBeLessThan(1.4);
    }
  });

  it("tiles every grid exactly with real tetrominoes, quickly and deterministically", () => {
    for (const [w, h] of SIZES) {
      const { cols, rows } = assemblyGrid(w, h);
      const started = performance.now();
      const pieces = tileGrid(cols, rows);
      expect(performance.now() - started, `${w}x${h} took too long`).toBeLessThan(150);
      const seen = new Set<string>();
      for (const piece of pieces) {
        expect(piece.cells).toHaveLength(4);
        expect(SHAPES.get(shapeKey(piece.cells))).toBe(piece.type);
        for (const [x, y] of piece.cells) {
          expect(x >= 0 && y >= 0 && x < cols && y < rows).toBe(true);
          const key = `${x},${y}`;
          expect(seen.has(key), `${w}x${h}: ${key} covered twice`).toBe(false);
          seen.add(key);
        }
      }
      expect(seen.size, `${w}x${h}`).toBe(cols * rows);
      expect(tileGrid(cols, rows)).toEqual(pieces);
    }
  });

  it("uses a recognizable mix of L, J, T, S, Z, I and square pieces on real banners", () => {
    for (const [w, h] of SIZES.slice(0, 6)) {
      const { cols, rows } = assemblyGrid(w, h);
      const types = new Set(tileGrid(cols, rows).map((p) => p.type));
      expect(types.size, `${w}x${h}: ${[...types].join("")}`).toBeGreaterThanOrEqual(5);
    }
  });

  it("drops the lowest pieces first, spread over the stagger window", () => {
    const { cols, rows } = assemblyGrid(358, 300);
    const timed = arrivals(tileGrid(cols, rows));
    expect(timed[0]!.delay).toBe(0);
    expect(timed.at(-1)!.delay).toBe(BANNER_TIMING.stagger);
    for (let i = 1; i < timed.length; i++) {
      expect(timed[i]!.top + timed[i]!.height).toBeLessThanOrEqual(timed[i - 1]!.top + timed[i - 1]!.height);
      expect(timed[i]!.delay).toBeGreaterThanOrEqual(timed[i - 1]!.delay);
    }
  });

  it("keeps the entrance within about 1 to 1.3 seconds after the delay, and the exit within 250 to 400 ms", () => {
    expect(ASSEMBLY_MS + SETTLE_MS).toBeGreaterThanOrEqual(1000);
    expect(ASSEMBLY_MS + SETTLE_MS).toBeLessThanOrEqual(1300);
    expect(BANNER_TIMING.exit).toBeGreaterThanOrEqual(250);
    expect(BANNER_TIMING.exit).toBeLessThanOrEqual(400);
  });
});
