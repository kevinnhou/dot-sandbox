// C1 (ARCHITECTURE.md §15.3): every dot's frontmatter at HEAD satisfies the
// content schema (§14.2), and each issue is said in plain words.
import { describe, expect, test } from "bun:test";
import { checkContent } from "@/lib/content/check";
import { frontmatter } from "@/lib/content/frontmatter";
import { check } from "@/lib/history/check";
import { renderProblems } from "@/lib/history/problems";
import type { Tree } from "../helpers/import";
import { importHistory } from "../helpers/import";
import { extractFrom } from "../helpers/oracle";

/** A dot file with this frontmatter, one YAML line per item. */
const dot = (...lines: string[]) => `---\n${lines.join("\n")}\n---\nText.\n`;

const THOUGHT = ["kind: thought", "title: T", "born: 2026-11-18"];

/** The C1 problems at the head of a history of these commits' trees. */
async function contentProblems(...trees: Tree[]): Promise<string[]> {
  using repo = importHistory(
    trees.map((files) => ({ files, message: "chore: dots\n" }))
  );
  const extraction = await extractFrom(repo);
  return checkContent(extraction, check(extraction)).map(
    (p) => `${p.rule} ${p.problem}`
  );
}

describe("C1", () => {
  test("accepts every kind with every field it may have", async () => {
    expect(
      await contentProblems({
        "dots/minimal.mdx": dot(...THOUGHT),
        "dots/note/index.mdx": dot(
          "kind: note",
          "title: N",
          "born: 2026-12-01",
          "confidence: 0",
          "status: abandoned",
          "source:",
          "  title: A source",
          "  url: https://example.com/a?b=c",
          "assumes:",
          "  - id: minimal",
          "    quote: [Text]"
        ),
        "dots/note/sketch.svg": "<svg/>",
        "dots/question.mdx": dot(
          "kind: question",
          "title: Q?",
          "born: 2024-02-29",
          "status: resolved",
          "continues: [thought]"
        ),
        "dots/thought.mdx": dot(
          ...THOUGHT,
          "confidence: 100",
          "status: held",
          "continues: [minimal]",
          "assumes:",
          "  - minimal"
        ),
      })
    ).toEqual([]);
  });

  test("rejects frontmatter the schema does not allow, saying what is wrong in plain words", async () => {
    expect(
      await contentProblems({
        "dots/a1.mdx": dot("title: No kind"),
        "dots/a2.mdx": dot("kind: essay"),
        "dots/b1.mdx": dot("kind: thought"),
        "dots/b2.mdx": dot("kind: thought", "title: '  '", "born: 2027-02-29"),
        "dots/b3.mdx": dot("kind: thought", "title: 3", "born: 20270101"),
        "dots/c1.mdx": dot(...THOUGHT, "confidence: 101"),
        "dots/c2.mdx": dot(...THOUGHT, "confidence: -1"),
        "dots/c3.mdx": dot(...THOUGHT, "confidence: 50.5"),
        "dots/d1.mdx": dot(...THOUGHT, "status: open"),
        "dots/d2.mdx": dot(
          "kind: question",
          "title: Q?",
          "born: 2026-01-01",
          "confidence: 50"
        ),
        "dots/d3.mdx": dot(...THOUGHT, "id: d3", "tags: [x]"),
        "dots/e1.mdx": dot("kind: note", "title: N", "born: 2026-01-01"),
        "dots/e2.mdx": dot(
          "kind: note",
          "title: N",
          "born: 2026-01-01",
          "source:",
          "  title: ''",
          "  url: javascript:alert(1)",
          "  author: Someone"
        ),
      })
    ).toEqual([
      "C1 In `dots/a1.mdx`, `kind` should be `thought`, `question` or `note`.",
      "C1 In `dots/a2.mdx`, `kind` should be `thought`, `question` or `note`.",
      "C1 In `dots/b1.mdx`, `title` is missing; `born` is missing.",
      "C1 In `dots/b2.mdx`, `title` is blank; `born` should be a date that exists, written `YYYY-MM-DD`.",
      "C1 In `dots/b3.mdx`, `title` is read as a number, so put it in quotes to make it text; `born` is read as a number, so put it in quotes to make it text.",
      "C1 In `dots/c1.mdx`, `confidence` should be at most 100.",
      "C1 In `dots/c2.mdx`, `confidence` should be at least 0.",
      "C1 In `dots/c3.mdx`, `confidence` should be a whole number.",
      "C1 In `dots/d1.mdx`, `status` should be `held` or `abandoned`.",
      "C1 In `dots/d2.mdx`, `confidence` is not a field a question can have.",
      "C1 In `dots/d3.mdx`, `id` and `tags` are not fields a thought can have.",
      "C1 In `dots/e1.mdx`, `source` is missing.",
      "C1 In `dots/e2.mdx`, `source.title` is blank; `source.url` should be a web address that starts `http://` or `https://`; `source` cannot have `author`.",
    ]);
  });

  test("rejects text YAML reads as something else, whitespace as §5 lists it and addresses off the web", async () => {
    const note = (url: string) =>
      dot(
        "kind: note",
        "title: N",
        "born: 2026-01-01",
        "source:",
        "  title: S",
        `  url: "${url}"`
      );
    const urls = [
      "data:text/plain,x",
      "/relative",
      "ftp://a.com/x",
      "mailto:a@b.com",
    ];
    expect(
      await contentProblems({
        "dots/a1.mdx": dot("kind: thought", "title: true", "born: 2026-01-01"),
        "dots/a2.mdx": dot("kind: thought", "title:", "born: 2026-01-01"),
        "dots/a3.mdx": dot(
          "kind: thought",
          'title: "\\u3000\\u00a0"',
          "born: 2026-01-01"
        ),
        ...Object.fromEntries(
          urls.map((url, i) => [`dots/b${i}.mdx`, note(url)])
        ),
        "dots/c1.mdx": note("HTTP://A.COM/x?y"),
        "dots/c2.mdx": note("https://a.com"),
      })
    ).toEqual([
      "C1 In `dots/a1.mdx`, `title` is read as true or false, so put it in quotes to make it text.",
      "C1 In `dots/a2.mdx`, `title` is empty.",
      "C1 In `dots/a3.mdx`, `title` is blank.",
      ...urls.map(
        (_, i) =>
          `C1 In \`dots/b${i}.mdx\`, \`source.url\` should be a web address that starts \`http://\` or \`https://\`.`
      ),
    ]);
  });

  test("lists dots by path, whatever order they arrived in", async () => {
    expect(
      await contentProblems(
        { "dots/z.mdx": dot("title: Z") },
        { "dots/a.mdx": dot("title: A"), "dots/z.mdx": dot("title: Z") }
      )
    ).toEqual([
      "C1 In `dots/a.mdx`, `kind` should be `thought`, `question` or `note`.",
      "C1 In `dots/z.mdx`, `kind` should be `thought`, `question` or `note`.",
    ]);
  });

  test("leaves a text that does not parse, or whose edges are not well-shaped, to W6", async () => {
    expect(
      await contentProblems({
        "dots/a.mdx": "No frontmatter.\n",
        "dots/b.mdx": dot("continues: b c"),
      })
    ).toEqual([]);
  });

  test("reads only HEAD", async () => {
    expect(
      await contentProblems(
        { "dots/a.mdx": dot("title: A") },
        { "dots/a.mdx": dot(...THOUGHT) }
      )
    ).toEqual([]);
  });

  test("names HEAD's commit and the section that states it", async () => {
    using repo = importHistory([
      {
        files: { "dots/a.mdx": dot(...THOUGHT) },
        message: "dot: A\n\nDot: a\n",
      },
      {
        files: { "dots/a.mdx": dot(...THOUGHT, "confidence: high") },
        message: "revise: A\n\nSure now.\n\nDot: a\n",
      },
    ]);
    const extraction = await extractFrom(repo);
    expect(renderProblems(checkContent(extraction, check(extraction)))).toBe(
      [
        `${repo.sha().slice(0, 7)} revise: A`,
        "  C1 (ARCHITECTURE.md §15.3)  In `dots/a.mdx`, `confidence` should be a number.",
        "      Fix: Correct the frontmatter. ARCHITECTURE.md §2.2 lists the fields each kind of dot has.",
      ].join("\n")
    );
  });

  test("has nothing to check in an empty history", async () => {
    expect(await contentProblems()).toEqual([]);
  });
});

test("the schema fills in each kind's default status", () => {
  const read = (kind: string, extra = {}) =>
    frontmatter.parse({ born: "2026-01-01", kind, title: "T", ...extra });
  expect([
    read("thought").status,
    read("question").status,
    read("note", { source: { title: "S" } }).status,
  ]).toEqual(["held", "open", "held"]);
});
