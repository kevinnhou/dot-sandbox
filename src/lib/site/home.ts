// What the homepage shows (ARCHITECTURE.md §13.2), worked out once from what
// the build exported: the groups of dots drawn as a tree of what continues
// what, each dot a pile of its versions, the same dots as rows over true dates,
// the latest revision and the recent moments. Nothing here reads Git or works a
// date out: a day is a moment's `day`, and a place on a line of time is a count
// of days between two of them.
import { groupsOf } from "@/lib/content/groups";
import type { EdgeType } from "@/lib/history/edges";
import { readEdges } from "@/lib/history/edges";
import type { Diff, Id } from "@/lib/history/moments";
import { byCodeUnits } from "@/lib/history/wellformed";
import { dayNumber, monthLabel, monthsBetween } from "./days";
import type { Reader, Ref } from "./dot-page";
import { refsOf } from "./dot-page";
import type { Entry, MomentPage } from "./moment-pages";
import { momentPageOf, timelineOf } from "./moment-pages";
import type { Version } from "./versions";
import { tally, versionsOf, windowOf } from "./versions";

/** Moments listed under the groups. */
export const RECENT = 8;

/** A finding on what a dot relies on: the first thing that has changed (§8.6). */
export interface Unsettled {
  /** The day the earliest of its targets first differed. */
  since: string;
  target: Ref;
  type: EdgeType;
  /** The target has been abandoned, not only changed. */
  withdrawn: boolean;
}

/** A dot, drawn as a pile of its versions. */
export interface Tile {
  abandoned: boolean;
  /** Set when a finding is outstanding on what this dot relies on. */
  finding?: Unsettled;
  id: Id;
  kind: "note" | "question" | "thought";
  /** The day of its latest moment. */
  last: string;
  /** A finding on another dot is about a change in this one. */
  premise: boolean;
  status: string;
  title: string;
  /** Oldest first. */
  versions: Version[];
}

/**
 * A dot in a group's tree. Where the dot is drawn in full under another group,
 * `elsewhere` says whether that is above or below, and the dot is drawn only
 * as an outline here.
 */
export interface Node {
  /** Dots it continues, beyond the one it hangs from here. */
  also: Ref[];
  children: Node[];
  /** Where a fork stands in a column at phone width (§13.2). */
  column: boolean;
  elsewhere?: "above" | "below";
  id: Id;
  /** A group that starts here, drawn in place of what hangs from it. */
  inside?: Branch;
  ref: Ref;
  tile: Tile;
}

/** A group: a tree rooted at its starting dot. */
export interface Branch {
  /** The investigation's name; absent for a group that only continues. */
  name?: string;
  root: Node;
}

/** One version of a dot as a sheet of the timeline. */
export interface Sheet {
  abandoned: boolean;
  confidence: number | null;
  day: string;
  /** The words that changed, with a little around them. */
  excerpt: Diff;
  headline: string;
  letGo: boolean;
  sha: string;
  /** Days from the start of the line. */
  t: number;
  tally: string;
  type: Version["type"];
  was: number | null;
}

/** A dot as a row of the timeline, its life drawn over true days. */
export interface Row {
  abandoned: boolean;
  /** What it also continues, in words. */
  also: string;
  depth: number;
  finding?: Unsettled;
  id: Id;
  /** The row it hangs from. */
  parent?: Id;
  premise: boolean;
  sheets: Sheet[];
  /** Days to the day its finding began. */
  since?: number;
  title: string;
}

export type Item = { heading: string; depth: number } | { row: Row };

/** The groups again, as rows over days. */
export interface Lines {
  /** The dots in no group of their own, as rows. */
  alone: Row[];
  /** Days from the start to the latest day any dot changed. */
  end: number;
  months: { label: string; t: number; year: boolean }[];
  sections: { items: Item[]; name?: string }[];
  /** The earliest day, a little before the first dot. */
  start: number;
}

