// Committing what the CLI composes (VERSION_CONTROL.md §14.1): the exact
// commit is checked first, and what is checked is what Git then commits. The
// commit is made once, as an object no branch names, so that the same
// function the build uses can read it as the tip of a chain; if it passes,
// `git commit` makes it for real, with the same parent, the same tree (what
// `git write-tree` gave for the index, which P5 keeps from changing) and the
// same message, verbatim. The commit Git made is then read back, because
// Git, and not the CLI, decides the parents, tree and message of what it
// makes: where they differ, the verdict is given on the commit that exists.
// So the CLI's verdict is the build's (T9).
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Verdict } from "@/lib/check";
import { checkChain, renderRuleCode } from "@/lib/check";
import type { Caches } from "@/lib/history/cache";
import { decodeCommit } from "@/lib/history/commit";
import type { Git } from "@/lib/history/git";
import { renderProblems, SHORT_SHA } from "@/lib/history/problems";
import { requireObject } from "@/lib/history/repository";

export interface Proposal {
  /** The message exactly as it is to be stored. */
  message: string;
  /**
   * Pathspecs, from the top of the working tree, to stage before checking,
   * as `git add --all` would. Whatever else is staged is committed too, and
   * the check then says so.
   */
  stage?: readonly string[];
}

export type Made =
  /**
   * Committed; `report` is what the hooks said on standard error. `differs`
   * names what Git made differently from the commit that was checked, as the
   * rules read it, and is empty when the two agree. When it is not, `verdict`
   * is the verdict on the commit Git made, and may hold problems.
   */
  | {
      committed: true;
      differs: readonly string[];
      report: string;
      sha: string;
      verdict: Verdict;
    }
  /** Not committed, and the index is as it was found. */
  | { committed: false; verdict: Verdict };

/**
 * Stages, checks and commits. A commit that breaks a rule is not made, and
 * the index goes back to what it held; so does one that Git refuses, such as
 * when a hook fails, and the refusal is thrown in Git's words. The index goes
 * back whatever else throws before the commit is made, `commit-tree` having
 * no author to use, or the check finding the history incomplete.
 */
export async function commitChecked(
  git: Git,
  caches: Caches | undefined,
  { message, stage = [] }: Proposal
): Promise<Made> {
  // The index as found, so that a failure can put it back. This is also
  // where an unmerged index is noticed, before anything is changed.
  const found = await tree(git);
  const folder = await mkdtemp(join(tmpdir(), "dot-message-"));
  let made = false;
  try {
    const file = join(folder, "message");
    await writeFile(file, message);
    if (stage.length > 0) {
      await git.run(["add", "--all", "--", ...stage.map(top)]);
    }
    const parent = await headOf(git);
    const candidate = (
      await git.run([
        "commit-tree",
        await tree(git),
        ...(parent ? ["-p", parent] : []),
        "-F",
        file,
      ])
    ).stdout.trim();
    const verdict = await checkChain(git, candidate, caches);
    if (verdict.problems.length > 0) {
      return { committed: false, verdict };
    }
    // --allow-empty: a revisit changes nothing, and the check has passed.
    const { stderr } = await git.run([
      "commit",
      "--quiet",
      "--allow-empty",
      "--cleanup=verbatim",
      "-F",
      file,
    ]);
    made = true;
    const sha = (await headOf(git)) ?? candidate;
    const differs = await differences(git, candidate, sha);
    return {
      committed: true,
      differs,
      report: stderr,
      sha,
      verdict:
        differs.length === 0 ? verdict : await checkChain(git, sha, caches),
    };
  } finally {
    await rm(folder, { force: true, recursive: true });
    if (!made) {
      await git.run(["read-tree", found]);
    }
  }
}

/**
 * What differs between the commit that was checked and the one Git made, in
 * the terms the rules read: the tree, the parents and the message. Dates and
 * a signature are not read by any rule.
 */
async function differences(
  git: Git,
  checked: string,
  made: string
): Promise<string[]> {
  if (checked === made) {
    return [];
  }
  const objects = git.objects();
  try {
    const [a, b] = await Promise.all(
      [checked, made].map(async (sha) =>
        decodeCommit(sha, await requireObject(objects, sha, "commit"))
      )
    );
    return [
      ...(a?.tree === b?.tree ? [] : ["its tree"]),
      ...(a?.parents.join(" ") === b?.parents.join(" ") ? [] : ["its parents"]),
      ...(a?.message === b?.message ? [] : ["its message"]),
    ];
  } finally {
    await objects.close();
  }
}

/** A pathspec that means the same from any folder of the working tree. */
const top = (path: string) => `:(top,literal)${path}`;

/** The tree of the index, as `git commit` would commit it. */
async function tree(git: Git): Promise<string> {
  return (await git.run(["write-tree"])).stdout.trim();
}

/** HEAD's commit, or undefined when the branch has none yet. */
async function headOf(git: Git): Promise<string | undefined> {
  const { stdout } = await git.run(
    ["rev-parse", "--verify", "--quiet", "HEAD"],
    [0, 1]
  );
  return stdout.trim() || undefined;
}

/**
 * Why a commit was not made, for a person: what was checked is a commit that
 * Git has not made, so its short SHA names nothing to look for.
 */
export function renderRefusal(verdict: Verdict): string {
  const { head, problems } = verdict;
  return [
    "[dot] Nothing was committed: the build would reject this commit.",
    renderProblems(problems, { tip: head, unmade: head }),
    renderRuleCode(verdict),
  ]
    .filter((block) => block !== "")
    .join("\n\n");
}

/**
 * What a person is told when Git made a commit other than the one checked:
 * which parts differ, and the verdict on the commit that exists.
 */
export function renderDifference({
  differs,
  sha,
  verdict,
}: {
  differs: readonly string[];
  sha: string;
  verdict: Verdict;
}): string {
  const short = sha.slice(0, SHORT_SHA);
  return [
    `[dot] Git made a different commit from the one that was checked: ${differs.join(" and ")} differ. A merge in progress, a hook or a Git setting decided them, so the check above was of another commit.`,
    verdict.problems.length === 0
      ? `The commit Git made, ${short}, passes the rules.`
      : `The commit Git made, ${short}, breaks the rules:\n\n${renderProblems(verdict.problems, { tip: sha })}`,
  ].join("\n\n");
}
