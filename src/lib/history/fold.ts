// The fold (VERSION_CONTROL.md §12.4): the entries under `dots/`, the dots
// they make, whether each tree is well-formed, each commit's snapshot, ids
// and every version of every dot. It is pure: its output depends only on the
// extraction, which includes the overrides at HEAD.
import type { Extraction } from "./extract";
import type { Override } from "./overrides";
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
  /** The override for this commit (§9.1), if HEAD has one. */
  override?: Override;
  /**
   * S(c): every dot in the commit's tree, by id, or S(p) when the commit is
   * overridden and not well-formed (§9.1). When several dots share an id,
   * which W5 rejects, the one with the first path stands for it.
   */
  snapshot: ReadonlyMap<string, Dot>;
}

export interface Folded {
  /** ever(c_n): every id any commit's snapshot held. */
  ever: ReadonlySet<string>;
  /** S(c_n): the snapshot of the last commit. */
  snapshot: ReadonlyMap<string, Dot>;
  /** versions(x) for every id: each object, with the first commit to hold it. */
  versions: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

export function fold(
  { chain, overrides, texts }: Extraction,
  visit?: (step: Step) => void
): Folded {
  const tree = new TreeDots();
  const shape = new WellFormedness(tree, texts);
  const snapshot = new Snapshot(tree);
  const ever = new Set<string>();
  const versions = new Map<string, Map<string, string>>();
  for (const commit of chain) {
    const delta = tree.apply(commit.facts.changes);
    shape.update(delta);
    const override = overrides.byCommit.get(commit.sha);
    // At an overridden commit that is not well-formed, the snapshot stays as
    // it was (§9.1); otherwise it follows the dots in the tree.
    const changed =
      override && !shape.ok
        ? snapshot.hold(delta.ids)
        : snapshot.follow(delta.ids);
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
        changed.has(id) ? changed.get(id)?.before : snapshot.dots.get(id),
      changed,
      commit,
      earlier: (id) => ever.has(id) && !born.has(id),
      malformed: shape.current(),
      override,
      snapshot: snapshot.dots,
    });
  }
  return { ever, snapshot: snapshot.dots, versions };
}

const UNCHANGED: ReadonlyMap<string, DotChange> = new Map();

/**
 * The snapshot, kept apart from the dots in the tree (§12.4). Only ids whose
 * dots changed can differ from it, so each commit updates only those.
 */
class Snapshot {
  readonly dots = new Map<string, Dot>();
  private readonly tree: TreeDots;
  /** Ids whose dots changed while the snapshot was held. */
  private readonly behind = new Set<string>();

  constructor(tree: TreeDots) {
    this.tree = tree;
  }

  /** Stays as it was, noting the ids to bring up to date later. */
  hold(ids: Iterable<string>): ReadonlyMap<string, DotChange> {
    for (const id of ids) {
      this.behind.add(id);
    }
    return UNCHANGED;
  }

  /** Follows the tree for these ids and any it fell behind on; gives Δ(c). */
  follow(ids: Iterable<string>): ReadonlyMap<string, DotChange> {
    const changed = new Map<string, DotChange>();
    for (const id of new Set([...this.behind, ...ids])) {
      const before = this.dots.get(id);
      const after = this.tree.standFor(id);
      if (after) {
        this.dots.set(id, after);
      } else {
        this.dots.delete(id);
      }
      if (before?.path !== after?.path || before?.object !== after?.object) {
        changed.set(id, { after, before });
      }
    }
    this.behind.clear();
    return changed;
  }
}
