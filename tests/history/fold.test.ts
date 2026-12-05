// The first half of the fold (VERSION_CONTROL.md §12.4). Every dot, change
// and version is checked against a plain derivation from `git ls-tree` at
// each commit, which knows nothing of the fold's incremental bookkeeping.
import { describe, expect, test } from "bun:test";
import type { Extraction } from "@/lib/history/extract";
import { extract } from "@/lib/history/extract";
import type { Dot, Folded } from "@/lib/history/fold";
import { fold } from "@/lib/history/fold";
import { openGit } from "@/lib/history/git";
import { PARSER_VERSION, READ_WITH } from "@/lib/history/version";
import { SANDBOX_BUNDLE } from "../helpers/fixtures";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, createRepo } from "../helpers/repo";

interface Plain {
  assets: Record<string, string>;
  bundle: boolean;
  object: string;
  path: string;
  text: string;
}

const byString = (a: string, b: string) => (a < b ? -1 : Number(a > b));

const LS_TREE_LINE = /^(?<mode>\d+) (?<type>\w+) (?<sha>\w+)\t(?<path>.*)$/u;

const plain = (dot: Dot): Plain => ({
  assets: Object.fromEntries(dot.assets),
  bundle: dot.bundle,
  object: dot.object,
  path: dot.path,
  text: dot.text,
});

/** The dots in a commit's tree by §5's definitions, straight from ls-tree. */
function dotsFromGit(repo: TestRepo, sha: string): Map<string, Plain> {
  const entries = new Map<string, { sha: string; type: string }>();
  for (const line of repo
    .git(["ls-tree", "-r", "-t", sha, "--", "dots"])
    .split("\n")) {
    const groups = LS_TREE_LINE.exec(line)?.groups;
    if (groups?.path.startsWith("dots/")) {
      entries.set(groups.path, { sha: groups.sha, type: groups.type });
    }
  }
  const bundles = [...entries.keys()].filter(
    (path) =>
      entries.get(path)?.type === "tree" && entries.has(`${path}/index.mdx`)
  );
  const inBundle = (path: string) =>
    bundles.some((b) => path.startsWith(`${b}/`));
  const found: [string, Plain][] = [];
  for (const path of bundles) {
    const assets: Record<string, string> = {};
    for (const [file, entry] of entries) {
      if (
        file.startsWith(`${path}/`) &&
        entry.type !== "tree" &&
        file !== `${path}/index.mdx`
      ) {
        assets[file.slice(path.length + 1)] = entry.sha;
      }
    }
    found.push([
      path.slice(path.lastIndexOf("/") + 1),
      {
        assets,
        bundle: true,
        object: entries.get(path)?.sha ?? "",
        path,
        text: entries.get(`${path}/index.mdx`)?.sha ?? "",
      },
    ]);
  }
  for (const [path, entry] of entries) {
    if (entry.type !== "tree" && path.endsWith(".mdx") && !inBundle(path)) {
      const id = path.slice(path.lastIndexOf("/") + 1, -".mdx".length);
      found.push([
        id,
        { assets: {}, bundle: false, object: entry.sha, path, text: entry.sha },
      ]);
    }
  }
  // When ids repeat, the first path stands for the id, as in the fold.
  found.sort(([, a], [, b]) => (a.path < b.path ? 1 : -1));
  return new Map(found);
}

/**
 * Folds the repository's history and checks every commit's snapshot and
 * changes, and the versions and ids, against ls-tree.
 */
