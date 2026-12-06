// Seeded random writing histories (tests/helpers/writing-history.ts): every
// prefix keeps every rule, and its findings are those that §11's definitions,
// applied literally, give (tests/helpers/review-oracle.ts). Only the last
// commit holds overrides, so only the whole chain is read with them.
// RANDOM_SEEDS and RANDOM_COMMITS explore further than the defaults.
import { describe, expect, test } from "bun:test";
import { check } from "@/lib/history/check";
import { NO_OVERRIDES } from "@/lib/history/overrides";
import type { Finding } from "@/lib/history/reviews";
import { foldAgreesWithGit } from "../helpers/oracle";
import { findingsByDefinition } from "../helpers/review-oracle";
import { writingHistory } from "../helpers/writing-history";

const SEEDS = Number(process.env.RANDOM_SEEDS ?? 8);
const COMMITS = Number(process.env.RANDOM_COMMITS ?? 30);

const KINDS = [
  "findings",
  "deferred",
  "set aside",
  "withdrawn",
  "dependant withdrawn",
  "since no moment",
  "baseline no moment",
  "checked",
  "cleared",
  "exempt",
  "other trailers",
  "changed by overrides",
];

/** How often each kind of case appeared, once every prefix agreed. */
const runs = new Map<number, Promise<Map<string, number>>>();
const run = (seed: number) => {
  const known = runs.get(seed) ?? agree(seed);
  runs.set(seed, known);
  return known;
};

async function agree(seed: number): Promise<Map<string, number>> {
  const seen = new Map<string, number>();
  const count = (key: string, n = 1) => seen.set(key, (seen.get(key) ?? 0) + n);
  using repo = writingHistory(seed, COMMITS);
  const { extraction, steps } = await foldAgreesWithGit(repo);
  const last = extraction.chain.length - 1;
  const index = (sha: string) => steps.findIndex((step) => step.sha === sha);
  let before = 0;
  for (let n = 0; n <= last; n += 1) {
    const overridden = n === last;
    const prefix = {
      ...extraction,
      chain: extraction.chain.slice(0, n + 1),
      overrides: overridden ? extraction.overrides : NO_OVERRIDES,
    };
    const { findings = [], problems } = check(prefix);
    expect({
      n,
      problems: problems.map((p) => `${p.rule} ${p.problem}`),
    }).toEqual({ n, problems: [] });
    expect({ findings, n }).toEqual({
      findings: findingsByDefinition(extraction, steps, n, overridden),
      n,
    });
    count("findings", findings.length);
    count("deferred", findings.filter((f) => f.deferredUntil).length);
    count("withdrawn", findings.filter((f) => f.withdrawn).length);
    count(
      "dependant withdrawn",
      findings.filter((f) => f.dependentWithdrawn).length
    );
    count("since no moment", findings.filter((f) => !f.since.moment).length);
    count(
      "baseline no moment",
      findings.filter((f) => !f.baseline.moment).length
    );
    // Whether a commit after the baseline, up to this one, names the
    // dependant with a trailer about the target, as its own message says.
    const after = (f: Finding, trailer: string) =>
      extraction.chain
        .slice(index(f.baseline.sha) + 1, n + 1)
        .some(
          ({ facts: { message } }) =>
            message.includes(`Dot: ${f.dependent}\n`) &&
            message.includes(`${trailer}: ${f.target}`)
        );
    count(
      "set aside",
      findings.filter((f) => !f.deferredUntil && after(f, "Defer")).length
    );
    count(
      "checked",
      findings.filter((f) =>
        extraction.chain[index(f.baseline.sha)]?.facts.message.includes(
          `Checked: ${f.target}`
        )
      ).length
    );
    count("cleared", findings.length < before ? 1 : 0);
    before = findings.length;
    if (overridden) {
      const plain = check({ ...prefix, overrides: NO_OVERRIDES }).findings;
      count(
        "changed by overrides",
        JSON.stringify(plain) === JSON.stringify(findings) ? 0 : 1
      );
    }
  }
  for (const override of extraction.overrides.byCommit.values()) {
    count(override.message === undefined ? "exempt" : "other trailers");
  }
  return seen;
}

const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);

describe("seeded random writing histories", () => {
  for (const seed of seeds) {
    test(`have the findings §11 defines at every commit, seed ${seed}`, async () => {
      expect((await run(seed)).size).toBeGreaterThan(0);
    });
  }

  test("cover deferrals, withdrawals, checks, maintenance and overrides", async () => {
    const all = await Promise.all(seeds.map(run));
    const missing = KINDS.filter((kind) =>
      all.every((seen) => (seen.get(kind) ?? 0) === 0)
    );
    expect(missing).toEqual([]);
  });
});
