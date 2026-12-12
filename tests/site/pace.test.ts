// The pace of the site (ARCHITECTURE.md §13.6): every duration is a token of
// globals.css, the scripts' timings agree with those tokens and with each
// other, and the quick things stay quick.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as pace from "../../src/components/moving/pace";
import { PROJECT } from "../helpers/repo";

const read = (...path: string[]) =>
  readFileSync(join(PROJECT, ...path), "utf8");

const globals = read("src", "app", "globals.css");
const drawings = read("src", "components", "drawings.css");

const TOKEN = /--(?<name>t-[a-z]+): (?<ms>\d+)ms;/gu;
const MOTION_LINE = /^\s*(?:transition|animation)[a-z-]*:.*$/gmu;
const LITERAL = /(?<![\w-])\d*\.?\d+m?s\b/u;

const tokens = Object.fromEntries(
  [...globals.matchAll(TOKEN)].map(({ groups }) => [
    groups?.name ?? "",
    Number(groups?.ms),
  ])
);

describe("the pace", () => {
  test("the stylesheet's durations are tokens, set once", () => {
    expect(Object.keys(tokens).sort((a, b) => a.localeCompare(b))).toEqual([
      "t-fade",
      "t-fast",
      "t-leave",
      "t-move",
      "t-nudge",
      "t-page",
    ]);
  });

  test("no drawing sets a duration of its own", () => {
    // Multi-line `transition:` lists are joined first, so each value is seen.
    const joined = drawings.replace(/,\n\s+/gu, ", ");
    const literal = [...joined.matchAll(MOTION_LINE)]
      .map((m) => m[0].trim())
      .filter((line) => LITERAL.test(line));
    expect(literal).toEqual([]);
  });

  test("a block moves for as long as the scripts wait for it", () => {
    expect(pace.MOVE).toBe(tokens["t-move"] ?? 0);
  });

  test("a hover is answered at once and never takes long", () => {
    expect(tokens["t-fast"]).toBeLessThanOrEqual(240);
    expect(tokens["t-page"]).toBeLessThanOrEqual(360);
    expect(pace.PEEK_AFTER).toBeLessThanOrEqual(150);
    // Coming back is slower than going out, but not by much.
    expect(tokens["t-leave"]).toBeGreaterThan(tokens["t-move"] ?? 0);
    expect(tokens["t-leave"]).toBeLessThanOrEqual(700);
  });

  test("a flight is home before the old words close up, and play waits for both", () => {
    expect(pace.FLIGHT_END).toBe(pace.FLIGHT + pace.SPREAD + pace.JOURNEY);
    expect(pace.MOVE + pace.FLIGHT_END).toBeLessThan(pace.SETTLE);
    expect(pace.SETTLE + pace.CLOSE).toBe(pace.PLAY_STEP);
    // Nobody waits longer than a version takes to read in "play".
    expect(pace.PLAY_STEP).toBeLessThanOrEqual(5000);
  });
});
