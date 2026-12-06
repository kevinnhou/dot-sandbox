// The authoring CLI (ARCHITECTURE.md §18.2): reads the command line, opens
// the repository and hands the command what it works with. Each command is
// in `scripts/commands/`. `check` is also what the Git hooks run
// (VERSION_CONTROL.md §14).
import { parseArgs } from "node:util";
import type { ProjectCaches, Verdict } from "@/lib/check";
import { checkChain, projectCaches, projectRoot } from "@/lib/check";
import type { Git } from "@/lib/history/git";
import { GitError, openGit } from "@/lib/history/git";
import { HistoryError } from "@/lib/history/repository";
import { isCalendarDate } from "@/lib/history/rules";
import type { Command, Context, Values } from "./cli";
import { Declined, MISUSED, misuse, OK, WRONG } from "./cli";
import check from "./commands/check";
import find from "./commands/find";
import newDot from "./commands/new";
import review from "./commands/review";
import revise from "./commands/revise";
import revisit from "./commands/revisit";
import status from "./commands/status";
import { openEditor, openTerminal } from "./prompt";

/** In the order the list of commands shows them. */
const COMMANDS: readonly Command[] = [
  newDot,
  revise,
  revisit,
  review,
  status,
  find,
  check,
];

const OVERVIEW = `Usage: bun dot <command> [options]

Commands:
${COMMANDS.map(({ name, summary }) => `  ${name.padEnd(9)}${summary}`).join("\n")}

\`bun dot <command> --help\` says more about a command.`;

/** What every command takes, which the dispatcher reads for it. */
const COMMON = {
  debug: { type: "boolean" },
  help: { short: "h", type: "boolean" },
  today: { type: "string" },
} as const;

const COMMON_USAGE = `
Every command also takes:
  --today <date>  The date, YYYY-MM-DD, that deferrals are compared with;
                  otherwise DOT_TODAY, or the local date.
  --debug         Also print each Git process run, what the caches in
                  .next/cache/dot/ spared and how long each stage took.
  --help, -h      Print this.`;

const DATE = /^\d{4}-\d{2}-\d{2}$/u;

async function main(argv: string[]): Promise<number> {
  const [name, ...rest] = argv;
  if (name === undefined || name === "--help" || name === "-h") {
    const out = name === undefined ? console.error : console.log;
    out(OVERVIEW);
    return name === undefined ? MISUSED : OK;
  }
  const command = COMMANDS.find((candidate) => candidate.name === name);
  if (!command) {
    console.error(`There is no command ${name}.\n\n${OVERVIEW}`);
    return MISUSED;
  }

  let input: ReturnType<typeof parse>;
  try {
    input = parse(command, rest);
  } catch (error) {
    if (!(error instanceof Declined)) {
      throw error;
    }
    return misusedWith(command, error);
  }
  if (input.help) {
    console.log(`${command.usage}\n${COMMON_USAGE}`);
    return OK;
  }

  return await execute(command, input);
}

/** Opens the repository and runs the command in it, saying why it declined. */
async function execute(
  command: Command,
  input: ReturnType<typeof parse>
): Promise<number> {
  const git = openGit({ cwd: process.cwd() });
  if (!(await inRepository(git))) {
    console.error(
      "[dot] This folder is not inside a Git repository. Run `bun dot` from inside your [dot] project."
    );
    return MISUSED;
  }
  const caches = await projectCaches(process.cwd());
  const terminal = openTerminal();
  const verdicts: Verdict[] = [];
  const root = projectRoot(process.cwd());
  const context: Context = {
    ask: terminal?.ask,
    caches,
    check: async (tip) => {
      const verdict = await checkChain(git, tip, caches);
      verdicts.push(verdict);
      return verdict;
    },
    edit: root === undefined ? undefined : openEditor(root),
    git,
    root,
    today: input.today,
  };
  try {
    return await command.run(context, input);
  } catch (error) {
    if (error instanceof Declined) {
      if (error.misused) {
        return misusedWith(command, error);
      }
      console.error(`[dot] Nothing was changed: ${error.message}`);
      return WRONG;
    }
    if (error instanceof HistoryError || error instanceof GitError) {
      console.error(`[dot] ${error.message}`);
      return WRONG;
    }
    throw error;
  } finally {
    terminal?.close();
    if (input.debug) {
      console.error(debugReport(git, verdicts, caches));
    }
  }
}

/** Says what was typed wrongly, then how the command is used. */
function misusedWith(command: Command, error: Declined): number {
  console.error(`${error.message}\n\n${command.usage}\n${COMMON_USAGE}`);
  return MISUSED;
}

/**
 * A command's options, the common ones and today's date, or a misuse that
 * says what is wrong with them.
 */
function parse(command: Command, args: string[]) {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      args,
      options: { ...command.options, ...COMMON },
    });
  } catch (error) {
    throw misuse((error as Error).message);
  }
  const values = parsed.values as Values<typeof COMMON>;
  const today = values.today ?? process.env.DOT_TODAY ?? localDate();
  if (!(DATE.test(today) && isCalendarDate(today))) {
    throw misuse(
      `${values.today === undefined ? "DOT_TODAY" : "--today"} is ${today}, which is not a date written YYYY-MM-DD.`
    );
  }
  return {
    debug: values.debug ?? false,
    help: values.help ?? false,
    positionals: parsed.positionals,
    today,
    values: parsed.values,
  };
}

/**
 * Whether Git finds a repository from here. A folder with no `.git` above it
 * may still be a bare repository or be named by GIT_DIR, so Git is asked.
 */
async function inRepository(git: Git): Promise<boolean> {
  if (projectRoot(process.cwd()) !== undefined) {
    return true;
  }
  const { code } = await git.run(["rev-parse", "--git-dir"], [0, 128]);
  return code === 0;
}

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
  caches?: ProjectCaches
): string {
  const lines = [`Git processes: ${git.processes.length}`];
  for (const args of git.processes) {
    lines.push(`  git ${args}`);
  }
  if (caches) {
    for (const [name, { hits, misses }] of Object.entries({
      "bodies' uses": caches.analyses,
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
