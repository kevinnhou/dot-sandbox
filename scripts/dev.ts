// `bun run dev` (VERSION_CONTROL.md §15.3): the history runs before Next.js
// starts and again whenever HEAD moves, which Git records by appending to
// `.git/logs/HEAD` for a commit, a checkout, a reset or a rebase alike. A
// history that breaks a rule is reported and the server stays up, because
// pages read the working tree here, so a dot being written shows before it is
// committed.
import { watch } from "node:fs";
import { join } from "node:path";
import { prepare } from "@/lib/build";
import { projectRoot } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import { NodeError, requireNode, runNext } from "./next";

/** Waits for a quiet moment, so a rebase's many writes make one run. */
const QUIET_MS = 200;

/** The address the server says it is on, once it has said so. */
const LOCAL = /Local:\s+(?<url>http\S+?)\s/u;

/**
 * With `dynamicParams = false` Next.js keeps the list of addresses it made
 * when it compiled the dot routes, and rebuilds it only after a request for
 * an address that is not on it. So a dot written while the server runs would
 * be a 404 on its first request. Asking for two addresses that no dot can
 * have, one for each route, makes it look again before anyone asks for the
 * dot.
 */
async function lookAgain(base: string): Promise<void> {
  await Promise.all(
    ["/-", "/-/again"].map((path) =>
      fetch(`${base}${path}`).catch(() => undefined)
    )
  );
}

async function report(root: string): Promise<void> {
  try {
    const { report: said, verdict } = await prepare(root);
    const problems = verdict.problems.length > 0;
    (problems ? console.error : console.log)(
      problems
        ? `[dot] The history breaks a rule, so no page is built from it yet.\n\n${said}`
        : `[dot] ${said}`
    );
  } catch (error) {
    console.error(`[dot] ${(error as Error).message}`);
  }
}

async function main(): Promise<number> {
  const root = projectRoot(process.cwd());
  if (root === undefined) {
    console.error("[dot] This folder is not inside a Git repository.");
    return 1;
  }
  try {
    requireNode(root);
  } catch (error) {
    if (error instanceof NodeError) {
      console.error(`[dot] ${error.message}`);
      return 1;
    }
    throw error;
  }
  await report(root);

  // Git's own answer to where the reflog is, so a linked worktree works too.
  const { stdout } = await openGit({ cwd: root }).run([
    "rev-parse",
    "--path-format=absolute",
    "--git-path",
    "logs/HEAD",
  ]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = Promise.resolve();
  const watcher = watch(stdout.trim(), () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      running = running.then(() => report(root));
    }, QUIET_MS);
  });

  // A dot added, moved or removed changes the routes' addresses. Writing to
  // one that is there changes none, and shows at once, as pages read the file.
  let base: string | undefined;
  const dots = watch(join(root, "dots"), { recursive: true }, (event) => {
    if (event === "rename" && base) {
      lookAgain(base).catch(() => undefined);
    }
  });
  const next = runNext(root, ["dev", ...process.argv.slice(2)], {
    onOutput: (text) => {
      base ??= LOCAL.exec(text)?.groups?.url;
    },
  });
  const stop = () => next.stop();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  const code = await next.done;
  watcher.close();
  dots.close();
  clearTimeout(timer);
  await running;
  return code;
}

process.exitCode = await main();
