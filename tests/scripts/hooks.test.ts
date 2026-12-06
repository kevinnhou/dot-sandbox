// The Git hooks (VERSION_CONTROL.md §14.2–14.3), run by Git itself in test
// repositories exactly as this project runs them: `.githooks/<name>` calling
// `bun dot check --hook <name>`. post-commit and post-rewrite report what the
// build would reject, and pre-push stops it.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, createRepo, gitEnv, PROJECT } from "../helpers/repo";

/** Each hook starts Bun, so a test that makes many commits takes a while. */
const SLOW = { timeout: 30_000 };

const REPORT = "[dot] The build would reject this history.";
const STOPPED = "[dot] Push stopped: the build would reject";

const text = (title: string, body = "Text.\n") =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-12-06\n---\n${body}`;

/** Stages everything and commits it, giving what the hooks printed. */
function commit(repo: TestRepo, message: string, ...args: string[]): string {
  repo.git(["add", "--all"]);
  const result = repo.run(
    ["commit", "--quiet", "--cleanup=verbatim", "--file=-", ...args],
    message
  );
  expect(result.code).toBe(0);
  return result.stderr;
}

/** How many times the post-commit and post-rewrite report appears. */
const reports = (output: string) => output.split(REPORT).length - 1;

/** The line a problem is listed under: its commit's short SHA and subject. */
const heading = (repo: TestRepo, revision = "HEAD") =>
  repo.git(["log", "-1", "--format=%h %s", revision]).trim();

/** A repository with the hooks on, holding `a` as its first dot. */
function withA(): TestRepo {
  const repo = createRepo({ hooks: true });
  repo.write("dots/a.mdx", text("A"));
  commit(repo, "dot: A\n\nDot: a\n");
  return repo;
}

/** A revise of `a` that gives no reason, which breaks R4. */
function reviseWithoutReason(repo: TestRepo, body = "Better.\n"): string {
  repo.write("dots/a.mdx", text("A", body));
  return commit(repo, "revise: A\n\nDot: a\n");
}

describe("post-commit", () => {
  test("reports a commit the build would reject, and nothing for one it accepts", () => {
    using repo = withA();
    repo.write("dots/b.mdx", text("B"));
    expect(commit(repo, "dot: B\n\nDot: b\n")).toBe("");

    const output = reviseWithoutReason(repo);
    expect(output).toStartWith(`${REPORT}\n\n${heading(repo)}\n  R4 (§8.2)`);
    expect(reports(output)).toBe(1);
    // It reports, but cannot stop the commit.
    expect(heading(repo)).toEndWith("revise: A");
  });

  test(
    "reports a commit made from a folder inside the repository",
    () => {
      using repo = withA();
      repo.write("dots/a.mdx", text("A", "Better.\n"));
      repo.git(["add", "--all"]);
      const result = spawnSync(
        "git",
        ["commit", "--quiet", "--message=revise: A\n\nDot: a"],
        { cwd: join(repo.dir, "dots"), env: repo.env }
      );
      expect(result.status).toBe(0);
      expect(result.stderr.toString()).toStartWith(
        `${REPORT}\n\n${heading(repo)}\n  R4`
      );
    },
    SLOW
  );

  test(
    "reports after an amend, once",
    () => {
      using repo = withA();
      reviseWithoutReason(repo);
      const output = commit(repo, "revise: A, again\n\nDot: a\n", "--amend");
      expect(output).toStartWith(`${REPORT}\n\n${heading(repo)}\n  R4`);
      expect(reports(output)).toBe(1);
      // Amending in the reason leaves nothing to report.
      expect(
        commit(repo, "revise: A\n\nSaid better.\n\nDot: a\n", "--amend")
      ).toBe("");
    },
    SLOW
  );

  test(
    "reports after a cherry-pick",
    () => {
      using repo = withA();
      repo.git(["switch", "--quiet", "-c", "side"]);
      reviseWithoutReason(repo);
      repo.git(["switch", "--quiet", "main"]);
      const result = repo.run(["cherry-pick", "side"]);
      expect(result.code).toBe(0);
      expect(result.stderr).toContain(`${REPORT}\n\n${heading(repo)}\n  R4`);
    },
    SLOW
  );

  test(
    "reports after a revert",
    () => {
      using repo = withA();
      // Reverting the dot's own commit deletes it, which G4 forbids.
      const result = repo.run(["revert", "--no-edit", "HEAD"]);
      expect(result.code).toBe(0);
      expect(result.stderr).toContain(`${REPORT}\n\n${heading(repo)}\n  G4`);
    },
    SLOW
  );
});

/** A branch `side` with a revise that breaks R4, behind a new commit on main. */
function sideBehindMain(repo: TestRepo): void {
  repo.git(["switch", "--quiet", "-c", "side"]);
  reviseWithoutReason(repo);
  repo.write("README.md", "Hello\n");
  commit(repo, "docs: add a readme\n");
  repo.git(["switch", "--quiet", "main"]);
  repo.write("dots/b.mdx", text("B"));
  commit(repo, "dot: B\n\nDot: b\n");
  repo.git(["switch", "--quiet", "side"]);
}

describe("post-rewrite", () => {
  test(
    "reports once after a rebase, during which post-commit stays quiet",
    () => {
      using repo = withA();
      sideBehindMain(repo);
      // Two commits are replayed, each with its own post-commit, then
      // post-rewrite runs once.
      const result = repo.run(["rebase", "main"]);
      expect(result.code).toBe(0);
      expect(reports(result.stderr)).toBe(1);
      expect(result.stderr).toContain(
        `${REPORT}\n\n${heading(repo, "HEAD~1")}`
      );
    },
    SLOW
  );

  test(
    "reports once after rebase --apply, which replays without post-commit",
    () => {
      using repo = withA();
      sideBehindMain(repo);
      const result = repo.run(["rebase", "--quiet", "--apply", "main"]);
      expect(result.code).toBe(0);
      expect(reports(result.stderr)).toBe(1);
      expect(result.stderr).toStartWith(
        `${REPORT}\n\n${heading(repo, "HEAD~1")}\n  R4`
      );
    },
    SLOW
  );

  test(
    "reports once after a rebase that stops for a conflict and is continued",
    () => {
      using repo = withA();
      sideBehindMain(repo);
      // main changes the readme too, so replaying it conflicts.
      repo.git(["switch", "--quiet", "main"]);
      repo.write("README.md", "Hi\n");
      commit(repo, "docs: add a greeting\n");
      repo.git(["switch", "--quiet", "side"]);

      const stopped = repo.run(["rebase", "main"]);
      expect(stopped.code).not.toBe(0);
      expect(reports(stopped.stderr)).toBe(0);
      repo.write("README.md", "Hello\n");
      repo.git(["add", "README.md"]);
      // A commit made while the rebase is stopped stays quiet too.
      expect(commit(repo, "docs: add a readme\n")).toBe("");

      const continued = repo.run([
        "-c",
        "core.editor=true",
        "rebase",
        "--continue",
      ]);
      expect(continued.code).toBe(0);
      expect(reports(continued.stderr)).toBe(1);
      expect(continued.stderr).toContain(
        `${REPORT}\n\n${heading(repo, "HEAD~1")}\n  R4`
      );
    },
    SLOW
  );

  test(
    "stays quiet after a rebase that leaves nothing to report",
    () => {
      using repo = withA();
      repo.git(["switch", "--quiet", "-c", "side"]);
      repo.write("README.md", "Hello\n");
      commit(repo, "docs: add a readme\n");
      repo.git(["switch", "--quiet", "main"]);
      repo.write("dots/b.mdx", text("B"));
      commit(repo, "dot: B\n\nDot: b\n");
      repo.git(["switch", "--quiet", "side"]);
      expect(repo.run(["rebase", "--quiet", "main"])).toMatchObject({
        code: 0,
        stderr: "",
      });
    },
    SLOW
  );

  test(
    "names a finding the commit made, and after a rebase the one it made, once",
    () => {
      using repo = withA();
      repo.write(
        "dots/b.mdx",
        text("B").replace("---\nText", "assumes: [a]\n---\nText")
      );
      expect(commit(repo, "dot: B\n\nDot: b\n")).toBe("");
      repo.git(["switch", "--quiet", "-c", "side"]);
      repo.write("dots/a.mdx", text("A", "Other text.\n"));
      const made = commit(repo, "revise: A\n\nRethought.\n\nDot: a\n");
      expect(made).toStartWith(
        "[dot] A new finding:\n  `b` assumes `a`, which has changed"
      );
      expect(made).toEndWith("[dot] 1 finding outstanding.\n");

      repo.git(["switch", "--quiet", "main"]);
      repo.write("README.md", "Hello\n");
      expect(commit(repo, "docs: add a readme\n")).toBe("");
      repo.git(["switch", "--quiet", "side"]);
      const rebased = repo.run(["rebase", "--quiet", "main"]);
      expect(rebased.code).toBe(0);
      expect(rebased.stderr.split("[dot] A new finding:")).toHaveLength(2);
    },
    SLOW
  );
});

/** A bare repository for pushing to, as `origin`. */
function withRemote(repo: TestRepo) {
  const root = mkdtempSync(join(tmpdir(), "dot-test-"));
  const dir = join(root, "remote.git");
  const env = gitEnv(join(root, "home"));
  const git = (...args: string[]) =>
    spawnSync("git", args, { cwd: root, env }).stdout.toString().trim();
  git("init", "--quiet", "--bare", dir);
  repo.git(["remote", "add", "origin", dir]);
  return {
    dir,
    /** What the remote's ref names, or "" if it has no such ref. */
    sha: (ref: string) =>
      git("--git-dir", dir, "rev-parse", "--verify", "--quiet", ref),
    [Symbol.dispose]: () => rmSync(root, { force: true, recursive: true }),
  };
}

const push = (repo: TestRepo, ...args: string[]) =>
  repo.run(["push", "--quiet", "origin", ...args]);

describe("pre-push", () => {
  test(
    "lets through a push the build would accept",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      expect(push(repo, "main")).toMatchObject({ code: 0, stderr: "" });
      expect(remote.sha("main")).toBe(repo.sha());
    },
    SLOW
  );

  test(
    "stops a push the build would reject, leaving the remote as it was",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      push(repo, "main");
      const before = remote.sha("main");
      reviseWithoutReason(repo);

      const result = push(repo, "main");
      expect(result.code).not.toBe(0);
      expect(result.stderr).toStartWith(
        `${STOPPED} main.\n\n${heading(repo)}\n  R4 (§8.2)`
      );
      expect(remote.sha("main")).toBe(before);
    },
    SLOW
  );

  test(
    "checks the commit pushed, not HEAD",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      reviseWithoutReason(repo);
      repo.git(["switch", "--quiet", "--detach", "HEAD~1"]);

      expect(push(repo, "main").stderr).toStartWith(`${STOPPED} main.`);
      expect(push(repo, "HEAD:refs/heads/earlier").code).toBe(0);
      expect(remote.sha("earlier")).toBe(repo.sha());
    },
    SLOW
  );

  test(
    "reads the overrides the pushed commit holds",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      reviseWithoutReason(repo);
      const mistake = repo.sha();
      repo.write(
        "vcs/overrides.json",
        JSON.stringify([
          {
            commit: mistake,
            message: "revise: A\n\nSaid better.\n\nDot: a\n",
            note: "Pushed without a reason.",
          },
        ])
      );
      commit(repo, "chore: give the revise its reason\n");
      expect(push(repo, "main").code).toBe(0);
      expect(remote.sha("main")).toBe(repo.sha());
    },
    SLOW
  );

  test(
    "checks the commit a pushed tag names",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      reviseWithoutReason(repo);
      repo.git(["tag", "--annotate", "--message=Tagged", "mistake"]);
      expect(push(repo, "mistake").stderr).toStartWith(
        `${STOPPED} refs/tags/mistake.`
      );
      expect(remote.sha("mistake")).toBe("");
    },
    SLOW
  );

  test(
    "deletes a branch without checking anything",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      reviseWithoutReason(repo);
      expect(push(repo, "--no-verify", "main:side").code).toBe(0);
      expect(push(repo, "--delete", "side")).toMatchObject({ code: 0 });
      expect(remote.sha("side")).toBe("");
    },
    SLOW
  );

  test(
    "is skipped by --no-verify, and the build then fails",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      reviseWithoutReason(repo);
      expect(push(repo, "--no-verify", "main")).toMatchObject({
        code: 0,
        stderr: "",
      });
      expect(remote.sha("main")).toBe(repo.sha());

      // A fresh full clone, as CI checks out what was pushed.
      using ci = cloneRepo(remote.dir);
      const check = spawnSync(
        "bun",
        [join(PROJECT, "scripts", "dot.ts"), "check"],
        { cwd: ci.dir, env: ci.env }
      );
      expect(check.status).toBe(1);
      expect(check.stdout.toString()).toStartWith(
        `${heading(ci)}\n  R4 (§8.2)`
      );
    },
    SLOW
  );
});

describe("a merge commit", () => {
  test(
    "is not reported by the merge, which runs other hooks, but by the next commit and by pre-push",
    () => {
      using repo = withA();
      using remote = withRemote(repo);
      repo.git(["switch", "--quiet", "-c", "side"]);
      repo.write("dots/b.mdx", text("B"));
      commit(repo, "dot: B\n\nDot: b\n");
      repo.git(["switch", "--quiet", "main"]);
      repo.write("README.md", "Hello\n");
      commit(repo, "docs: add a readme\n");

      const merged = repo.run([
        "merge",
        "--quiet",
        "--no-ff",
        "--no-edit",
        "side",
      ]);
      expect(merged).toMatchObject({ code: 0, stderr: "" });
      const merge = heading(repo);

      repo.write("README.md", "Hello again\n");
      const output = commit(repo, "docs: reword the readme\n");
      expect(output).toStartWith(`${REPORT}\n\n${merge}\n  G1 (§8.1)`);
      expect(push(repo, "main").stderr).toStartWith(
        `${STOPPED} main.\n\n${merge}\n  G1 (§8.1)`
      );
      expect(remote.sha("main")).toBe("");
    },
    SLOW
  );
});

describe("the hooks as bun install sets them up", () => {
  test(
    "run in every worktree, from the folder the repository tracks",
    () => {
      using repo = createRepo({ hooksPath: ".githooks" });
      for (const name of ["post-commit", "post-rewrite", "pre-push"]) {
        repo.write(
          `.githooks/${name}`,
          readFileSync(join(PROJECT, ".githooks", name))
        );
        chmodSync(join(repo.dir, ".githooks", name), 0o755);
      }
      const cli = join(PROJECT, "scripts", "dot.ts");
      repo.write(
        "package.json",
        JSON.stringify({ scripts: { dot: `bun ${JSON.stringify(cli)}` } })
      );
      expect(commit(repo, "chore: tools\n")).toBe("");

      const worktree = join(repo.dir, "..", "worktree");
      repo.git(["worktree", "add", "--quiet", "-b", "side", worktree]);
      const result = spawnSync(
        "git",
        ["commit", "--quiet", "--allow-empty", "--message=revise: nothing"],
        { cwd: worktree, env: repo.env }
      );
      expect(result.status).toBe(0);
      expect(result.stderr.toString()).toStartWith(REPORT);
    },
    SLOW
  );

  test("are switched on by the prepare script, which leaves anything but a repository alone", () => {
    const { scripts } = JSON.parse(
      readFileSync(join(PROJECT, "package.json"), "utf8")
    );
    using repo = createRepo();
    const prepare = (cwd: string, env: NodeJS.ProcessEnv) =>
      spawnSync("sh", ["-c", scripts.prepare], { cwd, env }).status;
    expect(prepare(repo.dir, repo.env)).toBe(0);
    expect(repo.git(["config", "--local", "core.hooksPath"]).trim()).toBe(
      ".githooks"
    );

    const outside = mkdtempSync(join(tmpdir(), "dot-test-"));
    try {
      const env = { ...gitEnv(outside), GIT_CEILING_DIRECTORIES: outside };
      expect(prepare(outside, env)).toBe(0);
    } finally {
      rmSync(outside, { force: true, recursive: true });
    }
  });
});
