// `bun dot check` (ARCHITECTURE.md §18.2): the build's checks, history and
// content together, run from the command line on a repository's commits.
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkChain, renderVerdict } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import { dot, dotAt, dotIn, dotWith } from "../helpers/cli";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, createRepo, writeHostileSettings } from "../helpers/repo";

/**
 * What --debug adds: the Git processes (the two that read history, and the
 * one that compares the rule code, §14), what the caches spared, then each
 * stage's time. The first run finds nothing in them, and the second all. Of
 * the two texts only the one at HEAD has its body read.
 */
const debugReport = (
  found: number,
  computed: number,
  bodies: { computed: number; found: number }
) =>
  new RegExp(
    `^Git processes: 3\\n {2}git rev-parse .* HEAD\\n {2}git cat-file --batch\\n {2}git --no-optional-locks diff .*\\nCache, bodies' uses: ${bodies.found} found, ${bodies.computed} computed\\nCache, commits' facts: ${found} found, ${computed} computed\\nCache, texts' readings: ${found} found, ${computed} computed\\nStages, for a chain of 2 commits:\\n {2}read Git +\\d+\\.\\d ms\\n {2}history rules +\\d+\\.\\d ms\\n {2}content rules +\\d+\\.\\d ms\\n$`,
    "u"
  );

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
      "2 problems in 1 commit. A commit that is not pushed yet is amended, or rebased if it is further back.\n"
    );
  });

  test("gives the same verdict from a folder inside the repository", () => {
    using repo = createRepo();
    withMistake(repo);
    const inside = dotAt(join(repo.dir, "dots"), repo.env, "", "check");
    expect(inside.code).toBe(1);
    expect(inside.stdout).toBe(dot(repo, "check").stdout);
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
      const ordinary = dotAt(repo.dir, env, "", "check");
      expect(ordinary.code).toBe(1);
      expect(ordinary.stdout).toBe(dot(repo, "check").stdout);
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

  test("with --debug, also prints each Git process, what the caches spared and how long each stage took", () => {
    using repo = createRepo();
    withMistake(repo);
    const first = dot(repo, "check", "--debug");
    expect(first.code).toBe(1);
    expect(first.stderr).toMatch(debugReport(0, 2, { computed: 1, found: 0 }));
    const second = dot(repo, "check", "--debug");
    expect(second.code).toBe(1);
    expect(second.stderr).toMatch(debugReport(2, 0, { computed: 0, found: 1 }));
    expect(second.stdout).toBe(first.stdout);
  });

  test("refuses an option or argument it does not have, giving its own usage", () => {
    using repo = createRepo();
    for (const args of [
      ["check", "HEAD"],
      ["check", "--fast"],
      ["check", "--hook", "pre-commit"],
      ["check", "--today", "2026-02-30"],
      ["check", "--today", "soon"],
    ]) {
      const { code, stderr, stdout } = dot(repo, ...args);
      expect([code, stdout]).toEqual([2, ""]);
      expect(stderr).toContain("\n\nUsage: bun dot check");
      expect(stderr).toContain("Every command also takes:");
    }
  });
});

describe("bun dot", () => {
  test("lists its commands when none is named or the name is wrong, and with --help", () => {
    using repo = createRepo();
    for (const [args, code, said] of [
      [[], 2, ""],
      [["chek"], 2, "There is no command chek.\n\n"],
      [["--help"], 0, ""],
    ] as const) {
      const ran = dot(repo, ...args);
      expect(ran.code).toBe(code);
      const out = code === 0 ? ran.stdout : ran.stderr;
      expect(out).toStartWith(`${said}Usage: bun dot <command> [options]\n`);
      for (const name of ["new", "check"]) {
        expect(out).toMatch(new RegExp(`\\n {2}${name} +\\S`, "u"));
      }
    }
  });

  test("says what every command does with --help, and runs nothing", () => {
    // Outside a repository, so that nothing could be run.
    const nowhere = mkdtempSync(join(tmpdir(), "dot-test-"));
    try {
      for (const name of ["new", "check"]) {
        for (const flag of ["--help", "-h"]) {
          const ran = dotAt(nowhere, process.env, "", name, flag);
          expect(ran.code).toBe(0);
          expect(ran.stderr).toBe("");
          expect(ran.stdout).toStartWith(`Usage: bun dot ${name}`);
          expect(ran.stdout).toContain("Every command also takes:");
        }
      }
    } finally {
      rmSync(nowhere, { force: true, recursive: true });
    }
  });

  test("says plainly that it needs a repository, rather than quoting Git", () => {
    const nowhere = mkdtempSync(join(tmpdir(), "dot-test-"));
    try {
      const env = { ...process.env, GIT_CEILING_DIRECTORIES: dirname(nowhere) };
      for (const name of ["new", "check"]) {
        const ran = dotAt(nowhere, env, "", name);
        expect(ran.code).toBe(2);
        expect(ran.stdout).toBe("");
        expect(ran.stderr).toBe(
          "[dot] This folder is not inside a Git repository. Run `bun dot` from inside your [dot] project.\n"
        );
      }
    } finally {
      rmSync(nowhere, { force: true, recursive: true });
    }
  });
});

