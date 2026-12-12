// Each commit's facts (VERSION_CONTROL.md §12.3): what the fold needs from a
// commit object and the trees of the commit and its first parent.
import type { Commit } from "./commit";
import type { Entry, ReadTree } from "./tree";
import { diffTrees, isTree } from "./tree";

export interface Change {
  from: Entry | null;
  /** From the repository root, such as `dots/habits/morning-pages.mdx`. */
  path: string;
  to: Entry | null;
}

export interface Facts {
  /** Every differing entry under `dots/`, folders included, by path. */
  changes: Change[];
  /** Committer time, in seconds since the Unix epoch. */
  committedAt: number;
  /** The committer's offset from UTC as recorded, in minutes east. */
  committedOffset: number;
  /** Normalised (§7.1); its lossy decoding if not valid UTF-8. */
  message: string;
  messageIsUtf8: boolean;
  /** Some path outside `dots/` differs from the parent tree. */
  otherChanged: boolean;
  parents: string[];
  /** The commit's tree equals its parent tree. */
  sameTree: boolean;
  /**
   * The commit's tree, so that a child's facts can be computed when this
   * commit's come from the cache (§12.3).
   */
  tree: string;
}

/** Git's empty tree: the parent tree of a root commit (VERSION_CONTROL.md §5). */
export const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

const DOTS = "dots";
const NOTHING = new Uint8Array(0);

/**
 * Compares the commit's tree with its parent tree, descending only into
 * subtrees whose SHAs differ, and outside `dots/` not at all.
 */
export async function computeFacts(
  readTree: ReadTree,
  commit: Commit,
  parentTree: string
): Promise<Facts> {
  const facts: Facts = {
    changes: [],
    committedAt: commit.committedAt,
    committedOffset: commit.committedOffset,
    message: commit.message,
    messageIsUtf8: commit.messageIsUtf8,
    otherChanged: false,
    parents: commit.parents,
    sameTree: commit.tree === parentTree,
    tree: commit.tree,
  };
  if (facts.sameTree) {
    return facts;
  }
  const read = (sha: string | null) =>
    sha === null || sha === EMPTY_TREE
      ? Promise.resolve(NOTHING)
      : readTree(sha);

  const [from, to] = await Promise.all([read(parentTree), read(commit.tree)]);
  let oldDots: string | null = null;
  let newDots: string | null = null;
  for (const { name, from: old, to: now } of diffTrees(from, to)) {
    // Only a folder named `dots` is `dots/`; a file of that name lies outside.
    if (name === DOTS && old && isTree(old)) {
      oldDots = old.sha;
    } else if (old) {
      facts.otherChanged = true;
    }
    if (name === DOTS && now && isTree(now)) {
      newDots = now.sha;
    } else if (now) {
      facts.otherChanged = true;
    }
  }
  if (oldDots || newDots) {
    facts.changes = await diffFolder(read, oldDots, newDots, `${DOTS}/`);
  }
  facts.changes.sort(byPath);
  return facts;
}

async function diffFolder(
  read: (sha: string | null) => Promise<Uint8Array>,
  fromSha: string | null,
  toSha: string | null,
  prefix: string
): Promise<Change[]> {
  const [from, to] = await Promise.all([read(fromSha), read(toSha)]);
  const changes: Change[] = [];
  const below: Promise<Change[]>[] = [];
  for (const { name, from: old, to: now } of diffTrees(from, to)) {
    const path = `${prefix}${name}`;
    changes.push({ from: old, path, to: now });
    const oldTree = old && isTree(old) ? old.sha : null;
    const newTree = now && isTree(now) ? now.sha : null;
    if (oldTree || newTree) {
      below.push(diffFolder(read, oldTree, newTree, `${path}/`));
    }
  }
  for (const more of await Promise.all(below)) {
    changes.push(...more);
  }
  return changes;
}

function byPath(a: Change, b: Change): number {
  if (a.path < b.path) {
    return -1;
  }
  return a.path > b.path ? 1 : 0;
}
