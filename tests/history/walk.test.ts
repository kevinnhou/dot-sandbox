// The walk and each commit's facts (VERSION_CONTROL.md §12.2–12.3), checked
// against Git's own `diff-tree` wherever Git can say the same thing.
import { describe, expect, test } from "bun:test";
import { extract } from "@/lib/history/extract";
import type { Change } from "@/lib/history/facts";
import { EMPTY_TREE } from "@/lib/history/facts";
import type { Git } from "@/lib/history/git";
import { openGit } from "@/lib/history/git";
import { WHITESPACE } from "@/lib/history/text";
import { SANDBOX_BUNDLE } from "../helpers/fixtures";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, createRepo } from "../helpers/repo";

const ZERO = "0".repeat(40);
const BLOB = "100644";
const TREE = "40000";

const walk = async (git: Git) => (await extract(git)).chain;
const chainOf = (repo: TestRepo) =>
  walk(openGit({ cwd: repo.dir, env: repo.env }));

const factsOf = async (repo: TestRepo, sha = repo.sha()) => {
  const commit = (await chainOf(repo)).find((c) => c.sha === sha);
  if (!commit) {
    throw new Error(`${sha} is not on the chain`);
  }
  return commit.facts;
};

const RAW_LINE =
  /^:(?<oldMode>\d+) (?<newMode>\d+) (?<oldSha>\w+) (?<newSha>\w+) \w+\t(?<path>.*)$/u;
const LEADING_ZEROS = /^0+/u;
const JS_WHITESPACE = /\s/u;

const entry = (mode: string, sha: string) =>
  sha === ZERO ? null : { mode: mode.replace(LEADING_ZEROS, ""), sha };

/** Lies outside `dots/`: anything but the folder `dots` and what is in it. */
const outside = ({ from, to, path }: Change) =>
  path === "dots"
    ? [from, to].some((e) => e && e.mode !== TREE)
    : !path.startsWith("dots/");

/** What Git reports as differing between a commit and its first parent. */
function gitDiff(repo: TestRepo, sha: string) {
  const [, parent] = repo
    .git(["rev-list", "--parents", "-n", "1", sha])
    .trim()
    .split(" ");
  const raw = repo.git([
    "diff-tree",
    "-r",
    "-t",
    "--raw",
    "--no-abbrev",
    "--no-renames",
    "--root",
    ...(parent ? [parent] : []),
    sha,
  ]);
  // A path whose type changes is two lines; the facts give it one change.
  const byPath = new Map<string, Change>();
  for (const line of raw.split("\n")) {
    const groups = RAW_LINE.exec(line)?.groups;
    if (groups) {
      const { newMode, newSha, oldMode, oldSha, path } = groups;
      const change = byPath.get(path) ?? { from: null, path, to: null };
      change.from = change.from ?? entry(oldMode, oldSha);
      change.to = change.to ?? entry(newMode, newSha);
      byPath.set(path, change);
    }
  }
  const all = [...byPath.values()];
  return {
    changes: all
      .filter((c) => c.path.startsWith("dots/"))
      .sort((a, b) => (a.path < b.path ? -1 : Number(a.path > b.path))),
    otherChanged: all.some(outside),
  };
}

/** Every commit's changes and otherChanged agree with Git's. */
async function agreesWithGit(repo: TestRepo) {
  const chain = await chainOf(repo);
  expect(chain.map((c) => c.sha)).toEqual(
    repo
      .git(["rev-list", "--first-parent", "--reverse", "HEAD"])
      .trim()
      .split("\n")
  );
  for (const { facts, sha } of chain) {
    expect({ sha, ...gitDiff(repo, sha) }).toEqual({
      changes: facts.changes,
      otherChanged: facts.otherChanged,
      sha,
    });
  }
  return chain;
}

const dot = (title: string) => `---\ntitle: ${title}\n---\nText\n`;

