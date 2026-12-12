// The cover of a version: a one-bit picture drawn from its words, printed on the
// top of the block that stands for the version (ARCHITECTURE.md §13.7). Each
// phrase of the writing is a tile, as large as the phrase is long, holding one
// solid, so a phrase added, cut or rewritten changes the picture where it stands.
//
// Everything here is a pure function of a dot's id and the words of a version,
// so the server draws the picture into the page and the browser draws the same
// one again where it needs the pixels (the words leave the cover as they arrive).
// As in an ordered-dither shader, the pixel grid belongs to the screen and not
// to the picture, so the pixels stay square on a tilted face.

const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
  14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
  61, 29, 53, 21,
];

const SQRT3 = Math.sqrt(3);
const HALF_SIDE = SQRT3 / 2;

/** The blank border round a cover, as a share of its side. */
export const EDGE = 0.07;

/** Most tiles a cover has; past it the two shortest neighbours share one. */
const MOST_TILES = 9;

const clamp = (n: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, n));

const FNV_OFFSET = 2_166_136_261;
const FNV_PRIME = 16_777_619;
const CHANCES = 997;

/** FNV-1a over UTF-16 code units: the same on every machine. */
function hash(text: string): number {
  let h = FNV_OFFSET;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), FNV_PRIME) >>> 0;
  }
  return h;
}

const chance = (seed: string) => (key: number) =>
  (hash(`${key}/${seed}`) % CHANCES) / CHANCES;

