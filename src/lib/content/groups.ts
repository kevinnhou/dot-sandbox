// Which dots are grouped, and the order they are listed in (ARCHITECTURE.md
// §4.2, §13.2). A group starts at each dot that `investigates` names and at
// each that continues no dot, and holds that dot and every dot that continues
// it, at any depth; one with a name is an investigation. So every dot is in a
// group. All this is worked out from the dots as they are and written down
// nowhere, and every page and command that shows a group reads it here, so
// they cannot disagree.
//
// It also reads a working tree, which can hold what no commit can: a loop, a
// missing target or edges that are not well-shaped. It ends on each of them,
// with every dot still in a group, and the check of the dots reports them.
import { readEdges } from "@/lib/history/edges";
import type { JsonObject } from "@/lib/history/parse";
import { norm } from "@/lib/history/text";
import { byCodeUnits } from "@/lib/history/wellformed";

export interface Group {
  /** The starting dot and every dot that continues it, as dots are listed. */
  members: string[];
  /** What the starting dot's `investigates` says; absent if it names nothing. */
  name?: string;
  /** The id of the dot the group starts at. */
  start: string;
}

type Dots = ReadonlyMap<string, JsonObject>;
type Links = ReadonlyMap<string, readonly string[]>;

/**
 * The groups among these dots, each given by its id and frontmatter, in order
 * of the starting dot's id; a page orders them as §13.2 says.
 */
export function groupsOf(dots: Dots): Group[] {
  const continuedBy = continuations(dots);
  const continuing = new Set([...continuedBy.values()].flat());
  const places = placesOf(dots, continuedBy);
  const ids = [...dots.keys()].sort(byCodeUnits);
  const groups: Group[] = [];
  const grouped = new Set<string>();
  const startAt = (start: string) => {
    // A set grows while it is walked and holds each dot once, so a loop ends.
    const members = new Set([start]);
    for (const member of members) {
      grouped.add(member);
      for (const next of continuedBy.get(member) ?? []) {
        members.add(next);
      }
    }
    const name = nameOf(dots.get(start));
    groups.push({
      members: [...members].sort(
        (a, b) => (places.get(a) ?? 0) - (places.get(b) ?? 0)
      ),
      ...(name === undefined ? {} : { name }),
      start,
    });
  };
  for (const id of ids) {
    if (nameOf(dots.get(id)) !== undefined || !continuing.has(id)) {
      startAt(id);
    }
  }
  // Only a loop, which no commit holds, can leave a dot in no group.
  for (const id of ids) {
    if (!grouped.has(id)) {
      startAt(id);
    }
  }
  return groups.sort((a, b) => byCodeUnits(a.start, b.start));
}

function nameOf(frontmatter: JsonObject | undefined): string | undefined {
  const name = frontmatter?.investigates;
  return typeof name === "string" && norm(name) !== "" ? name : undefined;
}

/**
 * Each dot's place in the one order dots are listed in (ARCHITECTURE.md
 * §13.2): each comes after every dot it continues, and of those that could
 * come next, the earliest born, then the first by id. A loop, which only a
 * working tree holds, is entered at its earliest dot.
 */
function placesOf(dots: Dots, continuedBy: Links): Map<string, number> {
  const born = (id: string) => {
    const day = dots.get(id)?.born;
    return typeof day === "string" ? day : "";
  };
  /** How many of the dots each one continues have no place yet. */
  const waiting = new Map<string, number>();
  for (const next of [...continuedBy.values()].flat()) {
    waiting.set(next, (waiting.get(next) ?? 0) + 1);
  }
  const left = [...dots.keys()].sort(
    (a, b) => byCodeUnits(born(a), born(b)) || byCodeUnits(a, b)
  );
  const places = new Map<string, number>();
  while (left.length > 0) {
    const ready = left.findIndex((other) => !waiting.get(other));
    const [id = ""] = left.splice(Math.max(ready, 0), 1);
    places.set(id, places.size);
    for (const next of continuedBy.get(id) ?? []) {
      waiting.set(next, (waiting.get(next) ?? 0) - 1);
    }
  }
  return places;
}

/**
 * The dots that continue each dot there is, read with the history's own
 * reader. A link to a dot that is not there is left out.
 */
function continuations(dots: Dots): Links {
  const continuedBy = new Map<string, string[]>();
  for (const [id, frontmatter] of dots) {
    const read = readEdges(frontmatter);
    for (const { target, type } of read.ok ? read.edges : []) {
      if (type === "continues" && dots.has(target)) {
        const known = continuedBy.get(target);
        if (known) {
          known.push(id);
        } else {
          continuedBy.set(target, [id]);
        }
      }
    }
  }
  return continuedBy;
}
