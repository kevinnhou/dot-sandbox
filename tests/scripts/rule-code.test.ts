// A verdict is about a commit, and says which rules reached it (REVIEW.md
// RV-06). The content rules are code, so the doors that run on a laptop judge
// a commit by the working tree's copy, where the build judges it by the
// commit's own. Each door says so when the two differ, beside its verdict.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { checkChain, RULE_CODE, renderVerdict } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import { dot } from "../helpers/cli";
import type { TestRepo } from "../helpers/repo";
import { createRepo, PROJECT } from "../helpers/repo";

const SLOW = { timeout: 30_000 };

const COMPONENTS = "src/mdx/components.ts";
const EDITED = "export const components = { Note: () => null };\n";

const text = (title: string) =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-12-06\n---\nText.\n`;

/** A project with its site code committed, and its first dot `a`. */
function project(hooks = false): TestRepo {
  const repo = createRepo({ hooks });
  repo.write(COMPONENTS, "export const components = {};\n");
  repo.write("src/app/page.tsx", "export default () => null;\n");
  if (!hooks) {
    // With the hooks on, the repository's own is the helper's, which runs the CLI.
    repo.write("package.json", "{}\n");
  }
  // A writing commit holds nothing outside dots/ (E2).
  repo.commit("chore: the site\n");
  repo.write("dots/a.mdx", text("A"));
  repo.commit("dot: A\n\nDot: a\n");
  return repo;
}

/** Commits only what is staged, as the hooks see it. */
const commitStaged = (repo: TestRepo, message: string) =>
  repo.run(["commit", "--quiet", "--cleanup=verbatim", "--file=-"], message);

const NOTE = `[dot] The rules that judged this are the ones in your working tree, and \`${COMPONENTS}\` differs from the commit's.`;

describe("the rules that judged a verdict", () => {
  test("are named when the working tree's differ from the commit's, and not otherwise", async () => {
    using repo = project();
    const git = () => openGit({ cwd: repo.dir, env: repo.env });
    expect((await checkChain(git())).ruleCode).toEqual([]);

    repo.write(COMPONENTS, EDITED);
    const verdict = await checkChain(git());
    expect(verdict.problems).toEqual([]);
    expect(verdict.ruleCode).toEqual([COMPONENTS]);
    expect(renderVerdict(verdict)).toContain(NOTE);

    // Staged is as different from the commit as unstaged.
    repo.git(["add", COMPONENTS]);
    expect((await checkChain(git())).ruleCode).toEqual([COMPONENTS]);

    // Site code the rules do not run, a dot and the Git folder are not rule code.
    repo.git(["reset", "--quiet", "--hard"]);
    repo.write("src/app/page.tsx", "export default () => 1;\n");
    repo.write("dots/a.mdx", text("A, changed"));
    expect((await checkChain(git())).ruleCode).toEqual([]);

    repo.write("package.json", '{"name":"x"}\n');
    expect((await checkChain(git())).ruleCode).toEqual(["package.json"]);
  });

  test("are those of the commit given, not of HEAD", async () => {
    using repo = project();
    repo.write(COMPONENTS, EDITED);
    repo.commit("chore: a component\n");
    const earlier = repo.sha("HEAD~1");
    const git = openGit({ cwd: repo.dir, env: repo.env });
    expect((await checkChain(git)).ruleCode).toEqual([]);
    expect((await checkChain(git, earlier)).ruleCode).toEqual([COMPONENTS]);
  });

  test("name three files and count the rest", async () => {
    using repo = project();
    for (const name of ["a", "b", "c", "d", "e"]) {
      repo.write(`src/lib/${name}.ts`, "export {};\n");
    }
    // A file Git has not been told of is read by nothing that is tracked.
    repo.git(["add", "src/lib"]);
    const verdict = await checkChain(openGit({ cwd: repo.dir, env: repo.env }));
    expect(verdict.ruleCode).toHaveLength(5);
    expect(renderVerdict(verdict)).toContain(
      "`src/lib/a.ts`, `src/lib/b.ts`, `src/lib/c.ts` and 2 more files differ from the commit's."
    );
  });

  test("are said by bun dot check beside its verdict, which stays no problems", () => {
    using repo = project();
    expect(dot(repo, "check")).toMatchObject({ code: 0, stderr: "" });
    repo.write(COMPONENTS, EDITED);
    const ran = dot(repo, "check");
    expect(ran.code).toBe(0);
    expect(ran.stdout).toStartWith(
      "Checked HEAD, 2 commits and 1 dot: no problems."
    );
    expect(ran.stdout).toContain(NOTE);
  });

  test(
    "are said by post-commit and by pre-push, which lets the push through",
    () => {
      using repo = project(true);
      const root = mkRemote(repo);
      repo.write(COMPONENTS, EDITED);
      repo.write("dots/b.mdx", text("B"));
      repo.git(["add", "dots"]);
      const made = commitStaged(repo, "dot: B\n\nDot: b\n");
      expect(made.code).toBe(0);
      expect(made.stderr).toContain(NOTE);

      const pushed = repo.run(["push", "--quiet", "origin", "main"]);
      expect(pushed.code).toBe(0);
      expect(pushed.stderr).toContain(NOTE);
      expect(root.sha("main")).toBe(repo.sha());
    },
    SLOW
  );

  test("are said by the CLI when it commits, and when it refuses", () => {
    using repo = project();
    repo.write(COMPONENTS, EDITED);
    repo.write("dots/a.mdx", text("A, changed"));
    const refused = dot(repo, "revise", "a", "--summary", "s");
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain("R4");
    expect(refused.stderr).toContain(NOTE);

    const made = dot(repo, "revise", "a", "--summary", "s", "--reason", "r");
    expect(made.code).toBe(0);
    expect(made.stderr).toContain(NOTE);
    // It staged the dot and nothing else.
    expect(repo.git(["show", "--name-only", "--format=", "HEAD"]).trim()).toBe(
      "dots/a.mdx"
    );
  });
});

