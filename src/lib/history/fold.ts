// The fold (VERSION_CONTROL.md §12.4), first half: the entries under
// `dots/`, the dots they make, each commit's snapshot, ids and every version
// of every dot. It is pure: its output depends only on the extraction.
//
// Each commit re-derives only the dots its changes can affect, so the fold
// stays linear in commits plus changes (§12.5) however many dots there are.

import type { Extraction } from "./extract";
import type { Change } from "./facts";
import type { Entry } from "./tree";
import { isTree } from "./tree";
import type { ChainCommit } from "./walk";

/** A dot in one commit's tree (VERSION_CONTROL.md §5). */
export interface Dot {
  /** Path within the bundle → blob SHA, for every file but `index.mdx`. */
  assets: ReadonlyMap<string, string>;
  bundle: boolean;
  id: string;
  /** Its version (§16): a dot file's blob or a bundle's tree. */
  object: string;
  /** From the repository root: `dots/on-attention.mdx`, `dots/two-paths`. */
  path: string;
  /** The SHA of its text: the file's blob or the bundle's `index.mdx`. */
  text: string;
}

/** One id's dot before and after a commit. */
export interface DotChange {
  after: Dot | undefined;
  before: Dot | undefined;
}

/** One commit, as the fold sees it. Valid only while the visit runs. */
export interface Step {
  /** Δ(c): the ids whose path or object differ from the parent's. */
  changed: ReadonlyMap<string, DotChange>;
  commit: ChainCommit;
  /** Ids that more than one dot in this tree has (W5). */
  duplicates: ReadonlySet<string>;
  /**
   * S(c): every dot in the commit's tree, by id. When several dots share an
   * id, the one with the first path stands for it.
   */
  snapshot: ReadonlyMap<string, Dot>;
}

export interface Folded {
  /** ever(c_n): every id any commit's snapshot held. */
  ever: ReadonlySet<string>;
  /** versions(x) for every id: each object, with the first commit to hold it. */
  versions: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

const DOTS = "dots";
const TEXT = ".mdx";
const INDEX = "index.mdx";
const NO_ASSETS: ReadonlyMap<string, string> = new Map();

export function fold(
  { chain }: Extraction,
  visit?: (step: Step) => void
): Folded {
  const tree = new TreeDots();
  const snapshot = new Map<string, Dot>();
  const ever = new Set<string>();
  const versions = new Map<string, Map<string, string>>();
  for (const commit of chain) {
    // The snapshot follows the dots in the tree (§12.4). Only ids whose
    // dots changed can differ from it.
    const changed = new Map<string, DotChange>();
    for (const id of tree.apply(commit.facts.changes)) {
      const before = snapshot.get(id);
      const after = tree.standFor(id);
      if (after) {
        snapshot.set(id, after);
      } else {
        snapshot.delete(id);
      }
      if (before?.path !== after?.path || before?.object !== after?.object) {
        changed.set(id, { after, before });
      }
    }
    for (const [id, { after }] of changed) {
      if (after) {
        ever.add(id);
        const seen = versions.get(id) ?? new Map<string, string>();
        if (!seen.has(after.object)) {
          seen.set(after.object, commit.sha);
        }
        versions.set(id, seen);
      }
    }
    visit?.({ changed, commit, duplicates: tree.duplicates, snapshot });
  }
  return { ever, versions };
}

/** The entries under `dots/` and the dots they make, kept up to date. */
class TreeDots {
  /** Every entry under `dots/`, folders included: `tree(c)` there. */
  private readonly entries = new Map<string, Entry>();
  /** Each folder's entries, so a folder's contents can be listed. */
  private readonly children = new Map<string, Set<string>>();
  private readonly dots = new Map<string, Dot>();
  private readonly paths = new Map<string, Set<string>>();
  readonly duplicates = new Set<string>();

