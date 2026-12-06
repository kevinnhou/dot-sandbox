// Well-formedness (VERSION_CONTROL.md §6): each rule accepts and rejects.
// Every tree is also checked from scratch against `git ls-tree`, so these
// test the rules and the fold's bookkeeping of them together.
import { describe, expect, test } from "bun:test";
import type { Violation } from "@/lib/history/problems";
import type { Tree } from "../helpers/import";
import { importHistory } from "../helpers/import";
import { foldAgreesWithGit } from "../helpers/oracle";

const text = (frontmatter = "title: A\n", body = "Text\n") =>
  `---\n${frontmatter}---\n${body}`;

/** How each tree in a history breaks §6, one list per commit. */
async function malformedIn(...trees: Tree[]): Promise<Violation[][]> {
  using repo = importHistory(
    trees.map((files, i) => ({ files, message: `chore: step ${i}\n` }))
  );
  const { steps } = await foldAgreesWithGit(repo);
  return steps.map((step) => [...step.malformed]);
}

/** The rule and problem of each violation in a single tree. */
async function problems(files: Tree): Promise<[string, string][]> {
  const [only = []] = await malformedIn(files);
  return only.map((v) => [v.rule, v.problem]);
}

const WELL_FORMED: Tree = {
  "README.md": "Outside dots/, anything goes.\n",
  "dots/on-attention.mdx": text(
    "title: On attention\ncontinues: [two-paths]\nassumes:\n  - id: habits-2\n    quote: Text\n"
  ),
  "dots/two-paths/index.mdx": text("title: Two paths\nassumes: [habits-2]\n"),
  "dots/two-paths/images/index.txt": "Not named index.\n",
  "dots/two-paths/index/sketch.svg": "<svg/>\n",
  "dots/writing/habits/habits-2.mdx": text(),
  "dots/writing/Été.mdx/a.mdx": text(),
};

test("a tree of dot files, bundles and folders is well-formed", async () => {
  expect(await problems(WELL_FORMED)).toEqual([]);
});

describe("W1", () => {
  test("accepts folders and ordinary files", async () => {
    expect(await problems(WELL_FORMED)).toEqual([]);
  });

  test("rejects executables, symbolic links and submodules", async () => {
    expect(
      await problems({
        "dots/a.mdx": { content: text(), mode: "100755" },
        "dots/b/index.mdx": text(),
        "dots/b/link.png": { content: "../a.mdx", mode: "120000" },
        "dots/c": { submodule: "a".repeat(40) },
        "dots/d.mdx": text(),
      })
    ).toEqual([
      ["W1", "`dots/a.mdx` is executable."],
      ["W1", "`dots/b/link.png` is a symbolic link."],
      ["W1", "`dots/c` is a submodule."],
      ["W3", "`dots/c` is neither a dot nor inside a bundle."],
    ]);
  });
});

describe("W2", () => {
  test("accepts UTF-8 names, comparing the case of A to Z only", async () => {
    expect(
      await problems({
        "dots/a/index.mdx": text(),
        "dots/a/É.png": "1",
        "dots/a/é.png": "2",
        "dots/Été/b.mdx": text(),
      })
    ).toEqual([]);
  });

  test("rejects a name that is not UTF-8", async () => {
    expect(
      await problems({
        '"dots/caf\\351/a.mdx"': text(),
        '"dots/\\377.mdx"': text(),
      })
    ).toEqual([
      ["W2", "The name of `dots/\\xff.mdx` is not valid UTF-8."],
      ["W2", "The name of `dots/caf\\xe9` is not valid UTF-8."],
      ["W4", "`dots/\\xff.mdx` is named `\\xff`, which is not an id."],
    ]);
  });

  test("rejects names in one folder that differ only in letter case", async () => {
    expect(
      await problems({
        "dots/Habits/b.mdx": text(),
        "dots/a.mdx": text(),
        "dots/habits/a/index.mdx": text(),
        "dots/habits/a/P.png": "1",
        "dots/habits/a/p.png": "2",
      })
    ).toEqual([
      ["W2", "`dots/Habits` and `dots/habits` differ only in letter case."],
      [
        "W2",
        "`dots/habits/a/P.png` and `dots/habits/a/p.png` differ only in letter case.",
      ],
      ["W5", "2 dots have the id `a`: `dots/a.mdx` and `dots/habits/a`."],
    ]);
  });
});

