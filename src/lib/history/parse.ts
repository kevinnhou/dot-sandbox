// `parse`, the one reader of dot files (VERSION_CONTROL.md §5, principle 6).
// It depends only on a blob's bytes. Changing anything here, or the pinned
// `yaml` version, changes how history is read: append a reading in
// version.ts, which increments PARSER_VERSION.
import type { DocumentOptions, Node, ParseOptions, SchemaOptions } from "yaml";
import {
  CST,
  isMap,
  isNode,
  isScalar,
  Parser,
  parseDocument,
  visit,
} from "yaml";
import { lineOf } from "./text";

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

/** Where the frontmatter first leaves typed text out of what it is read as. */
export interface Unread {
  /** The line of the file, counting the first as 1. */
  line: number;
  /** `#` starts a YAML comment and `&` names an anchor. */
  mark: "#" | "&";
}

/**
 * A dot file's frontmatter and body, or why it cannot be read: the `⊥` of
 * VERSION_CONTROL.md §5, with a reason for error messages.
 */
export type Parsed =
  | {
      ok: true;
      /** What follows the closing `---`, with line endings as `\n`. */
      body: string;
      /**
       * The line of the file the body starts on, counting the first as 1, so
       * that a position in the body can be given from the top of the file.
       */
      bodyLine: number;
      frontmatter: JsonObject;
      /** Present only if the frontmatter has a comment or an anchor. */
      unread?: Unread;
    }
  | { ok: false; problem: string };

// Options chosen in VERSION_CONTROL.md §19. Without `resolveKnownTags: false`
// the core schema still converts YAML 1.1 tags such as `!!timestamp`; with it
// they, like custom tags, are warnings, and every warning is a failure. Parse
// rejects every tag itself first, so that all tags fail the same way.
// Repeated keys are found by `repeatedKey`: the library's own check compares
// each key with every earlier one, so many keys would take minutes.
const options: ParseOptions & DocumentOptions & SchemaOptions = {
  intAsBigInt: false,
  merge: false,
  prettyErrors: false,
  resolveKnownTags: false,
  schema: "core",
  strict: true,
  uniqueKeys: false,
  version: "1.2",
};

/**
 * How deeply YAML collections may nest, the outermost counting as one
 * (VERSION_CONTROL.md §5). The library composes a document recursively, so
 * without a limit the depth it could read would depend on the runtime's call
 * stack: Bun, which runs the local checks, read what Node, which builds the
 * site, could not.
 */
export const MAX_DEPTH = 32;

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const OPEN = "---\n";
const CLOSE = "---";
/** Lines in the file before the frontmatter's source: the opening `---`. */
const OPEN_LINES = 1;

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

  const deep = nestsTooDeep(source);
  if (deep !== undefined) {
    return fail(
      `collections nest more than ${MAX_DEPTH} deep`,
      at(source, deep)
    );
  }
  const doc = parseDocument(source, options);
  const [error] = doc.errors;
  if (error) {
    return fail(error.message, at(source, error.pos[0]));
  }
  if (!isMap(doc.contents)) {
    return fail("the frontmatter is not a mapping");
  }
  const repeated = repeatedKey(doc.contents);
  if (repeated) {
    return fail("keys must be unique", at(source, repeated.range?.[0] ?? 0));
  }
  const meaning = checkMeaning(doc.contents);
  if (meaning) {
    return fail(meaning.problem, at(source, meaning.offset));
  }
  const [warning] = doc.warnings;
  if (warning) {
    return fail(warning.message, at(source, warning.pos[0]));
  }

  const unread = firstUnread(source);
  return {
    body,
    bodyLine: text.slice(0, close.end).split("\n").length,
    frontmatter: doc.toJS() as JsonObject,
    ok: true,
    ...(unread
      ? { unread: { line: at(source, unread.offset), mark: unread.mark } }
      : {}),
  };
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

interface DepthFrame {
  depth: number;
  pair?: number;
  token: CST.Token | null | undefined;
}

/**
 * Where the first collection nested more than MAX_DEPTH deep starts, if any.
 * It reads the library's syntax tree, which is built without recursion, and
 * walks it with a list rather than recursion, so any depth is safe to check
 * before the document is composed.
 */
export function nestsTooDeep(source: string): number | undefined {
  // A stack, last first, so that the first in the text is found first.
  const pending: DepthFrame[] = [...new Parser().parse(source)]
    .toReversed()
    .map((token) => ({ depth: 0, token }));
  for (let next = pending.pop(); next; next = pending.pop()) {
    const { depth, pair, token } = next;
    if (pair !== undefined && depth > MAX_DEPTH) {
      return pair;
    }
    if (token?.type === "document") {
      pending.push({ depth, token: token.value });
    } else if (CST.isCollection(token)) {
      if (depth >= MAX_DEPTH) {
        return token.offset;
      }
      queueChildren(pending, token, depth + 1);
    }
  }
}

function queueChildren(
  pending: DepthFrame[],
  token: CST.BlockMap | CST.BlockSequence | CST.FlowCollection,
  depth: number
) {
  const flowSequence =
    token.type === "flow-collection" && token.start.source === "[";
  for (const { key, sep, start, value } of token.items.toReversed()) {
    // The composer wraps a flow sequence pair in a mapping with no
    // collection token of its own.
    const explicit = flowSequence
      ? start.find((part) => part.type === "explicit-key-ind")
      : undefined;
    const pair =
      flowSequence && (sep || explicit)
        ? (explicit?.offset ?? key?.offset ?? sep?.[0]?.offset ?? token.offset)
        : undefined;
    const childDepth = pair === undefined ? depth : depth + 1;
    pending.push({ depth: childDepth, token: value });
    pending.push({ depth: childDepth, pair, token: key });
  }
}

