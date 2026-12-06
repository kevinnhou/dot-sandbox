// The authoring CLI (ARCHITECTURE.md §18.2). Its first command, `bun dot
// check`, checks HEAD's chain as the build does. The Git hooks run it with
// `--hook <name>`, passing on the arguments and input Git gave them, and it
// reads them as that hook's protocol says (VERSION_CONTROL.md §14).
import { existsSync } from "node:fs";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import type { Verdict } from "@/lib/check";
import {
  checkChain,
  projectCaches,
  renderReport,
  renderVerdict,
} from "@/lib/check";
import type { Caches } from "@/lib/history/cache";
import type { Git } from "@/lib/history/git";
import { GitError, openGit } from "@/lib/history/git";
import { HistoryError } from "@/lib/history/repository";
import { isCalendarDate } from "@/lib/history/rules";

const USAGE = `Usage: bun dot check [--debug] [--today <date>] [--hook <name> -- <argument>…]

Checks every commit on HEAD's chain against the history rules, and the dots
at HEAD against the content rules, as the build does. Changes not yet
committed are not checked. Exits 1 if anything is wrong. When nothing is,
it counts the findings outstanding, which never change the exit code. What
it reads from Git is kept in .next/cache/dot/, which makes it quicker and
never changes its verdict; deleting that folder is always safe.

  --hook <name>   Run as the Git hook pre-push, post-commit or post-rewrite,
                  with the arguments Git gave it after --.
  --today <date>  The date, YYYY-MM-DD, that the reports after a commit
                  compare deferrals with; otherwise DOT_TODAY, or the local
                  date.
  --debug         Also print each Git process run, what the caches in
                  .next/cache/dot/ spared and how long each stage took.`;

/** Exit codes: everything is right, something is wrong, or the command is. */
const OK = 0;
const WRONG = 1;
const MISUSED = 2;

/** What a command works with: the repository, and a way to check a chain. */
interface Run {
  /** Checks a chain, keeping its verdict for the debug switch. */
  check: (tip?: string) => Promise<Verdict>;
  git: Git;
  /** The date deferrals are compared with, `YYYY-MM-DD`. */
  today: string;
}

/**
 * A Git hook: reads what Git gave it and gives the hook's exit code. Only a
 * hook that `blocks` can stop what Git is doing; the others only report.
 */
interface Hook {
  blocks: boolean;
  run: (run: Run, args: readonly string[]) => Promise<number>;
}

/**
 * pre-push (§14.3): for each ref it is about to update, Git gives a line
 * `<local ref> <local sha> <remote ref> <remote sha>`. Each commit pushed is
 * checked with the overrides it holds, and any problem stops the push. A
 * deletion, whose local SHA is all zeros, pushes nothing to check. A line it
 * cannot read stops the push too: a gate that guessed would let it through.
 */
const prePush = async (run: Run) => {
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
    const verdict = await run.check(sha);
    if (verdict.problems.length > 0) {
      code = WRONG;
      console.error(
        `[dot] Push stopped: the build would reject ${names.join(" and ")}.\n\n${renderVerdict(verdict)}\n`
      );
    }
  }
  return code;
};

/**
 * post-commit (§14.2): runs after every commit and cannot stop one, so it
 * only reports, about the commit just made. During a rebase it stays quiet:
 * post-rewrite reports once the rebase is done.
 */
const postCommit = async (run: Run) =>
  (await rebasing(run.git)) ? OK : await report(run);

/**
 * post-rewrite (§14.2): Git names what rewrote the commits, and gives a line
 * `<old sha> <new sha>` for each. After a rebase it reports, once, about the
 * new commits. After an amend post-commit has already reported.
 */