const WHITESPACE = /\s+/u;
const BREAK = /(?<=[.?!,;:]["”]?)\s+|\n+/u;

/** The phrases of a writing: what sits between marks of punctuation and line breaks. */
export function phrases(text: string): string[] {
  return text.split(BREAK).filter(Boolean);
}

/** The phrases a cover has tiles for. */
export function pieces(text: string): string[] {
  const list = phrases(text);
  if (list.length === 0) {
    list.push(" ");
  }
  const pair = (n: number) =>
    (list[n]?.length ?? 0) + (list[n + 1]?.length ?? 0);
  while (list.length > MOST_TILES) {
    let k = 0;
    for (let n = 1; n < list.length - 1; n += 1) {
      if (pair(n) < pair(k)) {
        k = n;
      }
    }
    list.splice(k, 2, `${list[k]} ${list[k + 1]}`);
  }
  return list;
}

/** How dark a solid is at a place on its tile; p runs across it and q down it, each 0 to 1. */
type Solid = (p: number, q: number) => number;

const SOLIDS: readonly [Solid, ...Solid[]] = [
  // a column, lit from one side
  (p) => 1 - 0.97 * Math.sqrt(Math.max(0, 1 - ((p - 0.32) / 0.7) ** 2)),
  // a quarter round
  (p, q) => {
    const r = Math.hypot(p, 1 - q);
    return r > 1 ? 0 : 0.04 + 0.96 * r ** 2.4;
  },
  // a wedge
  (p, q) => (q < p ? 0 : 0.08 + 0.92 * (1 - p) ** 1.2),
  // an arch
  (p, q) =>
    q < 0.5 && (p - 0.5) ** 2 + (q - 0.5) ** 2 > 0.25
      ? 0
      : 0.04 + 0.96 * q ** 1.5,
  // a ramp
  (p, q) => ((p + q) / 2) ** 1.4,
];

/** A rectangle of the cover, 0 to 1 each way, and what it holds. */
export interface Tile {
  solid: Solid;
  turn: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** The tiles of a version's cover: the phrases, halved by length, cut across the longer side. */
export function tiling(id: string, text: string): Tile[] {
  const list = pieces(text);
  const size = (n: number) => (list[n]?.length ?? 0) + 12;
  const tiles: Tile[] = [];
  const split = (
    from: number,
    to: number,
    [u0, v0, u1, v1]: [number, number, number, number]
  ): void => {
    if (to - from === 1) {
      const its = chance(`${id}/${from}`);
      tiles.push({
        solid: SOLIDS[Math.floor(its(1) * SOLIDS.length)] ?? SOLIDS[0],
        turn: Math.floor(its(2) * 4),
        u0,
        u1,
        v0,
        v1,
      });
      return;
    }
    let total = 0;
    for (let n = from; n < to; n += 1) {
      total += size(n);
    }
    let k = from + 1;
    let sum = size(from);
    while (k < to - 1 && sum + size(k) / 2 < total / 2) {
      sum += size(k);
      k += 1;
    }
    const share = clamp(sum / total, 0.25, 0.75);
    if (u1 - u0 >= v1 - v0) {
      const u = u0 + (u1 - u0) * share;
      split(from, k, [u0, v0, u, v1]);
      split(k, to, [u, v0, u1, v1]);
    } else {
      const v = v0 + (v1 - v0) * share;
      split(from, k, [u0, v0, u1, v]);
      split(k, to, [u0, v, u1, v1]);
    }
  };
  split(0, list.length, [0, 0, 1, 1]);
  return tiles;
}

const GAP = 0.012;

/** How dark the picture is at a place on its face, each way 0 to 1. */
function picture(tiles: readonly Tile[]) {
  return (a: number, b: number): number => {
    const tile = tiles.find(
      (t) =>
        a >= t.u0 + GAP && a <= t.u1 - GAP && b >= t.v0 + GAP && b <= t.v1 - GAP
    );
    if (!tile) {
      return 0;
    }
    let p = (a - tile.u0 - GAP) / (tile.u1 - tile.u0 - 2 * GAP);
    let q = (b - tile.v0 - GAP) / (tile.v1 - tile.v0 - 2 * GAP);
    for (let n = 0; n < tile.turn; n += 1) {
      [p, q] = [q, 1 - p];
    }
    return tile.solid(p, q);
  };
}

/** A cover as pixels on the screen: `ink[row * cols + col]` is 1 where one is inked. */
export interface Cover {
  cols: number;
  ink: Uint8Array;
  rows: number;
}

/**
 * The picture of a version printed on the top face of a block of side `side`:
 * a rhombus `2 * 0.866 * side` wide and `side` tall. An abandoned dot's is
 * paler, so that it reads as let go.
 */
export function coverOf(
  id: string,
  text: string,
  side: number,
  abandoned = false
): Cover {
  const half = side * HALF_SIDE;
  const cols = Math.ceil(2 * half);
  const rows = Math.ceil(side);
  const edge = side * EDGE;
  const shade = picture(tiling(id, text));
  const paler = abandoned ? 0.4 : 1;
  const ink = new Uint8Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      // From the pixel on the screen back to the place on the face.
      const x = -half + col + 0.5;
      const y = row + 0.5;
      const u = y + x / SQRT3;
      const v = y - x / SQRT3;
      if (u < edge || v < edge || u > side - edge || v > side - edge) {
        continue;
      }
      const dark =
        shade((u - edge) / (side - 2 * edge), (v - edge) / (side - 2 * edge)) *
        paler;
      const level = ((BAYER[(row % 8) * 8 + (col % 8)] ?? 0) + 0.5) / 64;
      if (dark > level) {
        ink[row * cols + col] = 1;
      }
    }
  }
  return { cols, ink, rows };
}

/** The place on the cover's image of each inked pixel of one tile, for the words to leave from. */
export function inkedOf(
  id: string,
  text: string,
  side: number,
  cover: Cover,
  phrase: number
): [number, number][] {
  const tile = tiling(id, text)[phrase];
  const edge = side * EDGE;
  const span = side - 2 * edge;
  const found: [number, number][] = [];
  if (!tile) {
    return found;
  }
  for (let row = 0; row < cover.rows; row += 1) {
    for (let col = 0; col < cover.cols; col += 1) {
      if (!cover.ink[row * cover.cols + col]) {
        continue;
      }
      const px = col + 0.5;
      const y = row + 0.5;
      const x = px - side * HALF_SIDE;
      const a = (y + x / SQRT3 - edge) / span;
      const b = (y - x / SQRT3 - edge) / span;
      if (a >= tile.u0 && a <= tile.u1 && b >= tile.v0 && b <= tile.v1) {
        found.push([px, y]);
      }
    }
  }
  if (found.length === 0) {
    // A very pale tile may have no ink at all: leave from its middle.
    const u = edge + (span * (tile.u0 + tile.u1)) / 2;
    const v = edge + (span * (tile.v0 + tile.v1)) / 2;
    found.push([side * HALF_SIDE + (u - v) * HALF_SIDE, (u + v) / 2]);
  }
  return found;
}

/** Which phrase of a text each of its words belongs to. */
export function phraseOfWords(text: string): number[] {
  return pieces(text).flatMap((piece, n) =>
    piece
      .split(WHITESPACE)
      .filter(Boolean)
      .map(() => n)
  );
}
