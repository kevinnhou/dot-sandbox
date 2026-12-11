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
  /** The starting dot, then every other member in order of id. */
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
      members: [start, ...[...members].sort(byCodeUnits)],
      name,
      start,
    });
  }
  return {
    alone: [...dots.keys()].filter((id) => !placed.has(id)).sort(byCodeUnits),
    investigations: found,
  };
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
