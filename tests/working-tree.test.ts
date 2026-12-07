// The working tree as the authoring commands and the development preview read
// it (VERSION_CONTROL.md §5, "Working tree"): the files Git would stage, laid
// out by the rules of a commit's tree. Git says which files there are, so the
// tests compare the reader with what `git add --all` stages.
import { describe, expect, test } from "bun:test";
import { chmodSync, renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { openGit } from "@/lib/history/git";
import { textPath } from "@/lib/history/tree-dots";
import { readWorkingTree } from "@/lib/working-tree";
import type { TestRepo } from "./helpers/repo";
import { createRepo } from "./helpers/repo";

const dot = (title: string) =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n---\nText.\n`;

const byCode = (a: string, b: string) => (a < b ? -1 : Number(a > b));

/**
 * Three dots: a file, one in a folder and a bundle with an asset in a folder.
 * `.gitignore` ignores `.DS_Store`, `*.tmp` and the folder `dots/scratch/`.
 */
function project(): TestRepo {
  const repo = createRepo();
  repo.write(".gitignore", ".DS_Store\n*.tmp\n/dots/scratch/\n");
  repo.write("dots/a.mdx", dot("A"));
  repo.write("dots/folder/c.mdx", dot("C"));
  repo.write("dots/b/index.mdx", dot("B"));
  repo.write("dots/b/parts/x.svg", "<svg/>\n");
  repo.commit("chore: start\n");
  return repo;
}

/** Files that Git ignores in each of the ways it can, and one it does not. */
function clutter(repo: TestRepo) {
  // The repository's own list, which no commit carries.
  repo.write(".git/info/exclude", "dots/private/\n");
  const ignored = [
    "dots/.DS_Store",
    "dots/folder/.DS_Store",
    "dots/b/.DS_Store",
    "dots/b/parts/x.tmp",
  ];
  for (const path of ignored) {
    repo.write(path, "not a dot\n");
  }
  // Each would be a dot if Git did not ignore its folder.
  repo.write("dots/scratch/idea.mdx", dot("Idea"));
  repo.write("dots/private/secret.mdx", dot("Secret"));
  repo.write("dots/new.mdx", dot("New"));
}

const read = (repo: TestRepo) =>
  readWorkingTree(repo.dir, openGit({ cwd: repo.dir, env: repo.env }));

/** Every file the dots of a working tree hold, text and assets, in order. */
async function filesOf(repo: TestRepo): Promise<string[]> {
  const tree = await read(repo);
  return [...tree.ids]
    .flatMap((id) => tree.candidates(id))
    .flatMap((found) => [
      textPath(found),
      ...[...found.assets.keys()].map((asset) => `${found.path}/${asset}`),
    ])
    .sort(byCode);
}

/** What `git add --all` stages under `dots/`, in order. */
function staged(repo: TestRepo): string[] {
  repo.git(["add", "--all"]);
  return repo
    .git(["ls-files", "-z", "--", "dots"])
    .split("\0")
    .filter(Boolean)
    .sort(byCode);
}

describe("the working tree", () => {
  test("holds the files Git would stage and none that it ignores", async () => {
    using repo = project();
    clutter(repo);
    const tree = await read(repo);
    expect([...tree.ids].sort(byCode)).toEqual(["a", "b", "c", "new"]);
    expect([...(tree.candidates("b")[0]?.assets.keys() ?? [])]).toEqual([
      "parts/x.svg",
    ]);
    expect(tree.layoutProblems()).toEqual([]);
  });

  test("is the files that `git add --all` stages: each is some dot's text or asset", async () => {
    using repo = project();
    clutter(repo);
    const held = await filesOf(repo);
    expect(held).toEqual(staged(repo));
    // Staging changes what is tracked and not what is in the tree.
    expect(await filesOf(repo)).toEqual(held);
  });

  test("holds a file that Git tracks, although an ignore rule now matches it", async () => {
    using repo = project();
    repo.write("dots/scratch/kept.mdx", dot("Kept"));
    repo.git(["add", "--force", "dots/scratch/kept.mdx"]);
    const tree = await read(repo);
    expect([...tree.ids].sort(byCode)).toEqual(["a", "b", "c", "kept"]);
    expect(tree.tracked.has("dots/scratch/kept.mdx")).toBe(true);
  });

  test("lacks a tracked file that was deleted, and says it is still tracked", async () => {
    using repo = project();
    repo.remove("dots/a.mdx");
    const tree = await read(repo);
    expect([...tree.ids].sort(byCode)).toEqual(["b", "c"]);
    expect(tree.tracked.has("dots/a.mdx")).toBe(true);
  });

  test("follows a dot that changed form, tracking only where it was", async () => {
    using repo = project();
    repo.remove("dots/a.mdx");
    repo.write("dots/a/index.mdx", dot("A"));
    repo.write("dots/a/image.svg", "<svg/>\n");
    repo.remove("dots/b");
    repo.write("dots/b.mdx", dot("B"));
    const tree = await read(repo);
    expect(
      ["a", "b"].map((id) => tree.candidates(id).map((found) => found.path))
    ).toEqual([["dots/a"], ["dots/b.mdx"]]);
    expect(tree.layoutProblems()).toEqual([]);
    expect([...tree.tracked].sort(byCode)).toEqual([
      "dots/a.mdx",
      "dots/b/index.mdx",
      "dots/b/parts/x.svg",
      "dots/folder/c.mdx",
    ]);
  });

  test("reports a layout problem only for a file that Git would stage", async () => {
    using repo = project();
    repo.write("dots/notes.txt", "Beside no dot.\n");
    const [problem, ...rest] = (await read(repo)).layoutProblems();
    expect(rest).toEqual([]);
    expect([problem?.rule, problem?.problem]).toEqual([
      "W3",
      "`dots/notes.txt` is neither a dot nor inside a bundle.",
    ]);
    // The same file, once Git ignores it, is not in the working tree.
    repo.write(".gitignore", "*.txt\n");
    expect((await read(repo)).layoutProblems()).toEqual([]);
  });

  test("reports an executable file, as Git records it where it reads the execute bit", async () => {
    using repo = project();
    repo.write("dots/new.mdx", dot("New"));
    chmodSync(join(repo.dir, "dots/a.mdx"), 0o755);
    chmodSync(join(repo.dir, "dots/new.mdx"), 0o755);
    const problems = (await read(repo)).layoutProblems();
    expect(problems.map(({ rule, problem }) => [rule, problem])).toEqual([
      ["W1", "`dots/a.mdx` is executable."],
      ["W1", "`dots/new.mdx` is executable."],
    ]);
    // Git says the same of what it would stage.
    repo.git(["add", "--all"]);
    expect(repo.git(["ls-files", "--stage", "--", "dots/a.mdx"])).toStartWith(
      "100755 "
    );
    // Where the repository tells Git not to look at the bit, as on a file
    // system that has none, Git records an ordinary file and so does this.
    repo.git(["reset", "--hard"]);
    repo.write("dots/new.mdx", dot("New"));
    chmodSync(join(repo.dir, "dots/new.mdx"), 0o755);
    repo.git(["config", "core.fileMode", "false"]);
    expect((await read(repo)).layoutProblems()).toEqual([]);
  });

  test("names each file as Git records it, in either Unicode form on disk", async () => {
    using repo = project();
    // Decomposed, as macOS's own apps may write an accented name.
    repo.write("dots/cafe\u0301/d.mdx", dot("D"));
    repo.write("dots/b/parts/re\u0301sume\u0301.svg", "<svg/>\n");
    const held = await filesOf(repo);
    expect(held).toHaveLength(6);
    expect(held).toEqual(staged(repo));
  });

  test("holds what Git would stage when a name changes only in letter case", async () => {
    using repo = project();
    renameSync(join(repo.dir, "dots/folder"), join(repo.dir, "dots/Folder"));
    // Which names those are is Git's to say, and depends on the disk.
    const held = await filesOf(repo);
    expect(held).toEqual(staged(repo));
  });

  test("looks inside no link, as Git does not", async () => {
    using repo = project();
    // The tracked `dots/folder/c.mdx` is still there to be read through the link.
    renameSync(join(repo.dir, "dots/folder"), join(repo.dir, "elsewhere"));
    symlinkSync("../elsewhere", join(repo.dir, "dots/folder"));
    const tree = await read(repo);
    expect([...tree.ids].sort(byCode)).toEqual(["a", "b"]);
    expect(tree.layoutProblems().map(({ rule }) => rule)).toContain("W1");
    expect(staged(repo)).not.toContain("dots/folder/c.mdx");
  });

  test("names every path that claims an id", async () => {
    using repo = project();
    repo.write("dots/deep/a.mdx", dot("Other A"));
    const tree = await read(repo);
    expect(tree.candidates("a").map((found) => found.path)).toEqual([
      "dots/a.mdx",
      "dots/deep/a.mdx",
    ]);
    expect(tree.layoutProblems().map(({ rule }) => rule)).toEqual(["W5"]);
  });

  test("is empty when there is no dots folder", async () => {
    using repo = createRepo();
    repo.write("README.md", "Nothing yet.\n");
    repo.commit("chore: start\n");
    const tree = await read(repo);
    expect([...tree.ids]).toEqual([]);
    expect(tree.layoutProblems()).toEqual([]);
  });
});
