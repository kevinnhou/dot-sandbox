// Showing a finding's change (ARCHITECTURE.md §7.7): what the dot relied on
// said when the author last looked, and what it says now, as a word diff of
// its text. Frontmatter is left out: a change to it never makes a finding
// (VERSION_CONTROL.md §11.2).
import { diffWordsWithSpace } from "diff";
import type { Git } from "@/lib/history/git";
import { parse } from "@/lib/history/parse";
import { code } from "@/lib/history/problems";
import type { Finding } from "@/lib/history/reviews";
import { norm } from "@/lib/history/text";

/** An unchanged passage longer than this is cut to its two ends. */
const LONG = 120;
const END = 50;

/**
 * The text of a dot's version (VERSION_CONTROL.md §16): a file's blob, or a
 * bundle's tree, whose text is its `index.mdx`. Undefined if it is neither or
 * does not parse.
 */
export async function bodyOf(
  git: Git,
  object: string
): Promise<string | undefined> {
  const type = (
    await git.run(["cat-file", "-t", object], [0, 128])
  ).stdout.trim();
  const blob = type === "tree" ? `${object}:index.mdx` : object;
  if (type !== "blob" && type !== "tree") {
    return;
  }
  const { stdout } = await git.run(["cat-file", "blob", blob]);
  const parsed = parse(new TextEncoder().encode(stdout));
  return parsed.ok ? parsed.body : undefined;
}

/**
 * A word diff, in the style of `git diff --word-diff`: `[-removed-]` and
 * `{+added+}`, with long unchanged passages cut to the part next to a change.
 */
export function renderChange(before: string, after: string): string {
  const parts = diffWordsWithSpace(norm(before), norm(after));
  return parts
    .map(({ added, removed, value }, i) => {
      if (added) {
        return marked("{+", "+}", value);
      }
      if (removed) {
        return marked("[-", "-]", value);
      }
      return shorten(value, i === 0, i === parts.length - 1);
    })
    .join("");
}

/** `value` between markers, with the spaces at its ends left outside them. */
function marked(open: string, close: string, value: string): string {
  const { lead = "", core = "", trail = "" } = SPACED.exec(value)?.groups ?? {};
  return `${lead}${open}${core}${close}${trail}`;
}

const SPACED = /^(?<lead>\s*)(?<core>[\s\S]*?)(?<trail>\s*)$/u;
const PARTIAL_END = /\s\S*$/u;
const PARTIAL_START = /^\S*\s/u;

/**
 * A passage cut to the ends that touch a change, at whole words, with none
 * kept at the text's own edge.
 */
function shorten(passage: string, first: boolean, last: boolean): string {
  if (passage.length <= LONG) {
    return passage;
  }
  const head = first
    ? ""
    : `${passage.slice(0, END).replace(PARTIAL_END, "")} `;
  const tail = last ? "" : ` ${passage.slice(-END).replace(PARTIAL_START, "")}`;
  return `${head}…${tail}`;
}

/**
 * What a finding is about, for the author: who relies on what, since when,
 * and the change itself.
 */
export async function describeFinding(
  git: Git,
  { dependent, from, target, to, type, withdrawn }: Finding,
  since: string
): Promise<string> {
  const lead = withdrawn
    ? `${code(dependent)} ${type} ${code(target)}, which was abandoned on ${since}.`
    : `${code(dependent)} ${type} ${code(target)}, which has changed since ${since}.`;
  const [before, after] = await Promise.all([
    bodyOf(git, from),
    bodyOf(git, to),
  ]);
  if (before === undefined || after === undefined) {
    return lead;
  }
  if (norm(before) === norm(after)) {
    // Abandoning a dot is what the lead already says.
    return withdrawn
      ? lead
      : `${lead}\n  Its text is the same: its files or its status changed.`;
  }
  return `${lead}\n  ${renderChange(before, after)}`;
}
