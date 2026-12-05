// What Git itself reports about a history, derived with plain Git commands
// that know nothing of the engine's bookkeeping. Tests compare the walk's
// facts and the fold's dots with it on every commit.
import { expect } from "bun:test";
import type { Extraction } from "@/lib/history/extract";
import { extract } from "@/lib/history/extract";
import type { Change } from "@/lib/history/facts";
import type { Dot, Folded } from "@/lib/history/fold";
import { fold } from "@/lib/history/fold";
import { openGit } from "@/lib/history/git";
import type { ChainCommit } from "@/lib/history/walk";
import type { TestRepo } from "./repo";

const ZERO = "0".repeat(40);
const TREE = "40000";
const RAW_LINE =
  /^:(?<oldMode>\d+) (?<newMode>\d+) (?<oldSha>\w+) (?<newSha>\w+) \w+\t(?<path>.*)$/u;
const LS_TREE_LINE = /^(?<mode>\d+) (?<type>\w+) (?<sha>\w+)\t(?<path>.*)$/u;
const LEADING_ZEROS = /^0+/u;

export const byString = (a: string, b: string) => (a < b ? -1 : Number(a > b));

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

/** The dots in a commit's tree by §5's definitions, straight from ls-tree. */
function dotsFromGit(repo: TestRepo, sha: string): Map<string, Plain> {
  const entries = new Map<string, { sha: string; type: string }>();
  for (const line of repo
    .git(["ls-tree", "-r", "-t", sha, "--", "dots"])
    .split("\n")) {
    const groups = LS_TREE_LINE.exec(line)?.groups;
    if (groups?.path.startsWith("dots/")) {
      entries.set(groups.path, { sha: groups.sha, type: groups.type });
    }
  }
  const bundles = [...entries.keys()].filter(
    (path) =>
      entries.get(path)?.type === "tree" && entries.has(`${path}/index.mdx`)
  );
  const inBundle = (path: string) =>
    bundles.some((b) => path.startsWith(`${b}/`));
  const found: [string, Plain][] = [];
  for (const path of bundles) {
    const assets: Record<string, string> = {};
    for (const [file, e] of entries) {
      if (
        file.startsWith(`${path}/`) &&
        e.type !== "tree" &&
        file !== `${path}/index.mdx`
      ) {
        assets[file.slice(path.length + 1)] = e.sha;
      }
    }
    found.push([
      path.slice(path.lastIndexOf("/") + 1),
      {
        assets,
        bundle: true,
        object: entries.get(path)?.sha ?? "",
        path,
        text: entries.get(`${path}/index.mdx`)?.sha ?? "",
      },
    ]);
  }
  for (const [path, e] of entries) {
    if (e.type !== "tree" && path.endsWith(".mdx") && !inBundle(path)) {
      const id = path.slice(path.lastIndexOf("/") + 1, -".mdx".length);
      found.push([
        id,
        { assets: {}, bundle: false, object: e.sha, path, text: e.sha },
      ]);
    }
  }
  // When ids repeat, the first path stands for the id, as in the fold.
  found.sort(([, a], [, b]) => byString(b.path, a.path));
  return new Map(found);
}

export interface FoldedStep {
  changed: Map<string, { after?: Plain; before?: Plain }>;
  duplicates: string[];
  sha: string;
  snapshot: Map<string, Plain>;
}

/**
 * Folds the repository's history and checks every commit's snapshot and
 * changes, and the versions and ids, against ls-tree.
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
      duplicates: [...step.duplicates],
      sha: step.commit.sha,
      snapshot: new Map(
        [...step.snapshot].map(([id, dot]) => [id, plain(dot)])
      ),
    });
  });

  let previous = new Map<string, Plain>();
  const versions = new Map<string, Map<string, string>>();
  for (const step of steps) {
    const expected = dotsFromGit(repo, step.sha);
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
    previous = expected;
  }
  expect(folded.versions).toEqual(versions);
  expect(folded.ever).toEqual(new Set(versions.keys()));
  return { extraction, folded, steps };
}
