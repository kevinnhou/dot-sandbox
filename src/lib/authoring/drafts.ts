// A dot the author has written but not yet committed (ARCHITECTURE.md §2.1):
// a file `<id>.mdx` or a bundle's folder `<id>/` anywhere under `dots/`, not
// in HEAD. `bun dot new` commits it as it is rather than writing its own.
import type { Git } from "@/lib/history/git";

export interface DraftDot {
  /** The file that holds the dot's text, from the top of the working tree. */
  path: string;
  /** What to stage: that file, or the whole folder of a bundle. */
  stage: string;
}

const BUNDLE_TEXT = "/index.mdx";

/**
 * The draft with this id: staged or not yet tracked, and not ignored. The
 * caller has ruled out an id that history used, so any such file is new.
 * Several files claim an id only when the tree is not well-formed (W5), and
 * the check would say so, so the first by path is taken.
 */
export async function findDraft(
  git: Git,
  id: string
): Promise<DraftDot | undefined> {
  const { stdout } = await git.run([
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "--full-name",
    "-z",
    "--",
    `:(top,glob)dots/**/${id}.mdx`,
    `:(top,glob)dots/**/${id}${BUNDLE_TEXT}`,
  ]);
  const [path] = stdout
    .split("\0")
    .filter((name) => name !== "")
    .sort();
  if (path === undefined) {
    return;
  }
  return {
    path,
    stage: path.endsWith(BUNDLE_TEXT)
      ? path.slice(0, -BUNDLE_TEXT.length)
      : path,
  };
}
