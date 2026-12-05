// The guards that run before any history is read (VERSION_CONTROL.md
// §12.1–12.2): SHA-1 objects, full history, and where the chain starts.
import type { Git, ObjectReader, ObjectType } from "./git";
import { GitError } from "./git";

/**
 * The repository cannot give a complete, trustworthy history. Unlike a rule
 * failure, no override can excuse it.
 */
export class HistoryError extends Error {
  override name = "HistoryError";
}

const UNBORN = 1;
const MISSING_REF = 2;

/**
 * The commit `HEAD` names, or `undefined` when `HEAD` is unborn, which gives
 * an empty chain. Throws HistoryError unless the repository uses SHA-1
 * objects and is not shallow.
 */
export async function findHead(git: Git): Promise<string | undefined> {
  // One process answers all three questions. An unborn HEAD exits 1 after
  // printing the first two answers.
  const args = [
    "rev-parse",
    "--show-object-format",
    "--is-shallow-repository",
    "--verify",
    "--quiet",
    "HEAD",
  ];
  const result = await git.run(args);
  if (result.code !== 0 && result.code !== UNBORN) {
    throw new GitError(`git ${args.join(" ")}: ${result.stderr.trim()}`);
  }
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
  return await confirmUnborn(git);
}

/**
 * rev-parse also exits 1 when HEAD's branch exists but is damaged, which must
 * not pass for an empty history. `show-ref --exists` (Git 2.43) exits 2 only
 * when the branch is truly absent.
 */
async function confirmUnborn(git: Git): Promise<undefined> {
  const symbolic = await git.run([
    "symbolic-ref",
    "--quiet",
    "--no-recurse",
    "HEAD",
  ]);
  const branch = symbolic.stdout.trim();
  if (symbolic.code !== 0 || !branch) {
    throw new HistoryError(
      "HEAD cannot be read: it names no commit and no branch"
    );
  }
  const exists = await git.run(["show-ref", "--exists", branch]);
  if (exists.code !== MISSING_REF) {
    throw new HistoryError(
      `HEAD cannot be read: its branch ${branch} exists but names no readable commit. ${exists.stderr.trim()}`
    );
  }
}

/**
 * An object that history needs. A missing one means the history is
 * incomplete (VERSION_CONTROL.md §12.2), which by A5 also catches a shallow
 * clone that the check in `findHead` missed.
 */
export async function requireObject(
  objects: ObjectReader,
  sha: string,
  type: ObjectType
): Promise<Uint8Array> {
  const object = await objects.read(sha);
  if (!object) {
    throw new HistoryError(
      `incomplete history: ${type} ${sha} is missing. A shallow clone lacks older commits; fetch the full history with \`git fetch --unshallow\`.`
    );
  }
  if (object.type !== type) {
    throw new HistoryError(
      `expected ${sha} to be a ${type}, but it is a ${object.type}`
    );
  }
  return object.data;
}
