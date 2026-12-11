// The seven tetrominoes, as cells [x, y]: the same family of pieces as the
// SOLID wall on the About page. Shared by everything that snaps pieces onto
// the engineering grid (BlockField, the privacy banner's assembly).

export type TetrominoType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";

export type Cell = readonly [number, number];

export const TETROMINOES: readonly { type: TetrominoType; cells: readonly Cell[] }[] = [
  { type: "I", cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { type: "O", cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { type: "T", cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { type: "S", cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { type: "Z", cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { type: "J", cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { type: "L", cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
];

/** A shape moved so its smallest x and y are 0 */
function normalized(cells: readonly Cell[]): Cell[] {
  const minX = Math.min(...cells.map(([x]) => x));
  const minY = Math.min(...cells.map(([, y]) => y));
  return cells.map(([x, y]) => [x - minX, y - minY] as const).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** The distinct quarter-turn rotations of a shape (I and S have 2, O has 1, the rest 4) */
export function rotations(cells: readonly Cell[]): Cell[][] {
  const seen = new Map<string, Cell[]>();
  let current: readonly Cell[] = cells;
  for (let turn = 0; turn < 4; turn++) {
    const shape = normalized(current);
    seen.set(JSON.stringify(shape), shape);
    current = current.map(([x, y]) => [-y, x] as const);
  }
  return [...seen.values()];
}
