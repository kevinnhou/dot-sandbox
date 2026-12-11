// The first half of the fold (VERSION_CONTROL.md §12.4). Every dot, change
// and version is checked against a plain derivation from `git ls-tree` at
// each commit, which knows nothing of the fold's incremental bookkeeping.
import { describe, expect, test } from "bun:test";
import type { Extraction } from "@/lib/history/extract";
import type { Folded } from "@/lib/history/fold";
import { fold } from "@/lib/history/fold";
import { READ_WITH } from "@/lib/history/version";
import { byString, extractFrom, foldAgreesWithGit } from "../helpers/oracle";
import { cloneRepo, createRepo } from "../helpers/repo";

const text = (title: string, eol = "\n") =>
  ["---", `title: ${title}`, "---", "Text", ""].join(eol);

describe("the fold", () => {
  test("keeps one version through a move into a folder and back", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    const born = repo.commit("dot: A\n\nDot: a\n");
    repo.move("dots/a.mdx", "dots/habits/a.mdx");
    repo.commit("chore: move a\n");
    repo.move("dots/habits/a.mdx", "dots/a.mdx");
    repo.commit("chore: move a back\n");
    const { folded, steps } = await foldAgreesWithGit(repo);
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
    const { folded, steps } = await foldAgreesWithGit(repo);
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
    const { folded, steps } = await foldAgreesWithGit(repo);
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
    const { steps } = await foldAgreesWithGit(repo);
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
    const { extraction, folded } = await foldAgreesWithGit(repo);
    const texts = [...(folded.versions.get("a")?.keys() ?? [])].map((sha) =>
      extraction.texts.get(sha)
    );
    expect(texts).toHaveLength(2);
    expect(texts[0]).toEqual(texts[1]);
    expect(texts[0]?.parsed).toEqual({
      body: "Text\n",
      bodyLine: 4,
      frontmatter: { title: "A" },
      ok: true,
    });
  });

  test("lets the first path stand for an id that more than one dot has", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.write("dots/habits/a.mdx", text("Another A"));
    repo.commit("chore: two dots named a\n");
    repo.remove("dots/a.mdx");
    repo.commit("chore: one again\n");
    const { steps } = await foldAgreesWithGit(repo);
    expect(steps.map((s) => s.snapshot.get("a")?.path)).toEqual([
      "dots/a.mdx",
      "dots/habits/a.mdx",
    ]);
    expect(steps.map((s) => s.malformed.map((v) => v.rule))).toEqual([
      ["W5"],
      [],
    ]);
  });

  test("gives an empty history for an empty repository", async () => {
    using repo = createRepo();
    const extraction = await extractFrom(repo);
    expect(extraction).toEqual({
      chain: [],
      overrides: { byCommit: new Map(), problems: [] },
      texts: new Map(),
    } as Extraction);
    expect(fold(extraction)).toEqual({
      ever: new Set(),
      snapshot: new Map(),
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
    await expect(extractFrom(shallow)).rejects.toThrow("incomplete history");
  });

  test("parses every text, including one that does not parse", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.write("dots/b.mdx", "no frontmatter\n");
    repo.commit("chore: two texts\n");
    const { texts } = await extractFrom(repo);
    expect(texts.get(repo.sha("HEAD:dots/a.mdx"))?.parsed.ok).toBe(true);
    expect(texts.get(repo.sha("HEAD:dots/b.mdx"))?.parsed.ok).toBe(false);
  });
});

test("history is read with the installed YAML parser", async () => {
  const yaml = await import("yaml/package.json");
  expect(yaml.version).toBe(READ_WITH.yaml);
});
