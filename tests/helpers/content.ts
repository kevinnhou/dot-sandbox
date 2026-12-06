// Content rules (ARCHITECTURE.md §15.3) as they are found at the head of a
// history of these commits' trees, for the tests of each rule.
import type { Options } from "@/lib/content/check";
import { checkContent } from "@/lib/content/check";
import { check } from "@/lib/history/check";
import type { Tree } from "./import";
import { importHistory } from "./import";
import { extractFrom } from "./oracle";

/** A dot file with this frontmatter, one YAML line per item. */
export const dot = (...lines: string[]) =>
  `---\n${lines.join("\n")}\n---\nText.\n`;

/** A dot file's frontmatter lines for a thought, which the rules accept. */
export const THOUGHT = ["kind: thought", "title: T", "born: 2026-11-18"];

/** A dot file whose body is `body`, which starts on line 6. */
export const withBody = (body: string) =>
  `---\n${THOUGHT.join("\n")}\n---\n${body}`;

/** The problems with the dots at the head of a history of these commits' trees. */
export async function contentProblems(
  trees: readonly Tree[],
  options?: Options
): Promise<string[]> {
  using repo = importHistory(
    trees.map((files) => ({ files, message: "chore: dots\n" }))
  );
  const extraction = await extractFrom(repo);
  return checkContent(extraction, check(extraction), options).map(
    (p) => `${p.rule} ${p.problem}`
  );
}
