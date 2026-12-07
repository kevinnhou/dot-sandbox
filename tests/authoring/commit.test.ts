// Committing what the CLI composes (VERSION_CONTROL.md §14.1): what happens to
// the index when something other than a broken rule stops the commit, and
// what is said when Git makes a different commit from the one checked.
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitChecked, renderDifference } from "@/lib/authoring/commit";
import { openGit } from "@/lib/history/git";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, createRepo } from "../helpers/repo";

const dotFile = (body = "Text.") =>
  `---\ntitle: A\nkind: thought\nborn: 2026-12-06\n---\n\n${body}\n`;

const REVISION = "revise: a\n\nWhy.\n\nDot: a\n";

/** One dot, `a`, born. */
function seed(repo: TestRepo) {
  repo.write("dots/a.mdx", dotFile());
  repo.commit("dot: A\n\nDot: a\n");
}

const gitOf = (repo: TestRepo, env = repo.env) =>
  openGit({ cwd: repo.dir, env });

/** What is staged, as `git status --short` lists it. */
const staged = (repo: TestRepo) =>
  repo
    .git(["diff", "--cached", "--name-status"])
    .trim()
    .split("\n")
    .filter(Boolean);

describe("when something stops the commit that is not a rule", () => {
  test("puts the index back when Git cannot make the candidate", async () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("Changed."));
    // No name to give the commit: `commit-tree` refuses.
    const env = { ...repo.env, GIT_AUTHOR_NAME: "", GIT_COMMITTER_NAME: "" };
    await expect(
      commitChecked(gitOf(repo, env), undefined, {
        message: REVISION,
        stage: ["dots/a.mdx"],
      })
    ).rejects.toThrow("empty ident name");
    expect(staged(repo)).toEqual([]);
    expect(repo.git(["status", "--short"])).toBe(" M dots/a.mdx\n");
  });

  test("puts the index back when the check cannot read the history", async () => {
    using source = createRepo();
    seed(source);
    source.write("README.md", "Hello\n");
    source.commit("docs: add a readme\n");
    using shallow = cloneRepo(source.dir, { depth: 1 });
    shallow.write("dots/a.mdx", dotFile("Changed."));
    await expect(
      commitChecked(gitOf(shallow), undefined, {
        message: REVISION,
        stage: ["dots/a.mdx"],
      })
    ).rejects.toThrow("incomplete history");
    expect(staged(shallow)).toEqual([]);
    expect(shallow.git(["status", "--short"])).toBe(" M dots/a.mdx\n");
  });

  test("leaves the index as it was found when a rule refuses the commit", async () => {
    using repo = createRepo();
    seed(repo);
    repo.write("README.md", "Hello\n");
    repo.git(["add", "README.md"]);
    repo.write("dots/a.mdx", dotFile("Changed."));
    // README.md was staged first, so E2 refuses a revision that takes it too.
    const made = await commitChecked(gitOf(repo), undefined, {
      message: REVISION,
      stage: ["dots/a.mdx"],
    });
    expect(made.committed).toBe(false);
    expect(staged(repo)).toEqual(["A\tREADME.md"]);
  });
});

describe("when Git makes a different commit from the one checked", () => {
  test("agrees with a commit that Git makes as it was checked", async () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("Changed."));
    const made = await commitChecked(gitOf(repo), undefined, {
      message: REVISION,
      stage: ["dots/a.mdx"],
    });
    expect(made).toMatchObject({ committed: true, differs: [] });
  });

  test("says so during a merge, which makes a commit with two parents, and gives the verdict on that", async () => {
    using repo = createRepo();
    seed(repo);
    repo.git(["branch", "side"]);
    repo.git(["switch", "--quiet", "side"]);
    repo.commit("docs: nothing to merge\n", { allowEmpty: true });
    repo.git(["switch", "--quiet", "main"]);
    repo.git(["merge", "--no-ff", "--no-commit", "side"]);
    repo.write("dots/a.mdx", dotFile("Changed."));
    const git = gitOf(repo);
    const made = await commitChecked(git, undefined, {
      message: REVISION,
      stage: ["dots/a.mdx"],
    });
    if (!made.committed) {
      throw new Error("the candidate, with one parent, was refused");
    }
    expect(made.differs).toEqual(["its parents"]);
    expect(made.sha).toBe(repo.sha("HEAD"));
    expect(
      repo.git(["rev-list", "--parents", "-1", "HEAD"]).split(" ")
    ).toHaveLength(3);
    // G1: the verdict is on the merge commit, which the candidate was not.
    expect(made.verdict.problems.map(({ rule }) => rule)).toContain("G1");
    const said = renderDifference(made);
    expect(said).toContain("different commit from the one that was checked");
    expect(said).toContain("its parents differ");
    expect(said).toContain("breaks the rules");
    expect(said).toContain(made.sha.slice(0, 7));
  });

  test("says so when a hook changes the message, and gives the verdict on what it made", async () => {
    const hooks = mkdtempSync(join(tmpdir(), "dot-hooks-"));
    try {
      using repo = createRepo({ hooksPath: hooks });
      seed(repo);
      // From here on, a hook adds a line to every message.
      writeFileSync(
        join(hooks, "commit-msg"),
        '#!/bin/sh\nprintf "Note: added by a hook\\n" >> "$1"\n'
      );
      chmodSync(join(hooks, "commit-msg"), 0o755);
      repo.write("dots/a.mdx", dotFile("Changed."));
      const made = await commitChecked(gitOf(repo), undefined, {
        message: REVISION,
        stage: ["dots/a.mdx"],
      });
      if (!made.committed) {
        throw new Error("the candidate was refused");
      }
      expect(made.differs).toEqual(["its message"]);
      expect(made.sha).toBe(repo.sha("HEAD"));
      expect(repo.git(["log", "-1", "--format=%B"])).toContain(
        "Note: added by a hook"
      );
      expect(renderDifference(made)).toContain("its message differ");
    } finally {
      rmSync(hooks, { force: true, recursive: true });
    }
  });
});
