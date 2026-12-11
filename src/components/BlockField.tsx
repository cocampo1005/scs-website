import { useEffect, useImperativeHandle, useRef, type Ref, type RefObject } from "react";

// The seven tetrominoes, as cells: the same family of pieces as the SOLID
// wall on the About page, snapped onto the engineering grid.
const PIECES: readonly (readonly [number, number][])[] = [
  [[0, 0], [1, 0], [2, 0], [3, 0]], // I
  [[0, 0], [1, 0], [0, 1], [1, 1]], // O
  [[0, 0], [1, 0], [2, 0], [1, 1]], // T
  [[1, 0], [2, 0], [0, 1], [1, 1]], // S
  [[0, 0], [1, 0], [1, 1], [2, 1]], // Z
  [[0, 0], [0, 1], [1, 1], [2, 1]], // J
  [[2, 0], [0, 1], [1, 1], [2, 1]], // L
];

/** Colour roles from the theme (src/index.css), read once so the canvas uses the tokens */
const TONES = ["--color-fuchsia-strong", "--color-violet-strong", "--color-focus"] as const;

// Every grid cell has one brightness that eases towards a goal: quickly up
// while a piece holds it, slowly back down after. A second piece landing on a
// lit cell only raises or extends it, so nothing restarts, blinks or doubles up.
const ATTACK_MS = 90; // time constant of the rise
const RELEASE_MS = 520; // time constant of the fade
const HOLD_MS = 650; // how long a placed piece stays fully lit
const STAGGER_MS = 60; // a piece's cells arrive one after another
const STAMP_GAP_MS = 140; // the pointer places at most one piece in this time
const AMBIENT_GAP_MS = 1500; // without a pointer, a piece settles somewhere this often
const MAX_CELLS = 220; // the pointer stops adding pieces beyond this many lit cells
const BUSY = 0.18; // a cell this bright counts as taken when a new piece is placed
const CANDIDATES = 8; // pieces tried per placement, to keep shapes apart
// The ripple is a band of pieces travelling outward: each cell lights as the
// front reaches it and fades soon after, so the band moves past it
const WAVE_SPEED = 0.85; // px per ms
const WAVE_HOLD_MS = 110;
const WAVE_RELEASE_MS = 220; // the band fades faster than a placed piece, so it moves on cleanly
const WAVE_DENSITY = 0.11; // pieces per cell of circumference, per ring

type Cell = { gx: number; gy: number; tone: number; level: number; goal: number; until: number; release: number };
type Arrival = { at: number; gx: number; gy: number; tone: number; goal: number; hold: number; release: number };

/** Extra punch: rings of pieces spreading out from a point (px in the host) */
export type BlockFieldHandle = { ripple: (x: number, y: number) => void };

type Point = { x: number; y: number };

