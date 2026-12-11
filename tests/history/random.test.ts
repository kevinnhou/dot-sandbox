// Seeded random histories (tests/helpers/random-history.ts): the walk's facts
// and the fold's dots and well-formedness agree with what Git itself reports
// on every commit, with the snapshot held where an override says (§9.1).
// RANDOM_SEEDS and RANDOM_COMMITS explore further than the defaults.
import { describe, expect, test } from "bun:test";
import { TREE_MODE } from "@/lib/history/tree";
import { factsAgreeWithGit, foldAgreesWithGit } from "../helpers/oracle";
import { randomHistory } from "../helpers/random-history";

const SEEDS = Number(process.env.RANDOM_SEEDS ?? 8);
const COMMITS = Number(process.env.RANDOM_COMMITS ?? 25);

const KINDS = [
  "bundles",
  "held with changes",
  "moves",
  "swaps",
  "well-formed",
  ...["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"],
];

/**
 * How often a seed's history showed each kind of case, once it agreed with
 * Git. Each seed runs once, whichever test asks first, so the tests can run
 * alone or in any order.
 */
const runs = new Map<number, Promise<Map<string, number>>>();
const run = (seed: number) => {
  const known = runs.get(seed);
  if (known) {
    return known;
  }
  const started = check(seed);
  runs.set(seed, started);
  return started;
};

async function check(seed: number): Promise<Map<string, number>> {
  const seen = new Map<string, number>();
  const count = (key: string, n = 1) => seen.set(key, (seen.get(key) ?? 0) + n);
  using repo = randomHistory(seed, COMMITS);
  const chain = await factsAgreeWithGit(repo);
  const { extraction, steps } = await foldAgreesWithGit(repo);
  for (const { facts, sha } of chain) {
    const held =
      extraction.overrides.byCommit.has(sha) &&
      steps.find((step) => step.sha === sha)?.malformed.length;
    count("held with changes", held && facts.changes.length > 0 ? 1 : 0);
    // A file and a folder trading one name.
    count(
      "swaps",
      facts.changes.filter(
        (c) =>
          c.from &&
          c.to &&
          (c.from.mode === TREE_MODE) !== (c.to.mode === TREE_MODE)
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
  return seen;
}

const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);

describe("seeded random histories", () => {
  for (const seed of seeds) {
    test(`agree with Git, seed ${seed}`, async () => {
      expect((await run(seed)).size).toBeGreaterThan(0);
    });
  }

  test("cover bundles, moves, swapped names, held snapshots, every way to be malformed and none", async () => {
    const all = await Promise.all(seeds.map(run));
    const missing = KINDS.filter((kind) =>
      all.every((seen) => (seen.get(kind) ?? 0) === 0)
    );
    expect(missing).toEqual([]);
  });
});