/** The tokens of YAML's syntax tree that no value keeps. */
const UNREAD = new Map<unknown, Unread["mark"]>([
  ["anchor", "&"],
  ["comment", "#"],
]);

/**
 * The first comment or anchor in the YAML. Both are read without an error and
 * left out of the value, so `title: Issue #3` is read as `Issue`. Parse accepts
 * them, as history must go on doing, and says where one is for the content
 * rules to refuse (ARCHITECTURE.md §15.3). Like `nestsTooDeep`, it walks the
 * syntax tree with a list rather than recursion.
 */
function firstUnread(
  source: string
): { mark: Unread["mark"]; offset: number } | undefined {
  if (!(source.includes("#") || source.includes("&"))) {
    return;
  }
  let first: { mark: Unread["mark"]; offset: number } | undefined;
  const pending: unknown[] = [...new Parser().parse(source)];
  while (pending.length > 0) {
    const part = pending.pop();
    if (typeof part !== "object" || part === null) {
      continue;
    }
    for (const child of Object.values(part)) {
      pending.push(child);
    }
    const { offset, type } = part as { offset?: number; type?: unknown };
    const mark = UNREAD.get(type);
    if (
      mark &&
      offset !== undefined &&
      offset < (first?.offset ?? Number.POSITIVE_INFINITY)
    ) {
      first = { mark, offset };
    }
  }
  return first;
}

/**
 * The first key that repeats an earlier string key of the same mapping, in
 * one pass per mapping. Only call it on a document that is not too deep,
 * because `visit` recurses.
 */
export function repeatedKey(root: Node | null): Node | undefined {
  let found: Node | undefined;
  visit(root, {
    Map: (_, map) => {
      const keys = new Set<string>();
      for (const { key } of map.items) {
        if (isScalar(key) && typeof key.value === "string") {
          if (keys.has(key.value)) {
            found = key;
            return visit.BREAK;
          }
          keys.add(key.value);
        }
      }
    },
  });
  return found;
}

/**
 * Rules 3 and 4 of §5 that the YAML library does not enforce itself: no tags
 * and no aliases, and a mapping that means exactly the JSON it becomes.
 */
function checkMeaning(
  root: Node
): { problem: string; offset: number } | undefined {
  let found: { problem: string; offset: number } | undefined;
  const report = (node: Node, problem: string) => {
    found = { offset: node.range?.[0] ?? 0, problem };
    return visit.BREAK;
  };
  // The library gives a node a tag only when the text writes one.
  const tagged = (node: Node) =>
    node.tag === undefined ? undefined : report(node, "tags are not allowed");
  visit(root, {
    Alias: (_, node) => report(node, "aliases are not allowed"),
    Map: (_, node) => tagged(node),
    Pair: (_, pair) => {
      const { key } = pair;
      if (!(isScalar(key) && typeof key.value === "string")) {
        return report(isNode(key) ? key : root, "every key must be a string");
      }
    },
    Scalar: (_, node) => {
      const { source, value } = node;
      if (node.tag !== undefined || typeof value !== "number") {
        return tagged(node);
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
      if (!keepsValue(source, value)) {
        return report(
          node,
          `numbers must keep the value written, but ${source} would be read as ${value}`
        );
      }
    },
    Seq: (_, node) => tagged(node),
  });
  return found;
}

/** A number in decimal notation, as the core schema writes ints and floats. */
const DECIMAL =
  /^[-+]?(?<whole>[0-9]*)(?:\.(?<fraction>[0-9]*))?(?:[eE](?<exponent>[-+]?[0-9]+))?$/u;

/**
 * Whether a number has the value it was written with, as the JSON it becomes
 * shows it: `0.10` and `1e2` do, `0.1e-400`, read as 0, does not. A whole
 * number written in hex or octal keeps its value whenever it is safe, which
 * is checked before.
 */
function keepsValue(written: string | undefined, value: number): boolean {
  const exact = written === undefined ? undefined : decimal(written);
  const read = decimal(String(value));
  return (
    exact === undefined ||
    (read !== undefined &&
      exact.digits === read.digits &&
      exact.exponent === read.exponent &&
      exact.negative === read.negative)
  );
}

/**
 * A decimal number as `±digits × 10^exponent`, with no zero at either end of
 * `digits`, so that equal numbers give equal parts; zero has no digits and no
 * sign. `undefined` for text that is not in decimal notation.
 */
function decimal(
  text: string
): { digits: string; exponent: bigint; negative: boolean } | undefined {
  const groups = DECIMAL.exec(text)?.groups;
  if (!groups) {
    return;
  }
  const { whole = "", fraction = "", exponent = "0" } = groups;
  const all = `${whole}${fraction}`.replace(LEADING_ZEROS, "");
  const digits = all.replace(TRAILING_ZEROS, "");
  if (digits === "") {
    return { digits, exponent: 0n, negative: false };
  }
  return {
    digits,
    exponent:
      BigInt(exponent) -
      BigInt(fraction.length) +
      BigInt(all.length - digits.length),
    negative: text.startsWith("-"),
  };
}

const LEADING_ZEROS = /^0+/u;
const TRAILING_ZEROS = /0+$/u;

/** The file's line number for an offset into the frontmatter's source. */
function at(source: string, offset: number): number {
  return lineOf(source, offset) + OPEN_LINES;
}

function fail(problem: string, line?: number): Parsed {
  return {
    ok: false,
    problem: line === undefined ? problem : `line ${line}: ${problem}`,
  };
}
