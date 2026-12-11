// What the build and the development server do before Next.js starts
// (VERSION_CONTROL.md §15.3, ARCHITECTURE.md §15.1): make the history
// complete, reach the same verdict `bun dot check` does, and, if the history
// keeps every rule, write what pages read. What pages read is one run's work
// or nothing: a run that does not finish, whether a rule is broken or a step
// fails, writes nothing and removes what an earlier run wrote.
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { Verdict } from "./check";
import { checkChain, openProjectCaches, renderVerdict } from "./check";
import { CACHE_DIR } from "./history/cache";
import { openGit } from "./history/git";
import type { History } from "./history/history";
import { GENERATED, writeHistory } from "./history/history";
import { CONTENT, writeContent } from "./site/content";
import { completeHistory, sourceOf } from "./unshallow";

export interface Prepared {
  /** Present when the history keeps every rule. */
  history?: History;
  /** The verdict as text, ready to print. */
  report: string;
  verdict: Verdict;
}

export async function prepare(
  root: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Prepared> {
  const generated = join(root, GENERATED);
  let written = false;
  try {
    const prepared = await generate(root, generated, env);
    written = prepared.history !== undefined;
    return prepared;
  } finally {
    if (!written) {
      await rm(generated, { force: true, recursive: true });
    }
  }
}

/** The run itself, which writes to `generated` only for a good history. */
async function generate(
  root: string,
  generated: string,
  env: NodeJS.ProcessEnv
): Promise<Prepared> {
  const git = openGit({ cwd: root, env });
  await completeHistory(git, sourceOf(env));
  const caches = await openProjectCaches(join(root, CACHE_DIR));
  const verdict = await checkChain(git, undefined, caches);
  if (verdict.problems.length > 0) {
    return { report: renderVerdict(verdict), verdict };
  }
  const history = await writeHistory(
    generated,
    verdict.extraction,
    verdict.history
  );
  await writeContent(
    join(generated, CONTENT),
    git,
    verdict.extraction,
    verdict.history.snapshot
  );
  return { history, report: renderVerdict(verdict), verdict };
}
