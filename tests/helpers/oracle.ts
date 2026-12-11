// What Git itself reports about a history, derived with plain Git commands
// that know nothing of the engine's bookkeeping. Tests compare the walk's
// facts and the fold's dots with it on every commit.
import { expect } from "bun:test";
import type { Edge } from "@/lib/history/edges";
import type { Extraction } from "@/lib/history/extract";
import { extract } from "@/lib/history/extract";
import type { Change } from "@/lib/history/facts";
import type { Dot, Folded } from "@/lib/history/fold";
import { fold } from "@/lib/history/fold";
import { openGit } from "@/lib/history/git";
import type { Violation } from "@/lib/history/problems";
import { malformed } from "@/lib/history/problems";
import type { Reading } from "@/lib/history/reading";
import type { ChainCommit } from "@/lib/history/walk";
import { sortViolations } from "@/lib/history/wellformed";
import type { TestRepo } from "./repo";

const ZERO = "0".repeat(40);
const TREE = "40000";
const RAW_LINE =
  /^:(?<oldMode>\d+) (?<newMode>\d+) (?<oldSha>\w+) (?<newSha>\w+) \w+\t(?<path>.*)$/u;
const LS_TREE_ENTRY = /^(?<mode>\d+) (?<type>\w+) (?<sha>\w+)$/u;
const LEADING_ZEROS = /^0+/u;
const utf8 = new TextDecoder("utf-8", { fatal: true });

export const byString = (a: string, b: string) => (a < b ? -1 : Number(a > b));

