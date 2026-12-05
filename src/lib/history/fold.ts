// The fold (VERSION_CONTROL.md §12.4): the entries under `dots/`, the dots
// they make, whether each tree is well-formed, each commit's snapshot, ids
// and every version of every dot. It is pure: its output depends only on the
// extraction.
import type { Extraction } from "./extract";
import type { Violation } from "./problems";
import type { Dot } from "./tree-dots";
import { TreeDots } from "./tree-dots";
import type { ChainCommit } from "./walk";
import { WellFormedness } from "./wellformed";

export type { Dot } from "./tree-dots";

/** One id's dot before and after a commit. */
export interface DotChange {
  after: Dot | undefined;
  before: Dot | undefined;
}

/** One commit, as the fold sees it. Valid only while the visit runs. */
export interface Step {
  /** S(p)(id): the dot an id had before this commit. */
  before: (id: string) => Dot | undefined;
  /** Δ(c): the ids whose path or object differ from the parent's. */
  changed: ReadonlyMap<string, DotChange>;
  commit: ChainCommit;
  /** Whether ever(p) holds an id: the snapshot of an earlier commit did. */
  earlier: (id: string) => boolean;
  /** How the commit's tree breaks §6; empty when it is well-formed. */
  malformed: readonly Violation[];
  /**
   * S(c): every dot in the commit's tree, by id. When several dots share an
   * id, which W5 rejects, the one with the first path stands for it.
   */
  snapshot: ReadonlyMap<string, Dot>;
}

export interface Folded {
  /** ever(c_n): every id any commit's snapshot held. */
  ever: ReadonlySet<string>;
  /** versions(x) for every id: each object, with the first commit to hold it. */
  versions: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

export function fold(
  { chain, texts }: Extraction,
  visit?: (step: Step) => void
): Folded {
  const tree = new TreeDots();
  const shape = new WellFormedness(tree, texts);
  const snapshot = new Map<string, Dot>();
  const ever = new Set<string>();
  const versions = new Map<string, Map<string, string>>();
  for (const commit of chain) {
    const delta = tree.apply(commit.facts.changes);
    shape.update(delta);
    // The snapshot follows the dots in the tree (§12.4). Only ids whose
    // dots changed can differ from it.
    const changed = new Map<string, DotChange>();
    for (const id of delta.ids) {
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
    const born = new Set<string>();
    for (const [id, { after }] of changed) {
      if (after) {
        if (!ever.has(id)) {
          born.add(id);
        }
        ever.add(id);
        const seen = versions.get(id) ?? new Map<string, string>();
        if (!seen.has(after.object)) {
          seen.set(after.object, commit.sha);
        }
        versions.set(id, seen);
      }
    }
    visit?.({
      before: (id) =>
        changed.has(id) ? changed.get(id)?.before : snapshot.get(id),
      changed,
      commit,
      earlier: (id) => ever.has(id) && !born.has(id),
      malformed: shape.current(),
      snapshot,
    });
  }
  return { ever, versions };
}
