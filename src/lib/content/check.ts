// The content rules checked at HEAD (ARCHITECTURE.md §15.3). C1: every dot's
// frontmatter, as `parse` reads it, satisfies the schema, with each issue
// said in plain words. Like the history rules, it reads only what HEAD's
// commit holds.
import type { z } from "zod";
import type { Extraction } from "@/lib/history/extract";
import type { Folded } from "@/lib/history/fold";
import type { Problem, Violation } from "@/lib/history/problems";
import { at, code, content, list } from "@/lib/history/problems";
import { byCodeUnits } from "@/lib/history/wellformed";
import { frontmatter } from "./frontmatter";

/** The problems with the dots at HEAD, whose snapshot the fold gives. */
export function checkContent(
  { chain, texts }: Extraction,
  { snapshot }: Pick<Folded, "snapshot">
): Problem[] {
  const head = chain.at(-1);
  if (!head) {
    return [];
  }
  const found: Violation[] = [];
  const dots = [...snapshot.values()].sort((a, b) =>
    byCodeUnits(a.path, b.path)
  );
  for (const dot of dots) {
    const reading = texts.get(dot.text);
    // A text that does not parse, or whose edges are not well-shaped, is W6's.
    if (!(reading?.parsed.ok && reading.edges?.ok)) {
      continue;
    }
    const result = frontmatter.safeParse(reading.parsed.frontmatter, {
      error: plainWords,
    });
    if (!result.success) {
      const issues = result.error.issues.map((issue) => issue.message);
      found.push(content.frontmatter(dot.path, dot.id, issues));
    }
  }
  return at(head.sha, head.facts.message, found);
}

const TYPES: Record<string, string> = {
  array: "a list",
  int: "a whole number",
  number: "a number",
  object: "a mapping",
  string: "text",
};

/** What YAML read a value as, where text was meant. */
const READ_AS: Record<string, string> = {
  boolean: "true or false",
  number: "a number",
};

const FORMATS: Record<string, string> = {
  date: "a date that exists, written `YYYY-MM-DD`",
  regex: "an id",
  url: "a web address that starts `http://` or `https://`",
};

/** Each schema issue in plain words, naming the field it is about. */
const plainWords: z.core.$ZodErrorMap = (issue) => {
  const field = code(issue.path?.join(".") ?? "");
  switch (issue.code) {
    case "invalid_type":
      return wrongType(field, issue.expected, issue.input);
    case "invalid_union": {
      // Only `kind`, which picks the shape of the rest, lists its options.
      const { options } = issue as { options?: readonly unknown[] };
      return options
        ? `${field} should be ${list(options.map(String), "or")}`
        : `${field} is not in a form it can take`;
    }
    case "invalid_value":
      return `${field} should be ${list(issue.values.map(String), "or")}`;
    case "too_small":
      if (issue.origin === "string") {
        return `${field} is blank`;
      }
      return issue.origin === "array"
        ? `${field} is an empty list`
        : `${field} should be at least ${issue.minimum}`;
    case "too_big":
      return `${field} should be at most ${issue.maximum}`;
    case "invalid_format":
      return `${field} should be ${FORMATS[issue.format] ?? issue.format}`;
    case "unrecognized_keys":
      return unknownKeys(issue.keys, issue.path ?? [], issue.input);
    case "custom":
      // A refinement says what it checks beside the schema.
      return `${field} ${issue.params?.says ?? "is not valid"}`;
    default:
      return `${field} is not valid`;
  }
};

/**
 * A value of the wrong type. YAML reads an unquoted `2026`, `true` or `no
 * value` as something other than text, which is easy to write by mistake.
 */
function wrongType(field: string, expected: string, input: unknown): string {
  if (input === undefined) {
    return `${field} is missing`;
  }
  if (input === null) {
    return `${field} is empty`;
  }
  const read = READ_AS[typeof input];
  if (expected === "string" && read) {
    return `${field} is read as ${read}, so put it in quotes to make it text`;
  }
  return `${field} should be ${TYPES[expected] ?? expected}`;
}

/** Keys a dot, or a mapping in its frontmatter, does not have. */
function unknownKeys(
  keys: readonly string[],
  path: readonly PropertyKey[],
  input: unknown
): string {
  if (path.length > 0) {
    return `${code(path.join("."))} cannot have ${list(keys)}`;
  }
  // The keys of the dot itself: its kind decided which ones it may have.
  const kind = String((input as { kind?: unknown } | undefined)?.kind);
  const one = keys.length === 1;
  return `${list(keys)} ${one ? "is not a field" : "are not fields"} a ${kind} can have`;
}
