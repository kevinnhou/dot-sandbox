// A cover as a PNG the page carries in itself (ARCHITECTURE.md §13.7), so that a
// drawing needs no script to show its picture. One bit a pixel, in a palette
// whose first entry is clear and second is ink, which the dither's regular
// pattern compresses well. Server only: it uses Node's zlib.
import { crc32, deflateSync } from "node:zlib";
import type { Cover } from "./cover";
import { coverOf } from "./cover";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const BITS = 8;

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const body = Buffer.concat([head.subarray(4), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head.subarray(0, 4), body, tail]);
}

/** The PNG of a cover, in the colour of its ink (`#rrggbb`). */
export function pngOf({ cols, ink, rows }: Cover, colour = "#000000"): Buffer {
  const stride = Math.ceil(cols / BITS);
  const raw = Buffer.alloc((stride + 1) * rows);
  for (let row = 0; row < rows; row += 1) {
    const base = row * (stride + 1) + 1;
    for (let col = 0; col < cols; col += 1) {
      if (ink[row * cols + col]) {
        raw[base + (col >> 3)] |= 0x80 >> (col & 7);
      }
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(cols, 0);
  header.writeUInt32BE(rows, 4);
  header[8] = 1; // one bit a pixel
  header[9] = 3; // a palette
  const rgb = Buffer.from(colour.slice(1), "hex");
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("PLTE", Buffer.concat([rgb, rgb])),
    chunk("tRNS", Buffer.from([0, 255])),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** A cover as an address a page can draw: `data:image/png;base64,…`. */
export function coverUrl(cover: Cover, colour?: string): string {
  return `data:image/png;base64,${pngOf(cover, colour).toString("base64")}`;
}

const drawn = new Map<string, string>();

/**
 * The picture of a version, drawn once for each id, text and size: a page draws
 * the same one on the front page and on the dot's own, and many versions share
 * a size. Its address, ready for an `<image>`.
 */
export function pictureOf(
  id: string,
  text: string,
  side: number,
  abandoned: boolean
): string {
  const key = `${id}\u0000${side}\u0000${abandoned}\u0000${text}`;
  let url = drawn.get(key);
  if (url === undefined) {
    url = coverUrl(coverOf(id, text, side, abandoned));
    drawn.set(key, url);
  }
  return url;
}
