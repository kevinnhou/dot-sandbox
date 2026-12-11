// C1 (ARCHITECTURE.md §15.3): every dot's frontmatter at HEAD satisfies the
// content schema (§14.2), and each issue is said in plain words.
import { describe, expect, test } from "bun:test";
import { checkContent } from "@/lib/content/check";
import { frontmatter } from "@/lib/content/frontmatter";
import { check } from "@/lib/history/check";
import { renderProblems } from "@/lib/history/problems";
import { contentProblems, dot, THOUGHT } from "../helpers/content";
import type { Tree } from "../helpers/import";
import { importHistory } from "../helpers/import";
import { extractFrom } from "../helpers/oracle";

/** The problems at the head of a history of these commits' trees. */
const problemsAt = (...trees: Tree[]) => contentProblems(trees);

describe("C1", () => {
  test("accepts every kind with every field it may have", async () => {
    expect(
      await problemsAt({
        "dots/minimal.mdx": dot(...THOUGHT, "investigates: Why?"),
        "dots/note/index.mdx": dot(
          "kind: note",
          "title: N",
          "born: 2026-12-01",
          "investigates: What does the source get wrong?",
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
          "investigates: >-",
          "  A long question may be folded over two lines,",
          "  and still be one line of text.",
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
      await problemsAt({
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
      await problemsAt({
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

  test("rejects text a page cannot show as one line, and keeps what some scripts need", async () => {
    const titled = (title: string) =>
      dot("kind: thought", `title: "${title}"`, "born: 2026-01-01");
    const note = (url: string) =>
      dot(
        "kind: note",
        "title: N",
        "born: 2026-01-01",
        "source:",
        '  title: "S\\t"',
        `  url: "${url}"`
      );
    const hidden = "has a line break or a character that does not show";
    expect(
      await problemsAt({
        "dots/a1.mdx": titled("Two\\nlines"),
        "dots/a2.mdx": dot(
          "kind: thought",
          "title: |",
          "  A block",
          "born: 2026-01-01"
        ),
        "dots/a3.mdx": titled("Zero\\u200bwidth"),
        "dots/a4.mdx": titled("\\u202eReversed"),
        // Nothing to see, though none of it is whitespace.
        "dots/a5.mdx": titled("\\u200b\\u200d\\u00ad"),
        "dots/b1.mdx": note(" https://a.com"),
        "dots/b2.mdx": note("https://a.com/\\t"),
        // What a link picks up when it is copied: a direction mark, a soft
        // hyphen.
        "dots/b3.mdx": note("https://a.com/x\\u200e"),
        "dots/b4.mdx": note("https://a.com/\\u00adx"),
        // An emoji spelt with joiners, and Persian with a non-joiner.
        "dots/c1.mdx": titled("\\U0001F469\\u200d\\U0001F4BB"),
        "dots/c2.mdx": titled("می\\u200cروم"),
      })
    ).toEqual([
      `C1 In \`dots/a1.mdx\`, \`title\` ${hidden}.`,
      `C1 In \`dots/a2.mdx\`, \`title\` ${hidden}.`,
      `C1 In \`dots/a3.mdx\`, \`title\` ${hidden}.`,
      `C1 In \`dots/a4.mdx\`, \`title\` ${hidden}.`,
      "C1 In `dots/a5.mdx`, `title` is blank.",
      `C1 In \`dots/b1.mdx\`, \`source.title\` ${hidden}; \`source.url\` has a space or a character that does not show.`,
      `C1 In \`dots/b2.mdx\`, \`source.title\` ${hidden}; \`source.url\` has a space or a character that does not show.`,
      `C1 In \`dots/b3.mdx\`, \`source.title\` ${hidden}; \`source.url\` has a space or a character that does not show.`,
      `C1 In \`dots/b4.mdx\`, \`source.title\` ${hidden}; \`source.url\` has a space or a character that does not show.`,
    ]);
  });

  test("rejects an investigation name that is blank, is not one line or is not text", async () => {
    const named = (value: string) => dot(...THOUGHT, `investigates: ${value}`);
    expect(
      await problemsAt({
        "dots/a1.mdx": named("''"),
        "dots/a2.mdx": named('"  "'),
        "dots/a3.mdx": named(""),
        "dots/a4.mdx": named('"One?\\nTwo?"'),
        "dots/a5.mdx": named("2026"),
        "dots/a6.mdx": named("[Why?, How?]"),
      })
    ).toEqual([
      "C1 In `dots/a1.mdx`, `investigates` is blank.",
      "C1 In `dots/a2.mdx`, `investigates` is blank.",
      "C1 In `dots/a3.mdx`, `investigates` is empty.",
      "C1 In `dots/a4.mdx`, `investigates` has a line break or a character that does not show.",
      "C1 In `dots/a5.mdx`, `investigates` is read as a number, so put it in quotes to make it text.",
      "C1 In `dots/a6.mdx`, `investigates` should be text.",
    ]);
  });

  test("rejects a comment or an anchor, which would leave out what was typed", async () => {
    const comment =
      "has a `#` that YAML takes as a comment, so what follows it is not read";
    const anchor =
      "has an `&` that YAML takes as an anchor, so the word it starts is not read";
    expect(
      await problemsAt({
        "dots/a1.mdx": dot(
          "kind: thought",
          "title: Why does issue #3 return?",
          "born: 2026-01-01"
        ),
        "dots/a2.mdx": dot(...THOUGHT, "investigates: &Co and the rest"),
        "dots/b/index.mdx": dot(
          ...THOUGHT,
          "assumes:",
          "  - id: a1",
          "    quote: see #3 here"
        ),
        "dots/b/sketch.svg": "<svg/>",
        // Beside another problem, each is said.
        "dots/c.mdx": dot("kind: thought", "title: T # an aside"),
      })
    ).toEqual([
      `C1 In \`dots/a1.mdx\`, line 3 ${comment}.`,
      `C1 In \`dots/a2.mdx\`, line 5 ${anchor}.`,
      `C1 In \`dots/b/index.mdx\`, line 7 ${comment}.`,
      "C1 In `dots/c.mdx`, `born` is missing.",
      `C1 In \`dots/c.mdx\`, line 3 ${comment}.`,
    ]);
  });

  test("accepts a `#` or `&` that is part of the text", async () => {
    expect(
      await problemsAt({
        "dots/a.mdx": dot(
          "kind: note",
          'title: "Issue #3 & after"',
          "born: 2026-01-01",
          "investigates: C# against F#, or Fish & chips",
          "source:",
          "  title: 'A #1 source'",
          "  url: https://a.com/page#part"
        ),
      })
    ).toEqual([]);
  });

  test("lists dots by path, whatever order they arrived in", async () => {
    expect(
      await problemsAt(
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
      await problemsAt({
        "dots/a.mdx": "No frontmatter.\n",
        "dots/b.mdx": dot("continues: b c"),
      })
    ).toEqual([]);
  });

  test("reads only HEAD", async () => {
    expect(
      await problemsAt(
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
    expect(await problemsAt()).toEqual([]);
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
