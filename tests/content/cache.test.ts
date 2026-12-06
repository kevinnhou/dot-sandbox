// What each body was found to use is kept between runs (ARCHITECTURE.md §15.3),
// so that a check reads the bodies that changed and not every body at HEAD. Like
// the readings of history, it can spare work and never change a verdict (T7).
import { expect, test } from "bun:test";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkChain, openProjectCaches } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import { withBody } from "../helpers/content";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

/** A folder that is removed when the test is done. */
function tempDir() {
  const path = mkdtempSync(join(tmpdir(), "dot-bodies-"));
  return { path, [Symbol.dispose]: () => rmSync(path, { recursive: true }) };
}

const check = async (repo: TestRepo, dir?: string) => {
  const caches = dir === undefined ? undefined : await openProjectCaches(dir);
  const verdict = await checkChain(
    openGit({ cwd: repo.dir, env: repo.env }),
    undefined,
    caches
  );
  return {
    caches,
    problems: verdict.problems.map((p) => `${p.rule} ${p.problem}`),
  };
};

/** Three dots, one of which links to a dot that is not there. */
function threeDots() {
  const repo = createRepo();
  repo.write("dots/a.mdx", withBody("A, and [b](/b).\n"));
  repo.write("dots/b.mdx", withBody("B, and [nowhere](/nowhere).\n"));
  repo.write("dots/c.mdx", withBody("C.\n"));
  repo.commit("dot: Three\n\nDot: a\nDot: b\nDot: c\n");
  return repo;
}

const EXPECTED = [
  "C2 In `dots/b.mdx` at line 6, column 8, `/nowhere` goes to `nowhere`, which is not a dot.",
];

test("T7 the bodies' cache gives the verdict that none does, filling and full", async () => {
  using repo = threeDots();
  using dir = tempDir();
  expect((await check(repo)).problems).toEqual(EXPECTED);
  const filling = await check(repo, dir.path);
  expect(filling.problems).toEqual(EXPECTED);
  expect([
    filling.caches?.analyses.hits,
    filling.caches?.analyses.misses,
  ]).toEqual([0, 3]);
  const full = await check(repo, dir.path);
  expect(full.problems).toEqual(EXPECTED);
  expect([full.caches?.analyses.hits, full.caches?.analyses.misses]).toEqual([
    3, 0,
  ]);
});

test("a body that changes is read again, and the rest are not", async () => {
  using repo = threeDots();
  using dir = tempDir();
  await check(repo, dir.path);
  repo.write("dots/c.mdx", withBody("C, and [a](/a).\n"));
  repo.commit("revise: C\n\nLinked.\n\nDot: c\n");
  const next = await check(repo, dir.path);
  expect(next.problems).toEqual(EXPECTED);
  expect([next.caches?.analyses.hits, next.caches?.analyses.misses]).toEqual([
    2, 1,
  ]);
});

test("a link that stops being broken is noticed though no body changed", async () => {
  using repo = threeDots();
  using dir = tempDir();
  await check(repo, dir.path);
  repo.write("dots/nowhere.mdx", withBody("Now it is.\n"));
  repo.commit("dot: Nowhere\n\nDot: nowhere\n");
  const next = await check(repo, dir.path);
  expect(next.problems).toEqual([]);
  expect([next.caches?.analyses.hits, next.caches?.analyses.misses]).toEqual([
    3, 1,
  ]);
});

test("a file another reader wrote is discarded, as if it were empty", async () => {
  using repo = threeDots();
  using dir = tempDir();
  await check(repo, dir.path);
  const file = join(dir.path, "bodies.json");
  const [header, ...rest] = readFileSync(file, "utf8").split("\n");
  const other = { ...JSON.parse(header ?? ""), fingerprint: "0".repeat(40) };
  writeFileSync(file, [JSON.stringify(other), ...rest].join("\n"));
  const next = await check(repo, dir.path);
  expect(next.problems).toEqual(EXPECTED);
  expect([next.caches?.analyses.hits, next.caches?.analyses.misses]).toEqual([
    0, 3,
  ]);
});

test("a run that found every body in the file does not write it again", async () => {
  using repo = threeDots();
  using dir = tempDir();
  await check(repo, dir.path);
  const file = join(dir.path, "bodies.json");
  // A file is written under another name and renamed into place, so a new one has a new inode.
  const before = statSync(file);
  await check(repo, dir.path);
  const after = statSync(file);
  expect([after.ino, after.mtimeMs]).toEqual([before.ino, before.mtimeMs]);
});
