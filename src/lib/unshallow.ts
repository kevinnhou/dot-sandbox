// Full history on a host that clones shallowly (VERSION_CONTROL.md §15.2). The
// build needs every commit and tree on the chain, and Vercel clones about ten
// commits unless `VERCEL_DEEP_CLONE=true` takes effect, which only third
// parties document. So a clone that is still shallow fetches the rest from the
// repository's public address, which needs no credentials. The owner and the
// repository come from the build's environment, never from the code, so the
// same code builds any copy of the repository.
import type { Git } from "./history/git";
import { GitError } from "./history/git";
import { HistoryError } from "./history/repository";

/**
 * Where to fetch the rest of the history from, if the environment says. The
 * fallback is off when `DOT_NO_UNSHALLOW` is set, so a deployment can show
 * what a shallow clone does without it.
 */
export function sourceOf(
  env: Readonly<Record<string, string | undefined>>
): string | undefined {
  const { DOT_NO_UNSHALLOW, VERCEL_GIT_REPO_OWNER, VERCEL_GIT_REPO_SLUG } = env;
  if (DOT_NO_UNSHALLOW || !(VERCEL_GIT_REPO_OWNER && VERCEL_GIT_REPO_SLUG)) {
    return;
  }
  return `https://github.com/${VERCEL_GIT_REPO_OWNER}/${VERCEL_GIT_REPO_SLUG}.git`;
}

/**
 * Makes a shallow clone complete by fetching the rest of its history from
 * `source`. With no source it does nothing, and the guard that every
 * extraction starts with then fails the build in plain words (§12.1). Whether
 * it fetched.
 */
export async function completeHistory(
  git: Git,
  source: string | undefined
): Promise<boolean> {
  const { stdout } = await git.run(["rev-parse", "--is-shallow-repository"]);
  if (stdout.trim() !== "true" || source === undefined) {
    return false;
  }
  try {
    await git.run(["fetch", "--quiet", "--unshallow", source]);
  } catch (error) {
    if (error instanceof GitError) {
      throw new HistoryError(
        `incomplete history: this clone is shallow, and fetching the rest from ${source} failed: ${error.message}`,
        { cause: error }
      );
    }
    throw error;
  }
  return true;
}