export interface Home {
  /** Dots with an outstanding finding, as the page counts them. */
  attention: number;
  /** How many dots there are. */
  dots: number;
  /** The most recent revise, in detail; absent before there is one. */
  featured?: MomentPage;
  /** Groups, the most recently changed first. */
  groups: Branch[];
  /** How many groups are investigations. */
  investigations: number;
  /** For each dot, itself and the dots it continues and that continue it. */
  kin: Record<Id, Id[]>;
  lines: Lines;
  recent: Entry[];
  /** Dots in no group of their own, gathered after the rest. */
  single: Tile[];
}

/** Days before the first dot that the line of time starts. */
const LEAD = 6;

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

  // The place of each moment in history, and each dot's versions.
  const place = new Map(history.moments.map((m, at) => [m.sha, at]));
  const versions = new Map(
    await Promise.all(
      Object.entries(index.dots).map(
        async ([id, { frontmatter }]) =>
          [
            id,
            await versionsOf(reader, history.moments, id, frontmatter.kind),
          ] as const
      )
    )
  );

  // What each dot relies on that has changed, and which dots the changes are in.
  const unsettled = new Map<Id, Unsettled>();
  const premises = new Set<Id>();
  for (const f of history.findings.filter((x) => !x.dependentWithdrawn)) {
    premises.add(f.target);
    const known = unsettled.get(f.dependent);
    if (!known || f.since.day < known.since) {
      unsettled.set(f.dependent, {
        since: f.since.day,
        target: ref(f.target),
        type: f.type,
        withdrawn: f.withdrawn,
      });
    }
  }

  const tileOf = (id: Id): Tile => {
    const front = index.dots[id]?.frontmatter ?? {};
    const mine = versions.get(id) ?? [];
    const status = typeof front.status === "string" ? front.status : "";
    const kind = front.kind as Tile["kind"];
    return {
      abandoned: status === "abandoned",
      finding: unsettled.get(id),
      id,
      kind,
      last: mine.at(-1)?.day ?? "",
      premise: premises.has(id),
      status: status || (kind === "question" ? "open" : "held"),
      title: String(front.title ?? ""),
      versions: mine,
    };
  };

  // How recently a group changed: the latest moment, by place in history, of
  // any dot in it; then the starting dot's id.
  const latest = (members: readonly Id[]) =>
    Math.max(
      -1,
      ...members.flatMap((id) =>
        (versions.get(id) ?? []).map((v) => place.get(v.sha) ?? -1)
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
        elsewhere: owner.get(id) === group.start ? undefined : "above",
        id,
        inside: inner ? branchOf(inner) : undefined,
        ref: ref(id),
        tile: tileOf(id),
      };
    };
    return {
      ...(group.name === undefined ? {} : { name: group.name }),
      root: nodeOf(group.start, new Set()),
    };
  };

  const kin: Record<Id, Id[]> = Object.fromEntries(
    [...frontmatters.keys()].map((id) => [id, [id]])
  );
  for (const id of frontmatters.keys()) {
    for (const target of continues(id)) {
      kin[id]?.push(target);
      kin[target]?.push(id);
    }
  }
  const groups = lines.filter((g) => !parentOf.get(g.start)).map(branchOf);
  const single = found.filter(alone).map((g) => tileOf(g.start));
  saySide(groups);

  const [newest] = history.moments
    .filter((m) => m.type === "revise")
    .sort((a, b) => b.at - a.at);
  return {
    attention: unsettled.size,
    dots: Object.keys(index.dots).length,
    featured: newest ? await momentPageOf(reader, newest.sha) : undefined,
    groups,
    investigations: found.filter((g) => g.name !== undefined).length,
    kin,
    lines: linesOf(groups, single),
    recent: months.flatMap((m) => m.moments).slice(0, RECENT),
    single,
  };
}

/** What a sheet counts: the words of a first version, or what a later one added and cut. */
function tallyOf(v: Version, at: number): string {
  if (at === 0) {
    return tally(undefined, v.text);
  }
  return v.diff ? tally(v.diff, v.text) : "words unchanged";
}

/** What a sheet shows of a version: its start if it is the first, what it changed, or nothing. */
function excerptOf(v: Version, at: number): Diff {
  if (at === 0) {
    return [{ op: "same", text: v.text }];
  }
  return v.changed ? windowOf(v.diff, v.text) : [];
}

