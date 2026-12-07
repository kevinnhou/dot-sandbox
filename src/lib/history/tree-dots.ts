// The entries under `dots/` and the dots they make (VERSION_CONTROL.md §5),
// kept up to date one commit's changes at a time. Each commit re-derives only
// the dots its changes can affect, so the fold stays linear in commits plus
// changes (§12.5) however many dots there are.
import type { Change } from "./facts";
import type { Entry } from "./tree";
import { isTree } from "./tree";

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

/** What one commit's changes did to the tree. */
export interface TreeDelta {
  /** The dots that changed, by path: the one there before and after. */
  dots: ReadonlyMap<string, { after?: Dot; before?: Dot }>;
  /** Ids whose set of dots changed. */
  ids: ReadonlySet<string>;
  /**
   * Every entry added, removed or changed, and every file whose folder
   * became or stopped being a bundle.
   */
  paths: ReadonlySet<string>;
}

export const DOTS = "dots";
export const TEXT = ".mdx";
export const INDEX = "index.mdx";
const NO_ASSETS: ReadonlyMap<string, string> = new Map();

/** The path of the dot's text from the repository root. */
export const textPath = ({ bundle, path }: Pick<Dot, "bundle" | "path">) =>
  bundle ? `${path}/${INDEX}` : path;

export class TreeDots {
  /** Every entry under `dots/`, folders included: `tree(c)` there. */
  private readonly entries = new Map<string, Entry>();
  /** Each folder's entries, so a folder's contents can be listed. */
  private readonly children = new Map<string, Set<string>>();
  private readonly dots = new Map<string, Dot>();
  private readonly paths = new Map<string, Set<string>>();

  /** Applies a commit's changes. */
  apply(changes: readonly Change[]): TreeDelta {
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
    const dots = new Map<string, { after?: Dot; before?: Dot }>();
    const ids = new Set<string>();
    for (const path of affected) {
      const before = this.dots.get(path);
      const after = this.dotAt(path);
      if (before?.object === after?.object && !before === !after) {
        continue;
      }
      dots.set(path, { after, before });
      if (before) {
        this.dots.delete(path);
        this.index(before.id, path, false);
        ids.add(before.id);
      }
      if (after) {
        this.dots.set(path, after);
        this.index(after.id, path, true);
        ids.add(after.id);
      }
    }
    return { dots, ids, paths: affected };
  }

  /** The entry at a path under `dots/`. */
  entry(path: string): Entry | undefined {
    return this.entries.get(path);
  }

  /** The dot at a path. */
  dot(path: string): Dot | undefined {
    return this.dots.get(path);
  }

  /** The paths of the dots that have an id, in no particular order. */
  pathsOf(id: string): ReadonlySet<string> {
    return this.paths.get(id) ?? NO_PATHS;
  }

  /** Some dot in the tree has this id. */
  has(id: string): boolean {
    return this.paths.has(id);
  }

  /**
   * The dot that stands for an id: the one with the first path. When an id
   * repeats the tree is not well-formed (W5), and this lets the fold carry
   * on so that every problem is reported at once.
   */
  standFor(id: string): Dot | undefined {
    let first: string | undefined;
    for (const path of this.pathsOf(id)) {
      if (first === undefined || path < first) {
        first = path;
      }
    }
    return first === undefined ? undefined : this.dots.get(first);
  }

  /**
   * The bundles a path lies inside: the folders above it, strictly below
   * `dots/`, that hold an `index.mdx`. The innermost comes first.
   */
  bundlesAbove(path: string): string[] {
    const bundles: string[] = [];
    for (
      let folder = parentOf(path);
      folder.length > DOTS.length;
      folder = parentOf(folder)
    ) {
      if (this.entries.has(`${folder}/${INDEX}`)) {
        bundles.push(folder);
      }
    }
    return bundles;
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
    if (!path.endsWith(TEXT) || this.bundlesAbove(path).length > 0) {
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
}

const NO_PATHS: ReadonlySet<string> = new Set();

export function parentOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

export function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}