const postRewrite = async (run: Run, [kind]: readonly string[]) => {
  if (kind !== "rebase") {
    return OK;
  }
  const input = await text(process.stdin);
  const rewritten = input
    .split("\n")
    .map((line) => line.split(" ")[1] ?? "")
    .filter((sha) => sha !== "");
  return await report(run, new Set(rewritten));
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
async function report(run: Run, window?: ReadonlySet<string>): Promise<number> {
  const verdict = await run.check();
  if (verdict.problems.length > 0) {
    console.error(
      `[dot] The build would reject this history.\n\n${renderVerdict(verdict)}\n`
    );
    return OK;
  }
  const said = renderReport(
    verdict,
    window ?? new Set(verdict.head ? [verdict.head] : []),
    run.today
  );
  if (said !== "") {
    console.error(said);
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

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command === "--help" || command === "-h") {
    console.log(USAGE);
    return OK;
  }
  let options: ReturnType<typeof parseCheck>;
  try {
    if (command !== "check") {
      throw new Error(
        command ? `There is no command ${command}.` : "Name a command."
      );
    }
    options = parseCheck(rest);
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    return MISUSED;
  }

  const git = openGit({ cwd: process.cwd() });
  const caches = await projectCaches(process.cwd());
  const verdicts: Verdict[] = [];
  const run: Run = {
    check: async (tip) => {
      const verdict = await checkChain(git, tip, caches);
      verdicts.push(verdict);
      return verdict;
    },
    git,
    today: options.today,
  };
  const hook = options.hook === undefined ? undefined : HOOKS[options.hook];
  try {
    if (hook) {
      return await hook.run(run, options.args);
    }
    const verdict = await run.check();
    console.log(renderVerdict(verdict));
    return verdict.problems.length > 0 ? WRONG : OK;
  } catch (error) {
    if (!(error instanceof HistoryError || error instanceof GitError)) {
      throw error;
    }
    console.error(`[dot] ${error.message}`);
    return hook && !hook.blocks ? OK : WRONG;
  } finally {
    if (options.debug) {
      console.error(debugReport(git, verdicts, caches));
    }
  }
}

/** The options of `check`, or an Error that says what is wrong with them. */
function parseCheck(args: string[]): {
  args: string[];
  debug: boolean;
  hook?: string;
  today: string;
} {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args,
    options: {
      debug: { type: "boolean" },
      hook: { type: "string" },
      today: { type: "string" },
    },
  });
  const today = values.today ?? process.env.DOT_TODAY ?? localDate();
  if (!(DATE.test(today) && isCalendarDate(today))) {
    throw new Error(
      `${values.today === undefined ? "DOT_TODAY" : "--today"} is ${today}, which is not a date written YYYY-MM-DD.`
    );
  }
  if (values.hook !== undefined && !Object.hasOwn(HOOKS, values.hook)) {
    throw new Error(`There is no hook ${values.hook}.`);
  }
  if (values.hook === undefined && positionals.length > 0) {
    throw new Error(
      `check takes no arguments, but was given ${positionals[0]}.`
    );
  }
  return {
    args: positionals,
    debug: values.debug ?? false,
    hook: values.hook,
    today,
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/u;

/** Today where this runs, as `YYYY-MM-DD`. */
function localDate(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/**
 * Each Git process run, how much the caches spared, then how long each stage
 * of each check took.
 */
function debugReport(
  git: Git,
  verdicts: readonly Verdict[],
  caches?: Caches
): string {
  const lines = [`Git processes: ${git.processes.length}`];
  for (const args of git.processes) {
    lines.push(`  git ${args}`);
  }
  if (caches) {
    for (const [name, { hits, misses }] of Object.entries({
      "commits' facts": caches.facts,
      "texts' readings": caches.blobs,
    })) {
      lines.push(`Cache, ${name}: ${hits} found, ${misses} computed`);
    }
  } else {
    lines.push("Caches: none, as this is not inside a working tree");
  }
  for (const { commits, stages } of verdicts) {
    lines.push(`Stages, for a chain of ${commits} commits:`);
    for (const { ms, name } of stages) {
      lines.push(
        `  ${name.padEnd(NAME_WIDTH)}${ms.toFixed(1).padStart(MS_WIDTH)} ms`
      );
    }
  }
  return lines.join("\n");
}

const NAME_WIDTH = 14;
const MS_WIDTH = 7;

process.exitCode = await main(process.argv.slice(2));
