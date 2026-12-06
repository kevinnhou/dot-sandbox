// `bun dot check` (ARCHITECTURE.md §18.2): the build's checks, history and
// content together, run from the command line on a repository's commits.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkChain, renderVerdict } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import type { TestRepo } from "../helpers/repo";
import {
  cloneRepo,
  createRepo,
  PROJECT,
  writeHostileSettings,
} from "../helpers/repo";

const CLI = join(PROJECT, "scripts", "dot.ts");

/** What --debug adds: the Git processes, then each stage's time. */
const DEBUG_REPORT =
  /^Git processes: 2\n {2}git rev-parse .* HEAD\n {2}git cat-file --batch\nStages, for a chain of 2 commits:\n {2}read Git +\d+\.\d ms\n {2}history rules +\d+\.\d ms\n {2}content rules +\d+\.\d ms\n$/u;

/** Runs the CLI in the repository, as `bun dot` would. */
function dot(repo: TestRepo, ...args: string[]) {
  return dotWith(repo, "", ...args);
}

/** Runs the CLI as Git runs a hook, with this on its standard input. */
function dotWith(repo: TestRepo, input: string, ...args: string[]) {
  const result = spawnSync("bun", [CLI, ...args], {
    cwd: repo.dir,
    env: repo.env,
    input,
  });
  return {
    code: result.status,
    stderr: result.stderr.toString(),
    stdout: result.stdout.toString(),
  };
}

