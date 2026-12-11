// The guards that run before any history is read (VERSION_CONTROL.md
// §12.1–12.2): SHA-1 objects, full history, and where the chain starts.
import type { Git, ObjectReader, ObjectType } from "./git";

/**
 * The repository cannot give a complete, trustworthy history. Unlike a rule
 * failure, no override can excuse it.
 */
export class HistoryError extends Error {
  override name = "HistoryError";
}

/** `show-ref --exists`: the branch does not exist. */
const ABSENT = 2;

/**
 * The commit a chain ends at: the one `tip` names, such as a commit that
 * pre-push is given, or else `HEAD`'s. A tag gives the commit it names.
 * `undefined` when `HEAD` is unborn, which gives an empty chain. Throws
 * HistoryError unless the repository uses SHA-1 objects and is not shallow.
 */
export async function findTip(
  git: Git,
  tip?: string
): Promise<string | undefined> {
  // One process answers all three questions. A revision that does not
  // resolve exits 1 after printing the first two answers.
  const result = await git.run(
    [
      "rev-parse",
      "--show-object-format",
      "--is-shallow-repository",
      "--verify",
      "--quiet",
      tip === undefined ? "HEAD" : `${tip}^{commit}`,
    ],
    [0, 1]
  );
  const [format, shallow, head] = result.stdout.trim().split("\n");
  if (format !== "sha1") {
    throw new HistoryError(
      `the repository stores ${format} objects; [dot] reads only SHA-1 repositories (VERSION_CONTROL.md P3)`
    );
  }
  if (shallow !== "false") {
    throw new HistoryError(
      "incomplete history: this is a shallow clone, so older commits are missing. Fetch the full history with `git fetch --unshallow`."
    );
  }
  if (result.code === 0 && head) {
    return head;
  }
  if (tip !== undefined) {
    throw new HistoryError(
      `${tip} names no commit, so there is no chain to check`
    );
  }
  return await confirmUnborn(git);
}

/**
 * rev-parse also exits 1 when HEAD's branch exists but is damaged, which must
 * not pass for an empty history. `show-ref --exists` (Git 2.43) exits 2 only
 * when the branch is truly absent.
 */
async function confirmUnborn(git: Git): Promise<undefined> {
  const symbolic = await git.run(
    ["symbolic-ref", "--quiet", "--no-recurse", "HEAD"],
    [0, 1]
  );
  const branch = symbolic.stdout.trim();
  if (symbolic.code !== 0 || !branch) {
    throw new HistoryError(
      "HEAD cannot be read: it names no commit and no branch"
    );
  }
  const exists = await git.run(
    ["show-ref", "--exists", branch],
    [0, 1, ABSENT]
  );
  if (exists.code !== ABSENT) {
    throw new HistoryError(
      `HEAD cannot be read: its branch ${branch} exists but names no readable commit. ${exists.stderr.trim()}`
    );
  }
}

/**
 * An object that history needs. A missing one means the history is
 * incomplete (VERSION_CONTROL.md §12.2), whether the clone is shallow
 * (A5), partial or damaged: `cat-file` answers `missing` for an object it
 * cannot read, so the message names no one cause. `path` is where a tree
 * holds the object, for a caller that knows.
 */
export async function requireObject(
  objects: ObjectReader,
  sha: string,
  type: ObjectType,
  path?: string
): Promise<Uint8Array> {
  const object = await objects.read(sha);
  if (!object) {
    const held = path === undefined ? "" : ` (${path})`;
    throw new HistoryError(
      `incomplete history: ${type} ${sha}${held} is missing or unreadable in this clone. A shallow or partial clone lacks objects, and so does a damaged one: [dot] needs a full, undamaged clone. \`git cat-file -t ${sha}\` gives Git's reason, and \`git fsck\` checks the rest.`
    );
  }
  if (object.type !== type) {
    throw new HistoryError(
      `expected ${sha} to be a ${type}, but it is a ${object.type}`
    );
  }
  return object.data;
}
