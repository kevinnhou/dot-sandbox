// What the homepage shows (ARCHITECTURE.md §13.2), worked out once from what
// the build exported: the latest revision, the groups of dots drawn as a tree
// of what continues what, and the recent moments. Nothing here reads Git or
// works a date out: a day is a moment's `day`, and a place on a line of time
// is a share of the span between the first and last commit times.
import { groupsOf } from "@/lib/content/groups";
import { readEdges } from "@/lib/history/edges";
import type { Id } from "@/lib/history/moments";
import { byCodeUnits } from "@/lib/history/wellformed";
import type { Reader, Ref } from "./dot-page";
import { refsOf } from "./dot-page";
import type { Entry, MomentPage } from "./moment-pages";
import { momentPageOf, timelineOf } from "./moment-pages";

/** Moments listed under the groups. */
export const RECENT = 8;

/** Where a dot's life lies on a line of time, as shares of its width (0–100). */
export interface Life {
  from: number;
  /** One for each version, at its commit time. */
  ticks: number[];
  to: number;
}

/** A dot, drawn in full. */
export interface Tile {
  abandoned: boolean;
  /** A finding is outstanding on what this dot relies on (§8.6). */
  finding: boolean;
  id: Id;
  kind: "note" | "question" | "thought";
  /** The day of its latest moment. */
  last: string;
  life: Life;
  /** Its moments, oldest first, for the timeline to open into. */
  moments: { day: string; reason: string | null; sha: string }[];
  status: string;
  title: string;
  versions: number;
}

/**
 * A dot in a group's tree. It is `tile` where the group is where the dot is
 * drawn in full, and null where the dot is listed and drawn elsewhere.
 */
export interface Node {
  /** Dots it continues in this group, beyond the one it hangs from. */
  also: Ref[];
  children: Node[];
  /** Where a fork stands in a column at phone width (§13.2). */
  column: boolean;
  id: Id;
  /** A group that starts here, drawn in place of what hangs from it. */
  inside?: Branch;
  ref: Ref;
  tile: Tile | null;
}

/** A group: a tree rooted at its starting dot. */
export interface Branch {
  /** The investigation's name; absent for a group that only continues. */
  name?: string;
  root: Node;
}

export interface Home {
  /** Dots with an outstanding finding, as the page counts them. */
  attention: number;
  /** The most recent revise, in detail; absent before there is one. */
  featured?: MomentPage;
  /** Groups, the most recently changed first. */
  groups: Branch[];
  recent: Entry[];
  /** Dots in no group of their own, gathered after the rest. */
  single: Tile[];
}

