// Relationship edges (VERSION_CONTROL.md §5): what a dot's `continues` and
// `assumes` say, and whether they are well-shaped (W6).
import type { Json, JsonObject } from "./parse";
import { isId, norm } from "./text";

export const EDGE_TYPES = ["continues", "assumes"] as const;

export type EdgeType = (typeof EDGE_TYPES)[number];

export interface Edge {
  /** The set of its quotes, in code-unit order; empty for the short form. */
  quotes: readonly string[];
  target: string;
  type: EdgeType;
}

/** A dot's edges, or why they are not well-shaped. */
export type Edges =
  | { ok: true; edges: readonly Edge[] }
  | { ok: false; problem: string };

const ENTRY_KEYS = new Set(["id", "quote"]);

export function readEdges(frontmatter: JsonObject): Edges {
  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (const type of EDGE_TYPES) {
    if (!Object.hasOwn(frontmatter, type)) {
      continue;
    }
    const list = frontmatter[type];
    if (!Array.isArray(list)) {
      return { ok: false, problem: `\`${type}\` is not a list` };
    }
    for (const entry of list) {
      const edge = readEntry(type, entry);
      if (typeof edge === "string") {
        return { ok: false, problem: edge };
      }
      if (seen.has(edge.target)) {
        return {
          ok: false,
          problem: `\`${type}\` names \`${edge.target}\` more than once`,
        };
      }
      seen.add(edge.target);
      edges.push(edge);
    }
    seen.clear();
  }
  return { edges, ok: true };
}

/** One entry: an id, or a mapping with an `id` and an optional `quote`. */
function readEntry(type: EdgeType, entry: Json): Edge | string {
  if (typeof entry === "string") {
    return isId(entry)
      ? { quotes: [], target: entry, type }
      : `\`${type}\` lists ${show(entry)}, which is not an id`;
  }
  if (!isObject(entry)) {
    return `\`${type}\` lists ${show(entry)}; each entry is an id or a mapping with \`id\` and \`quote\``;
  }
  const other = Object.keys(entry).find((key) => !ENTRY_KEYS.has(key));
  if (other !== undefined) {
    return `an entry in \`${type}\` has the key \`${other}\`; only \`id\` and \`quote\` are allowed`;
  }
  const { id, quote } = entry;
  if (typeof id !== "string" || !isId(id)) {
    return `an entry in \`${type}\` has ${id === undefined ? "no `id`" : `the id ${show(id)}, which is not an id`}`;
  }
  if (quote === undefined) {
    return { quotes: [], target: id, type };
  }
  const quotes = readQuotes(quote);
  return typeof quotes === "string"
    ? `the quote on \`${type}: ${id}\` ${quotes}`
    : { quotes, target: id, type };
}

/**
 * A non-empty string or a non-empty list of them, where non-empty means
 * something is left after normalising: a quote of whitespace alone would
 * match any text (VERSION_CONTROL.md §5).
 */
function readQuotes(quote: Json): readonly string[] | string {
  const list = Array.isArray(quote) ? quote : [quote];
  if (list.length === 0) {
    return "is an empty list";
  }
  for (const item of list) {
    if (typeof item !== "string") {
      return `has ${show(item)}, which is not text`;
    }
    if (norm(item) === "") {
      return "is empty";
    }
  }
  return [...new Set(list as string[])].sort(byCodeUnits);
}

/**
 * An edge as a value: equal keys are the same edge (VERSION_CONTROL.md §5),
 * so quotes count as the set they normalise to. JSON keeps every part apart,
 * whatever characters a quote holds.
 */
export function edgeKey(edge: Edge): string {
  return JSON.stringify([edge.type, edge.target, normalisedQuotes(edge)]);
}

/** The set an edge's quotes normalise to, in code-unit order (§5). */
export function normalisedQuotes({ quotes }: Edge): string[] {
  return [...new Set(quotes.map(norm))].sort(byCodeUnits);
}

function isObject(value: Json): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function show(value: Json | undefined): string {
  return value === undefined ? "nothing" : `\`${JSON.stringify(value)}\``;
}

function byCodeUnits(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}
