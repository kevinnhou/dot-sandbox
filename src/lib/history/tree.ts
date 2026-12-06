// Comparing two tree objects, one level at a time. Entries whose bytes are
// identical are skipped without being decoded: with every dot directly in
// `dots/`, decoding took most of a full walk (VERSION_CONTROL.md §19).
import { HistoryError } from "./repository";

/** A tree entry: its mode as Git writes it and its object's SHA. */
export interface Entry {
  mode: string;
  sha: string;
}

/** Reads a tree object by SHA. */
export type ReadTree = (sha: string) => Promise<Uint8Array>;

/** An entry name present, with different content, in either tree or both. */
export interface Difference {
  from: Entry | null;
  name: string;
  to: Entry | null;
}

/** Git's mode for a subtree. */
export const TREE_MODE = "40000";
const SYMLINK_MODE = "120000";

const NUL = 0x00;
const SPACE = 0x20;
const SLASH = 0x2f;
const SHA_BYTES = 20;
const SHORTEST_MODE = 5;

const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** Where one entry's parts lie in a tree's bytes. */
interface Span {
  end: number;
  nul: number;
  space: number;
  start: number;
}

export function isTree(entry: Entry): boolean {
  return entry.mode === TREE_MODE;
}

/**
 * A file, executable or symlink: an entry whose object is a blob. A
 * submodule's entry names a commit in another repository.
 */
export function isBlob(entry: Entry): boolean {
  return entry.mode.startsWith("100") || entry.mode === SYMLINK_MODE;
}

/**
 * The entries that differ between two trees, by name. An entry whose type
 * changes, such as a file replaced by a folder of the same name, is one
 * difference with both sides.
 */
export function diffTrees(from: Uint8Array, to: Uint8Array): Difference[] {
  const a = asBuffer(from);
  const b = asBuffer(to);
  const removed: Span[] = [];
  const added: Span[] = [];
  let pa = 0;
  let pb = 0;
  while (pa < a.length && pb < b.length) {
    const ea = scan(a, pa);
    const eb = scan(b, pb);
    const order = compareNames(a, ea, b, eb);
    if (order < 0) {
      removed.push(ea);
      pa = ea.end;
    } else if (order > 0) {
      added.push(eb);
      pb = eb.end;
    } else {
      if (!sameBytes(a, ea, b, eb)) {
        removed.push(ea);
        added.push(eb);
      }
      pa = ea.end;
      pb = eb.end;
    }
  }
  while (pa < a.length) {
    const ea = scan(a, pa);
    removed.push(ea);
    pa = ea.end;
  }
  while (pb < b.length) {
    const eb = scan(b, pb);
    added.push(eb);
    pb = eb.end;
  }

  const byName = new Map<string, Difference>();
  const record = (tree: Buffer, span: Span, side: "from" | "to") => {
    const name = decodeName(tree, span);
    const difference = byName.get(name) ?? { from: null, name, to: null };
    difference[side] = entryAt(tree, span);
    byName.set(name, difference);
  };
  for (const span of removed) {
    record(a, span, "from");
  }
  for (const span of added) {
    record(b, span, "to");
  }
  return [...byName.values()];
}

const NOTHING = new Uint8Array(0);

/** Every entry of a tree, in Git's order. */
export function listTree(tree: Uint8Array): { entry: Entry; name: string }[] {
  return diffTrees(NOTHING, tree).map(({ name, to }) => ({
    entry: to as Entry,
    name,
  }));
}

/** The entry a tree holds under a name. */
export function entryIn(tree: Uint8Array, name: string): Entry | undefined {
  return listTree(tree).find((e) => e.name === name)?.entry;
}

function asBuffer(data: Uint8Array): Buffer {
  return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
}

/** One entry: `<mode> <name>\0<20-byte SHA>`. */
function scan(tree: Buffer, start: number): Span {
  const space = tree.indexOf(SPACE, start);
  const nul = space === -1 ? -1 : tree.indexOf(NUL, space + 1);
  const end = nul + 1 + SHA_BYTES;
  if (space - start < SHORTEST_MODE || nul === -1 || end > tree.length) {
    throw new HistoryError("a tree object cannot be read");
  }
  return { end, nul, space, start };
}

function sameBytes(a: Buffer, ea: Span, b: Buffer, eb: Span): boolean {
  return (
    ea.end - ea.start === eb.end - eb.start &&
    a.compare(b, eb.start, eb.end, ea.start, ea.end) === 0
  );
}

/**
 * Git's order for tree entries: names compared as bytes, with a subtree's
 * name read as if it ended in `/`.
 */
function compareNames(a: Buffer, ea: Span, b: Buffer, eb: Span): number {
  const lengthA = ea.nul - ea.space - 1;
  const lengthB = eb.nul - eb.space - 1;
  const shared = Math.min(lengthA, lengthB);
  const order = a.compare(
    b,
    eb.space + 1,
    eb.space + 1 + shared,
    ea.space + 1,
    ea.space + 1 + shared
  );
  if (order !== 0) {
    return order;
  }
  return nextByte(a, ea, shared) - nextByte(b, eb, shared);
}

function nextByte(tree: Buffer, span: Span, at: number): number {
  const length = span.nul - span.space - 1;
  if (at < length) {
    return tree[span.space + 1 + at] ?? NUL;
  }
  return tree.toString("latin1", span.start, span.space) === TREE_MODE
    ? SLASH
    : NUL;
}

/**
 * A name that is not valid UTF-8 is kept as NUL followed by its bytes read
 * as Latin-1. No tree entry name contains NUL, so such names never collide
 * with valid ones, and W2 can find them.
 */
function decodeName(tree: Buffer, span: Span): string {
  const bytes = tree.subarray(span.space + 1, span.nul);
  try {
    return strict.decode(bytes);
  } catch {
    return `\0${bytes.toString("latin1")}`;
  }
}

function entryAt(tree: Buffer, span: Span): Entry {
  return {
    mode: tree.toString("latin1", span.start, span.space),
    sha: tree.toString("hex", span.nul + 1, span.end),
  };
}
