// The text of a new dot's file (ARCHITECTURE.md §2.2): it must read back, by
// the one reader of dot files, as what was asked for.
import { describe, expect, test } from "bun:test";
import type { NewDot } from "@/lib/authoring/scaffold";
import { dotText } from "@/lib/authoring/scaffold";
import { frontmatter } from "@/lib/content/frontmatter";
import { parse } from "@/lib/history/parse";

const base: NewDot = {
  body: "",
  born: "2026-12-06",
  continues: [],
  kind: "thought",
  title: "On attention",
};

const read = (dot: NewDot) => {
  const parsed = parse(new TextEncoder().encode(dotText(dot)));
  if (!parsed.ok) {
    throw new Error(parsed.problem);
  }
  return parsed;
};

describe("dotText", () => {
  test("writes frontmatter in the sandbox's order, then the body", () => {
    expect(
      dotText({
        ...base,
        body: "I used to think attention was scarce.\n",
        continues: ["on-scarcity", "on-time"],
      })
    ).toBe(
      "---\ntitle: On attention\nkind: thought\nborn: 2026-12-06\ncontinues:\n  - on-scarcity\n  - on-time\n---\n\nI used to think attention was scarce.\n"
    );
  });

  test("ends after the frontmatter when there is no body", () => {
    expect(dotText(base)).toBe(
      "---\ntitle: On attention\nkind: thought\nborn: 2026-12-06\n---\n"
    );
  });

  test("reads back as what was asked for, for any title YAML would otherwise change", () => {
    for (const title of [
      "Why: because",
      "\"Quoted\" and 'single'",
      "- starts like a list",
      "# not a comment",
      "yes",
      "null",
      "1e3",
      "2026-12-06",
      "a very long title ".repeat(12).trim(),
      "naïve café — 你好",
      "ends with a colon:",
      "{braces} and [brackets]",
    ]) {
      expect(read({ ...base, title }).frontmatter.title).toBe(title);
    }
  });

  test("makes frontmatter the content schema accepts, for every kind", () => {
    for (const dot of [
      base,
      { ...base, kind: "question" as const },
      {
        ...base,
        continues: ["on-scarcity"],
        kind: "note" as const,
        source: {
          title: "A book: with a colon",
          url: "https://example.com/a?b=1",
        },
      },
      { ...base, kind: "note" as const, source: { title: "A talk" } },
    ]) {
      const { frontmatter: data } = read(dot);
      expect(frontmatter.safeParse(data).success).toBe(true);
    }
  });
});