  /** Applies a commit's changes; gives the ids whose dots changed. */
  apply(changes: readonly Change[]): Set<string> {
    const affected = new Set<string>();
    const flipped: string[] = [];
    for (const { from, path, to } of changes) {
      this.update(path, from, to);
      affected.add(path);
      // A folder becomes or stops being a bundle, which changes what every
      // file inside it is.
      if (nameOf(path) === INDEX && !from !== !to) {
        flipped.push(parentOf(path));
      }
    }
    for (const folder of flipped) {
      for (const path of this.filesUnder(folder)) {
        affected.add(path);
      }
    }
    const touched = new Set<string>();
    for (const path of affected) {
      this.rederive(path, touched);
    }
    return touched;
  }

  private update(path: string, from: Entry | null, to: Entry | null) {
    const parent = parentOf(path);
    if (to) {
      this.entries.set(path, to);
      const siblings = this.children.get(parent) ?? new Set<string>();
      siblings.add(path);
      this.children.set(parent, siblings);
    } else {
      this.entries.delete(path);
      this.children.get(parent)?.delete(path);
    }
    // A folder that is no longer one; its contents go by their own changes.
    if (from && isTree(from) && !(to && isTree(to))) {
      this.children.delete(path);
    }
  }

  private *filesUnder(folder: string): Generator<string> {
    for (const path of this.children.get(folder) ?? []) {
      const entry = this.entries.get(path);
      if (entry && isTree(entry)) {
        yield* this.filesUnder(path);
      } else {
        yield path;
      }
    }
  }

  /** Recomputes the dot at `path`, if any, noting ids whose dots changed. */
  private rederive(path: string, touched: Set<string>) {
    const old = this.dots.get(path);
    const now = this.dotAt(path);
    if (old?.object === now?.object && !old === !now) {
      return;
    }
    if (old) {
      this.dots.delete(path);
      this.index(old.id, path, false);
      touched.add(old.id);
    }
    if (now) {
      this.dots.set(path, now);
      this.index(now.id, path, true);
      touched.add(now.id);
    }
  }

  private index(id: string, path: string, present: boolean) {
    const paths = this.paths.get(id) ?? new Set<string>();
    if (present) {
      paths.add(path);
    } else {
      paths.delete(path);
    }
    if (paths.size === 0) {
      this.paths.delete(id);
    } else {
      this.paths.set(id, paths);
    }
    if (paths.size > 1) {
      this.duplicates.add(id);
    } else {
      this.duplicates.delete(id);
    }
  }

  /** The dot that stands for `id`: the one with the first path. */
  standFor(id: string): Dot | undefined {
    let first: string | undefined;
    for (const path of this.paths.get(id) ?? []) {
      if (first === undefined || path < first) {
        first = path;
      }
    }
    return first === undefined ? undefined : this.dots.get(first);
  }

  /** The dot at `path` in the current tree (VERSION_CONTROL.md §5). */
  private dotAt(path: string): Dot | undefined {
    const entry = this.entries.get(path);
    if (!entry) {
      return;
    }
    if (isTree(entry)) {
      // A bundle: a folder strictly below `dots/` with an `index.mdx`.
      const text = this.entries.get(`${path}/${INDEX}`);
      if (path === DOTS || !text) {
        return;
      }
      const assets = new Map<string, string>();
      for (const file of this.filesUnder(path)) {
        const name = file.slice(path.length + 1);
        if (name !== INDEX) {
          assets.set(name, this.entries.get(file)?.sha ?? "");
        }
      }
      return {
        assets,
        bundle: true,
        id: nameOf(path),
        object: entry.sha,
        path,
        text: text.sha,
      };
    }
    // A dot file: `<name>.mdx` outside every bundle.
    if (!path.endsWith(TEXT) || this.insideBundle(path)) {
      return;
    }
    return {
      assets: NO_ASSETS,
      bundle: false,
      id: nameOf(path).slice(0, -TEXT.length),
      object: entry.sha,
      path,
      text: entry.sha,
    };
  }

  private insideBundle(path: string): boolean {
    for (
      let folder = parentOf(path);
      folder !== DOTS && folder.length > DOTS.length;
      folder = parentOf(folder)
    ) {
      if (this.entries.has(`${folder}/${INDEX}`)) {
        return true;
      }
    }
    return false;
  }
}

function parentOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}
