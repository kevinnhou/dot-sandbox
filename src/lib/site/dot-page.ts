// What a dot's page shows (ARCHITECTURE.md §13.3), worked out once from what
// the build exported and derived, so the page itself only draws it. Nothing
// here reads Git, and no date is worked out: a day is a moment's `day` or a
// finding's `since.day`.
import { groupsOf } from "@/lib/content/groups";
import type { EdgeType } from "@/lib/history/edges";
import { readEdges } from "@/lib/history/edges";
import type { History } from "@/lib/history/history";
import type { Kind } from "@/lib/history/message";
import type { Diff, Id, Moment } from "@/lib/history/moments";
import type { Json, JsonObject } from "@/lib/history/parse";
import { byCodeUnits } from "@/lib/history/wellformed";
import type { Index } from "./content";

/**
 * A dot another is related to. A dot taken off the site (§2.7) has no title,
 * and a page shows its id as plain text, with no link.
 */
export interface Ref {
  id: Id;
  /** Null where the dot is not on the site. */
  title: string | null;
}

/** An edge a dot gives, with the passages it quotes. */
export interface Relation extends Ref {
  quotes: string[];
}

/** A finding on this dot's own edges: what it relies on has changed. */
export interface Indicator {
  /** The day the target first differed (§8.6), the committer's own. */
  day: string;
  target: Ref;
  type: EdgeType;
  /** The target has been abandoned, not only changed. */
  withdrawn: boolean;
}

export interface FieldChange {
  from?: Json;
  name: string;
  to?: Json;
}

/** What one moment did to one dot. */
export interface Change {
  assets: { op: "add" | "del" | "mod"; path: string }[];
  /** The dot began in this moment. */
  birth: boolean;
  /** The words that changed; absent where none did, and for a birth. */
  diff?: Diff;
  fields: FieldChange[];
  /** The path it moved from and to, if it moved. */
  moved?: { from: string; to: string };
}

/** The part of a moment that is the same whichever dot it is seen from. */
export interface Occasion {
  /** The dots a revisit looked at again. */
  checked: Ref[];
  day: string;
  /** Dots whose review was put off, and until when. */
  deferred: { ref: Ref; until: string }[];
  reason: string | null;
  sha: string;
  type: Kind;
}

/** One moment in this dot's history, as it touched this dot. */
export interface Version extends Change, Occasion {
  /** Other dots this moment changed together with it. */
  with: Ref[];
}

export interface DotPage {
  /** Dots that assume this one. */
  assumedBy: Ref[];
  assumes: Relation[];
  /** The author's own day it was born, from its frontmatter. */
  born: string;
  confidence?: number;
  /** Dots that continue this one. */
  continuedBy: Ref[];
  continues: Relation[];
  /** Newest first. */
  history: Version[];
  /** Quiet marks for what this dot relies on and which has changed. */
  indicators: Indicator[];
  /** The investigations this dot is in, apart from one it starts. */
  investigations: { name: string; start: Ref }[];
  kind: "note" | "question" | "thought";
  /** Dots whose bodies link to this one. */
  referencedBy: Ref[];
  /** The day of its latest moment, when that is not the one it began in. */
  revisited?: string;
  /** The source a note comes from. */
  source?: { title: string; url?: string };
  /** The name of the investigation this dot starts. */
  starts?: string;
  status: string;
  title: string;
}

/** What a page reads of the site: the pieces of `Source` this needs. */
export interface Reader {
  diffs: (sha: string) => Promise<Record<Id, Diff>>;
  history: () => Promise<History>;
  index: () => Promise<Index>;
}

/** A value of a field as a line says it. */
export function show(value: Json | undefined): string {
  if (value === undefined) {
    return "none";
  }
  return typeof value === "string" ? `“${value}”` : JSON.stringify(value);
}

const text = (value: Json | undefined) =>
  typeof value === "string" ? value : "";

/** A dot as a page names it: titled where the site has it, otherwise by id. */
export function refsOf(index: Index) {
  return (id: Id): Ref => ({
    id,
    title: Object.hasOwn(index.dots, id)
      ? text(index.dots[id]?.frontmatter.title)
      : null,
  });
}

/** The moment itself, apart from any one dot it touched. */
export function occasionOf(moment: Moment, ref: (id: Id) => Ref): Occasion {
  return {
    checked: moment.checked.map(ref),
    day: moment.day,
    deferred: moment.deferred.map(({ id, until }) => ({
      ref: ref(id),
      until,
    })),
    reason: moment.reason,
    sha: moment.sha,
    type: moment.type,
  };
}