// The id pattern and case folding as VERSION_CONTROL.md §5 states them,
// written out here rather than imported, so that a mistake in the engine's
// copy shows up as a disagreement instead of hiding on both sides.
const ID = /^(?!index$)[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const isId = (text: string) => ID.test(text);
const foldCase = (text: string) =>
  text.replace(/[A-Z]/gu, (letter) => letter.toLowerCase());

export const extractFrom = (repo: TestRepo) =>
  extract(openGit({ cwd: repo.dir, env: repo.env }));

const entry = (mode: string, sha: string) =>
  sha === ZERO ? null : { mode: mode.replace(LEADING_ZEROS, ""), sha };

/** Lies outside `dots/`: anything but the folder `dots` and what is in it. */
const outside = ({ from, to, path }: Change) =>
  path === "dots"
    ? [from, to].some((e) => e && e.mode !== TREE)
    : !path.startsWith("dots/");

/**
 * What Git reports as differing between each commit of a first-parent
 * chain and the commit before it, asked of one `diff-tree` process.
 */
function gitDiffs(repo: TestRepo, shas: string[]) {
  const raw = repo.git(
    [
      "diff-tree",
      "--stdin",
      "--always",
      "-r",
      "-t",
      "--raw",
      "--no-abbrev",
      "--no-renames",
      "--root",
    ],
    `${shas.map((sha, i) => (i === 0 ? sha : `${sha} ${shas[i - 1]}`)).join("\n")}\n`
  );
  // Each commit's lines follow a line naming it. A path whose type changes
  // is two lines; the facts give it one change.
  const byCommit = new Map<string, Map<string, Change>>();
  let byPath = new Map<string, Change>();
  for (const line of raw.split("\n")) {
    const groups = RAW_LINE.exec(line)?.groups;
    if (groups) {
      const { newMode, newSha, oldMode, oldSha, path } = groups;
      const change = byPath.get(path) ?? { from: null, path, to: null };
      change.from = change.from ?? entry(oldMode, oldSha);
      change.to = change.to ?? entry(newMode, newSha);
      byPath.set(path, change);
    } else if (line) {
      byPath = new Map();
      byCommit.set(line, byPath);
    }
  }
  return shas.map((sha) => {
    const all = [...(byCommit.get(sha) ?? []).values()];
    return {
      changes: all
        .filter((c) => c.path.startsWith("dots/"))
        .sort((a, b) => byString(a.path, b.path)),
      otherChanged: all.some(outside),
      sha,
    };
  });
}

/** The chain is Git's first-parent chain, and every commit's facts agree. */
export async function factsAgreeWithGit(
  repo: TestRepo
): Promise<ChainCommit[]> {
  const { chain } = await extractFrom(repo);
  const shas = repo
    .git(["rev-list", "--first-parent", "--reverse", "HEAD"])
    .trim()
    .split("\n")
    .filter(Boolean);
  expect(chain.map((c) => c.sha)).toEqual(shas);
  expect(
    chain.map(({ facts, sha }) => ({
      changes: facts.changes,
      otherChanged: facts.otherChanged,
      sha,
    }))
  ).toEqual(gitDiffs(repo, shas));
  return chain;
}

export interface Plain {
  assets: Record<string, string>;
  bundle: boolean;
  object: string;
  path: string;
  text: string;
}

const plain = (dot: Dot): Plain => ({
  assets: Object.fromEntries(dot.assets),
  bundle: dot.bundle,
  object: dot.object,
  path: dot.path,
  text: dot.text,
});

interface GitEntry {
  mode: string;
  sha: string;
  type: string;
}

/**
 * Every entry under `dots/` in a commit's tree, from `ls-tree -z`, with each
 * name that is not valid UTF-8 kept as NUL and its bytes read as Latin-1,
 * as §12.3 says.
 */
function entriesFromGit(repo: TestRepo, sha: string): Map<string, GitEntry> {
  // A commit's tree never changes, and each commit is asked about by several
  // checks, so Git is asked once.
  const known = trees.get(repo)?.get(sha);
  if (known) {
    return known;
  }
  const entries = new Map<string, GitEntry>();
  const out = repo.gitBytes(["ls-tree", "-r", "-t", "-z", sha, "--", "dots"]);
  for (let start = 0; start < out.length; ) {
    const end = out.indexOf(0, start);
    const record = out.subarray(start, end);
    start = end + 1;
    const tab = record.indexOf(0x09);
    const groups = LS_TREE_ENTRY.exec(record.subarray(0, tab).toString())
      ?.groups as GitEntry | undefined;
    const path = splitNames(record.subarray(tab + 1)).join("/");
    if (groups && path.startsWith("dots/")) {
      entries.set(path, {
        mode: groups.mode,
        sha: groups.sha,
        type: groups.type,
      });
    }
  }
  trees.set(repo, (trees.get(repo) ?? new Map()).set(sha, entries));
  return entries;
}

/** What Git said of each commit's tree, by repository. */
const trees = new WeakMap<TestRepo, Map<string, Map<string, GitEntry>>>();

function splitNames(path: Buffer): string[] {
  const names: string[] = [];
  for (let start = 0; start <= path.length; ) {
    const slash = path.indexOf(0x2f, start);
    const end = slash === -1 ? path.length : slash;
    const bytes = path.subarray(start, end);
    try {
      names.push(utf8.decode(bytes));
    } catch {
      names.push(`\0${bytes.toString("latin1")}`);
    }
    start = end + 1;
  }
  return names;
}

const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/"));
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** The bundles above a path, innermost first, by §5's definition. */
const bundlesAbove = (entries: Map<string, GitEntry>, path: string) => {
  const bundles: string[] = [];
  for (
    let folder = parentOf(path);
    folder !== "dots";
    folder = parentOf(folder)
  ) {
    if (entries.has(`${folder}/index.mdx`)) {
      bundles.push(folder);
    }
  }
  return bundles;
};

/** The dots in a tree by §5's definitions, each with its id. */
function dotsIn(entries: Map<string, GitEntry>): [string, Plain][] {
  const found: [string, Plain][] = [];
  for (const [path, e] of entries) {
    if (e.type === "tree" && entries.has(`${path}/index.mdx`)) {
      const assets: Record<string, string> = {};
      for (const [file, f] of entries) {
        if (
          file.startsWith(`${path}/`) &&
          f.type !== "tree" &&
          file !== `${path}/index.mdx`
        ) {
          assets[file.slice(path.length + 1)] = f.sha;
        }
      }
      found.push([
        nameOf(path),
        {
          assets,
          bundle: true,
          object: e.sha,
          path,
          text: entries.get(`${path}/index.mdx`)?.sha ?? "",
        },
      ]);
    } else if (
      e.type !== "tree" &&
      path.endsWith(".mdx") &&
      bundlesAbove(entries, path).length === 0
    ) {
      found.push([
        nameOf(path).slice(0, -".mdx".length),
        { assets: {}, bundle: false, object: e.sha, path, text: e.sha },
      ]);
    }
  }
  return found;
}

/** The dots in a commit's tree by §5's definitions, straight from ls-tree. */
function dotsFromGit(repo: TestRepo, sha: string): Map<string, Plain> {
  const found = dotsIn(entriesFromGit(repo, sha));
  // When ids repeat, the first path stands for the id, as in the fold.
  found.sort(([, a], [, b]) => byString(b.path, a.path));
  return new Map(found);
}

/**
 * How a commit's tree breaks §6, worked out from scratch with the same
 * wording as the fold. The loop W8 names depends on how it was found, so
 * only whether there is one is compared.
 */
export function malformedFromGit(
  repo: TestRepo,
  sha: string,
  extraction: Extraction
): Violation[] {
  const entries = entriesFromGit(repo, sha);
  return sortViolations([
    ...entryViolations(entries),
    ...caseViolations(entries),
    ...dotViolations(dotsIn(entries), extraction),
  ]);
}

/** W1, W2's encoding and W3 for files, entry by entry. */
function entryViolations(entries: Map<string, GitEntry>): Violation[] {
  const found: Violation[] = [];
  for (const [path, e] of entries) {
    const name = nameOf(path);
    if (e.type !== "tree" && e.mode !== "100644") {
      found.push(malformed.mode(path, e.mode));
    }
    if (name.startsWith("\0")) {
      found.push(malformed.encoding(path));
    }
    const placed = e.type === "tree" ? undefined : placeFile(entries, path);
    if (placed) {
      found.push(placed);
    }
  }
  return found;
}

function placeFile(
  entries: Map<string, GitEntry>,
  path: string
): Violation | undefined {
  const name = nameOf(path);
  const bundles = bundlesAbove(entries, path);
  const other = bundles.find(
    (b) => !(name === "index.mdx" && b === parentOf(path))
  );
  if (bundles.length === 0) {
    return name.endsWith(".mdx") ? undefined : malformed.stray(path);
  }
  if (name.endsWith(".mdx") && other) {
    return malformed.secondText(path, other);
  }
  return name === "index"
    ? malformed.indexFile(path, bundles[0] ?? "")
    : undefined;
}

/** W2: names in one folder that differ only in letter case. */
function caseViolations(entries: Map<string, GitEntry>): Violation[] {
  const byFold = new Map<string, string[]>();
  for (const path of entries.keys()) {
    const key = `${parentOf(path)}/${foldCase(nameOf(path))}`;
    byFold.set(key, [...(byFold.get(key) ?? []), path]);
  }
  return [...byFold.values()]
    .filter((paths) => paths.length > 1)
    .map((paths) => malformed.letterCase(paths.sort(byString)));
}

/** W3 for bundles, W4 to W8. */
function dotViolations(
  dots: [string, Plain][],
  extraction: Extraction
): Violation[] {
  const found: Violation[] = [];
  const ids = new Set(dots.map(([id]) => id));
  const loops = new Map<string, string[]>();
  for (const [id, dot] of dots) {
    found.push(...dotShape(dots, id, dot));
    const reading = extraction.texts.get(dot.text);
    const textProblem = reading
      ? readingViolation(dot, id, reading)
      : malformed.notAFile(dot.bundle ? `${dot.path}/index.mdx` : dot.path, id);
    if (textProblem) {
      found.push(textProblem);
    } else if (reading?.edges?.ok) {
      found.push(...edgeViolations(ids, id, reading.edges.edges, loops));
    }
  }
  if (hasLoop(loops)) {
    found.push({ ...malformed.cycle([]), ids: [], problem: "a loop" });
  }
  return found;
}

/** W3 for a bundle, W4 and W5. */
function dotShape(dots: [string, Plain][], id: string, dot: Plain) {
  const found: Violation[] = [];
  if (dot.bundle && Object.keys(dot.assets).length === 0) {
    found.push(malformed.noAsset(dot.path));
  }
  if (!isId(id)) {
    found.push(malformed.id(dot.path, id));
  }
  const paths = dots.filter(([other]) => other === id).map(([, d]) => d.path);
  if (paths.length > 1 && paths[0] === dot.path) {
    found.push(malformed.repeatedId(id, paths.sort(byString)));
  }
  return found;
}

/** W7 for a dot's edges; the `continues` edges that pass go into `loops`. */
function edgeViolations(
  ids: ReadonlySet<string>,
  id: string,
  edges: readonly Edge[],
  loops: Map<string, string[]>
): Violation[] {
  const found: Violation[] = [];
  for (const { target, type } of edges) {
    if (target === id) {
      found.push(malformed.selfEdge(id, type));
    } else if (!ids.has(target)) {
      found.push(malformed.missingTarget(id, type, target));
    } else if (type === "continues") {
      loops.set(id, [...(loops.get(id) ?? []), target]);
    }
  }
  return found;
}

function readingViolation(
  dot: Plain,
  id: string,
  reading: Reading
): Violation | undefined {
  if (!reading.parsed.ok) {
    return malformed.unreadable(dot.path, id, reading.parsed.problem);
  }
  if (reading.edges && !reading.edges.ok) {
    return malformed.edgeShape(dot.path, id, reading.edges.problem);
  }
}

/** Whether a graph has a loop, by removing nodes with no way out until none are left. */
function hasLoop(graph: Map<string, string[]>): boolean {
  const remaining = new Map(graph);
  for (let removed = true; removed; ) {
    removed = false;
    for (const [node, targets] of remaining) {
      if (targets.every((t) => !remaining.has(t))) {
        remaining.delete(node);
        removed = true;
      }
    }
  }
  return remaining.size > 0;
}

/** W8's loop, shown only as there being one, for comparison with malformedFromGit. */
const loopAsPresence = (violations: readonly Violation[]) =>
  violations.map((v) =>
    v.rule === "W8" ? { ...v, ids: [], problem: "a loop" } : v
  );

export interface FoldedStep {
  changed: Map<string, { after?: Plain; before?: Plain }>;
  malformed: readonly Violation[];
  sha: string;
  snapshot: Map<string, Plain>;
}

/**
 * Folds the repository's history and checks every commit's snapshot,
 * changes and well-formedness, and the versions and ids, against ls-tree,
 * with the overrides at HEAD applied.
 */
export async function foldAgreesWithGit(repo: TestRepo): Promise<{
  extraction: Extraction;
  folded: Folded;
  steps: FoldedStep[];
}> {
  const extraction = await extractFrom(repo);
  const steps: FoldedStep[] = [];
  const folded = fold(extraction, (step) => {
    steps.push({
      changed: new Map(
        [...step.changed].map(([id, { after, before }]) => [
          id,
          { after: after && plain(after), before: before && plain(before) },
        ])
      ),
      malformed: step.malformed,
      sha: step.commit.sha,
      snapshot: new Map(
        [...step.snapshot].map(([id, dot]) => [id, plain(dot)])
      ),
    });
  });

  let previous = new Map<string, Plain>();
  const versions = new Map<string, Map<string, string>>();
  for (const step of steps) {
    const broken = malformedFromGit(repo, step.sha, extraction);
    // An overridden commit that is not well-formed keeps its parent's
    // snapshot (§9.1); every other commit's is the dots in its tree.
    const held =
      extraction.overrides.byCommit.has(step.sha) && broken.length > 0;
    const expected = held ? previous : dotsFromGit(repo, step.sha);
    expect({ sha: step.sha, snapshot: step.snapshot }).toEqual({
      sha: step.sha,
      snapshot: expected,
    });
    const changed: FoldedStep["changed"] = new Map();
    for (const id of new Set([...previous.keys(), ...expected.keys()])) {
      const before = previous.get(id);
      const after = expected.get(id);
      if (before?.path !== after?.path || before?.object !== after?.object) {
        changed.set(id, { after, before });
      }
      if (after) {
        const seen = versions.get(id) ?? new Map<string, string>();
        seen.set(after.object, seen.get(after.object) ?? step.sha);
        versions.set(id, seen);
      }
    }
    expect({ changed: step.changed, sha: step.sha }).toEqual({
      changed,
      sha: step.sha,
    });
    expect({
      malformed: loopAsPresence(step.malformed),
      sha: step.sha,
    }).toEqual({ malformed: broken, sha: step.sha });
    previous = expected;
  }
  expect(folded.versions).toEqual(versions);
  expect(folded.ever).toEqual(new Set(versions.keys()));
  return { extraction, folded, steps };
}
