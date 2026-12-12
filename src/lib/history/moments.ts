// Moments (VERSION_CONTROL.md §10): what each writing commit changed, dot by
// dot: its fields, its assets and, kept apart, its words. Made only for a
// chain that keeps every rule, where every dot a moment names parses.

import { diffWordsWithSpace } from "diff";
import type { Written } from "./check";
import { dayOf } from "./day";
import type { Kind } from "./message";
import type { Json, JsonObject } from "./parse";
import type { Reading } from "./reading";
import type { Dot } from "./tree-dots";
import { byCodeUnits } from "./wellformed";

export type Id = string;

/** An object SHA-1 (§16): a blob for a dot file, a tree for a bundle. */
export type Version = string;

/** A side is omitted when the field was absent on that side. */
export interface FieldChange {
  from?: Json;
  to?: Json;
}

export interface Change {
  assets: { op: "add" | "del" | "mod"; path: string }[];
  fields: Record<string, FieldChange>;
  /** The version before; null when the commit is the dot's birth. */
  from: Version | null;
  /** Present when the dot moved. */
  path?: { from: string; to: string };
}

export interface Moment {
  /** Committer time, in Unix seconds, for display only. */
  at: number;
  /** Keyed by id; empty for a revisit. */
  changes: Record<Id, Change>;
  checked: Id[];
  /** The day the commit is on, `YYYY-MM-DD`: the committer's own day (§5). */
  day: string;
  deferred: { id: Id; until: string }[];
  /** T(c), in trailer order. */
  ids: Id[];
  /** Null when the message gives none. */
  reason: string | null;
  sha: string;
  type: Kind;
  /** S(c)(x).object for each x in ids. */
  versions: Record<Id, Version>;
}

/** The word diff of one dot's body, kept apart from history.json. */
export type Diff = { op: "del" | "ins" | "same"; text: string }[];

type Texts = ReadonlyMap<string, Reading>;

export function momentOf(written: Written, texts: Texts): Moment {
  const { commit, dots, message } = written;
  return {
    at: commit.facts.committedAt,
    changes: Object.fromEntries(
      changing(written).map(({ after, before, id }) => [
        id,
        changeOf(before, after, texts),
      ])
    ),
    checked: [...message.checked],
    day: dayOf(commit.facts.committedAt, commit.facts.committedOffset),
    deferred: message.deferred.map(({ id, until }) => ({ id, until })),
    ids: dots.map(({ id }) => id),
    reason: message.reason === "" ? null : message.reason,
    sha: commit.sha,
    type: message.type,
    versions: Object.fromEntries(
      dots.map(({ after, id }) => [id, present(after, id).object])
    ),
  };
}

/**
 * The word diff of each dot whose change a moment records, by id. A dot's
 * birth compares its body with nothing, so it is one insertion of the whole.
 */
export function diffsOf(written: Written, texts: Texts): Record<Id, Diff> {
  return Object.fromEntries(
    changing(written).map(({ after, before, id }) => [
      id,
      wordDiff(
        before ? readDot(before, texts).body : "",
        readDot(after, texts).body
      ),
    ])
  );
}

/** The dots whose changes a moment records: none for a revisit. */
function changing({ dots, message }: Written) {
  return message.type === "revisit"
    ? []
    : dots.map(({ after, before, id }) => ({
        after: present(after, id),
        before,
        id,
      }));
}

function changeOf(before: Dot | undefined, after: Dot, texts: Texts): Change {
  const change: Change = {
    assets: assetChanges(before?.assets ?? NO_ASSETS, after.assets),
    fields: fieldChanges(
      before ? readDot(before, texts).frontmatter : {},
      readDot(after, texts).frontmatter
    ),
    from: before?.object ?? null,
  };
  if (before && before.path !== after.path) {
    change.path = { from: before.path, to: after.path };
  }
  return change;
}

/**
 * Every key whose value differs under JSON deep equality, in code-unit order.
 * Object.fromEntries makes each key the record's own, `__proto__` included.
 */
function fieldChanges(
  before: JsonObject,
  after: JsonObject
): Record<string, FieldChange> {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed: [string, FieldChange][] = [];
  for (const key of [...keys].sort(byCodeUnits)) {
    const had = Object.hasOwn(before, key);
    const has = Object.hasOwn(after, key);
    if (had && has && sameJson(before[key] as Json, after[key] as Json)) {
      continue;
    }
    const change: FieldChange = {};
    if (had) {
      change.from = before[key];
    }
    if (has) {
      change.to = after[key];
    }
    changed.push([key, change]);
  }
  return Object.fromEntries(changed);
}

/** JSON deep equality: lists in order, mappings whatever their key order. */
export function sameJson(a: Json, b: Json): boolean {
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) {
    return a === b;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, i) => sameJson(value, b[i] as Json))
    );
  }
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) => Object.hasOwn(b, key) && sameJson(a[key] as Json, b[key] as Json)
    )
  );
}

function assetChanges(
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>
): Change["assets"] {
  const paths = new Set([...before.keys(), ...after.keys()]);
  const changes: Change["assets"] = [];
  for (const path of [...paths].sort(byCodeUnits)) {
    const was = before.get(path);
    const is = after.get(path);
    if (was === undefined) {
      changes.push({ op: "add", path });
    } else if (is === undefined) {
      changes.push({ op: "del", path });
    } else if (was !== is) {
      changes.push({ op: "mod", path });
    }
  }
  return changes;
}

function wordDiff(before: string, after: string): Diff {
  return diffWordsWithSpace(before, after).map(({ added, removed, value }) => ({
    op: opOf(added, removed),
    text: value,
  }));
}

function opOf(added: boolean, removed: boolean): Diff[number]["op"] {
  if (added) {
    return "ins";
  }
  return removed ? "del" : "same";
}

const NO_ASSETS: ReadonlyMap<string, string> = new Map();

/*
 * On a chain that keeps every rule, every dot a writing commit names is in
 * its snapshot (D1, R1 with G4, V2) and parses (W6). Moments are made only
 * for such a chain, so meeting anything else is a mistake in the caller.
 */

function present(dot: Dot | undefined, id: string): Dot {
  if (!dot) {
    throw new Error(`A moment names ${id}, which its commit does not hold.`);
  }
  return dot;
}

function readDot(dot: Dot, texts: Texts) {
  const parsed = texts.get(dot.text)?.parsed;
  if (!parsed?.ok) {
    throw new Error(`A moment reads ${dot.path}, which does not parse.`);
  }
  return parsed;
}
