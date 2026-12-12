// What pages read (ARCHITECTURE.md §15.1): the dots the build exported after
// checking them, or in development the working tree as it is, checked as the
// build would check it.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepare } from "@/lib/build";
import { HistoryError } from "@/lib/history/repository";
import type { Source } from "@/lib/site/source";
import { exported, workingTree } from "@/lib/site/source";
import { mimeOf } from "@/lib/site/types";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const thought = (title: string, body: string) =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n---\n${body}\n`;

/** Three dots, one in a folder, one a bundle with a file in a folder. */
function dots(): TestRepo {
  const repo = createRepo();
  repo.write("dots/a.mdx", thought("A", "See [b](/b)."));
  repo.write("dots/folder/c.mdx", thought("C", "Text."));
  repo.write("dots/b/index.mdx", thought("B", "![x](parts/x.svg)"));
  repo.write("dots/b/parts/x.svg", "<svg>x</svg>\n");
  repo.commit("dot: Three\n\nDot: a\nDot: b\nDot: c\n");
  return repo;
}

const byCode = (a: string, b: string) => (a < b ? -1 : Number(a > b));

/** The three problems the dot below breaks, in the order they are listed. */
const ALL_THREE =
  /C1 {2}In `dots\/a\.mdx`, `confidence` should be a number\.[\s\S]*C2 {2}In `dots\/a\.mdx` at line 7, column 5, `\/nowhere`[\s\S]*C3 {2}In `dots\/a\.mdx` at line 7, column 23, `<Aside>` is not a component/u;
const AMBIGUOUS = /W5.*dots\/a\.mdx.*dots\/deep\/a\.mdx/u;
const NESTED = /W3.*dots\/b\/nested\/index\.mdx/u;
const EMPTY_BUNDLE = /W3.*dots\/b/u;
const STRAY = /W3.*dots\/stray\.svg/u;
const BAD_EDGE = /W6.*assumes/u;
const STRAY_DS_STORE = /W3.*dots\/\.DS_Store/u;
const NOT_BUILT = /run `bun run build`/u;
const NOT_A_MOMENT = /not a moment/u;
const NOT_A_SHA = /full SHA/u;

const text = (bytes: Uint8Array | undefined) =>
  bytes && new TextDecoder().decode(bytes);

describe("what the build exports", () => {
  test("is each dot's frontmatter and body, and each file of a bundle as committed", async () => {
    using repo = dots();
    const { verdict } = await prepare(repo.dir, repo.env);
    expect(verdict.problems).toEqual([]);
    const site = exported(repo.dir);
    expect((await site.ids()).sort(byCode)).toEqual(["a", "b", "c"]);
    expect(await site.entry("a")).toEqual({
      assets: [],
      body: "See [b](/b).\n",
      bodyLine: 6,
      bundle: false,
      frontmatter: { born: "2026-01-01", kind: "thought", title: "A" },
      id: "a",
      path: "dots/a.mdx",
    });
    expect((await site.entry("b"))?.assets).toEqual(["parts/x.svg"]);
    expect(text(await site.file("b", "parts/x.svg"))).toBe("<svg>x</svg>\n");
    expect(await site.assets()).toEqual([{ id: "b", path: "parts/x.svg" }]);
  });

  test("is only what was committed, not what the working tree holds now", async () => {
    using repo = dots();
    await prepare(repo.dir, repo.env);
    repo.write("dots/a.mdx", thought("A", "Changed, not committed."));
    repo.write("dots/new.mdx", thought("New", "Not committed."));
    const site = exported(repo.dir);
    expect((await site.entry("a"))?.body).toBe("See [b](/b).\n");
    expect(await site.entry("new")).toBeUndefined();
  });

  test("has nothing for an id or a file it does not hold, however it is written", async () => {
    using repo = dots();
    await prepare(repo.dir, repo.env);
    const site = exported(repo.dir);
    for (const id of ["nope", "__proto__", "constructor", "toString", "../a"]) {
      // biome-ignore lint/performance/noAwaitInLoops: a handful of lookups
      expect([id, await site.entry(id), await site.file(id, "x.svg")]).toEqual([
        id,
        undefined,
        undefined,
      ]);
    }
    for (const path of [
      "missing.svg",
      "../parts/x.svg",
      "parts/../parts/x.svg",
      "index.mdx",
      "/parts/x.svg",
    ]) {
      // biome-ignore lint/performance/noAwaitInLoops: a handful of lookups
      expect([path, await site.file("b", path)]).toEqual([path, undefined]);
    }
  });

  test("is removed when the history breaks a rule, so no page is built from an old run", async () => {
    using repo = dots();
    await prepare(repo.dir, repo.env);
    expect(
      readFileSync(join(repo.dir, ".generated", "history.json"), "utf8")
    ).toContain('"head"');
    repo.write("dots/a.mdx", thought("A", "Changed."));
    repo.commit("revise: A\n\nDot: a\n");
    const { verdict } = await prepare(repo.dir, repo.env);
    expect(verdict.problems.map((p) => p.rule)).toEqual(["R4"]);
    await expect(exported(repo.dir).ids()).rejects.toThrow(
      "There is no exported content"
    );
  });

  test("is removed when a step fails part way, which says what is missing", async () => {
    using repo = dots();
    await prepare(repo.dir, repo.env);
    // A damaged clone: the checks read no file of a bundle, and the export does.
    const sha = repo.sha("HEAD:dots/b/parts/x.svg");
    rmSync(join(repo.dir, ".git", "objects", sha.slice(0, 2), sha.slice(2)));
    const failed = await prepare(repo.dir, repo.env).catch(
      (error: unknown) => error
    );
    expect(failed).toBeInstanceOf(HistoryError);
    expect((failed as Error).message).toContain(
      `blob ${sha} (dots/b/parts/x.svg) is missing or unreadable`
    );
    expect(existsSync(join(repo.dir, ".generated"))).toBe(false);
  });
});

describe("what the build derives, as pages read it", () => {
  test("is the history and each moment's diffs, through the one reader", async () => {
    using repo = dots();
    const head = repo.sha("HEAD");
    expect((await prepare(repo.dir, repo.env)).verdict.problems).toEqual([]);
    const read = async (site: Source) => ({
      diffs: await site.diffs(head),
      history: await site.history(),
    });
    const [built, developing] = await Promise.all([
      read(exported(repo.dir)),
      read(workingTree(repo.dir, repo.env)),
    ]);
    expect(developing).toEqual(built);
    expect(built.history.head).toBe(head);
    expect(built.history.moments.map((m) => m.sha)).toEqual([head]);
    expect(Object.keys(built.history.dots).sort(byCode)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(Object.keys(built.diffs).sort(byCode)).toEqual(["a", "b", "c"]);
    expect(built.diffs.a?.map((part) => part.op)).toEqual(["ins"]);
  });

  test("is refused plainly where there is none, where it is another reading's, and for a name that is not a commit", async () => {
    using repo = dots();
    await expect(exported(repo.dir).history()).rejects.toThrow(NOT_BUILT);
    await prepare(repo.dir, repo.env);
    const site = exported(repo.dir);
    const sha = repo.sha("HEAD");
    await expect(site.diffs(`${sha.slice(0, -1)}0`)).rejects.toThrow(
      NOT_A_MOMENT
    );
    await Promise.all(
      ["../history", "HEAD", sha.slice(0, 7)].map((name) =>
        expect(site.diffs(name)).rejects.toThrow(NOT_A_SHA)
      )
    );
    const file = join(repo.dir, ".generated", "history.json");
    const { parser } = JSON.parse(readFileSync(file, "utf8")) as {
      parser: number;
    };
    writeFileSync(
      file,
      JSON.stringify({
        ...JSON.parse(readFileSync(file, "utf8")),
        parser: parser + 1,
      })
    );
    await expect(exported(repo.dir).history()).rejects.toThrow(
      `reading ${parser + 1}, and this code reads ${parser}`
    );
  });
});

describe("the working tree, in development", () => {
  test("finds the dots as VERSION_CONTROL.md §5 does, wherever their folders put them", async () => {
    using repo = dots();
    repo.write("dots/new.mdx", thought("New", "Not committed."));
    repo.write("dots/deeper/still/d.mdx", thought("D", "Text."));
    const site = workingTree(repo.dir, repo.env);
    expect((await site.ids()).sort(byCode)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "new",
    ]);
    expect((await site.entry("new"))?.body).toBe("Not committed.\n");
    expect((await site.entry("b"))?.assets).toEqual(["parts/x.svg"]);
    expect(text(await site.file("b", "parts/x.svg"))).toBe("<svg>x</svg>\n");
    expect(await site.entry("nope")).toBeUndefined();
    expect(await site.file("b", "../a.mdx")).toBeUndefined();
    expect(await site.file("a", "x")).toBeUndefined();
  });

  test("shows what is in the file now, committed or not", async () => {
    using repo = dots();
    repo.write("dots/a.mdx", thought("A", "Changed, not committed."));
    expect((await workingTree(repo.dir, repo.env).entry("a"))?.body).toBe(
      "Changed, not committed.\n"
    );
  });

  test("refuses a dot that breaks a content rule, saying which and where", async () => {
    using repo = dots();
    repo.write(
      "dots/a.mdx",
      "---\nkind: thought\ntitle: A\nborn: 2026-01-01\nconfidence: high\n---\nSee [x](/nowhere) and <Aside />.\n"
    );
    const site = workingTree(repo.dir, repo.env);
    await expect(site.entry("a")).rejects.toThrow(ALL_THREE);
  });

  test("refuses a file that does not parse, naming it", async () => {
    using repo = dots();
    repo.write("dots/a.mdx", "No frontmatter.\n");
    await expect(workingTree(repo.dir, repo.env).entry("a")).rejects.toThrow(
      "dots/a.mdx: the file does not start with a line `---`"
    );
  });

  test("reads the files Git would stage, so a file it ignores never breaks a page", async () => {
    using repo = dots();
    repo.write(".gitignore", ".DS_Store\n");
    for (const path of [
      "dots/.DS_Store",
      "dots/folder/.DS_Store",
      "dots/b/.DS_Store",
    ]) {
      repo.write(path, "\0\0\0\u0001Bud1\n");
    }
    const site = workingTree(repo.dir, repo.env);
    expect((await site.ids()).sort(byCode)).toEqual(["a", "b", "c"]);
    expect((await site.entry("b"))?.assets).toEqual(["parts/x.svg"]);
    expect(await site.file("b", ".DS_Store")).toBeUndefined();
    expect(await site.assets()).toEqual([{ id: "b", path: "parts/x.svg" }]);
    // No file name is special: once Git would stage the same file, the build
    // would refuse it, and so the preview does.
    repo.write(".gitignore", "");
    await expect(site.ids()).rejects.toThrow(STRAY_DS_STORE);
  });

  test("reports ambiguous ids, broken bundle layouts and malformed edges", async () => {
    using repo = dots();
    const site = workingTree(repo.dir, repo.env);
    repo.write("dots/deep/a.mdx", thought("Other A", "Text."));
    await expect(site.entry("a")).rejects.toThrow(AMBIGUOUS);
    repo.remove("dots/deep/a.mdx");

    repo.write("dots/b/nested/index.mdx", thought("Nested", "Text."));
    await expect(site.entry("b")).rejects.toThrow(NESTED);
    repo.remove("dots/b/nested/index.mdx");
    repo.remove("dots/b/parts/x.svg");
    await expect(site.entry("b")).rejects.toThrow(EMPTY_BUNDLE);
    repo.write("dots/b/parts/x.svg", "<svg/>\n");

    repo.write("dots/stray.svg", "<svg/>\n");
    await expect(site.ids()).rejects.toThrow(STRAY);
    repo.remove("dots/stray.svg");
    for (const edges of ["[b, b]", '[{ id: b, quote: " " }]']) {
      repo.write(
        "dots/a.mdx",
        `---\nkind: thought\ntitle: A\nborn: 2026-01-01\nassumes: ${edges}\n---\nText.\n`
      );
      // biome-ignore lint/performance/noAwaitInLoops: the same draft is overwritten for each case
      await expect(site.entry("a")).rejects.toThrow(BAD_EDGE);
    }
  });
});

describe("the media type of a bundle's file", () => {
  test("is from its extension, and plain bytes when it is not known", () => {
    expect(
      [
        "a.svg",
        "a.PNG",
        "b/c.jpeg",
        "d.webp",
        "e.pdf",
        "f",
        "g.exe",
        "constructor",
        "h.__proto__",
      ].map(mimeOf)
    ).toEqual([
      "image/svg+xml",
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
      "application/octet-stream",
      "application/octet-stream",
      "application/octet-stream",
      "application/octet-stream",
    ]);
  });
});
