// `bun dot check` (ARCHITECTURE.md §18.2): the build's checks on HEAD's chain.
// The Git hooks run it with `--hook <name>`, passing on the arguments and
// input Git gave them, and it reads them as that hook's protocol says
// (VERSION_CONTROL.md §14).
import { existsSync } from "node:fs";
import { text } from "node:stream/consumers";
import { renderReport, renderRuleCode, renderVerdict } from "@/lib/check";
import type { Git } from "@/lib/history/git";
import { GitError } from "@/lib/history/git";
import { HistoryError } from "@/lib/history/repository";
import type { Context } from "../cli";
import { defineCommand, misuse, OK, WRONG } from "../cli";

/**
 * A Git hook: reads what Git gave it and gives the hook's exit code. Only a
 * hook that `blocks` can stop what Git is doing; the others only report.
 */
interface Hook {
  blocks: boolean;
  run: (context: Context, args: readonly string[]) => Promise<number>;
}

/**
 * pre-push (§14.3): for each ref it is about to update, Git gives a line
 * `<local ref> <local sha> <remote ref> <remote sha>`. Each commit pushed is
 * checked with the overrides it holds, and any problem stops the push. A
 * deletion, whose local SHA is all zeros, pushes nothing to check. A line it
 * cannot read stops the push too: a gate that guessed would let it through.
 */
const prePush = async (context: Context) => {
  const input = await text(process.stdin);
  const refs = new Map<string, string[]>();
  for (const line of input.split("\n")) {
    if (line === "") {
      continue;
    }
    const [, sha = "", remoteRef = ""] = line.split(" ");
    if (!OBJECT_NAME.test(sha)) {
      console.error(
        `[dot] Push stopped: Git gave pre-push a line it cannot read: ${line}`
      );
      return WRONG;
    }
    if (!ZEROS.test(sha)) {
      refs.set(sha, [...(refs.get(sha) ?? []), shortRef(remoteRef)]);
    }
  }
  let code = OK;
  for (const [sha, names] of refs) {
    // biome-ignore lint/performance/noAwaitInLoops: one chain at a time keeps one object reader open at a time
    const verdict = await context.check(sha);
    if (verdict.problems.length > 0) {
      code = WRONG;
      console.error(
        `[dot] Push stopped: the build would reject ${names.join(" and ")}.\n\n${renderVerdict(verdict)}\n`
      );
    } else if (renderRuleCode(verdict) !== "") {
      // Not a reason to stop it: the rule code may be half edited for
      // something else. But the push is about to pass on rules the build
      // will not use.
      console.error(`${renderRuleCode(verdict)}\n`);
    }
  }
  return code;
};

/**
 * post-commit (§14.2): runs after every commit and cannot stop one, so it
 * only reports, about the commit just made. During a rebase it stays quiet:
 * post-rewrite reports once the rebase is done.
 */
const postCommit = async (context: Context) =>
  (await rebasing(context.git)) ? OK : await report(context);

/**
 * post-rewrite (§14.2): Git names what rewrote the commits, and gives a line
 * `<old sha> <new sha>` for each. After a rebase it reports, once, about the
 * new commits. After an amend post-commit has already reported.
 */
const postRewrite = async (context: Context, [kind]: readonly string[]) => {
  if (kind !== "rebase") {
    return OK;
  }
  const input = await text(process.stdin);
  const rewritten = input
    .split("\n")
    .map((line) => line.split(" ")[1] ?? "")
    .filter((sha) => sha !== "");
  return await report(context, new Set(rewritten));
};

const HOOKS: Record<string, Hook> = {
  "post-commit": { blocks: false, run: postCommit },
  "post-rewrite": { blocks: false, run: postRewrite },
  "pre-push": { blocks: true, run: prePush },
};

/**
 * An object name in either of Git's formats. A SHA-256 one is checked like
 * any other, and the check reports that the repository must use SHA-1.
 */
const OBJECT_NAME = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;
const ZEROS = /^0+$/u;
const BRANCH = /^refs\/heads\//u;

/** A ref as people name it: `main` rather than `refs/heads/main`. */
const shortRef = (ref: string) => ref.replace(BRANCH, "");

/**
 * Reports what the build would reject in HEAD's chain or, when nothing, what
 * the window of commits did that writing would not show, and never fails.
 * The window is the commit just made unless a rebase gives its own.
 */
async function report(
  context: Context,
  window?: ReadonlySet<string>
): Promise<number> {
  const verdict = await context.check();
  if (verdict.problems.length > 0) {
    console.error(
      `[dot] The build would reject this history.\n\n${renderVerdict(verdict)}\n`
    );
    return OK;
  }
  const said = [
    renderReport(
      verdict,
      window ?? new Set(verdict.head ? [verdict.head] : []),
      context.today
    ),
    renderRuleCode(verdict),
  ].filter((block) => block !== "");
  if (said.length > 0) {
    console.error(said.join("\n\n"));
  }
  return OK;
}

/**
 * Whether a rebase is under way. Git keeps a rebase's state in one of these
 * folders from its start until post-rewrite has run.
 */
async function rebasing(git: Git): Promise<boolean> {
  const { stdout } = await git.run([
    "rev-parse",
    "--git-path",
    "rebase-merge",
    "--git-path",
    "rebase-apply",
  ]);
  return stdout.split("\n").some((path) => path !== "" && existsSync(path));
}

export default defineCommand({
  name: "check",
  options: { hook: { type: "string" } },
  summary: "Run the build's checks on this repository's history",
  usage: `Usage: bun dot check [--hook <name> -- <argument>…]

Checks every commit on HEAD's chain against the history rules, and the dots
at HEAD against the content rules, as the build does. Changes not yet
committed are not checked. Exits 1 if anything is wrong. When nothing is,
it counts the findings outstanding, which never change the exit code. What
it reads from Git is kept in .next/cache/dot/, which makes it quicker and
never changes its verdict; deleting that folder is always safe.

  --hook <name>   Run as the Git hook pre-push, post-commit or post-rewrite,
                  with the arguments Git gave it after --.`,
  async run(context, { positionals, values }) {
    const hook = values.hook === undefined ? undefined : HOOKS[values.hook];
    if (values.hook !== undefined && !Object.hasOwn(HOOKS, values.hook)) {
      throw misuse(`There is no hook ${values.hook}.`);
    }
    if (values.hook === undefined && positionals.length > 0) {
      throw misuse(
        `check takes no arguments, but was given ${positionals[0]}.`
      );
    }
    try {
      if (hook) {
        return await hook.run(context, positionals);
      }
      const verdict = await context.check();
      console.log(renderVerdict(verdict));
      return verdict.problems.length > 0 ? WRONG : OK;
    } catch (error) {
      if (!(error instanceof HistoryError || error instanceof GitError)) {
        throw error;
      }
      console.error(`[dot] ${error.message}`);
      return hook && !hook.blocks ? OK : WRONG;
    }
  },
});
