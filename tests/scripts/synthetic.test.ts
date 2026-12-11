// The synthetic-repository generator (scripts/synthetic.ts): a plain script
// whose history keeps every rule, so that extraction can be timed on one the
// size of the author's (ROADMAP.md Phase 5, Step 5.3). The engine is the
// judge: the history must pass the same check as the build.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkChain } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import type { Options } from "../../scripts/synthetic";
import { synthesise, writeSynthetic } from "../../scripts/synthetic";
import { PROJECT } from "../helpers/repo";

const SCRIPT = join(PROJECT, "scripts", "synthetic.ts");
const SMALL: Options = { commits: 300, dots: 60, folders: 0, seed: 1 };

/** A folder that is removed when the test is done. */
function tempDir() {
  const path = mkdtempSync(join(tmpdir(), "dot-synthetic-"));
  return { path, [Symbol.dispose]: () => rmSync(path, { recursive: true }) };
}

describe("the synthetic history", () => {
  for (const folders of [0, 4]) {
    test(`keeps every rule, with ${folders === 0 ? "every dot in dots/" : `dots in ${folders} folders`}`, async () => {
      using dir = tempDir();
      const repo = join(dir.path, "repo");
      const options = { ...SMALL, folders };
      const { kinds } = await writeSynthetic(repo, options);
      const verdict = await checkChain(openGit({ cwd: repo }));
      expect(verdict.problems).toEqual([]);
      expect(verdict.commits).toBe(options.commits);
      expect(verdict.dots).toBe(options.dots);
      expect(kinds.dot).toBe(options.dots);
      // It reviews what it writes, so the findings are not empty.
      expect(verdict.findings?.length).toBeGreaterThan(0);
      // Not every commit is writing, and some of those touch dots.
      expect(kinds.other).toBeGreaterThan(0);
      expect(verdict.unwritten.length).toBeGreaterThan(0);
    });
  }

  test("is the mix of Phase 2: mostly revisions, then revisits, then other commits", () => {
    const { commits, summary } = synthesise({
      commits: 1200,
      dots: 365,
      folders: 0,
      seed: 3,
    });
    const { dot, other, revise, revisit } = summary.kinds;
    expect(commits).toHaveLength(1200);
    expect(dot + other + revise + revisit).toBe(1200);
    expect(dot).toBe(365);
    expect(revise).toBeGreaterThan(revisit);
    expect(revisit).toBeGreaterThan(other / 2);
    expect(other).toBeGreaterThan(50);
  });

  test("reviews with Checked: and Defer:, and has bundles, moves and withdrawn dots", () => {
    const { commits, summary } = synthesise({ ...SMALL, folders: 4, seed: 2 });
    const messages = commits.map((c) => c.message);
    expect(messages.some((m) => m.includes("\nChecked: "))).toBe(true);
    expect(messages.some((m) => m.includes("\nDefer: "))).toBe(true);
    expect(summary.reviews).toBeGreaterThan(0);
    const paths = commits.flatMap((c) => c.changes.map((f) => f.path));
    expect(paths.some((p) => p.endsWith("/sketch.svg"))).toBe(true);
    expect(messages).toContain("chore: move a dot\n");
    expect(messages).toContain("chore: tidy a dot\n");
    const files = commits.flatMap((c) => c.changes.map((f) => f.content ?? ""));
    expect(files.some((text) => text.includes("status: abandoned"))).toBe(true);
    expect(files.some((text) => text.includes("quote: ["))).toBe(true);
  });

  test("gives the same commits for the same seed, and others for another", () => {
    const first = synthesise(SMALL);
    expect(synthesise(SMALL)).toEqual(first);
    expect(synthesise({ ...SMALL, seed: 2 })).not.toEqual(first);
  });

  test("gives the same commit SHAs for the same seed, on any machine", async () => {
    using dir = tempDir();
    const heads = await Promise.all(
      ["a", "b"].map(async (name) => {
        const repo = join(dir.path, name);
        await writeSynthetic(repo, SMALL);
        return (await checkChain(openGit({ cwd: repo }))).head;
      })
    );
    expect(heads[0]).toBeDefined();
    expect(heads[1]).toBe(heads[0]);
  });

  test("needs more commits than dots, and a folder with nothing in it", async () => {
    expect(() => synthesise({ ...SMALL, commits: SMALL.dots })).toThrow(
      "at least one more commit"
    );
    using dir = tempDir();
    writeFileSync(join(dir.path, "occupied"), "");
    await expect(writeSynthetic(dir.path, SMALL)).rejects.toThrow("not empty");
  });

  test("runs as a command that says what it made", () => {
    using dir = tempDir();
    const repo = join(dir.path, "repo");
    const made = spawnSync("bun", [
      SCRIPT,
      repo,
      "--dots",
      "10",
      "--commits",
      "40",
    ]);
    expect(made.status).toBe(0);
    expect(made.stdout.toString()).toContain("10 dot,");
    const refused = spawnSync("bun", [SCRIPT]);
    expect(refused.status).toBe(2);
    expect(refused.stderr.toString()).toContain("Usage:");
  });
});
