// Talking to the author, only when there is one to talk to (stdin and stdout
// are a terminal). Every question a command asks can be answered with a flag
// instead, so nothing here is needed to run a command (ARCHITECTURE.md §18.4).
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import type { Ask } from "./cli";

export interface Terminal {
  ask: Ask;
  /** Lets the process end: an open prompt would keep it waiting for input. */
  close: () => void;
}

/**
 * A way to ask questions, or undefined when no one is there to answer. The
 * terminal is taken over only when the first question is asked, so a command
 * that asks nothing, a hook that Git ran from a terminal included, leaves it
 * alone.
 */
export function openTerminal(): Terminal | undefined {
  if (!(process.stdin.isTTY && process.stdout.isTTY)) {
    return;
  }
  let lines: ReturnType<typeof createInterface> | undefined;
  return {
    ask: async (question, fallback) => {
      lines ??= createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      const answer = await lines.question(
        fallback === undefined ? `${question} ` : `${question} [${fallback}] `
      );
      return answer.trim() === "" ? (fallback ?? "") : answer.trim();
    },
    close: () => lines?.close(),
  };
}

/**
 * A way to open a file in the author's editor, `$VISUAL` or else `$EDITOR`,
 * and wait for it to close. Undefined when no one is there or none is set.
 * The path is given from `cwd`, which keeps it free of spaces to quote.
 */
export function openEditor(
  cwd: string
): ((path: string) => Promise<void>) | undefined {
  const command = process.env.VISUAL || process.env.EDITOR;
  if (!(command && process.stdin.isTTY && process.stdout.isTTY)) {
    return;
  }
  return (path) =>
    new Promise((resolve, reject) => {
      // A shell, because the setting may carry arguments, as in `code --wait`.
      const child = spawn(`${command} ${path}`, {
        cwd,
        shell: true,
        stdio: "inherit",
      });
      child.on("error", reject);
      child.on("close", (code) =>
        code === 0
          ? resolve()
          : reject(new Error(`${command} stopped with exit code ${code}`))
      );
    });
}
