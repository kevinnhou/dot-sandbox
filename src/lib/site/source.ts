// Where a page gets its dots (ARCHITECTURE.md §15.1). In a build, from what the
// build exported after it had checked them (`content.ts`). In development, from
// the working tree as it is, so that a dot being written shows at once, before
// it is committed, and is checked as the build would check it.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { analyse } from "@/lib/content/body";
import { bodyViolations, frontmatterViolations } from "@/lib/content/check";
import type { Dots } from "@/lib/content/links";
import { linkedDots } from "@/lib/content/links";
import { readEdges } from "@/lib/history/edges";
import { openGit } from "@/lib/history/git";
import type { History } from "@/lib/history/history";
import { GENERATED, readDiffs, readHistory } from "@/lib/history/history";
import type { Diff, Id } from "@/lib/history/moments";
import { parse } from "@/lib/history/parse";
import type { Violation } from "@/lib/history/problems";
import { malformed } from "@/lib/history/problems";
import type { Dot } from "@/lib/history/tree-dots";
import { textPath } from "@/lib/history/tree-dots";
import { byCodeUnits } from "@/lib/history/wellformed";
import { readWorkingTree } from "@/lib/working-tree";
import { components } from "@/mdx/components";
import type { Entry, Index } from "./content";
import { CONTENT, DOTS, FILES, INDEX, inside } from "./content";

export interface Source {
  /** Every file of every bundle, for the routes that serve them. */
  assets: () => Promise<{ id: string; path: string }[]>;
  /** The word diffs of one moment, by dot. */
  diffs: (sha: string) => Promise<Record<Id, Diff>>;
  /** What a body's addresses are checked against: the dots there are. */
  dots: () => Promise<Dots>;
  /** A dot by its id; undefined if there is none. */
  entry: (id: string) => Promise<Entry | undefined>;
  /** A file of a bundle; undefined if there is none. */
  file: (id: string, path: string) => Promise<Uint8Array | undefined>;
  /** What the build derived: moments, findings and each dot's versions. */
  history: () => Promise<History>;
  ids: () => Promise<string[]>;
  /** Every dot's frontmatter, files and links: what a page needs of the others. */
  index: () => Promise<Index>;
}

const registered = new Set(Object.keys(components));

/** The source for this process: the working tree while developing. */
export function site(root = process.cwd()): Source {
  return process.env.NODE_ENV === "development"
    ? workingTree(root)
    : exported(root);
}

/** What the build exported, read once. */
export function exported(root: string): Source {
  const dir = join(root, GENERATED, CONTENT);
  let index: Promise<Index> | undefined;
  let history: Promise<History> | undefined;
  const read = () => {
    index ??= readFile(join(dir, INDEX), "utf8").then(
      (text) => JSON.parse(text) as Index,
      () => {
        throw new Error(
          "There is no exported content: run `bun run build`, which checks the dots and writes it."
        );
      }
    );
    return index;
  };
  const dots: Source["dots"] = async () => {
    const { dots: known } = await read();
    return (id) => {
      const dot = Object.hasOwn(known, id) ? known[id] : undefined;
      return dot && { assets: new Set(dot.assets) };
    };
  };
  return {
    assets: async () =>
      Object.entries((await read()).dots).flatMap(([id, { assets }]) =>
        assets.map((path) => ({ id, path }))
      ),
    diffs: (sha) => readDiffs(root, sha),
    dots,
    entry: async (id) =>
      Object.hasOwn((await read()).dots, id)
        ? (JSON.parse(
            await readFile(join(dir, DOTS, `${id}.json`), "utf8")
          ) as Entry)
        : undefined,
    file: async (id, path) => {
      const known = (await read()).dots;
      if (!(Object.hasOwn(known, id) && known[id]?.assets.includes(path))) {
        return;
      }
      return await readFile(inside(join(dir, FILES, id), path));
    },
    history: () => {
      history ??= readHistory(root);
      return history;
    },
    index: read,
    ids: async () => Object.keys((await read()).dots),
  };
}

