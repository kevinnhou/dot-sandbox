// A basic search of titles and current text, for `bun dot find`: enough to
// look up an id while writing a link. The query language, ranking and index
// come after the first release (ARCHITECTURE.md §9).
import type { Extraction } from "@/lib/history/extract";
import type { Dot } from "@/lib/history/fold";
import { norm } from "@/lib/history/text";
import { byCodeUnits } from "@/lib/history/wellformed";

export interface Match {
  /** Whether the dot is abandoned. */
  abandoned: boolean;
  id: string;
  kind: string;
  /** A passage of the text round the first word found there, if the title and id hold none. */
  snippet?: string;
  title: string;
}

const CONTEXT = 40;

/**
 * The dots at HEAD that hold every word of `query`, in the id, title or
 * text, ignoring case: those whose title or id holds them all first, then
 * those that need the text, each in order of id.
 */
export function find(
  { texts }: Extraction,
  snapshot: ReadonlyMap<string, Dot>,
  query: string
): Match[] {
  const words = norm(query.toLowerCase())
    .split(" ")
    .filter((word) => word !== "");
  if (words.length === 0) {
    return [];
  }
  const named: Match[] = [];
  const written: Match[] = [];
  for (const [id, dot] of snapshot) {
    const parsed = texts.get(dot.text)?.parsed;
    if (!parsed?.ok) {
      continue;
    }
    const { kind, status, title } = parsed.frontmatter;
    const shown = typeof title === "string" ? title : id;
    const match = {
      abandoned: status === "abandoned",
      id,
      kind: typeof kind === "string" ? kind : "dot",
      title: shown,
    };
    const head = `${id} ${shown}`.toLowerCase();
    const body = norm(parsed.body);
    const rest = body.toLowerCase();
    if (words.every((word) => head.includes(word))) {
      named.push(match);
    } else if (
      words.every((word) => head.includes(word) || rest.includes(word))
    ) {
      written.push({ ...match, snippet: snippet(body, rest, words) });
    }
  }
  const byId = (a: Match, b: Match) => byCodeUnits(a.id, b.id);
  return [...named.sort(byId), ...written.sort(byId)];
}

/** The passage round the first of `words` that the text holds. */
function snippet(
  body: string,
  lower: string,
  words: readonly string[]
): string {
  const [at] = words
    .map((word) => lower.indexOf(word))
    .filter((index) => index !== -1)
    .sort((a, b) => a - b);
  if (at === undefined) {
    return "";
  }
  const start = Math.max(0, at - CONTEXT);
  const end = Math.min(body.length, at + CONTEXT);
  return `${start > 0 ? "…" : ""}${body.slice(start, end)}${end < body.length ? "…" : ""}`;
}

/** A link as the body of a dot writes one (ARCHITECTURE.md §2.1). */
export const linkTo = ({ id, title }: Pick<Match, "id" | "title">) =>
  `[${title.replace(BRACKETS, "\\$&")}](/${id})`;

const BRACKETS = /[[\]\\]/gu;
