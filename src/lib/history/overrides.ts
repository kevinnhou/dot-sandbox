// Overrides (VERSION_CONTROL.md §9.1): corrections for published commits, in
// `vcs/overrides.json` as the commit being checked holds it. A missing file
// means there are none.
import { parseDocument } from "yaml";
import type { Json, JsonObject } from "./parse";
import { nestsTooDeep, repeatedKey } from "./parse";
import type { Violation } from "./problems";
import { invalid } from "./problems";
import { lineOf, norm, normaliseMessage } from "./text";
import type { Entry, ReadTree } from "./tree";
import { entryIn, isTree } from "./tree";

export interface Override {
  commit: string;
  /** The message to read instead of the commit's own, normalised (§7.1). */
  message?: string;
  note: string;
}

export interface Overrides {
  /** The overrides that apply, by the commit each names. */
  byCommit: ReadonlyMap<string, Override>;
  /** How the file breaks O1–O4, in the order found. */
  problems: readonly Violation[];
}

/** What the commit holds at `vcs/overrides.json`: a file, or another entry. */
export type OverridesFile = { bytes: Uint8Array } | { entry: Entry };

export const NO_OVERRIDES: Overrides = { byCommit: new Map(), problems: [] };

/** Reads the file from a commit's root tree; undefined when it is missing. */
export async function readOverridesFile(
  readTree: ReadTree,
  readBlob: (sha: string) => Promise<Uint8Array>,
  root: Uint8Array
): Promise<OverridesFile | undefined> {
  const folder = entryIn(root, "vcs");
  const entry =
    folder && isTree(folder)
      ? entryIn(await readTree(folder.sha), "overrides.json")
      : undefined;
  if (!entry) {
    return;
  }
  // A file is stored with mode 100644, or 100755 if it is executable.
  return entry.mode.startsWith("100")
    ? { bytes: await readBlob(entry.sha) }
    : { entry };
}

const KEYS = ["commit", "note", "message"];
const SHA1 = /^[0-9a-f]{40}$/u;
const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/**
 * The overrides a file gives, and how it breaks O1–O4. Every entry that
 * names a commit on the chain applies, the first if several name it, unless
 * its message is not text: so one build reports every problem at once.
 */
export function readOverrides(
  file: OverridesFile | undefined,
  chain: ReadonlySet<string>
): Overrides {
  if (!file) {
    return NO_OVERRIDES;
  }
  if ("entry" in file) {
    return {
      byCommit: new Map(),
      problems: [invalid.notAFile(file.entry.mode)],
    };
  }
  const list = readList(file.bytes);
  if (!Array.isArray(list)) {
    return { byCommit: new Map(), problems: [list] };
  }
  const byCommit = new Map<string, Override>();
  const entries = new Map<string, number>();
  const problems: Violation[] = [];
  list.forEach((item, i) => {
    const n = i + 1;
    if (!isObject(item)) {
      problems.push(invalid.entry(n, "object"));
      return;
    }
    problems.push(...entryForm(n, item));
    // Any of them may be missing, which O1 reports.
    const { commit, message, note }: Partial<JsonObject> = item;
    if (isText(note) && norm(note) === "") {
      problems.push(invalid.noNote(n));
    }
    const named = isText(commit)
      ? nameCommit(n, commit, chain, entries)
      : undefined;
    if (named) {
      problems.push(named);
    } else if (isText(commit) && (message === undefined || isText(message))) {
      byCommit.set(commit, {
        commit,
        message: message === undefined ? undefined : normaliseMessage(message),
        note: isText(note) ? note : "",
      });
    }
  });
  return { byCommit, problems };
}

/**
 * O2 and O3 for an entry's commit: on the chain, and named by no earlier
 * entry, which `entries` records.
 */
function nameCommit(
  n: number,
  commit: string,
  chain: ReadonlySet<string>,
  entries: Map<string, number>
): Violation | undefined {
  if (!(SHA1.test(commit) && chain.has(commit))) {
    return invalid.commit(n, commit, SHA1.test(commit));
  }
  const first = entries.get(commit);
  if (first !== undefined) {
    return invalid.twice(first, n, commit);
  }
  entries.set(commit, n);
}

/**
 * The file as a JSON list, or how it is not one. JSON.parse keeps the last of
 * two equal keys, so the `yaml` package, which reads any JSON, finds them,
 * within the same limit on nesting as parse (§5).
 */
function readList(bytes: Uint8Array): Json[] | Violation {
  let text: string;
  let value: Json;
  try {
    // ignoreBOM keeps a leading byte-order mark, which JSON does not allow.
    text = strict.decode(bytes);
  } catch {
    return invalid.unreadable("utf8");
  }
  try {
    value = JSON.parse(text);
  } catch {
    return invalid.unreadable("json");
  }
  const deep = nestsTooDeep(text);
  if (deep !== undefined) {
    return invalid.unreadable({ deep: lineOf(text, deep) });
  }
  const repeated = repeatedKey(
    parseDocument(text, { schema: "json", uniqueKeys: false, version: "1.2" })
      .contents
  );
  if (repeated) {
    return invalid.unreadable({
      repeated: lineOf(text, repeated.range?.[0] ?? 0),
    });
  }
  return Array.isArray(value) ? value : invalid.unreadable("list");
}

/** O1 for one entry: only known keys, `commit` and `note` present, all text. */
function entryForm(n: number, entry: JsonObject): Violation[] {
  const found: Violation[] = [];
  for (const key of Object.keys(entry)) {
    if (!KEYS.includes(key)) {
      found.push(invalid.entry(n, { unknown: key }));
    }
  }
  for (const key of KEYS) {
    if (!Object.hasOwn(entry, key)) {
      if (key !== "message") {
        found.push(invalid.entry(n, { missing: key }));
      }
    } else if (!isText(entry[key])) {
      found.push(invalid.entry(n, { notText: key }));
    }
  }
  return found;
}

/**
 * A string of Unicode text. JSON can escape half a character, as `\ud800`,
 * which no UTF-8 can hold.
 */
function isText(value: Json | undefined): value is string {
  return typeof value === "string" && value.isWellFormed();
}

function isObject(value: Json): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
