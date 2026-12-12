// The look (ARCHITECTURE.md §13.6): the colours the table names are the ones
// the stylesheet sets, every colour that text is set in reads on white at 4.5:1
// or better, and no page of ours sends script to the browser.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PROJECT } from "../helpers/repo";

const read = (...path: string[]) =>
  readFileSync(join(PROJECT, ...path), "utf8");

const TOKEN = /--(?<name>[a-z]+): (?<value>#[0-9a-f]{3,6});/gu;
const ROW = /^\| (?<name>[A-Z][a-z]+) \| `(?<value>#[0-9a-f]{3,6})` \|/gmu;

const SHORT = /^#(?<r>.)(?<g>.)(?<b>.)$/u;
const SOURCE = /\.tsx?$/u;
const CLIENT = /^["']use client["']/mu;

/** `#fff` as `#ffffff`, so that one colour is spelt one way. */
const full = (hex = "") =>
  hex.replace(SHORT, (_, r, g, b) => `#${r}${r}${g}${g}${b}${b}`);

const colours = (text: string, pattern: RegExp) =>
  Object.fromEntries(
    [...text.matchAll(pattern)].map(({ groups }) => [
      (groups?.name ?? "").toLowerCase(),
      full(groups?.value),
    ])
  );

/** The relative luminance of a colour, as WCAG 2 defines it. */
function luminance(hex: string) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.039_28
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort(
    (x, y) => y - x
  );
  return (light + 0.05) / (dark + 0.05);
};

describe("the colours", () => {
  const css = colours(read("src", "app", "globals.css"), TOKEN);

  test("are the ones ARCHITECTURE.md names", () => {
    const named = colours(read("ARCHITECTURE.md"), ROW);
    for (const name of [
      "ground",
      "ink",
      "mid",
      "soft",
      "line",
      "faint",
      "rule",
    ]) {
      expect([name, css[name]]).toEqual([name, named[name]]);
    }
  });

  test("that text is set in read on the ground at 4.5:1 or better", () => {
    for (const name of ["ink", "mid", "soft", "faint"]) {
      const ratio = contrast(css[name] ?? "", css.ground ?? "");
      expect([name, ratio >= 4.5]).toEqual([name, true]);
    }
  });
});

describe("script", () => {
  test("is never ours: no component runs in the browser", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory()
          ? files(join(dir, entry.name))
          : [join(dir, entry.name)]
      );
    const clients = files(join(PROJECT, "src")).filter(
      (file) => SOURCE.test(file) && CLIENT.test(readFileSync(file, "utf8"))
    );
    expect(clients).toEqual([]);
  });
});