async function agreesWithGit(repo: TestRepo) {
  const extraction = await extract(openGit({ cwd: repo.dir, env: repo.env }));
  const steps: {
    changed: Map<string, unknown>;
    sha: string;
    snapshot: Map<string, Plain>;
  }[] = [];
  const folded = fold(extraction, (step) => {
    steps.push({
      changed: new Map(
        [...step.changed].map(([id, { after, before }]) => [
          id,
          { after: after && plain(after), before: before && plain(before) },
        ])
      ),
      sha: step.commit.sha,
      snapshot: new Map(
        [...step.snapshot].map(([id, dot]) => [id, plain(dot)])
      ),
    });
  });

  let previous = new Map<string, Plain>();
  const versions = new Map<string, Map<string, string>>();
  for (const step of steps) {
    const expected = dotsFromGit(repo, step.sha);
    expect({ sha: step.sha, snapshot: step.snapshot }).toEqual({
      sha: step.sha,
      snapshot: expected,
    });
    const changed = new Map<string, unknown>();
    for (const id of new Set([...previous.keys(), ...expected.keys()])) {
      const before = previous.get(id);
      const after = expected.get(id);
      if (before?.path !== after?.path || before?.object !== after?.object) {
        changed.set(id, { after, before });
      }
      if (after) {
        const seen = versions.get(id) ?? new Map<string, string>();
        seen.set(after.object, seen.get(after.object) ?? step.sha);
        versions.set(id, seen);
      }
    }
    expect({ changed: step.changed, sha: step.sha }).toEqual({
      changed,
      sha: step.sha,
    });
    previous = expected;
  }
  expect(folded.versions).toEqual(versions);
  expect(folded.ever).toEqual(new Set(versions.keys()));
  return { extraction, folded, steps };
}

const text = (title: string, eol = "\n") =>
  ["---", `title: ${title}`, "---", "Text", ""].join(eol);

