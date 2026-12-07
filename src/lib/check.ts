// Everything the build rejects (ARCHITECTURE.md §15.3): every commit on a
// chain against the history rules (VERSION_CONTROL.md §6–9), then the dots at
// its tip against the content rules. `bun dot check`, the Git hooks and, from
// Phase 7, the build all reach their verdict here, so they cannot disagree
// (VERSION_CONTROL.md T9).
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Analysis } from "./content/body";
import { checkContent } from "./content/check";
import { bodyIdentity } from "./content/identity";
import type { Caches } from "./history/cache";
import { CACHE_DIR, Cache, openCaches } from "./history/cache";
import type { Checked, Unwritten } from "./history/check";
import { check } from "./history/check";
import type { Extraction } from "./history/extract";
import { extract } from "./history/extract";
import type { Git } from "./history/git";
import type { Problem } from "./history/problems";
import { code, list, renderProblems, SHORT_SHA } from "./history/problems";
import type { Finding } from "./history/reviews";
import { PARSER_VERSION } from "./history/version";

export interface Verdict {
  /** The number of commits on the chain. */
  commits: number;
  /** The number of dots at the tip. */
  dots: number;
  /** What was read from Git, for commands that look further than the verdict. */
  extraction: Extraction;
  /**
   * The findings at the tip, or undefined when there are problems: findings
   * are reported only when there is no problem to report (§14).
   */
  findings?: Finding[];
  /** The tip's SHA; absent when HEAD is unborn. */
  head?: string;
  /** What the history rules made of the chain: its snapshot, ids and findings. */
  history: Checked;
  /** Every problem: the history's, commit by commit, then the tip's content. */
  problems: Problem[];
  /** How long each stage took, in milliseconds, for the debug switch. */
  stages: { ms: number; name: string }[];
  /** The commits that changed dots without making a moment, in chain order. */
  unwritten: Unwritten[];
}

/**
 * What is kept between runs: what history is read as (VERSION_CONTROL.md §13)
 * and, beside it, what each dot's body was found to use, which the content
 * rules read (ARCHITECTURE.md §15.3). Like the first, the second can spare
 * work and never change a verdict.
 */
export interface ProjectCaches extends Caches {
  analyses: Cache<Analysis>;
}

/** The caches in `dir`, filled by the readers running now. */
export async function openProjectCaches(dir: string): Promise<ProjectCaches> {
  const fingerprint = bodyIdentity();
  const [history, analyses] = await Promise.all([
    openCaches(dir),
    fingerprint === undefined
      ? Cache.none<Analysis>()
      : Cache.open<Analysis>(join(dir, "bodies.json"), {
          fingerprint,
          parser: PARSER_VERSION,
        }),
  ]);
  return {
    ...history,
    analyses,
    save: async () => {
      await Promise.all([history.save(), analyses.save()]);
    },
  };
}

/**
 * The caches of the project that holds `cwd`, in `.next/cache/dot/` at its
 * root (VERSION_CONTROL.md §13): the nearest folder from `cwd` up that holds
 * a `.git`, a folder or the file of a linked worktree. None for a repository
 * without a working tree, which has no `.next/` to keep them in.
 */
export async function projectCaches(
  cwd: string
): Promise<ProjectCaches | undefined> {
  const root = projectRoot(cwd);
  return root === undefined
    ? undefined
    : await openProjectCaches(join(root, CACHE_DIR));
}

/**
 * The top folder of the working tree that holds `from`: the nearest one up
 * that has a `.git`. Undefined where there is none, as in a bare repository.
 */
export function projectRoot(from: string): string | undefined {
  for (let dir = from; ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) {
      return dir;
    }
    if (dirname(dir) === dir) {
      return;
    }
  }
}

/**
 * Checks the chain that ends at the commit `tip` names, or at HEAD. `caches`
 * only make it quicker: the verdict is the same without them (T7).
 */
export async function checkChain(
  git: Git,
  tip?: string,
  caches?: Caches | ProjectCaches
): Promise<Verdict> {
  const stages: Verdict["stages"] = [];
  const timed = async <T>(name: string, run: () => T | Promise<T>) => {
    const start = performance.now();
    const result = await run();
    stages.push({ ms: performance.now() - start, name });
    return result;
  };
  const extraction = await timed("read Git", () => extract(git, tip, caches));
  const history = await timed("history rules", () => check(extraction));
  const analyses = caches && "analyses" in caches ? caches.analyses : undefined;
  const content = await timed("content rules", () =>
    checkContent(extraction, history, { analyses })
  );
  await analyses?.save();
  const problems = [...history.problems, ...content];
  return {
    commits: extraction.chain.length,
    dots: history.snapshot.size,
    extraction,
    findings: problems.length === 0 ? history.findings : undefined,
    head: extraction.chain.at(-1)?.sha,
    history,
    problems,
    stages,
    unwritten: history.unwritten,
  };
}