describe("the walk", () => {
  test("gives an empty chain for an empty repository", async () => {
    using repo = createRepo();
    expect(await chainOf(repo)).toEqual([]);
  });

  test("records a root commit's dots, folders included", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A"));
    repo.write("dots/habits/b.mdx", dot("B"));
    repo.write("README.md", "Hello\n");
    const sha = repo.commit("chore: start\n");
    const facts = await factsOf(repo, sha);
    expect(facts.parents).toEqual([]);
    expect(facts.sameTree).toBe(false);
    expect(facts.otherChanged).toBe(true);
    expect(facts.changes.map((c) => [c.path, c.from, c.to?.mode])).toEqual([
      ["dots/a.mdx", null, BLOB],
      ["dots/habits", null, TREE],
      ["dots/habits/b.mdx", null, BLOB],
    ]);
    await agreesWithGit(repo);
  });

  test("gives commit facts: parents, time and the normalised message", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A"));
    const first = repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", dot("A, again"));
    const second = repo.commit(
      "\n\nrevise: A  \r\n\t\nBecause.\u00a0\n\nDot: a\n\n\n"
    );
    const chain = await chainOf(repo);
    expect(chain.map((c) => c.sha)).toEqual([first, second]);
    const [{ facts: root }, { facts }] = chain;
    expect(facts.parents).toEqual([first]);
    expect(facts.committedAt).toBe(root.committedAt + 60);
    expect(facts.message).toBe("revise: A\n\nBecause.\n\nDot: a");
    expect(facts.messageIsUtf8).toBe(true);
  });

  test("keeps a message that is not UTF-8 as its lossy decoding", async () => {
    using repo = createRepo();
    repo.write("x.txt", "x");
    repo.commit("chore: x\n");
    // commit-tree would repair the message, so write the object directly.
    const head = repo.sha();
    const tree = repo.git(["rev-parse", "HEAD^{tree}"]).trim();
    const header = `tree ${tree}\nparent ${head}\nauthor A <a@example.com> 1767225600 +0000\ncommitter A <a@example.com> 1767225600 +0000\n\n`;
    const object = new Uint8Array([
      ...new TextEncoder().encode(`${header}dot: caf`),
      0xe9,
      0x0a,
    ]);
    const sha = repo
      .git(["hash-object", "-t", "commit", "-w", "--stdin"], object)
      .trim();
    repo.git(["update-ref", "refs/heads/main", sha]);
    const facts = await factsOf(repo, sha);
    expect(facts.messageIsUtf8).toBe(false);
    expect(facts.message).toBe("dot: caf\ufffd");
  });

  test("sees an empty commit as the same tree", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A"));
    repo.commit("dot: A\n\nDot: a\n");
    const sha = repo.commit("revisit: A\n\nDot: a\n", { allowEmpty: true });
    expect(await factsOf(repo, sha)).toMatchObject({
      changes: [],
      otherChanged: false,
      sameTree: true,
    });
  });

  test("records moves, bundles and a file becoming a bundle", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A"));
    repo.write("dots/c.mdx", dot("C"));
    repo.commit("chore: start\n");
    repo.move("dots/a.mdx", "dots/habits/a.mdx");
    const moved = repo.commit("chore: move a\n");
    repo.write("dots/b/index.mdx", dot("B"));
    repo.write("dots/b/sketch.svg", "<svg/>\n");
    repo.commit("dot: B\n\nDot: b\n");
    repo.write("dots/b/sketch.svg", "<svg></svg>\n");
    const asset = repo.commit("revise: B\n\nNew sketch.\n\nDot: b\n");
    repo.move("dots/c.mdx", "dots/c/index.mdx");
    repo.write("dots/c/photo.png", "png");
    const bundled = repo.commit("revise: C\n\nAdd a photo.\n\nDot: c\n");
    await agreesWithGit(repo);

    const paths = async (sha: string) =>
      (await factsOf(repo, sha)).changes.map((c) => c.path);
    expect(await paths(moved)).toEqual([
      "dots/a.mdx",
      "dots/habits",
      "dots/habits/a.mdx",
    ]);
    expect(await paths(asset)).toEqual(["dots/b", "dots/b/sketch.svg"]);
    expect(await paths(bundled)).toEqual([
      "dots/c",
      "dots/c.mdx",
      "dots/c/index.mdx",
      "dots/c/photo.png",
    ]);
    const facts = await factsOf(repo, moved);
    expect(facts.changes[0].from?.sha).toBe(facts.changes[2].to?.sha);
  });

  test("gives one change when a file and a folder swap a name", async () => {
    using repo = createRepo();
    repo.write("dots/x", "a file\n");
    repo.write("dots/x.txt", "beside it\n");
    repo.commit("chore: x is a file\n");
    repo.remove("dots/x");
    repo.write("dots/x/inner.mdx", dot("Inner"));
    const toFolder = repo.commit("chore: x is a folder\n");
    repo.remove("dots/x");
    repo.write("dots/x", "a file again\n");
    const toFile = repo.commit("chore: x is a file again\n");
    await agreesWithGit(repo);
    const chain = await chainOf(repo);
    for (const sha of [toFolder, toFile]) {
      const changes = chain.find((c) => c.sha === sha)?.facts.changes ?? [];
      const x = changes.filter((c) => c.path === "dots/x");
      expect(x).toHaveLength(1);
      expect(x[0].from && x[0].to).toBeTruthy();
    }
  });

  test("finds one changed entry among names Git orders unusually", async () => {
    using repo = createRepo();
    const names = [
      "a",
      "a-b",
      "a.b",
      "a0",
      "ab",
      "a/b",
      "a.b/c",
      "a-/z",
      "A",
      "é",
      "z",
    ];
    for (const name of names) {
      repo.write(`dots/${name}.mdx`, dot(name));
      repo.write(`dots/${name}/index.mdx`, dot(name));
      repo.write(`dots/${name}/x.svg`, name);
    }
    repo.commit("chore: tricky names\n");
    repo.write("dots/a.b/x.svg", "changed");
    const sha = repo.commit("chore: change one asset\n");
    expect((await factsOf(repo, sha)).changes.map((c) => c.path)).toEqual([
      "dots/a.b",
      "dots/a.b/x.svg",
    ]);
    // Adding and removing entries next to names that sort differently as
    // files and as folders puts the two trees out of step.
    repo.remove("dots/a.mdx");
    repo.remove("dots/a.b");
    repo.remove("dots/a-b.mdx");
    repo.write("dots/a-c.mdx", dot("a-c"));
    repo.write("dots/a.c/x.svg", "new");
    repo.write("dots/a0.b.mdx", dot("a0.b"));
    repo.commit("chore: shuffle tricky names\n");
    repo.remove("dots/a");
    repo.write("dots/a.a.mdx", dot("a.a"));
    repo.commit("chore: remove the folder a\n");
    await agreesWithGit(repo);
  });

  test("separates changes outside dots/, including a file named dots", async () => {
    using repo = createRepo();
    repo.write("README.md", "Hello\n");
    repo.write("src/page.tsx", "export {};\n");
    repo.commit("chore: start\n");
    repo.write("src/page.tsx", "export const x = 1;\n");
    const site = repo.commit("feat: change the site\n");
    repo.write("dots", "not a folder\n");
    const file = repo.commit("chore: a file named dots\n");
    repo.remove("dots");
    repo.write("dots/a.mdx", dot("A"));
    const folder = repo.commit("dot: A\n\nDot: a\n");
    await agreesWithGit(repo);
    expect(await factsOf(repo, site)).toMatchObject({
      changes: [],
      otherChanged: true,
    });
    expect(await factsOf(repo, file)).toMatchObject({
      changes: [],
      otherChanged: true,
    });
    expect(await factsOf(repo, folder)).toMatchObject({ otherChanged: true });
    expect((await factsOf(repo, folder)).changes.map((c) => c.path)).toEqual([
      "dots/a.mdx",
    ]);
  });

  test("keeps a name that is not UTF-8 apart from every valid name", async () => {
    using repo = createRepo();
    const blob = repo.git(["hash-object", "-w", "--stdin"], dot("A")).trim();
    const name = new Uint8Array([
      0x63, 0x61, 0x66, 0xe9, 0x2e, 0x6d, 0x64, 0x78,
    ]);
    const dots = repo
      .git(
        ["mktree", "-z"],
        new Uint8Array([
          ...new TextEncoder().encode(`100644 blob ${blob}\t`),
          ...name,
          0,
        ])
      )
      .trim();
    const root = repo.git(["mktree"], `040000 tree ${dots}\tdots\n`).trim();
    const sha = repo.git(["commit-tree", root], "chore: odd name\n").trim();
    repo.git(["update-ref", "refs/heads/main", sha]);
    const { changes } = await factsOf(repo, sha);
    expect(changes.map((c) => c.path)).toEqual(["dots/\0caf\u00e9.mdx"]);
  });

  test("follows only the first parent of a merge", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A"));
    const base = repo.commit("dot: A\n\nDot: a\n");
    repo.git(["checkout", "--quiet", "-b", "side"]);
    repo.write("dots/b.mdx", dot("B"));
    const side = repo.commit("dot: B\n\nDot: b\n");
    repo.git(["checkout", "--quiet", "main"]);
    repo.write("README.md", "Hello\n");
    const main = repo.commit("docs: readme\n");
    repo.git(["merge", "--quiet", "--no-ff", "--no-edit", "side"]);
    const merge = repo.sha();
    const chain = await agreesWithGit(repo);
    expect(chain.map((c) => c.sha)).toEqual([base, main, merge]);
    expect(chain[2].facts.parents).toEqual([main, side]);
    expect(chain[2].facts.changes.map((c) => c.path)).toEqual(["dots/b.mdx"]);
  });

  test("reads objects as stored, ignoring replace refs", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A"));
    const first = repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", dot("A, again"));
    const second = repo.commit("revise: A\n\nWhy.\n\nDot: a\n");
    repo.git(["replace", second, first]);
    expect((await chainOf(repo)).map((c) => c.sha)).toEqual([first, second]);
  });

  test("starts the same Git processes however long the history", async () => {
    using short = createRepo();
    using long = createRepo();
    for (let i = 0; i < 30; i += 1) {
      long.write(`dots/d${i}.mdx`, dot(`D${i}`));
      long.commit(`dot: D${i}\n\nDot: d${i}\n`);
      if (i < 2) {
        short.write(`dots/d${i}.mdx`, dot(`D${i}`));
        short.commit(`dot: D${i}\n\nDot: d${i}\n`);
      }
    }
    const shortGit = openGit({ cwd: short.dir, env: short.env });
    const longGit = openGit({ cwd: long.dir, env: long.env });
    expect(await walk(shortGit)).toHaveLength(2);
    expect(await walk(longGit)).toHaveLength(30);
    expect(longGit.processes).toEqual(shortGit.processes);
    expect(longGit.processes).toHaveLength(2);
  });

  test("agrees with Git on every commit of the frozen sandbox history", async () => {
    using repo = cloneRepo(SANDBOX_BUNDLE);
    const chain = await agreesWithGit(repo);
    expect(chain[0].facts.parents).toEqual([]);
    expect(chain.at(-1)?.sha).toBe(repo.sha());
  });
});

test("the root commit's parent tree is Git's empty tree", () => {
  using repo = createRepo();
  expect(repo.git(["hash-object", "-t", "tree", "--stdin"], "").trim()).toBe(
    EMPTY_TREE
  );
});

test("the fixed whitespace set is what JavaScript's \\s matches", () => {
  const differ: string[] = [];
  for (let code = 0; code <= 0x10_ff_ff; code += 1) {
    const char = String.fromCodePoint(code);
    if (JS_WHITESPACE.test(char) !== WHITESPACE.test(char)) {
      differ.push(code.toString(16));
    }
  }
  expect(differ).toEqual([]);
});
