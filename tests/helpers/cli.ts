// Runs the authoring CLI in a test repository, as `bun dot` would.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { checkChain, projectCaches } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import type { Context } from "../../scripts/cli";
import type { TestRepo } from "./repo";
import { PROJECT } from "./repo";

export const CLI = join(PROJECT, "scripts", "dot.ts");

/** What a run printed and how it ended. */
export interface Ran {
  code: number | null;
  stderr: string;
  stdout: string;
}

/** Runs the CLI in the repository's working tree. */
export function dot(repo: TestRepo, ...args: string[]): Ran {
  return dotWith(repo, "", ...args);
}

/** Runs the CLI as Git runs a hook, with this on its standard input. */
export function dotWith(repo: TestRepo, input: string, ...args: string[]): Ran {
  return dotIn(repo, repo.env, input, ...args);
}

/** Runs the CLI with this environment and standard input. */
export function dotIn(
  repo: TestRepo,
  env: NodeJS.ProcessEnv,
  input: string,
  ...args: string[]
): Ran {
  return dotAt(repo.dir, env, input, ...args);
}

/** Runs the CLI from any folder, with this environment and standard input. */
export function dotAt(
  cwd: string,
  env: NodeJS.ProcessEnv,
  input: string,
  ...args: string[]
): Ran {
  const result = spawnSync("bun", [CLI, ...args], { cwd, env, input });
  return {
    code: result.status,
    stderr: result.stderr.toString(),
    stdout: result.stdout.toString(),
  };
}

/**
 * A context for running a command in-process in the repository, with
 * scripted answers in place of a terminal. `answers` are given in the order
 * the questions come, and each question asked is recorded in `asked`.
 */
export async function contextFor(
  repo: TestRepo,
  {
    answers = [],
    edit,
  }: {
    answers?: readonly string[];
    edit?: (path: string) => Promise<void>;
  } = {}
) {
  const git = openGit({ cwd: repo.dir, env: repo.env });
  const caches = await projectCaches(repo.dir);
  const asked: { fallback?: string; question: string }[] = [];
  const queue = [...answers];
  const context: Context = {
    ask: (question, fallback) => {
      asked.push({ fallback, question });
      const answer = queue.shift();
      return Promise.resolve(
        answer === undefined || answer === "" ? (fallback ?? "") : answer
      );
    },
    caches,
    check: (tip) => checkChain(git, tip, caches),
    edit,
    git,
    root: repo.dir,
    today: "2026-12-06",
  };
  return { asked, context };
}