describe("the fold", () => {
  test("agrees with Git on every commit of the frozen sandbox history", async () => {
    using repo = cloneRepo(SANDBOX_BUNDLE);
    const { folded } = await agreesWithGit(repo);
    expect([...folded.ever].sort(byString)).toEqual([
      "does-rewriting-count",
      "morning-pages",
      "small-first-steps",
      "two-paths",
      "writes-and-write-nots",
      "writing-to-think",
    ]);
  });

  test("keeps one version through a move into a folder and back", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    const born = repo.commit("dot: A\n\nDot: a\n");
    repo.move("dots/a.mdx", "dots/habits/a.mdx");
    repo.commit("chore: move a\n");
    repo.move("dots/habits/a.mdx", "dots/a.mdx");
    repo.commit("chore: move a back\n");
    const { folded, steps } = await agreesWithGit(repo);
    expect(steps.map((s) => [...s.changed.keys()])).toEqual([
      ["a"],
      ["a"],
      ["a"],
    ]);
    expect([...(folded.versions.get("a") ?? [])]).toEqual([
      [repo.sha("HEAD:dots/a.mdx"), born],
    ]);
  });

  test("gives bundles their assets, and a new version when one changes", async () => {
    using repo = createRepo();
    repo.write("dots/two-paths/index.mdx", text("Two paths"));
    repo.write("dots/two-paths/sketch.svg", "<svg/>\n");
    repo.write("dots/two-paths/images/photo.png", "png");
    repo.commit("dot: Two paths\n\nDot: two-paths\n");
    repo.write("dots/two-paths/sketch.svg", "<svg></svg>\n");
    repo.commit("revise: Two paths\n\nRedrawn.\n\nDot: two-paths\n");
    const { folded, steps } = await agreesWithGit(repo);
    expect(steps[0]?.snapshot.get("two-paths")?.assets).toEqual({
      "images/photo.png": repo.sha("HEAD:dots/two-paths/images/photo.png"),
      "sketch.svg": repo.sha("HEAD~1:dots/two-paths/sketch.svg"),
    });
    expect(folded.versions.get("two-paths")?.size).toBe(2);
  });

  test("follows a file becoming a bundle and a bundle becoming a file", async () => {
    using repo = createRepo();
    repo.write("dots/c.mdx", text("C"));
    repo.commit("dot: C\n\nDot: c\n");
    repo.move("dots/c.mdx", "dots/c/index.mdx");
    repo.write("dots/c/photo.png", "png");
    repo.commit("revise: C\n\nAdd a photo.\n\nDot: c\n");
    repo.remove("dots/c/photo.png");
    repo.move("dots/c/index.mdx", "dots/c.mdx");
    repo.commit("revise: C\n\nNo photo.\n\nDot: c\n");
    const { folded, steps } = await agreesWithGit(repo);
    expect(steps.map((s) => s.snapshot.get("c")?.bundle)).toEqual([
      false,
      true,
      false,
    ]);
    // Back to the same text as a file: the first version again (§16).
    expect(folded.versions.get("c")?.size).toBe(2);
  });

  test("turns a folder's files into a bundle's assets when index.mdx arrives", async () => {
    using repo = createRepo();
    repo.write("dots/notes/one.mdx", text("One"));
    repo.write("dots/notes/two.mdx", text("Two"));
    repo.write("dots/notes/deep/three.mdx", text("Three"));
    repo.commit("chore: three dots in a folder\n");
    repo.write("dots/notes/index.mdx", text("Notes"));
    repo.commit("chore: the folder becomes a bundle\n");
    repo.remove("dots/notes/index.mdx");
    repo.commit("chore: and stops being one\n");
    const { steps } = await agreesWithGit(repo);
    expect(steps.map((s) => [...s.snapshot.keys()].sort(byString))).toEqual([
      ["one", "three", "two"],
      ["notes"],
      ["one", "three", "two"],
    ]);
  });

  test("reads CRLF text as LF, as its own version", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A", "\r\n"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A"));
    repo.commit("chore: LF line endings\n");
    const { extraction, folded } = await agreesWithGit(repo);
    const texts = [...(folded.versions.get("a")?.keys() ?? [])].map((sha) =>
      extraction.texts.get(sha)
    );
    expect(texts).toHaveLength(2);
    expect(texts[0]).toEqual(texts[1]);
    expect(texts[0]).toEqual({
      body: "Text\n",
      frontmatter: { title: "A" },
      ok: true,
    });
  });

  test("tracks ids that more than one dot has", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.write("dots/habits/a.mdx", text("Another A"));
    repo.commit("chore: two dots named a\n");
    repo.remove("dots/a.mdx");
    repo.commit("chore: one again\n");
    const duplicates: string[][] = [];
    const extraction = await extract(openGit({ cwd: repo.dir, env: repo.env }));
    fold(extraction, (step) => duplicates.push([...step.duplicates]));
    expect(duplicates).toEqual([["a"], []]);
    await agreesWithGit(repo);
  });

  test("gives an empty history for an empty repository", async () => {
    using repo = createRepo();
    const extraction = await extract(openGit({ cwd: repo.dir, env: repo.env }));
    expect(extraction).toEqual({ chain: [], texts: new Map() } as Extraction);
    expect(fold(extraction)).toEqual({
      ever: new Set(),
      versions: new Map(),
    } as Folded);
  });

  test("refuses a shallow clone", async () => {
    using source = createRepo();
    source.write("dots/a.mdx", text("A"));
    source.commit("dot: A\n\nDot: a\n");
    source.write("dots/b.mdx", text("B"));
    source.commit("dot: B\n\nDot: b\n");
    using shallow = cloneRepo(source.dir, { depth: 1 });
    await expect(
      extract(openGit({ cwd: shallow.dir, env: shallow.env }))
    ).rejects.toThrow("incomplete history");
  });

  test("parses every text, including one that does not parse", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.write("dots/b.mdx", "no frontmatter\n");
    repo.commit("chore: two texts\n");
    const { texts } = await extract(openGit({ cwd: repo.dir, env: repo.env }));
    expect(texts.get(repo.sha("HEAD:dots/a.mdx"))?.ok).toBe(true);
    expect(texts.get(repo.sha("HEAD:dots/b.mdx"))?.ok).toBe(false);
  });
});

test("PARSER_VERSION is incremented when the YAML parser changes", async () => {
  const yaml = await import("yaml/package.json");
  expect({ PARSER_VERSION, yaml: yaml.version }).toEqual({
    PARSER_VERSION,
    yaml: READ_WITH.yaml,
  });
});