/** The homepage. */
export async function homeOf(reader: Reader): Promise<Home> {
  const [index, history, months] = await Promise.all([
    reader.index(),
    reader.history(),
    timelineOf(reader),
  ]);
  const ref = refsOf(index);
  const frontmatters = new Map(
    Object.entries(index.dots).map(([id, dot]) => [id, dot.frontmatter])
  );

  // The place of each moment in history, the clock's span and each dot's moments.
  const place = new Map(history.moments.map((m, at) => [m.sha, at]));
  const mine = new Map<Id, typeof history.moments>();
  for (const moment of history.moments) {
    for (const id of moment.ids) {
      mine.set(id, [...(mine.get(id) ?? []), moment]);
    }
  }
  const times = history.moments.map((m) => m.at);
  const start = Math.min(...times);
  const span = Math.max(...times) - start || 1;
  const share = (at: number) => ((at - start) / span) * 100;

  const findings = new Set(
    history.findings
      .filter((f) => !f.dependentWithdrawn)
      .map((f) => f.dependent)
  );

  const tileOf = (id: Id): Tile => {
    const front = index.dots[id]?.frontmatter ?? {};
    const moments = mine.get(id) ?? [];
    const status = typeof front.status === "string" ? front.status : "";
    const kind = front.kind as Tile["kind"];
    const ticks = moments.map((m) => share(m.at));
    return {
      abandoned: status === "abandoned",
      finding: findings.has(id),
      id,
      kind,
      last: moments.at(-1)?.day ?? "",
      life: { from: ticks[0] ?? 0, ticks, to: ticks.at(-1) ?? 0 },
      moments: moments.map(({ day, reason, sha }) => ({ day, reason, sha })),
      status: status || (kind === "question" ? "open" : "held"),
      title: String(front.title ?? ""),
      versions: moments.length,
    };
  };

  // How recently a group changed: the latest moment, by place in history, of
  // any dot in it; then the starting dot's id.
  const latest = (members: readonly Id[]) =>
    Math.max(
      -1,
      ...members.flatMap((id) =>
        (mine.get(id) ?? []).map((m) => place.get(m.sha) ?? -1)
      )
    );
  const found = groupsOf(frontmatters)
    .map((group) => ({ ...group, latest: latest(group.members) }))
    .sort((a, b) => b.latest - a.latest || byCodeUnits(a.start, b.start));
  const alone = (g: (typeof found)[number]) =>
    g.name === undefined && g.members.length === 1;
  const lines = found.filter((g) => !alone(g));

  // A dot is drawn in full once, under the narrowest group holding it.
  const owner = new Map<Id, string>();
  for (const group of found) {
    for (const id of group.members) {
      const held = found.find((g) => g.start === owner.get(id));
      if (!held || group.members.length < held.members.length) {
        owner.set(id, group.start);
      }
    }
  }
  // A group that starts at a member of another hangs inside the narrowest.
  const insideOf = (group: (typeof found)[number]) =>
    found
      .filter((g) => g !== group && g.members.includes(group.start))
      .reduce<(typeof found)[number] | undefined>(
        (best, g) =>
          !best || g.members.length < best.members.length ? g : best,
        undefined
      );
  const parentOf = new Map(found.map((g) => [g.start, insideOf(g)?.start]));

  const continues = (id: Id) => {
    const read = readEdges(frontmatters.get(id) ?? {});
    return (read.ok ? read.edges : [])
      .filter((edge) => edge.type === "continues")
      .map((edge) => edge.target);
  };

  const branchOf = (group: (typeof found)[number]): Branch => {
    const members = new Set(group.members);
    const order = new Map(group.members.map((id, at) => [id, at]));
    const given = new Map<Id, Id[]>();
    for (const id of group.members) {
      given.set(
        id,
        continues(id)
          .filter((target) => members.has(target))
          .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
      );
    }
    const kids = (id: Id): Id[] =>
      group.members.filter((other) => given.get(other)?.[0] === id);
    const nodeOf = (id: Id, seen: ReadonlySet<Id>): Node => {
      const children =
        seen.has(id) || kids(id).length === 0
          ? []
          : kids(id).map((kid) => nodeOf(kid, new Set([...seen, id])));
      const inner = found.find(
        (g) => g.start === id && parentOf.get(id) === group.start
      );
      return {
        // Everything else it continues, in this group or not (§13.2).
        also: continues(id)
          .filter((target) => target !== given.get(id)?.[0])
          .map(ref),
        children: inner ? [] : children,
        column:
          !inner &&
          children.length > 1 &&
          (children.length > 2 || children.some((c) => c.children.length > 0)),
        id,
        inside: inner ? branchOf(inner) : undefined,
        ref: ref(id),
        tile: owner.get(id) === group.start ? tileOf(id) : null,
      };
    };
    return {
      ...(group.name === undefined ? {} : { name: group.name }),
      root: nodeOf(group.start, new Set()),
    };
  };

  const [newest] = history.moments
    .filter((m) => m.type === "revise")
    .sort((a, b) => b.at - a.at);
  return {
    attention: findings.size,
    featured: newest ? await momentPageOf(reader, newest.sha) : undefined,
    groups: lines.filter((g) => !parentOf.get(g.start)).map(branchOf),
    recent: months.flatMap((m) => m.moments).slice(0, RECENT),
    single: found.filter(alone).map((g) => tileOf(g.start)),
  };
}