describe("W3", () => {
  test("accepts assets at any depth and names that only start with index", async () => {
    expect(await problems(WELL_FORMED)).toEqual([]);
  });

  test("rejects a file that is neither a dot nor inside a bundle", async () => {
    expect(
      await problems({
        "dots/a.mdx": text(),
        "dots/folder/notes.txt": "",
        "dots/index": "",
        "dots/sketch.svg": "",
      })
    ).toEqual([
      ["W3", "`dots/folder/notes.txt` is neither a dot nor inside a bundle."],
      ["W3", "`dots/index` is neither a dot nor inside a bundle."],
      ["W3", "`dots/sketch.svg` is neither a dot nor inside a bundle."],
    ]);
  });

  test("rejects a second text in a bundle, including a bundle inside it", async () => {
    expect(
      await problems({
        "dots/a/index.mdx": text(),
        "dots/a/notes.mdx": text(),
        "dots/a/p.png": "",
        "dots/a/sub/b/index.mdx": text(),
        "dots/a/sub/b/q.png": "",
      })
    ).toEqual([
      ["W3", "`dots/a/notes.mdx` is a second text inside the bundle `dots/a`."],
      [
        "W3",
        "`dots/a/sub/b/index.mdx` is a second text inside the bundle `dots/a`.",
      ],
    ]);
  });

  test("rejects a file named index anywhere in a bundle", async () => {
    expect(
      await problems({
        "dots/a/index": "",
        "dots/a/index.mdx": text(),
        "dots/a/p.png": "",
        "dots/a/sub/index": "",
      })
    ).toEqual([
      ["W3", "`dots/a/index` is named `index`."],
      ["W3", "`dots/a/sub/index` is named `index`."],
    ]);
  });

  test("rejects a bundle with no asset", async () => {
    expect(await problems({ "dots/a/index.mdx": text() })).toEqual([
      ["W3", "The bundle `dots/a` holds nothing but its index.mdx."],
    ]);
  });
});

describe("W4", () => {
  test("accepts ids from lowercase letters, digits and single hyphens", async () => {
    expect(await problems(WELL_FORMED)).toEqual([]);
  });

  test("rejects any other name, and index", async () => {
    expect(
      await problems({
        "dots/-/index.mdx": text(),
        "dots/-/p.png": "",
        "dots/.mdx": text(),
        "dots/On-Attention.mdx": text(),
        "dots/index.mdx": text(),
        "dots/two--paths.mdx": text(),
        "dots/x/on_attention.mdx": text(),
      })
    ).toEqual([
      ["W4", "`dots/-` is named `-`, which is not an id."],
      ["W4", "`dots/.mdx` is named ``, which is not an id."],
      [
        "W4",
        "`dots/On-Attention.mdx` is named `On-Attention`, which is not an id.",
      ],
      ["W4", "`dots/index.mdx` is named `index`, which is not an id."],
      [
        "W4",
        "`dots/two--paths.mdx` is named `two--paths`, which is not an id.",
      ],
      [
        "W4",
        "`dots/x/on_attention.mdx` is named `on_attention`, which is not an id.",
      ],
    ]);
  });
});

describe("W5", () => {
  test("accepts one dot per id", async () => {
    expect(await problems(WELL_FORMED)).toEqual([]);
  });

  test("rejects an id that two dots have, as files or a bundle", async () => {
    expect(
      await problems({
        "dots/a.mdx": text(),
        "dots/b/a/index.mdx": text(),
        "dots/b/a/p.png": "",
        "dots/c/a.mdx": text(),
      })
    ).toEqual([
      [
        "W5",
        "3 dots have the id `a`: `dots/a.mdx`, `dots/b/a` and `dots/c/a.mdx`.",
      ],
    ]);
  });
});

describe("W6", () => {
  test("accepts text that parses with well-shaped edges", async () => {
    expect(await problems(WELL_FORMED)).toEqual([]);
  });

  test("rejects text that does not parse, or is not a file", async () => {
    expect(
      await problems({
        "dots/a.mdx": "No frontmatter\n",
        "dots/b/index.mdx/c.png": "",
        "dots/c.mdx": text("title: [\n"),
      })
    ).toEqual([
      ["W6", "The text of `b`, `dots/b/index.mdx`, is not a file."],
      [
        "W6",
        "`dots/a.mdx` cannot be read: the file does not start with a line `---`.",
      ],
      [
        "W6",
        "`dots/c.mdx` cannot be read: line 3: Flow sequence in block collection must be sufficiently indented and end with a ].",
      ],
    ]);
  });

  test("rejects edges that are not well-shaped", async () => {
    expect(
      await problems({
        "dots/a.mdx": text("continues: a-b\n"),
        "dots/b.mdx": text("assumes: [a, a]\n"),
        "dots/c.mdx": text("continues: [{ id: a, note: x }]\n"),
      })
    ).toEqual([
      ["W6", "In `dots/a.mdx`, `continues` is not a list."],
      ["W6", "In `dots/b.mdx`, `assumes` names `a` more than once."],
      [
        "W6",
        "In `dots/c.mdx`, an entry in `continues` has the key `note`; only `id` and `quote` are allowed.",
      ],
    ]);
  });
});

