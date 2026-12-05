// `parse`, the one reader of dot files (VERSION_CONTROL.md §5, principle 6).
// It depends only on a blob's bytes. Changing anything here, or the pinned
// `yaml` version, changes how history is read: append a reading in
// version.ts, which increments PARSER_VERSION.
import type { DocumentOptions, Node, ParseOptions, SchemaOptions } from "yaml";
import { isMap, isNode, isScalar, parseDocument, visit } from "yaml";

export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };

export interface JsonObject {
  [key: string]: Json;
}

/**
 * A dot file's frontmatter and body, or why it cannot be read: the `⊥` of
 * VERSION_CONTROL.md §5, with a reason for error messages.
 */
export type Parsed =
  | { ok: true; frontmatter: JsonObject; body: string }
  | { ok: false; problem: string };

// Options chosen in VERSION_CONTROL.md §19. Without `resolveKnownTags: false`
// the core schema still converts YAML 1.1 tags such as `!!timestamp`; with it
// they, like custom tags, are warnings, and every warning is a failure.
const options: ParseOptions & DocumentOptions & SchemaOptions = {
  intAsBigInt: false,
  merge: false,
  prettyErrors: false,
  resolveKnownTags: false,
  schema: "core",
  strict: true,
  uniqueKeys: true,
  version: "1.2",
};

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const OPEN = "---\n";
const CLOSE = "---";

export function parse(bytes: Uint8Array): Parsed {
  let decoded: string;
  try {
    // ignoreBOM keeps a leading byte-order mark, so such a file fails the
    // `---` check below instead of having the mark silently removed.
    decoded = decoder.decode(bytes);
  } catch {
    return fail("the file is not valid UTF-8");
  }
  const text = decoded.replaceAll("\r\n", "\n");
  if (!text.startsWith(OPEN)) {
    return fail("the file does not start with a line `---`");
  }

  const close = findClosingLine(text);
  if (close === undefined) {
    return fail("the frontmatter has no closing line `---`");
  }
  const source = text.slice(OPEN.length, close.start);
  const body = text.slice(close.end);

  const doc = parseDocument(source, options);
  const problem = doc.errors[0] ?? doc.warnings[0];
  if (problem) {
    return fail(problem.message, at(source, problem.pos[0]));
  }
  if (!isMap(doc.contents)) {
    return fail("the frontmatter is not a mapping");
  }
  const meaning = checkMeaning(doc.contents);
  if (meaning) {
    return fail(meaning.problem, at(source, meaning.offset));
  }

  return { body, frontmatter: doc.toJS() as JsonObject, ok: true };
}

/** The first line after the opening one that is exactly `---`. */
function findClosingLine(
  text: string
): { start: number; end: number } | undefined {
  let start = OPEN.length;
  while (start <= text.length) {
    const newline = text.indexOf("\n", start);
    const end = newline === -1 ? text.length : newline;
    if (text.slice(start, end) === CLOSE) {
      return { end: newline === -1 ? end : end + 1, start };
    }
    if (newline === -1) {
      return;
    }
    start = newline + 1;
  }
}

/**
 * Rules 3 and 4 of §5 that the YAML library does not enforce itself: no
 * aliases, and a mapping that means exactly the JSON it becomes.
 */
function checkMeaning(
  root: Node
): { problem: string; offset: number } | undefined {
  let found: { problem: string; offset: number } | undefined;
  const report = (node: Node, problem: string) => {
    found = { offset: node.range?.[0] ?? 0, problem };
    return visit.BREAK;
  };
  visit(root, {
    Alias: (_, node) => report(node, "aliases are not allowed"),
    Pair: (_, pair) => {
      const { key } = pair;
      if (!(isScalar(key) && typeof key.value === "string")) {
        return report(isNode(key) ? key : root, "every key must be a string");
      }
    },
    Scalar: (_, node) => {
      const { value } = node;
      if (typeof value !== "number") {
        return;
      }
      if (!Number.isFinite(value)) {
        return report(node, "numbers must be finite");
      }
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
        return report(
          node,
          "whole numbers must be within ±(2^53 − 1), or they lose digits"
        );
      }
    },
  });
  return found;
}

/** The file's line number for an offset into the frontmatter's source. */
function at(source: string, offset: number): number {
  let line = 2;
  for (let i = 0; i < offset && i < source.length; i += 1) {
    if (source[i] === "\n") {
      line += 1;
    }
  }
  return line;
}

function fail(problem: string, line?: number): Parsed {
  return {
    ok: false,
    problem: line === undefined ? problem : `line ${line}: ${problem}`,
  };
}