/**
 * What a moment did to a dot. An absent status is the kind's own (§2.2), so a
 * page says that, not "none".
 */
export function changeOf(
  moment: Moment,
  id: Id,
  diff: Diff | undefined,
  initial: string
): Change {
  const change = moment.changes[id];
  return {
    assets: change?.assets ?? [],
    birth: change?.from === null,
    diff:
      change?.from !== null && diff?.some(({ op }) => op !== "same")
        ? diff
        : undefined,
    fields: Object.entries(change?.fields ?? {}).map(([name, value]) =>
      name === "status"
        ? { from: value.from ?? initial, name, to: value.to ?? initial }
        : { name, ...value }
    ),
    moved: change?.path,
  };
}

/** The status a kind of dot has until it is given another (§2.2). */
export const initialStatus = (kind: Json | undefined) =>
  kind === "question" ? "open" : "held";

/** The page of the dot with this id; undefined if there is none. */
export async function dotPageOf(
  reader: Reader,
  id: Id
): Promise<DotPage | undefined> {
  const [index, history] = await Promise.all([
    reader.index(),
    reader.history(),
  ]);
  const own = Object.hasOwn(index.dots, id) ? index.dots[id] : undefined;
  if (!own) {
    return;
  }
  const front = own.frontmatter;
  const ref = refsOf(index);
  const born = (other: Id) => text(index.dots[other]?.frontmatter.born);
  const refs = (ids: Iterable<Id>) =>
    [...ids]
      .sort((a, b) => byCodeUnits(born(a), born(b)) || byCodeUnits(a, b))
      .map(ref);

  const given = readEdges(front);
  const edges = given.ok ? given.edges : [];
  const relations = (type: EdgeType): Relation[] =>
    edges
      .filter((edge) => edge.type === type)
      .map((edge) => ({ ...ref(edge.target), quotes: [...edge.quotes] }));

  const others = Object.entries(index.dots).filter(([other]) => other !== id);
  const gives = (type: EdgeType) =>
    others
      .filter(([, { frontmatter }]) => {
        const read = readEdges(frontmatter);
        return (
          read.ok && read.edges.some((e) => e.type === type && e.target === id)
        );
      })
      .map(([other]) => other);

  const initial = initialStatus(front.kind);
  const mine = history.moments.filter((moment) => moment.ids.includes(id));
  const diffs = await Promise.all(
    mine.map((moment) => reader.diffs(moment.sha))
  );
  const versions: Version[] = mine.map((moment, at) => ({
    ...occasionOf(moment, ref),
    ...changeOf(moment, id, diffs[at]?.[id], initial),
    with: moment.ids.filter((other) => other !== id).map(ref),
  }));

  const named = groupsOf(
    new Map(Object.entries(index.dots).map(([key, d]) => [key, d.frontmatter]))
  ).filter(
    (group) =>
      group.name !== undefined &&
      group.start !== id &&
      group.members.includes(id)
  );

  const last = mine.at(-1);
  const starts = text(front.investigates);
  return {
    assumedBy: refs(gives("assumes")),
    assumes: relations("assumes"),
    born: text(front.born),
    confidence:
      typeof front.confidence === "number" ? front.confidence : undefined,
    continuedBy: refs(gives("continues")),
    continues: relations("continues"),
    history: versions.reverse(),
    indicators: history.findings
      .filter((f) => f.dependent === id && !f.dependentWithdrawn)
      .map((f) => ({
        day: f.since.day,
        target: ref(f.target),
        type: f.type,
        withdrawn: f.withdrawn,
      })),
    investigations: named.map((group) => ({
      name: group.name ?? "",
      start: ref(group.start),
    })),
    kind: front.kind as DotPage["kind"],
    referencedBy: refs(
      others
        .filter(([, { links }]) => links.includes(id))
        .map(([other]) => other)
    ),
    revisited: mine.length > 1 && last ? last.day : undefined,
    source: sourceOf(front),
    starts: starts === "" ? undefined : starts,
    status: text(front.status) || initial,
    title: text(front.title),
  };
}

function sourceOf(front: JsonObject): DotPage["source"] {
  const { source } = front;
  if (typeof source !== "object" || source === null || Array.isArray(source)) {
    return;
  }
  const { url } = source;
  return {
    title: text(source.title),
    ...(typeof url === "string" ? { url } : {}),
  };
}
