// Seeded random histories (tests/helpers/random-history.ts): the walk's facts
// and the fold's dots and well-formedness agree with what Git itself reports
// on every commit, with the snapshot held where an override says (§9.1).
import { describe, expect, test } from "bun:test";
import { factsAgreeWithGit, foldAgreesWithGit } from "../helpers/oracle";
import { randomHistory } from "../helpers/random-history";

const SEEDS = 8;
const COMMITS = 25;

const seen: Record<string, number> = {
  bundles: 0,
  "held with changes": 0,
  moves: 0,
  swaps: 0,
  "well-formed": 0,
};
for (const rule of ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"]) {
  seen[rule] = 0;
}
const count = (key: string, n = 1) => {
  seen[key] = (seen[key] ?? 0) + n;
};

describe("seeded random histories", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    test(`agree with Git, seed ${seed}`, async () => {
      using repo = randomHistory(seed, COMMITS);
      const chain = await factsAgreeWithGit(repo);
      const { extraction, steps } = await foldAgreesWithGit(repo);
      for (const { facts, sha } of chain) {
        const held =
          extraction.overrides.byCommit.has(sha) &&
          steps.find((step) => step.sha === sha)?.malformed.length;
        count("held with changes", held && facts.changes.length > 0 ? 1 : 0);
        count(
          "swaps",
          facts.changes.filter(
            (c) => c.from && c.to && c.from.mode !== c.to.mode
          ).length
        );
      }
      for (const step of steps) {
        count(
          "bundles",
          [...step.snapshot.values()].filter((d) => d.bundle).length
        );
        count(
          "moves",
          [...step.changed.values()].filter(
            (c) => c.before && c.after && c.before.path !== c.after.path
          ).length
        );
        count("well-formed", step.malformed.length === 0 ? 1 : 0);
        for (const { rule } of step.malformed) {
          count(rule);
        }
      }
    });
  }

  test("cover bundles, moves, swapped names, held snapshots, every way to be malformed and none", () => {
    const missing = Object.entries(seen).filter(([, n]) => n === 0);
    expect(missing).toEqual([]);
  });
});