/**
 * The verdict as text: one line when there is nothing wrong, which says that
 * only HEAD was checked, or else every problem and how to correct the commits
 * they are in.
 */
export function renderVerdict({
  commits,
  dots,
  findings = [],
  head,
  problems,
}: Verdict): string {
  if (problems.length === 0) {
    if (commits === 0) {
      return "No commits yet, so there is nothing to check.";
    }
    const counted = findings.filter((f) => !f.dependentWithdrawn);
    const deferred = counted.filter((f) => f.deferredUntil !== null).length;
    return [
      `Checked HEAD, ${count(commits, "commit")} and ${count(dots, "dot")}: no problems. ${UNCOMMITTED}`,
      ...(counted.length > 0
        ? [
            `${count(counted.length, "finding")} outstanding${deferred > 0 ? `, ${deferred} of them with a deferral on record` : ""}.`,
          ]
        : []),
    ].join("\n");
  }
  const where = new Set(problems.map((problem) => problem.commit)).size;
  return [
    renderProblems(problems, { tip: head }),
    `${count(problems.length, "problem")} in ${count(where, "commit")}. ${CORRECTING}`,
  ].join("\n\n");
}

/** History is what is committed, so edits not yet committed are not read. */
const UNCOMMITTED = "Changes not yet committed are not checked.";

/** How a commit that is not pushed yet is put right; each commit says the rest. */
const CORRECTING =
  "A commit that is not pushed yet is amended, or rebased if it is further back.";

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/**
 * What the reports after a commit add when nothing is wrong (§14.2), about
 * the commits in their window: those that change dots without making a
 * moment, the findings they made new, then the numbers outstanding and
 * deferred. A finding is deferred while `today` is before its date, and one
 * whose dependant is withdrawn is left out. Empty when there is nothing to
 * say.
 */
export function renderReport(
  { findings = [], unwritten }: Verdict,
  window: ReadonlySet<string>,
  today: string
): string {
  const blocks = unwritten
    .filter(({ sha }) => window.has(sha))
    .map(
      ({ ids, sha, subject }) =>
        `[dot] ${sha.slice(0, SHORT_SHA)} ${subject} changes ${list(ids)} but is not a writing commit, so it makes no moment.`
    );
  const counted = findings.filter((f) => !f.dependentWithdrawn);
  const hidden = (f: Finding) =>
    f.deferredUntil !== null && today < f.deferredUntil;
  const fresh = counted
    .filter((f) => window.has(f.since.sha) && !hidden(f))
    .sort(bySurface);
  if (fresh.length > 0) {
    blocks.push(
      [
        `[dot] ${fresh.length === 1 ? "A new finding" : "New findings"}:`,
        ...fresh.map((f) => `  ${renderFinding(f)}`),
        `  ${ANSWER}`,
      ].join("\n")
    );
  }
  if (counted.length > 0) {
    const later = counted.filter(hidden).length;
    blocks.push(
      `[dot] ${count(counted.length, "finding")} outstanding${later > 0 ? `, ${later} of them deferred until a later date` : ""}.`
    );
  }
  return blocks.join("\n");
}

/** How a finding is answered (VERSION_CONTROL.md §11.3). */
const ANSWER =
  "Answer each with a `revisit:` or `revise:` of the dependant that says `Checked:` or `Defer:` with the dot it relies on (VERSION_CONTROL.md §11.3).";

function renderFinding({
  dependent,
  target,
  type,
  withdrawn,
}: Finding): string {
  return withdrawn
    ? `${code(dependent)} ${type} ${code(target)}, which has been abandoned.`
    : `${code(dependent)} ${type} ${code(target)}, which has changed since ${code(dependent)} last looked at it.`;
}

/**
 * The order every surface lists findings in (ARCHITECTURE.md §8.6): withdrawn
 * targets first, `assumes` before `continues`, and otherwise as found.
 */
export function bySurface(a: Finding, b: Finding): number {
  return (
    Number(b.withdrawn) - Number(a.withdrawn) ||
    Number(a.type === "continues") - Number(b.type === "continues")
  );
}
