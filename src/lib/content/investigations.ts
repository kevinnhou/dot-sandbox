// Which dots belong to which investigation (ARCHITECTURE.md §4.2). A dot that
// has `investigates` starts one, and its members are that dot and every dot
// that continues it, at any depth. This is worked out from the dots as they
// are and written down nowhere, and every page and command that shows an
// investigation reads it here, so they cannot disagree.
//
// It also reads a working tree, which can hold what no commit can: a cycle, a
// missing target or edges that are not well-shaped. It ends on each of them,
// and the check of the dots is what reports them.
import { readEdges } from "@/lib/history/edges";
import type { JsonObject } from "@/lib/history/parse";
import { norm } from "@/lib/history/text";
import { byCodeUnits } from "@/lib/history/wellformed";

export interface Investigation {
  /** The starting dot, then every other member in the order dots are listed. */
  members: string[];
  /** What `investigates` says: a question, or any other line. */
  name: string;
  /** The id of the dot that gives the name. */
  start: string;
}

export interface Investigations {
  /** The dots in no investigation, in order of id. */
  alone: string[];
  /** In order of the starting dot's id; a page may order them otherwise. */
  investigations: Investigation[];
}

/** The investigations among these dots, each given by its id and frontmatter. */
export function investigationsOf(
  dots: ReadonlyMap<string, JsonObject>
): Investigations {
  const continuedBy = continuations(dots);
  const places = placesOf(dots, continuedBy);
  const place = (id: string) => places.get(id) ?? 0;
  const found: Investigation[] = [];
  const placed = new Set<string>();
  for (const start of [...dots.keys()].sort(byCodeUnits)) {
    const name = dots.get(start)?.investigates;
    if (typeof name !== "string" || norm(name) === "") {
      continue;
    }
    // A set grows while it is walked and holds each dot once, so a cycle ends.
    const members = new Set([start]);
    for (const member of members) {
      for (const next of continuedBy.get(member) ?? []) {
        members.add(next);
      }
    }
    for (const member of members) {
      placed.add(member);
    }
    members.delete(start);
    found.push({
      members: [start, ...[...members].sort((a, b) => place(a) - place(b))],
      name,
      start,
    });
  }
  return {
    alone: [...dots.keys()].filter((id) => !placed.has(id)).sort(byCodeUnits),
    investigations: found,
  };
}

/**
 * Each dot's place in the one order dots are listed in (ARCHITECTURE.md
 * §13.2): the earlier born first, except that a dot never comes before one it
 * continues, so it counts as born no earlier than any of them. On one day the
 * shorter chain comes first, then the earlier id.
 */
function placesOf(
  dots: ReadonlyMap<string, JsonObject>,
  continuedBy: ReadonlyMap<string, string[]>
): Map<string, number> {
  const days = new Map<string, string>();
  for (const [id, { born }] of dots) {
    days.set(id, typeof born === "string" ? born : "");
  }
  const lengths = new Map<string, number>();
  const length = (id: string) => lengths.get(id) ?? 0;
  const day = (id: string) => days.get(id) ?? "";
  for (const id of parentsFirst([...dots.keys()], continuedBy)) {
    for (const next of continuedBy.get(id) ?? []) {
      if (byCodeUnits(day(id), day(next)) > 0) {
        days.set(next, day(id));
      }
      lengths.set(next, Math.max(length(id) + 1, length(next)));
    }
  }
  const sorted = [...dots.keys()].sort(
    (a, b) =>
      byCodeUnits(day(a), day(b)) || length(a) - length(b) || byCodeUnits(a, b)
  );
  return new Map(sorted.map((id, place) => [id, place]));
}

/**
 * The ids, each after every dot it continues. A dot on a loop, or after one,
 * is left out: only a working tree can hold a loop.
 */
function parentsFirst(
  ids: readonly string[],
  continuedBy: ReadonlyMap<string, string[]>
): string[] {
  /** How many of the dots each one continues are not yet listed. */
  const waiting = new Map<string, number>();
  for (const id of ids) {
    for (const next of continuedBy.get(id) ?? []) {
      waiting.set(next, (waiting.get(next) ?? 0) + 1);
    }
  }
  const listed = ids.filter((id) => !waiting.has(id));
  // The list grows while it is walked.
  for (const id of listed) {
    for (const next of continuedBy.get(id) ?? []) {
      const left = (waiting.get(next) ?? 0) - 1;
      waiting.set(next, left);
      if (left === 0) {
        listed.push(next);
      }
    }
  }
  return listed;
}

/** The dots that continue each id, read with the history's own reader. */
function continuations(
  dots: ReadonlyMap<string, JsonObject>
): Map<string, string[]> {
  const continuedBy = new Map<string, string[]>();
  for (const [id, frontmatter] of dots) {
    const read = readEdges(frontmatter);
    for (const { target, type } of read.ok ? read.edges : []) {
      if (type === "continues") {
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
