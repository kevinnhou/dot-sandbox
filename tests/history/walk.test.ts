// The walk and each commit's facts (VERSION_CONTROL.md §12.2–12.3), checked
// against Git's own `diff-tree` wherever Git can say the same thing.
import { describe, expect, test } from "bun:test";
import { check } from "@/lib/history/check";
import { extract } from "@/lib/history/extract";
import { EMPTY_TREE } from "@/lib/history/facts";
import type { Git } from "@/lib/history/git";
import { openGit } from "@/lib/history/git";
import type { ImportedCommit } from "../helpers/import";
import { importHistory } from "../helpers/import";
import { extractFrom, factsAgreeWithGit } from "../helpers/oracle";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const BLOB = "100644";
const TREE = "40000";

const walk = async (git: Git) => (await extract(git)).chain;
const chainOf = async (repo: TestRepo) => (await extractFrom(repo)).chain;

const factsOf = async (repo: TestRepo, sha = repo.sha()) => {
  const commit = (await chainOf(repo)).find((c) => c.sha === sha);
  if (!commit) {
    throw new Error(`${sha} is not on the chain`);
  }
  return commit.facts;
};

const dot = (title: string) => `---\ntitle: ${title}\n---\nText\n`;

/**
 * A tree object written byte for byte, with modes exactly as given, which
 * `git mktree` would tidy. Entries must be in Git's order.
 */
function writeTree(repo: TestRepo, entries: [string, string, string][]) {
  const bytes = Buffer.concat(
    entries.flatMap(([mode, name, sha]) => [
      Buffer.from(`${mode} ${name}\0`),
      Buffer.from(sha, "hex"),
    ])
  );
  return repo
    .git(["hash-object", "-t", "tree", "--literally", "-w", "--stdin"], bytes)
    .trim();
}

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
    await factsAgreeWithGit(repo);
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

  test("reads a signed commit made in another time zone", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A"));
    const parent = repo.commit("dot: A\n\nDot: a\n");
    // A signature continues over lines that start with a space, one of
    // them blank but for that space.
    const object = [
      `tree ${repo.sha("HEAD^{tree}")}`,
      `parent ${parent}`,
      "author A <a@example.com> 1767225600 +1100",
      "committer A <a@example.com> 1767225660 +1100",
      "gpgsig -----BEGIN PGP SIGNATURE-----",
      " ",
      " iQEzBAABCAAdFiEE",
      " -----END PGP SIGNATURE-----",
      "",
      "revisit: A",
      "",
      "Dot: a",
      "",
    ].join("\n");
    const sha = repo
      .git(["hash-object", "-t", "commit", "-w", "--stdin"], object)
      .trim();
    repo.git(["update-ref", "refs/heads/main", sha]);
    expect(await factsOf(repo, sha)).toMatchObject({
      committedAt: 1_767_225_660,
      committedOffset: 660,
      message: "revisit: A\n\nDot: a",
      parents: [parent],
      sameTree: true,
    });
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
    await factsAgreeWithGit(repo);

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
    await factsAgreeWithGit(repo);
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
    await factsAgreeWithGit(repo);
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
    await factsAgreeWithGit(repo);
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

  test("reads modes as Git does, however a tree writes them", async () => {
    using repo = createRepo();
    const blob = repo.git(["hash-object", "-w", "--stdin"], dot("A")).trim();
    // Git writes `40000` and `100644`, but reads `040000` as a folder and
    // `100664` as an ordinary file, which `git fsck` only warns about.
    const odd = writeTree(repo, [
      ["040000", "dots", writeTree(repo, [["100664", "a.mdx", blob]])],
    ]);
    const first = repo.git(["commit-tree", odd], "chore: odd modes\n").trim();
    repo.write("dots/a.mdx", dot("A"));
    repo.git(["add", "--all"]);
    const tidy = repo.git(["write-tree"]).trim();
    const second = repo
      .git(["commit-tree", tidy, "-p", first], "chore: the same, tidily\n")
      .trim();
    repo.git(["update-ref", "refs/heads/main", second]);
    const chain = await factsAgreeWithGit(repo);
    expect(
      chain.map((c) => c.facts.changes.map((x) => [x.path, x.to?.mode]))
    ).toEqual([[["dots/a.mdx", BLOB]], []]);
  });

  test("refuses a tree whose mode is not a number", async () => {
    using repo = createRepo();
    const blob = repo.git(["hash-object", "-w", "--stdin"], dot("A")).trim();
    const root = writeTree(repo, [["10o644", "a.mdx", blob]]);
    const sha = repo.git(["commit-tree", root], "chore: no mode\n").trim();
    repo.git(["update-ref", "refs/heads/main", sha]);
    await expect(extractFrom(repo)).rejects.toThrow(
      "a tree object cannot be read"
    );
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
    const chain = await factsAgreeWithGit(repo);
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
});

/**
 * A history of `commits` commits over the same DOTS dots: each is added, then
 * they are revised in turn, so every tree is the same size.
 */
function revisedInTurn(commits: number): TestRepo {
  const files: Record<string, string> = {};
  const history: ImportedCommit[] = [];
  for (let i = 0; i < commits; i += 1) {
    const id = `d${i % DOTS}`;
    files[`dots/${id}.mdx`] =
      `---\nkind: thought\ntitle: ${id}\nborn: 2026-12-06\n---\nVersion ${i}.\n`;
    history.push({
      files: { ...files },
      message:
        i < DOTS
          ? `dot: ${id}\n\nDot: ${id}\n`
          : `revise: ${id}\n\nWhy.\n\nDot: ${id}\n`,
    });
  }
  return importHistory(history);
}

const DOTS = 40;

test(
  "takes time in proportion to the number of commits",
  async () => {
    using short = revisedInTurn(250);
    using long = revisedInTurn(1000);
    const time = async (repo: TestRepo) => {
      const start = performance.now();
      const checked = check(
        await extract(openGit({ cwd: repo.dir, env: repo.env }))
      );
      expect(checked.problems).toEqual([]);
      return performance.now() - start;
    };
    // Each history's fastest run, taken in turns, so that a pause in one run
    // or a busy machine for a while counts for little.
    let shortest = Number.POSITIVE_INFINITY;
    let longest = Number.POSITIVE_INFINITY;
    for (let run = 0; run < 3; run += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: runs are timed one at a time
      shortest = Math.min(shortest, await time(short));
      longest = Math.min(longest, await time(long));
    }
    // Four times the commits: work in proportion to them takes about four
    // times as long, and work that grows with their square sixteen times.
    expect(longest / shortest).toBeLessThan(8);
  },
  { timeout: 30_000 }
);

test("the root commit's parent tree is Git's empty tree", () => {
  using repo = createRepo();
  expect(repo.git(["hash-object", "-t", "tree", "--stdin"], "").trim()).toBe(
    EMPTY_TREE
  );
});
