// The text of a new dot's file (ARCHITECTURE.md §2.2): frontmatter in the
// order the sandbox's dots use, then the body. It is only a starting point:
// the check before the commit (VERSION_CONTROL.md §14.1) is what says whether
// the file is valid, so nothing here repeats the content schema.
import { Document } from "yaml";

export interface NewDot {
  /** The text after the frontmatter; may be empty. */
  body: string;
  /** The date the thought began, `YYYY-MM-DD`. */
  born: string;
  continues: readonly string[];
  kind: "note" | "question" | "thought";
  /** A note's source: its title and, optionally, its address. */
  source?: { title: string; url?: string };
  title: string;
}

/** The file's text, which ends in one newline. */
export function dotText({
  body,
  born,
  continues,
  kind,
  source,
  title,
}: NewDot): string {
  const document = new Document({
    title,
    kind,
    born,
    ...(source ? { source } : {}),
    ...(continues.length > 0 ? { continues } : {}),
  });
  // A long title stays on its line, as one reads best in an editor.
  const frontmatter = document.toString({ lineWidth: 0 });
  const text = body.trim();
  return `---\n${frontmatter}---\n${text === "" ? "" : `\n${text}\n`}`;
}