function hexToRgb(value: string): [number, number, number] {
  const hex = value.trim().replace("#", "");
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const n = Number.parseInt(full, 16);
  return Number.isNaN(n) ? [232, 121, 249] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A random piece, randomly turned, positioned so that one of its cells sits on (gx, gy) */
function pieceAt(gx: number, gy: number): [number, number][] {
  let cells = PIECES[Math.floor(Math.random() * PIECES.length)]!.map(([x, y]) => [x, y] as [number, number]);
  for (let turns = Math.floor(Math.random() * 4); turns > 0; turns--) cells = cells.map(([x, y]) => [-y, x]);
  const [ax, ay] = cells[Math.floor(Math.random() * cells.length)]!;
  return cells.map(([x, y]) => [gx + x - ax, gy + y - ay]);
}

/** Of a few random pieces covering (gx, gy), the one that overlaps the fewest taken cells */
function freestPieceAt(gx: number, gy: number, taken: (x: number, y: number) => boolean): [number, number][] {
  let best = pieceAt(gx, gy);
  let bestHits = Infinity;
  for (let i = 0; i < CANDIDATES && bestHits > 0; i++) {
    const piece = i === 0 ? best : pieceAt(gx, gy);
    const hits = piece.filter(([x, y]) => taken(x, y)).length;
    if (hits < bestHits) {
      best = piece;
      bestHits = hits;
    }
  }
  return best;
}

/** A colour none of the piece's lit neighbours has, so touching pieces stay two shapes */
function toneBeside(piece: readonly [number, number][], toneOf: (x: number, y: number) => number | undefined, count: number) {
  const inPiece = new Set(piece.map(([x, y]) => `${x},${y}`));
  const near = new Set<number>();
  for (const [x, y] of piece) {
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (inPiece.has(`${nx},${ny}`)) continue;
      const t = toneOf(nx, ny);
      if (t !== undefined) near.add(t);
    }
  }
  const free = [...Array(count).keys()].filter((t) => !near.has(t));
  const pool = free.length ? free : [...Array(count).keys()];
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/** Default: cells behind centred copy stay faint; the edges carry the effect */
function centreFade(x: number, y: number, width: number, height: number) {
  const dx = (x - width / 2) / (width * 0.36);
  const dy = (y - height / 2) / (height * 0.5);
  return Math.min(1, 0.38 + 0.62 * Math.min(1, dx * dx + dy * dy));
}

/** Default: the left or right third, beside centred copy rather than behind it */
function sideAmbient(width: number, height: number): Point {
  const x = Math.random() < 0.5 ? Math.random() * width * 0.33 : width * (1 - Math.random() * 0.33);
  return { x, y: Math.random() * height };
}

// Strength a sprite is drawn at; brighter cells (the ripple) use up to this
const SPRITE_PEAK = 1.3;

/**
 * One lit cell in one colour (fill, edge and glow), drawn once per size and
 * reused with a global alpha. Blurring every cell on every frame was the
 * expensive part of the old drawing.
 */
function cellSprite(rgb: [number, number, number], size: number, dpr: number) {
  const pad = 22;
  const sprite = document.createElement("canvas");
  sprite.width = Math.ceil((size + pad * 2) * dpr);
  sprite.height = sprite.width;
  const s = sprite.getContext("2d")!;
  s.scale(dpr, dpr);
  const [r, g, b] = rgb;
  const k = SPRITE_PEAK;
  s.beginPath();
  s.roundRect(pad, pad, size, size, 4);
  s.shadowColor = `rgb(${r} ${g} ${b} / ${Math.min(1, 0.9 * k)})`;
  s.shadowBlur = 18 * k;
  s.fillStyle = `rgb(${r} ${g} ${b} / ${Math.min(0.6, 0.36 * k)})`;
  s.fill();
  s.shadowBlur = 0;
  s.lineWidth = 1;
  s.strokeStyle = `rgb(${r} ${g} ${b} / ${Math.min(1, 0.95 * k)})`;
  s.stroke();
  return { sprite, pad };
}

/**
 * Tetromino pieces light up on the host's grid, cell by cell, and fade. They
 * follow the pointer (not touch); with no pointer, one settles somewhere every
 * so often, and `ripple()` sends rings of them outward from a point. Drawn on
 * a canvas that only runs while `active`; with `still` a few pieces are drawn
 * once and left (reduced motion).
 *
 * The grid is the host's .grid-motif: its cell size is read from --cell unless
 * `cell` is given, and `origin` is where its lines cross (its background
 * position), so the pieces sit exactly in its cells.
 */
export function BlockField({
  hostRef,
  active,
  still = false,
  cell: cellProp,
  origin,
  fade = centreFade,
  ambientAt = sideAmbient,
  className,
  ref,
}: {
  hostRef: RefObject<HTMLElement | null>;
  active: boolean;
  still?: boolean;
  cell?: number;
  origin?: Point | null;
  /** How strongly a cell at (x, y) is drawn, 0–1, e.g. to keep copy readable */
  fade?: (x: number, y: number, width: number, height: number) => number;
  /** Where an ambient piece lands */
  ambientAt?: (width: number, height: number) => Point;
  className?: string;
  ref?: Ref<BlockFieldHandle>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rippleRef = useRef<BlockFieldHandle["ripple"]>(() => {});
  // Read inside the animation loop, so changing them doesn't restart it
  const live = useRef({ cellProp, origin, fade, ambientAt });
  live.current = { cellProp, origin, fade, ambientAt };

  useImperativeHandle(ref, () => ({ ripple: (x, y) => rippleRef.current(x, y) }), []);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx || (!active && !still)) return;

    const tones = TONES.map((token) => hexToRgb(getComputedStyle(host).getPropertyValue(token)));
    let cell = 56;
    let width = 0;
    let height = 0;
    let sprites: ReturnType<typeof cellSprite>[] = [];
    const cells = new Map<string, Cell>();
    let arrivals: Arrival[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = host.clientWidth;
      height = host.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grid = host.querySelector<HTMLElement>(".grid-motif");
      cell = live.current.cellProp ?? ((grid && Number.parseFloat(getComputedStyle(grid).getPropertyValue("--cell"))) || 56);
      sprites = tones.map((rgb) => cellSprite(rgb, cell - 3, dpr));
    };

    // The grid's lines cross at the origin; cells are counted from there
    const ox = () => (live.current.origin ? ((live.current.origin.x % cell) + cell) % cell : 0);
    const oy = () => (live.current.origin ? ((live.current.origin.y % cell) + cell) % cell : 0);
    const toCell = (x: number, y: number): [number, number] => [Math.floor((x - ox()) / cell), Math.floor((y - oy()) / cell)];
    const onCanvas = (gx: number, gy: number) => {
      const px = ox() + gx * cell;
      const py = oy() + gy * cell;
      return px + cell > 0 && py + cell > 0 && px < width && py < height;
    };
    const taken = (gx: number, gy: number) => (cells.get(`${gx},${gy}`)?.level ?? 0) > BUSY;
    const litTone = (gx: number, gy: number) => {
      const c = cells.get(`${gx},${gy}`);
      return c && c.level > BUSY ? c.tone : undefined;
    };

    /** Schedules one cell of a piece; it is applied to the grid when it arrives */
    const arrive = (gx: number, gy: number, at: number, tone: number, goal: number, hold: number, release = RELEASE_MS) => {
      if (onCanvas(gx, gy)) arrivals.push({ at, gx, gy, tone, goal, hold, release });
    };

    const stamp = (gx: number, gy: number, at: number) => {
      const piece = freestPieceAt(gx, gy, taken);
      const tone = toneBeside(piece, litTone, tones.length);
      piece.forEach(([x, y], i) => arrive(x, y, at + i * STAGGER_MS, tone, 1, HOLD_MS));
    };

    /** A lit cell raises or extends what is there; it never restarts it */
    const apply = (a: Arrival) => {
      const key = `${a.gx},${a.gy}`;
      const c = cells.get(key);
      if (!c) {
        cells.set(key, { gx: a.gx, gy: a.gy, tone: a.tone, level: 0, goal: a.goal, until: a.at + a.hold, release: a.release });
        return;
      }
      // A dim cell takes the new piece's colour; a bright one keeps its own, so it never flips
      if (c.level < BUSY) c.tone = a.tone;
      c.release = Math.max(c.release, a.release);
      c.goal = Math.max(c.until > a.at ? c.goal : 0, a.goal);
      c.until = Math.max(c.until, a.at + a.hold);
    };

    const drawCell = (c: Cell, strength: number) => {
      const { sprite, pad } = sprites[c.tone]!;
      const x = ox() + c.gx * cell + 2;
      const y = oy() + c.gy * cell + 2;
      const size = cell - 3;
      const k = strength * live.current.fade(x + size / 2, y + size / 2, width, height);
      if (k <= 0.004) return;
      ctx.globalAlpha = Math.min(1, k / SPRITE_PEAK);
      ctx.drawImage(sprite, x - pad, y - pad, size + pad * 2, size + pad * 2);
    };

    resize();

    if (still) {
      // A fixed arrangement near the corners, drawn once
      const cols = Math.floor(width / cell);
      const rows = Math.floor(height / cell);
      const fixed: [number, number, number][] = [[1, 1, 0], [2, 1, 0], [2, 2, 0], [cols - 2, rows - 2, 1], [cols - 3, rows - 2, 1], [cols - 2, rows - 3, 1], [cols - 2, 1, 2], [1, rows - 2, 2]];
      ctx.clearRect(0, 0, width, height);
      for (const [gx, gy, tone] of fixed) drawCell({ gx, gy, tone, level: 0.6, goal: 0, until: 0, release: RELEASE_MS }, 0.6);
      ctx.globalAlpha = 1;
      return;
    }

    let frame = 0;
    let last = performance.now();
    let lastStamp = 0;
    let lastAmbient = last;
    let lastCell = "";
    let pointerSeen = 0;
    let lit = -1;

    rippleRef.current = (x, y) => {
      const now = performance.now();
      const [cx, cy] = toCell(x, y);
      // Rings out to the farthest corner and a little past it, so the band
      // leaves through every edge instead of stopping short
      const corners = [[0, 0], [width, 0], [0, height], [width, height]] as const;
      const reach = Math.max(...corners.map(([px, py]) => Math.hypot(px - x, py - y))) / cell + 2;
      // Cells already claimed by this wave, with their colour: pieces don't pile on each other
      const claimed = new Map<string, number>();
      const isClaimed = (gx: number, gy: number) => claimed.has(`${gx},${gy}`);
      for (let r = 1; r <= reach; r++) {
        const count = Math.max(4, Math.round(2 * Math.PI * r * WAVE_DENSITY));
        const turn = Math.random() * Math.PI * 2;
        for (let i = 0; i < count; i++) {
          const a = turn + ((i + Math.random() * 0.6) / count) * Math.PI * 2;
          const piece = freestPieceAt(cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r), isClaimed);
          if (piece.some(([gx, gy]) => isClaimed(gx, gy))) continue;
          const tone = toneBeside(piece, (gx, gy) => claimed.get(`${gx},${gy}`), tones.length);
          for (const [gx, gy] of piece) claimed.set(`${gx},${gy}`, tone);
          for (const [gx, gy] of piece) {
            const px = ox() + gx * cell;
            const py = oy() + gy * cell;
            // Each cell lights when the front reaches its own centre, so the front stays a circle
            const d = Math.hypot(px + cell / 2 - x, py + cell / 2 - y);
            arrive(gx, gy, now + d / WAVE_SPEED, tone, Math.max(1, 1.3 - (d / cell) * 0.02), WAVE_HOLD_MS, WAVE_RELEASE_MS);
          }
        }
      }
      pointerSeen = now; // the ambient pieces wait until the wave has passed
    };

    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType === "touch") return;
      const now = performance.now();
      pointerSeen = now;
      const r = host.getBoundingClientRect();
      const [gx, gy] = toCell(e.clientX - r.left, e.clientY - r.top);
      const key = `${gx},${gy}`;
      if (key === lastCell || now - lastStamp < STAMP_GAP_MS) return;
      lastCell = key;
      // Still inside a piece that is lit: let it be rather than stacking another on it
      if (taken(gx, gy) || cells.size > MAX_CELLS) return;
      lastStamp = now;
      stamp(gx, gy, now);
    };
    const onLeave = () => {
      lastCell = "";
    };

    const tick = () => {
      // The same clock the pieces were scheduled with (not the frame timestamp,
      // which some environments don't keep in step with performance.now())
      const now = performance.now();
      // A long gap (a hidden tab) must not jump the easing
      const dt = Math.min(64, now - last);
      last = now;

      // Quiet for a while after the pointer was last here, then the ambient pieces resume
      if (now - pointerSeen > 1200 && now - lastAmbient > AMBIENT_GAP_MS) {
        lastAmbient = now;
        const p = live.current.ambientAt(width, height);
        const [gx, gy] = toCell(p.x, p.y);
        stamp(gx, gy, now);
      }

      if (arrivals.length) {
        const due = arrivals.filter((a) => a.at <= now);
        if (due.length) {
          arrivals = arrivals.filter((a) => a.at > now);
          for (const a of due) apply(a);
        }
      }

      ctx.clearRect(0, 0, width, height);
      const rise = 1 - Math.exp(-dt / ATTACK_MS);
      let count = 0;
      for (const [key, c] of cells) {
        const target = now < c.until ? c.goal : 0;
        c.level += (target - c.level) * (target > c.level ? rise : 1 - Math.exp(-dt / c.release));
        if (target === 0 && c.level < 0.01) {
          cells.delete(key);
          continue;
        }
        if (c.level > 0.05) count++;
        drawCell(c, c.level);
      }
      ctx.globalAlpha = 1;

      // How many cells are lit, for tests and debugging; written only when it changes
      if (count !== lit) {
        lit = count;
        canvas.dataset.lit = String(count);
      }
      frame = requestAnimationFrame(tick);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      rippleRef.current = () => {};
      observer.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      ctx.clearRect(0, 0, width, height);
      canvas.dataset.lit = "0";
    };
  }, [hostRef, active, still]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} data-active={active} />;
}
