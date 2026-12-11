// `bun run build` (VERSION_CONTROL.md §15.3, ARCHITECTURE.md §15.1): reach the
// verdict `bun dot check` does, write what pages read, then build the site.
// Vercel and CI run this, so a push that breaks a rule fails here and the live
// site stays as it was.
import { prepare } from "@/lib/build";
import { projectRoot } from "@/lib/check";
import { GitError } from "@/lib/history/git";
import { HistoryError } from "@/lib/history/repository";
import { NodeError, requireNode, runNext } from "./next";

const OK = 0;
const WRONG = 1;

async function main(): Promise<number> {
  const root = projectRoot(process.cwd());
  if (root === undefined) {
    console.error("[dot] This folder is not inside a Git repository.");
    return WRONG;
  }
  try {
    requireNode(root);
    const { report, verdict } = await prepare(root);
    if (verdict.problems.length > 0) {
      console.error(
        `[dot] The build is stopped: it would show a history that breaks a rule.\n\n${report}`
      );
      return WRONG;
    }
    console.log(report);
  } catch (error) {
    if (
      error instanceof HistoryError ||
      error instanceof GitError ||
      error instanceof NodeError
    ) {
      console.error(`[dot] ${error.message}`);
      return WRONG;
    }
    throw error;
  }
  return await runNext(root, ["build"]).done;
}

process.exitCode = (await main()) || OK;
