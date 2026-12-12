// How a dot's versions are drawn as a pile of blocks (ARCHITECTURE.md §13.7): the
// shape of one block seen from a corner, and where each stands when the pile is
// closed, opened out by the time between its versions or gathered round the one
// pointed at. Pure, so the server draws the piles of the front page and the
// browser lays out the tower of a dot's own page from the same code.

/** The thickness of a block. */
export const H = 8;

/** The most a pile rises between two blocks, and the most all of them rise. */
const STEP = 11;
const MOST = 132;

const COS = 0.866;

/** A place in a block's own space (u across, v along, z up) on the screen. */
export const P = (u: number, v: number, z: number): [number, number] => [
  (u - v) * COS,
  (u + v) * 0.5 - z,
];

const points = (list: [number, number][]) =>
  list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** The three visible faces of a square block of side `s` standing at height `z`. */
export function slabOf(s: number, z: number) {
  return {
    face: points([
      P(0, 0, z + H),
      P(s, 0, z + H),
      P(s, s, z + H),
      P(0, s, z + H),
    ]),
    left: points([P(0, s, z + H), P(s, s, z + H), P(s, s, z), P(0, s, z)]),
    right: points([P(s, s, z + H), P(s, 0, z + H), P(s, 0, z), P(s, s, z)]),
  };
}

/** The outline of a block, which takes the pointer. */
export function outlineOf(s: number, z: number): string {
  const corners: [number, number][] = [
    P(0, 0, z + H),
    P(s, 0, z + H),
    P(s, 0, z),
    P(s, s, z),
    P(0, s, z),
    P(0, s, z + H),
  ];
  return `M${corners.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}

/** The half-width of a block of side `s` on the screen. */
export const halfOf = (s: number) => s * COS;

/** The rise between blocks in a pile of `n`, so a long history stays a pile. */
export const stepOf = (n: number) => Math.min(STEP, MOST / Math.max(1, n - 1));

/** The size of the box a pile of `n` blocks of side `s` is drawn in, and where its top is. */
export function boxOf(n: number, s: number) {
  const tall = (n - 1) * stepOf(n) + H;
  const w = halfOf(s);
  return { height: tall + s + 2, top: -tall - 1, width: w * 2 + 2, x: -w - 1 };
}

/** The room a block has above the first of a pile, and the pitch the closed pile keeps. */
const TOP = 22;
const PITCH = 15;
export const OPENING = 116;

/** How the pile of a dot's own page stands. */
export interface Stand {
  /** The version being read. */
  at: number;
  /** Days between each version and the one before it, from the second. */
  gaps: number[];
  /** The pile is gathered round the block at `i`, which stood at `y`. */
  gathered: { i: number; y: number } | null;
  /** Whether the newest is being read and the pile has been opened out. */
  opened: boolean;
  /** The height the pile may use. */
  room: number;
  side: number;
}

/**
 * The height of each block, from the top of the drawing down. The pile rests
 * closed. Resting on a block opens it in time: each gap as long as the stretch
 * it stands for. With an older version in hand it stays open, and reaching back
 * into it gathers it round the block reached for, so it is easy to leaf through.
 */
export function standOf({ at, gaps, gathered, opened, room, side }: Stand): {
  gathered: boolean;
  spread: boolean;
  y: number[];
} {
  const n = gaps.length + 1;
  const free = room - TOP - side - 48;
  const pitch = Math.min(PITCH, (free - side - 12) / Math.max(1, n - 2));
  const old = at < n - 1;
  const spread = old ? !gathered : opened;
  // The gap above an older version in hand is wide enough to show its cover.
  const gapsAt = (factor: number, k: number) =>
    gaps.map((days, i) => {
      const open = pitch + factor * Math.sqrt(days);
      return i === k ? Math.max(open, side + 12) : open;
    });
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  // One scale for the whole pile, whichever version is in hand.
  const fits = (factor: number) =>
    Array.from({ length: n }, (_, k) => k).every(
      (k) => sum(gapsAt(factor, k)) <= free
    );
  let scale = 8;
  while (scale > 0.1 && !fits(scale)) {
    scale *= 0.9;
  }
  const y = new Array<number>(n).fill(0);
  if (spread) {
    const gap = gapsAt(scale, old ? at : -1);
    y[n - 1] = TOP + H;
    for (let i = n - 2; i >= 0; i -= 1) {
      y[i] = (y[i + 1] ?? 0) + (gap[i] ?? 0);
    }
  } else {
    // Gathered round the block that was reached for, which therefore stays under the pointer.
    const top =
      old && gathered ? gathered.y - (n - 1 - gathered.i) * pitch : TOP + H;
    for (let i = 0; i < n; i += 1) {
      y[i] = top + (n - 1 - i) * pitch;
    }
  }
  return { gathered: old && !spread, spread, y };
}

const WEEKS = 14;
const MONTHS = 60;
const MONTH_DAYS = 30.4;

/** How long a stretch of days lasted, in the unit that reads best. */
export function lasted(days: number): string {
  let n = Math.round(days / MONTH_DAYS);
  let unit = "month";
  if (days < WEEKS) {
    n = Math.round(days);
    unit = "day";
  } else if (days < MONTHS) {
    n = Math.round(days / 7);
    unit = "week";
  }
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}