describe("W7", () => {
  test("accepts edges to other dots, in any folder", async () => {
    expect(await problems(WELL_FORMED)).toEqual([]);
  });

  test("rejects an edge to a dot that is not there, or to itself", async () => {
    expect(
      await problems({
        "dots/a.mdx": text("continues: [b]\nassumes: [a]\n"),
      })
    ).toEqual([
      ["W7", "`a` assumes itself."],
      ["W7", "`a` continues `b`, which is not a dot here."],
    ]);
  });

  test("follows the target as it comes and goes", async () => {
    const a = text("assumes: [b]\n");
    const lists = await malformedIn(
      { "dots/a.mdx": a },
      { "dots/a.mdx": a, "dots/x/b.mdx": text() },
      { "dots/a.mdx": a, "dots/y/b/index.mdx": text(), "dots/y/b/p.png": "" },
      { "dots/a.mdx": a }
    );
    expect(lists.map((list) => list.map((v) => v.rule))).toEqual([
      ["W7"],
      [],
      [],
      ["W7"],
    ]);
  });
});

describe("W8", () => {
  test("accepts chains of continues, and assumes in a loop", async () => {
    expect(
      await problems({
        "dots/a.mdx": text("continues: [b]\nassumes: [c]\n"),
        "dots/b.mdx": text("continues: [c]\n"),
        "dots/c.mdx": text("assumes: [a]\n"),
      })
    ).toEqual([]);
  });

  test("rejects continues edges that form a loop, read from its first id", async () => {
    expect(
      await problems({
        "dots/a.mdx": text(),
        "dots/b.mdx": text("continues: [c]\n"),
        "dots/c.mdx": text("continues: [d]\n"),
        "dots/d.mdx": text("continues: [b, a]\n"),
      })
    ).toEqual([
      ["W8", "The `continues` edges form a loop: `b` → `c` → `d` → `b`."],
    ]);
  });

  test("follows a loop through an id that two dots share, as either comes and goes", async () => {
    // W8 reads the edges of every dot in the tree, so the edge `a` → `b`,
    // which both dots named `a` have at first, stays while either has it.
    const a = text("continues: [b]\n");
    const b = text("continues: [a]\n");
    const lists = await malformedIn(
      { "dots/a.mdx": a, "dots/b.mdx": b, "dots/x/a.mdx": a },
      { "dots/b.mdx": b, "dots/x/a.mdx": a },
      { "dots/a.mdx": text(), "dots/b.mdx": b, "dots/x/a.mdx": a },
      { "dots/a.mdx": text(), "dots/b.mdx": b }
    );
    expect(lists.map((list) => list.map((v) => v.rule))).toEqual([
      ["W5", "W8"],
      ["W8"],
      ["W5", "W8"],
      [],
    ]);
  });

  test("follows a loop as it forms and breaks", async () => {
    const a = text("continues: [b]\n");
    const lists = await malformedIn(
      { "dots/a.mdx": a, "dots/b.mdx": text() },
      { "dots/a.mdx": a, "dots/b.mdx": text("continues: [a]\n") },
      {
        "dots/a.mdx": a,
        "dots/b.mdx": text("continues: [a]\n"),
        "dots/c.mdx": a,
      },
      { "dots/a.mdx": a, "dots/c.mdx": a },
      {
        "dots/a.mdx": a,
        "dots/b.mdx": text("continues: [c]\n"),
        "dots/c.mdx": text("continues: [a]\n"),
      }
    );
    expect(lists.map((list) => list.map((v) => v.problem))).toEqual([
      [],
      ["The `continues` edges form a loop: `a` → `b` → `a`."],
      ["The `continues` edges form a loop: `a` → `b` → `a`."],
      [
        "`a` continues `b`, which is not a dot here.",
        "`c` continues `b`, which is not a dot here.",
      ],
      ["The `continues` edges form a loop: `a` → `b` → `c` → `a`."],
    ]);
  });
});
