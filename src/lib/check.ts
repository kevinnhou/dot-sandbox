// Everything the build rejects (ARCHITECTURE.md §15.3): every commit on a
// chain against the history rules (VERSION_CONTROL.md §6–9), then the dots at
// its tip against the content rules. `bun dot check`, the Git hooks and, from
// Phase 7, the build all reach their verdict here, so they cannot disagree
// (VERSION_CONTROL.md T9).
import { checkContent } from "./content/check";
import { check } from "./history/check";
import { extract } from "./history/extract";
import type { Git } from "./history/git";
import type { Problem } from "./history/problems";
import { renderProblems } from "./history/problems";

export interface Verdict {
  /** The number of commits on the chain. */
  commits: number;
  /** The number of dots at the tip. */
  dots: number;
  /** Every problem: the history's, commit by commit, then the tip's content. */
  problems: Problem[];
  /** How long each stage took, in milliseconds, for the debug switch. */
  stages: { ms: number; name: string }[];
}

/** Checks the chain that ends at the commit `tip` names, or at HEAD. */
export async function checkChain(git: Git, tip?: string): Promise<Verdict> {
  const stages: Verdict["stages"] = [];
  const timed = async <T>(name: string, run: () => T | Promise<T>) => {
    const start = performance.now();
    const result = await run();
    stages.push({ ms: performance.now() - start, name });
    return result;
  };
  const extraction = await timed("read Git", () => extract(git, tip));
  const history = await timed("history rules", () => check(extraction));
  const content = await timed("content rules", () =>
    checkContent(extraction, history)
  );
  return {
    commits: extraction.chain.length,
    dots: history.snapshot.size,
    problems: [...history.problems, ...content],
    stages,
  };
}

/**
 * The verdict as text: one line when there is nothing wrong, which says that
 * only HEAD was checked, or else every problem and how to correct the commits
 * they are in.
 */
export function renderVerdict({ commits, dots, problems }: Verdict): string {
  if (problems.length === 0) {
    return commits === 0
      ? "No commits yet, so there is nothing to check."
      : `Checked HEAD, ${count(commits, "commit")} and ${count(dots, "dot")}: no problems. ${UNCOMMITTED}`;
  }
  const where = new Set(problems.map((problem) => problem.commit)).size;
  return [
    renderProblems(problems),
    `${count(problems.length, "problem")} in ${count(where, "commit")}. ${CORRECTING}`,
  ].join("\n\n");
}

/** History is what is committed, so edits not yet committed are not read. */
const UNCOMMITTED = "Changes not yet committed are not checked.";

/** How a problem is put right, which depends on whether it is published. */
const CORRECTING =
  "A commit that is not pushed yet can be amended, or rebased if it is further back. A commit on the remote's `main` is never rewritten: fix what HEAD holds in a new commit, and correct an earlier commit with an override (VERSION_CONTROL.md §9).";

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