const thought = (title: string, extra = "") =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-12-06\n${extra}---\nText.\n`;

/** A dot, then a revise of it that gives no reason, which breaks R4. */
function withMistake(repo: TestRepo): void {
  repo.write("dots/a.mdx", thought("A"));
  repo.commit("dot: A\n\nDot: a\n");
  repo.write("dots/a.mdx", thought("A", "confidence: 200\n"));
  repo.commit("revise: A\n\nDot: a\n");
}

describe("bun dot check", () => {
  test("accepts a history that keeps every rule, saying what it checked", () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", thought("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("README.md", "Hello\n");
    repo.commit("docs: add a readme\n");
    // An edit not yet committed, which the content rules would reject.
    repo.write("dots/a.mdx", thought("A", "confidence: 200\n"));
    expect(dot(repo, "check")).toEqual({
      code: 0,
      stderr: "",
      stdout:
        "Checked HEAD, 2 commits and 1 dot: no problems. Changes not yet committed are not checked.\n",
    });
  });

  test("rejects a history the build would reject, listing every problem, history and content alike", async () => {
    using repo = createRepo();
    withMistake(repo);
    const verdict = await checkChain(openGit({ cwd: repo.dir, env: repo.env }));
    expect(verdict.problems.map((p) => p.rule)).toEqual(["R4", "C1"]);
    const { code, stdout } = dot(repo, "check");
    expect(code).toBe(1);
    expect(stdout).toBe(`${renderVerdict(verdict)}\n`);
    expect(stdout).toEndWith(
      "2 problems in 1 commit. A commit that is not pushed yet can be amended, or rebased if it is further back. A commit on the remote's `main` is never rewritten: fix what HEAD holds in a new commit, and correct an earlier commit with an override (VERSION_CONTROL.md §9).\n"
    );
  });

  test("gives the same verdict from a folder inside the repository", () => {
    using repo = createRepo();
    withMistake(repo);
    const inside = spawnSync("bun", [CLI, "check"], {
      cwd: join(repo.dir, "dots"),
      env: repo.env,
    });
    expect(inside.status).toBe(1);
    expect(inside.stdout.toString()).toBe(dot(repo, "check").stdout);
  });

  test("gives the same verdict in an ordinary user's environment, with their own Git settings", () => {
    using repo = createRepo();
    withMistake(repo);
    const home = mkdtempSync(join(tmpdir(), "dot-test-"));
    try {
      writeHostileSettings(home);
      // Only what a shell gives everyone, none of the tests' own settings.
      const env = { ...process.env };
      for (const key of Object.keys(env)) {
        delete env[key];
      }
      Object.assign(env, {
        HOME: home,
        LANG: "de_DE.UTF-8",
        PATH: process.env.PATH,
        TZ: "Pacific/Kiritimati",
      });
      const ordinary = spawnSync("bun", [CLI, "check"], { cwd: repo.dir, env });
      expect(ordinary.status).toBe(1);
      expect(ordinary.stdout.toString()).toBe(dot(repo, "check").stdout);
    } finally {
      rmSync(home, { force: true, recursive: true });
    }
  });

  test("has nothing to check in an empty repository", () => {
    using repo = createRepo();
    expect(dot(repo, "check")).toEqual({
      code: 0,
      stderr: "",
      stdout: "No commits yet, so there is nothing to check.\n",
    });
  });

  test("fails on a shallow clone, saying why", () => {
    using source = createRepo();
    withMistake(source);
    using shallow = cloneRepo(source.dir, { depth: 1 });
    const { code, stderr, stdout } = dot(shallow, "check");
    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toStartWith(
      "[dot] incomplete history: this is a shallow clone"
    );
  });

  test("with --debug, also prints each Git process and how long each stage took", () => {
    using repo = createRepo();
    withMistake(repo);
    const { code, stderr } = dot(repo, "check", "--debug");
    expect(code).toBe(1);
    expect(stderr).toMatch(DEBUG_REPORT);
  });

  test("refuses a command, option or argument it does not have", () => {
    using repo = createRepo();
    for (const args of [
      [],
      ["chek"],
      ["check", "HEAD"],
      ["check", "--fast"],
      ["check", "--hook", "pre-commit"],
    ]) {
      const { code, stderr, stdout } = dot(repo, ...args);
      expect([code, stdout]).toEqual([2, ""]);
      expect(stderr).toContain("\n\nUsage: bun dot check");
    }
    expect(dot(repo, "--help")).toMatchObject({ code: 0, stderr: "" });
  });

  test("as a hook that only reports, exits 0 even when the history is wrong or cannot be read", () => {
    using repo = createRepo();
    withMistake(repo);
    const reported = dot(repo, "check", "--hook", "post-commit");
    expect(reported.code).toBe(0);
    expect(reported.stderr).toStartWith("[dot] The build would reject");
    using shallow = cloneRepo(repo.dir, { depth: 1 });
    for (const hook of ["post-commit", "post-rewrite"]) {
      const unread = dot(shallow, "check", "--hook", hook, "--", "rebase");
      expect([hook, unread.code]).toEqual([hook, 0]);
      expect(unread.stderr).toStartWith("[dot] incomplete history");
    }
  });

  test("as pre-push, stops a push it cannot read the lines of", () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", thought("A"));
    const head = repo.commit("dot: A\n\nDot: a\n");
    const zeros = "0".repeat(40);
    const push = (line: string) =>
      dotWith(repo, `${line}\n`, "check", "--hook", "pre-push");
    expect(push(`refs/heads/main ${head} refs/heads/main ${zeros}`)).toEqual({
      code: 0,
      stderr: "",
      stdout: "",
    });
    // A deletion, in either object format, pushes nothing to check.
    expect(push(`(delete) ${zeros} refs/heads/old ${head}`).code).toBe(0);
    expect(push(`(delete) ${"0".repeat(64)} refs/heads/old ${head}`).code).toBe(
      0
    );
    for (const line of [
      `refs/heads/main XYZ refs/heads/main ${zeros}`,
      `refs/heads/main ${head.slice(0, 12)} refs/heads/main ${zeros}`,
    ]) {
      const stopped = push(line);
      expect(stopped.code).toBe(1);
      expect(stopped.stderr).toBe(
        `[dot] Push stopped: Git gave pre-push a line it cannot read: ${line}\n`
      );
    }
  });
});