function explain(problems: readonly Violation[]) {
  if (problems.length > 0) {
    throw new Error(
      problems
        .map(({ fix, problem, rule }) => `${rule}  ${problem}\n    Fix: ${fix}`)
        .join("\n\n")
    );
  }
}

/**
 * The dots in the working tree, which is what Git would stage (VERSION_CONTROL.md
 * §5). Each scan opens its own Git handle: a handle keeps a record of every
 * process it starts, which a server that scans on every request would never
 * clear.
 */
async function scan(
  root: string,
  env?: NodeJS.ProcessEnv
): Promise<Map<string, Dot>> {
  const tree = await readWorkingTree(root, openGit({ cwd: root, env }));
  explain(tree.layoutProblems());
  const dots = new Map<string, Dot>();
  for (const id of tree.ids) {
    const [dot] = tree.candidates(id);
    if (dot) {
      dots.set(id, dot);
    }
  }
  return dots;
}

/**
 * The working tree, read each time it is asked, and checked as the build
 * would check it: a dot that breaks a content rule is an error here, saying
 * which, rather than a page that hides it. `env` is the environment for the
 * Git processes that say which files there are; by default this process's.
 */
export function workingTree(root: string, env?: NodeJS.ProcessEnv): Source {
  const scanned = () => scan(root, env);
  const lookup =
    (known: ReadonlyMap<string, Dot>): Dots =>
    (id) => {
      const dot = known.get(id);
      return dot && { assets: new Set(dot.assets.keys()) };
    };
  const dots: Source["dots"] = async () => lookup(await scanned());
  return {
    assets: async () =>
      [...(await scanned())].flatMap(([id, { assets }]) =>
        [...assets.keys()].sort(byCodeUnits).map((path) => ({ id, path }))
      ),
    // What the build derived is of the last commit, however the working tree
    // has changed since: `bun dev` writes it again after each commit.
    diffs: (sha) => readDiffs(root, sha),
    dots,
    entry: async (id) => {
      const known = await scanned();
      const dot = known.get(id);
      if (!dot) {
        return;
      }
      const parsed = parse(await readFile(join(root, textPath(dot))));
      if (!parsed.ok) {
        throw new Error(`${dot.path}: ${parsed.problem}`);
      }
      const entry: Entry = {
        assets: [...dot.assets.keys()].sort(byCodeUnits),
        body: parsed.body,
        bodyLine: parsed.bodyLine,
        bundle: dot.bundle,
        frontmatter: parsed.frontmatter,
        id,
        path: dot.path,
      };
      const edges = readEdges(parsed.frontmatter);
      explain([
        ...(edges.ok ? [] : [malformed.edgeShape(dot.path, id, edges.problem)]),
        ...frontmatterViolations(entry, entry.frontmatter),
        ...bodyViolations(
          entry,
          analyse(entry.body, entry.bodyLine),
          lookup(known),
          registered
        ),
      ]);
      return entry;
    },
    file: async (id, path) => {
      const dot = (await scanned()).get(id);
      if (!dot?.assets.has(path)) {
        return;
      }
      return await readFile(inside(join(root, dot.path), path));
    },
    history: () => readHistory(root),
    ids: async () => [...(await scanned()).keys()],
    // Each dot read as it is now, without the checks `entry` makes: a page
    // that shows one dot is where a broken one is refused.
    index: async () => {
      const known = await scanned();
      const found: Index["dots"] = {};
      for (const [id, dot] of known) {
        // biome-ignore lint/performance/noAwaitInLoops: one file at a time
        const parsed = parse(await readFile(join(root, textPath(dot))));
        if (!parsed.ok) {
          throw new Error(`${dot.path}: ${parsed.problem}`);
        }
        found[id] = {
          assets: [...dot.assets.keys()].sort(byCodeUnits),
          bundle: dot.bundle,
          frontmatter: parsed.frontmatter,
          links: linkedDots(
            analyse(parsed.body, parsed.bodyLine).links.map(({ url }) => url),
            { bundle: dot.bundle, id },
            lookup(known)
          ),
        };
      }
      return { dots: found };
    },
  };
}
