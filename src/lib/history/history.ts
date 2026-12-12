// history.json (VERSION_CONTROL.md §10): the public history of a chain that
// keeps every rule, and beside it each moment's word diffs in a file of its
// own. Nothing is derived from a chain the build rejects.
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import type { Checked } from "./check";
import type { Extraction } from "./extract";
import type { Diff, Id, Moment, Version } from "./moments";
import { diffsOf, momentOf } from "./moments";
import type { Finding } from "./reviews";
import { PARSER_VERSION } from "./version";
import { byCodeUnits } from "./wellformed";

export interface History {
  /** S(HEAD), by id. */
  dots: Record<Id, { path: string; version: Version }>;
  /** The findings at HEAD, in the order of §11.3. */
  findings: Finding[];
  head: string;
  /** Chain order, oldest first. */
  moments: Moment[];
  parser: number;
  /** ever(HEAD) \ ids(HEAD): non-empty only through §9.2. */
  removed: Id[];
  /** Each object of each dot, with the first chain commit holding it. */
  versions: Record<Id, { commit: string; version: Version }[]>;
}

/** Where the build writes what pages read, from the project's root. */
export const GENERATED = ".generated";

const HISTORY = "history.json";
const DIFFS = "diffs";

/**
 * The history of a chain that keeps every rule; undefined for any other
 * chain, and for an unborn HEAD, which has none.
 */
export function historyOf(
  extraction: Extraction,
  checked: Checked
): History | undefined {
  const head = extraction.chain.at(-1);
  const { findings } = checked;
  if (!(head && findings)) {
    return;
  }
  return {
    dots: Object.fromEntries(
      byId(checked.snapshot).map(([id, { object, path }]) => [
        id,
        { path, version: object },
      ])
    ),
    findings,
    head: head.sha,
    moments: checked.written.map((written) =>
      momentOf(written, extraction.texts)
    ),
    parser: PARSER_VERSION,
    removed: [...checked.ever]
      .filter((id) => !checked.snapshot.has(id))
      .sort(byCodeUnits),
    versions: Object.fromEntries(
      byId(checked.versions).map(([id, versions]) => [
        id,
        [...versions].map(([version, commit]) => ({ commit, version })),
      ])
    ),
  };
}

/** A map's entries in the code-unit order of their ids. */
function byId<T>(map: ReadonlyMap<string, T>): [string, T][] {
  return [...map].sort(([a], [b]) => byCodeUnits(a, b));
}

/**
 * Writes `history.json` to `dir`, and each moment's diffs to
 * `diffs/<sha>.json` beside it, and gives the history. For a chain that
 * breaks a rule it removes both and gives undefined, so what `dir` holds is
 * always the history of the chain last written, or nothing.
 *
 * Every file is written whole and then renamed into place. The diffs come
 * first and stale ones go last, so a reader of either history.json, the old
 * or the new, finds every diff it names.
 */
export async function writeHistory(
  dir: string,
  extraction: Extraction,
  checked: Checked
): Promise<History | undefined> {
  const history = historyOf(extraction, checked);
  const diffs = join(dir, DIFFS);
  if (!history) {
    await rm(join(dir, HISTORY), { force: true });
    await rm(diffs, { force: true, recursive: true });
    return;
  }
  await mkdir(diffs, { recursive: true });
  const names = new Set<string>();
  for (const written of checked.written) {
    const name = `${written.commit.sha}.json`;
    names.add(name);
    // biome-ignore lint/performance/noAwaitInLoops: one diff in memory at a time
    await replace(
      join(diffs, name),
      JSON.stringify(diffsOf(written, extraction.texts))
    );
  }
  await replace(join(dir, HISTORY), JSON.stringify(history));
  for (const name of await readdir(diffs)) {
    if (!names.has(name)) {
      // biome-ignore lint/performance/noAwaitInLoops: few, and only after a rewrite
      await rm(join(diffs, name), { force: true, recursive: true });
    }
  }
  return history;
}

/** Writes a file whole, then renames it into place. */
async function replace(path: string, text: string): Promise<void> {
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, text);
  await rename(temporary, path);
}

/**
 * What the build wrote, read back: the one way anything reads it, so the
 * names of the files stay in this module and the shape is the one the writer
 * used. A page never opens either file itself.
 *
 * It fails plainly where the build has not run, and where what it wrote was
 * read with another version of the readers than the running code's, whose
 * shape could differ.
 */
export async function readHistory(root: string): Promise<History> {
  const text = await readFile(join(root, GENERATED, HISTORY), "utf8").catch(
    () => {
      throw new Error(
        "There is no history: run `bun run build`, which checks it and writes it."
      );
    }
  );
  const history = JSON.parse(text) as History;
  if (history.parser !== PARSER_VERSION) {
    throw new Error(
      `${HISTORY} was written by reading ${history.parser}, and this code reads ${PARSER_VERSION}: run \`bun run build\` again.`
    );
  }
  return history;
}

const SHA = /^[0-9a-f]{40}$/u;

/** The word diffs of one moment, by dot; the commit is named by its full SHA. */
export async function readDiffs(
  root: string,
  sha: string
): Promise<Record<Id, Diff>> {
  if (!SHA.test(sha)) {
    throw new Error(`${sha} is not a commit's full SHA.`);
  }
  const text = await readFile(
    join(root, GENERATED, DIFFS, `${sha}.json`),
    "utf8"
  ).catch(() => {
    throw new Error(`There are no diffs for ${sha}: it is not a moment.`);
  });
  return JSON.parse(text) as Record<Id, Diff>;
}
