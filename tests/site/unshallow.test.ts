// Full history on a host that clones shallowly (VERSION_CONTROL.md §15.2): a
// clone that is still shallow fetches the rest from an address the build's
// environment gives, and without one the build fails in plain words (§12.1).
import { describe, expect, test } from "bun:test";
import { checkChain } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import { HistoryError } from "@/lib/history/repository";
import { completeHistory, sourceOf } from "@/lib/unshallow";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, createRepo } from "../helpers/repo";

/** A repository with `n` commits of dots. */
function history(n: number): TestRepo {
  const repo = createRepo();
  for (let i = 1; i <= n; i += 1) {
    repo.write(
      `dots/d${i}.mdx`,
      `---\nkind: thought\ntitle: D${i}\nborn: 2026-01-01\n---\nText.\n`
    );
    repo.commit(`dot: D${i}\n\nDot: d${i}\n`);
  }
  return repo;
}

const FETCH_FAILED =
  /^incomplete history: this clone is shallow, and fetching the rest from .*missing failed: /u;

const shallow = (repo: TestRepo) =>
  repo.git(["rev-parse", "--is-shallow-repository"]).trim();

describe("the address to fetch the rest of the history from", () => {
  test("is the repository's public address, from the build's environment", () => {
    expect(
      sourceOf({
        VERCEL_GIT_REPO_OWNER: "an-owner",
        VERCEL_GIT_REPO_SLUG: "a-repo",
      })
    ).toBe("https://github.com/an-owner/a-repo.git");
  });

  test("is none without both names, or when the fallback is switched off", () => {
    expect(sourceOf({})).toBeUndefined();
    expect(sourceOf({ VERCEL_GIT_REPO_OWNER: "an-owner" })).toBeUndefined();
    expect(
      sourceOf({
        DOT_NO_UNSHALLOW: "1",
        VERCEL_GIT_REPO_OWNER: "an-owner",
        VERCEL_GIT_REPO_SLUG: "a-repo",
      })
    ).toBeUndefined();
  });
});

describe("completing a shallow clone", () => {
  test("fetches the rest of the history, which is then checked in full", async () => {
    using source = history(6);
    using clone = cloneRepo(source.dir, { depth: 2 });
    expect(shallow(clone)).toBe("true");
    const git = openGit({ cwd: clone.dir, env: clone.env });
    await expect(checkChain(git)).rejects.toThrow(HistoryError);
    expect(await completeHistory(git, source.dir)).toBe(true);
    expect(shallow(clone)).toBe("false");
    const verdict = await checkChain(git);
    expect([verdict.commits, verdict.dots, verdict.problems]).toEqual([
      6,
      6,
      [],
    ]);
  });

  test("does nothing for a clone that is complete, or without an address", async () => {
    using source = history(3);
    using full = cloneRepo(source.dir);
    const complete = openGit({ cwd: full.dir, env: full.env });
    expect(await completeHistory(complete, source.dir)).toBe(false);
    expect(complete.processes.some((args) => args.startsWith("fetch"))).toBe(
      false
    );
    using thin = cloneRepo(source.dir, { depth: 1 });
    const git = openGit({ cwd: thin.dir, env: thin.env });
    expect(await completeHistory(git, undefined)).toBe(false);
    expect(shallow(thin)).toBe("true");
  });

  test("says that the clone is shallow when it cannot fetch the rest", async () => {
    using source = history(3);
    using clone = cloneRepo(source.dir, { depth: 1 });
    const git = openGit({ cwd: clone.dir, env: clone.env });
    await expect(completeHistory(git, `${source.dir}/missing`)).rejects.toThrow(
      FETCH_FAILED
    );
  });
});