/** A bare repository for pushing to, as `origin`. */
function mkRemote(repo: TestRepo) {
  const dir = join(repo.dir, "..", "remote.git");
  repo.git(["init", "--quiet", "--bare", dir]);
  repo.git(["remote", "add", "origin", dir]);
  return {
    sha: (ref: string) =>
      repo
        .git(["--git-dir", dir, "rev-parse", "--verify", "--quiet", ref])
        .trim(),
  };
}

const IMPORT = /(?:from|import)\s*\(?\s*["'](?<spec>[^"']+)["']/gu;
const SOURCE = /\.tsx?$/u;

/** The project file that an import names, or undefined for a package. */
function moduleOf(spec: string, from: string): string | undefined {
  let base: string;
  if (spec.startsWith("@/")) {
    base = join(PROJECT, "src", spec.slice(2));
  } else if (spec.startsWith(".")) {
    base = resolve(dirname(from), spec);
  } else {
    return;
  }
  return [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ].find((file) => SOURCE.test(file) && existsSync(file));
}

/** Every project file reached from `start` by imports. */
function reachedFrom(start: string): Set<string> {
  const seen = new Set<string>();
  const queue = [start];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    for (const match of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const next = moduleOf(match.groups?.spec ?? "", file);
      if (next !== undefined) {
        queue.push(next);
      }
    }
  }
  return seen;
}

describe("what the rules are made of", () => {
  test("holds every module the verdict imports", () => {
    const seen = reachedFrom(join(PROJECT, "src", "lib", "check.ts"));
    const outside = [...seen]
      .map((file) => relative(PROJECT, file))
      .filter(
        (file) =>
          !RULE_CODE.some(
            (path) => file === path || file.startsWith(`${path}/`)
          )
      );
    // If this fails, the verdict now depends on code that RULE_CODE does not
    // name, so a change to it could go unsaid. Add it to RULE_CODE.
    expect(outside).toEqual([]);
    expect(seen.size).toBeGreaterThan(20);
  });

  test("names only what exists", () => {
    for (const path of RULE_CODE) {
      expect(existsSync(join(PROJECT, path))).toBe(true);
    }
  });
});