/** Every node of the groups in the order the page draws them. */
function drawnOrder(groups: readonly Branch[]): Node[] {
  const order: Node[] = [];
  const walk = (node: Node) => {
    order.push(node);
    if (node.inside) {
      walk(node.inside.root);
    }
    for (const child of node.children) {
      walk(child);
    }
  };
  for (const group of groups) {
    walk(group.root);
  }
  return order;
}

/** Says, for a dot drawn in full elsewhere, whether that is above or below. */
function saySide(groups: readonly Branch[]): void {
  const order = drawnOrder(groups);
  const full = new Map(
    order.flatMap((node, at) => (node.elsewhere ? [] : [[node.id, at]]))
  );
  order.forEach((node, at) => {
    if (node.elsewhere) {
      node.elsewhere = (full.get(node.id) ?? 0) > at ? "below" : "above";
    }
  });
}

/** The groups as rows, in the order the stacks draw the dots drawn in full. */
function linesOf(groups: readonly Branch[], single: readonly Tile[]): Lines {
  const all = [...drawnOrder(groups).map((n) => n.tile), ...single];
  const days = all.flatMap((t) => t.versions.map((v) => dayNumber(v.day)));
  const start = Math.min(...days) - LEAD;
  const end = Math.max(...days);
  const rowOf = (node: Node, depth: number, parent?: Id): Row => {
    const { tile } = node;
    const sheets = tile.versions.map(
      (v, at): Sheet => ({
        abandoned: v.abandoned,
        confidence: v.confidence,
        day: v.day,
        excerpt: excerptOf(v, at),
        headline: v.headline,
        letGo: v.letGo,
        sha: v.sha,
        t: dayNumber(v.day) - start,
        tally: tallyOf(v, at),
        type: v.type,
        was: v.was,
      })
    );
    return {
      abandoned: tile.abandoned,
      also: node.also
        .map((to) => `also continues ${to.title ?? to.id}`)
        .join(" · "),
      depth,
      finding: tile.finding,
      id: tile.id,
      parent,
      premise: tile.premise,
      sheets,
      since: tile.finding && dayNumber(tile.finding.since) - start,
      title: tile.title,
    };
  };
  const itemsOf = (branch: Branch, depth: number): Item[] => {
    const items: Item[] = [];
    const walk = (node: Node, level: number, parent?: Id) => {
      if (node.inside) {
        items.push({ depth: level + 1, heading: node.inside.name ?? "" });
        items.push(...itemsOf(node.inside, level + 1));
        return;
      }
      if (node.elsewhere) {
        return;
      }
      items.push({ row: rowOf(node, level, parent) });
      for (const child of node.children) {
        walk(child, level + 1, node.id);
      }
    };
    walk(branch.root, depth);
    return items;
  };
  const sections = groups.map((g) => ({
    items: itemsOf(g, 0),
    ...(g.name === undefined ? {} : { name: g.name }),
  }));
  // Months run from the one the first day is in to the one the last is in; a
  // `YYYY-MM-DD` day sorts as text, so none is worked out from a time.
  const sorted = all
    .flatMap((t) => t.versions.map((v) => v.day))
    .sort(byCodeUnits);
  const labelled = monthsBetween(
    sorted[0]?.slice(0, 7) ?? "",
    sorted.at(-1)?.slice(0, 7) ?? ""
  );
  return {
    alone: single.map((tile) => rowOf(nodeOfTile(tile), 0)),
    end: end - start,
    months: labelled
      .map((m) => ({ m, t: dayNumber(m) - start }))
      .filter(({ t }) => t >= 0)
      .map(({ m, t }) => ({
        label: monthLabel(m),
        t,
        year: m.endsWith("-01"),
      })),
    sections,
    start: 0,
  };
}

/** A dot on its own, as a node with nothing hanging from it. */
const nodeOfTile = (tile: Tile): Node => ({
  also: [],
  children: [],
  column: false,
  id: tile.id,
  ref: { id: tile.id, title: tile.title },
  tile,
});
