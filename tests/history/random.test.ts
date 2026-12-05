// Seeded random histories (tests/helpers/random-history.ts): the walk's facts
// and the fold's dots agree with what Git itself reports on every commit.
import { describe, expect, test } from "bun:test";
import { factsAgreeWithGit, foldAgreesWithGit } from "../helpers/oracle";
import { randomHistory } from "../helpers/random-history";

const SEEDS = 8;
const COMMITS = 25;

const seen = { bundles: 0, moves: 0, repeatedIds: 0, swaps: 0 };

describe("seeded random histories", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    test(`agree with Git, seed ${seed}`, async () => {
      using repo = randomHistory(seed, COMMITS);
      const chain = await factsAgreeWithGit(repo);
      const { steps } = await foldAgreesWithGit(repo);
      for (const { facts } of chain) {
        seen.swaps += facts.changes.filter(
          (c) => c.from && c.to && c.from.mode !== c.to.mode
        ).length;
      }
      for (const step of steps) {
        seen.repeatedIds += step.duplicates.length;
        seen.bundles += [...step.snapshot.values()].filter(
          (d) => d.bundle
        ).length;
        seen.moves += [...step.changed.values()].filter(
          (c) => c.before && c.after && c.before.path !== c.after.path
        ).length;
      }
    });
  }

  test("cover bundles, moves, repeated ids and swapped names", () => {
    const missing = Object.entries(seen).filter(([, count]) => count === 0);
    expect(missing).toEqual([]);
  });
});