describe("bun dot check, as a hook", () => {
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

describe("findings", () => {
  const dotText = (title: string, extra = "", body = "Text.\n") =>
    `---\nkind: thought\ntitle: ${title}\nborn: 2026-12-06\n${extra}---\n${body}`;

  const CHECKED =
    "Checked HEAD, 3 commits and 2 dots: no problems. Changes not yet committed are not checked.";
  const NEW = [
    "[dot] A new finding:",
    "  `b` assumes `a`, which has changed since `b` last looked at it.",
    "  Answer each with a `revisit:` or `revise:` of the dependant that says `Checked:` or `Defer:` with the dot it relies on (VERSION_CONTROL.md §11.3).",
  ].join("\n");

  /** `a`, `b` assuming it, then a revise of `a` that `b` has not looked at. */
  function withFinding(repo: TestRepo): string {
    repo.write("dots/a.mdx", dotText("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/b.mdx", dotText("B", "assumes: [a]\n"));
    repo.commit("dot: B\n\nDot: b\n");
    repo.write("dots/a.mdx", dotText("A", "", "Other text.\n"));
    return repo.commit("revise: A\n\nRethought.\n\nDot: a\n");
  }

  /** What a hook that only reports printed, given the date and its input. */
  const report = (
    repo: TestRepo,
    today: string,
    hook: string,
    input = "",
    ...args: string[]
  ) => {
    const result = dotIn(
      repo,
      { ...repo.env, DOT_TODAY: today },
      input,
      "check",
      "--hook",
      hook,
      "--",
      ...args
    );
    expect(result.code).toBe(0);
    return result.stderr;
  };

  test("bun dot check counts those outstanding and those deferred, and never fails for them", () => {
    using repo = createRepo();
    withFinding(repo);
    expect(dot(repo, "check")).toEqual({
      code: 0,
      stderr: "",
      stdout: `${CHECKED}\n1 finding outstanding.\n`,
    });
    repo.commit("revisit: B\n\nDot: b\nDefer: a 2027-01-01\n", {
      allowEmpty: true,
    });
    expect(dot(repo, "check").stdout).toEndWith(
      "\n1 finding outstanding, 1 of them with a deferral on record.\n"
    );
    // A withdrawn dependant's findings leave the counts.
    repo.write("dots/b.mdx", dotText("B", "assumes: [a]\nstatus: abandoned\n"));
    repo.commit("revise: B\n\nGiven up.\n\nDot: b\n");
    expect(dot(repo, "check").stdout).toEndWith(
      "dots: no problems. Changes not yet committed are not checked.\n"
    );
  });

  test("post-commit names the findings the commit made new, then the numbers outstanding and deferred", () => {
    using repo = createRepo();
    withFinding(repo);
    expect(report(repo, "2026-12-06", "post-commit")).toBe(
      `${NEW}\n[dot] 1 finding outstanding.\n`
    );
    repo.commit("revisit: B\n\nDot: b\nDefer: a 2027-01-01\n", {
      allowEmpty: true,
    });
    expect(report(repo, "2026-12-31", "post-commit")).toBe(
      "[dot] 1 finding outstanding, 1 of them deferred until a later date.\n"
    );
    // On its date, a deferral no longer hides the finding.
    expect(report(repo, "2027-01-01", "post-commit")).toBe(
      "[dot] 1 finding outstanding.\n"
    );
    // --today sets the date as DOT_TODAY does, and wins over it.
    const flagged = dotIn(
      repo,
      { ...repo.env, DOT_TODAY: "2027-01-01" },
      "",
      "check",
      "--today",
      "2026-12-31",
      "--hook",
      "post-commit"
    );
    expect(flagged.stderr).toBe(
      "[dot] 1 finding outstanding, 1 of them deferred until a later date.\n"
    );
  });

  test("post-commit says nothing about findings when there are none, and names a commit that changes dots without making a moment", () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dotText("A"));
    repo.commit("dot: A\n\nDot: a\n");
    expect(report(repo, "2026-12-06", "post-commit")).toBe("");
    repo.write("dots/a.mdx", dotText("A", "", "Text,  tidied.\n"));
    repo.commit("chore: tidy a\n");
    expect(report(repo, "2026-12-06", "post-commit")).toBe(
      `[dot] ${repo.sha().slice(0, 7)} chore: tidy a changes \`a\` but is not a writing commit, so it makes no moment.\n`
    );
  });

  test("post-rewrite, after a rebase, reports about the commits Git lists as new", () => {
    using repo = createRepo();
    const revised = withFinding(repo);
    const born = repo.sha("HEAD~1");
    const line = (sha: string) => `${"1".repeat(40)} ${sha}\n`;
    expect(
      report(repo, "2026-12-06", "post-rewrite", line(revised), "rebase")
    ).toBe(`${NEW}\n[dot] 1 finding outstanding.\n`);
    expect(
      report(repo, "2026-12-06", "post-rewrite", line(born), "rebase")
    ).toBe("[dot] 1 finding outstanding.\n");
    expect(
      report(repo, "2026-12-06", "post-rewrite", line(revised), "amend")
    ).toBe("");
  });

  test("pre-push says nothing about them", () => {
    using repo = createRepo();
    const head = withFinding(repo);
    expect(
      dotWith(
        repo,
        `refs/heads/main ${head} refs/heads/main ${"0".repeat(40)}\n`,
        "check",
        "--hook",
        "pre-push"
      )
    ).toEqual({ code: 0, stderr: "", stdout: "" });
  });
});
