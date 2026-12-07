// Every Git process the history engine starts goes through here, so they can
// be counted: extraction starts the same number however long the history is
// (VERSION_CONTROL.md §12.1).
import { constants } from "node:buffer";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { spawn } from "node:child_process";

export interface GitOptions {
  /** The repository's working tree, or any folder inside it. */
  cwd: string;
  /** The environment for every Git process. Default: this process's. */
  env?: NodeJS.ProcessEnv;
}

export interface RunResult {
  code: number;
  stderr: string;
  stdout: string;
}

export type ObjectType = "blob" | "commit" | "tag" | "tree";

export interface GitObject {
  data: Uint8Array;
  type: ObjectType;
}

export interface ObjectReader {
  /** Stops the process once every read has been answered. */
  close: () => Promise<void>;
  /** An object by its full SHA, or `undefined` when the repository lacks it. */
  read: (sha: string) => Promise<GitObject | undefined>;
}

export interface Git {
  /** One `git cat-file --batch` process, which serves every object read. */
  objects: () => ObjectReader;
  /** Each Git process started so far, as its arguments, in order. */
  readonly processes: readonly string[];
  /**
   * Runs a Git command to completion. `answers` are the exit codes that
   * answer the question asked; any other is a GitError in Git's own words.
   */
  run: (args: string[], answers?: readonly number[]) => Promise<RunResult>;
}

/** Git failed in a way that is not a fact about the history. */
export class GitError extends Error {
  override name = "GitError";
}

const SHA1 = /^[0-9a-f]{40}$/u;
const DIGITS = /^\d+$/u;
const NEWLINE = 0x0a;

/** How a process ended, in words: an exit code, or the signal that killed it. */
function ending(code: number | null, signal: NodeJS.Signals | null): string {
  return code === null
    ? `killed by ${signal ?? "a signal"}`
    : `exit code ${code}`;
}

export function openGit({ cwd, env = process.env }: GitOptions): Git {
  const processes: string[] = [];
  // Git reads only what this clone holds, as stored: no replace refs and no
  // fetching of objects a partial clone lacks, which then count as missing
  // (VERSION_CONTROL.md §12.1).
  const gitEnv = {
    ...env,
    GIT_NO_LAZY_FETCH: "1",
    GIT_NO_REPLACE_OBJECTS: "1",
  };

  const start = (args: string[]): ChildProcessWithoutNullStreams => {
    processes.push(args.join(" "));
    return spawn("git", args, {
      cwd,
      env: gitEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });
  };

  const run = (args: string[], answers: readonly number[] = [0]) =>
    new Promise<RunResult>((resolve, reject) => {
      const child = start(args);
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
      child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
      child.on("error", (error) =>
        reject(new GitError(`git ${args.join(" ")}: ${error.message}`))
      );
      child.on("close", (exit, signal) => {
        // A process killed by a signal has no exit code, so it answers nothing.
        const code = exit ?? -1;
        const result = {
          code,
          stderr: Buffer.concat(stderr).toString(),
          stdout: Buffer.concat(stdout).toString(),
        };
        if (exit !== null && answers.includes(code)) {
          resolve(result);
        } else {
          reject(
            new GitError(
              `git ${args.join(" ")} failed (${ending(exit, signal)}): ${result.stderr.trim()}`
            )
          );
        }
      });
      child.stdin.end();
    });

  return {
    objects: () => openObjectReader(start(["cat-file", "--batch"])),
    processes,
    run,
  };
}

interface Waiting {
  reject: (error: Error) => void;
  resolve: (object: GitObject | undefined) => void;
  sha: string;
}

/**
 * Reads `cat-file --batch` answers: `<sha> <type> <size>\n<content>\n` or
 * `<sha> missing\n`, in the order asked (VERSION_CONTROL.md A4).
 */
function openObjectReader(child: ChildProcessWithoutNullStreams): ObjectReader {
  const waiting: Waiting[] = [];
  let header = "";
  let body:
    | { data: Buffer; filled: number; sha: string; type: ObjectType }
    | undefined;
  let afterBody = false;
  let failure: Error | undefined;
  let closing = false;
  let stderr = "";

  const fail = (error: Error) => {
    failure ??= error;
    for (const w of waiting.splice(0)) {
      w.reject(failure);
    }
  };

  const answer = (sha: string, object: GitObject | undefined) => {
    // Taken from the queue only once it matches, so that on a mismatch
    // `fail` rejects every read still waiting, this one included.
    if (waiting[0]?.sha !== sha) {
      fail(new GitError(`git cat-file answered ${sha} out of turn`));
      child.kill();
      return;
    }
    waiting.shift()?.resolve(object);
  };

  const onHeader = (line: string) => {
    const [sha = "", type = "", size = ""] = line.split(" ");
    if (type === "missing") {
      answer(sha, undefined);
      return;
    }
    if (!(isObjectType(type) && DIGITS.test(size))) {
      fail(new GitError(`git cat-file gave an unexpected answer: ${line}`));
      child.kill();
      return;
    }
    // An object is held whole in memory, and a buffer has a size limit.
    if (Number(size) > constants.MAX_LENGTH) {
      fail(
        new GitError(
          `${sha} is ${size} bytes, more than the object reader can hold (${constants.MAX_LENGTH})`
        )
      );
      child.kill();
      return;
    }
    const data = Buffer.allocUnsafe(Number(size));
    if (data.length === 0) {
      answer(sha, { data, type });
      afterBody = true;
      return;
    }
    body = { data, filled: 0, sha, type };
  };

  const read = (chunk: Buffer) => {
    let pos = 0;
    while (pos < chunk.length && !failure) {
      if (body) {
        const n = Math.min(body.data.length - body.filled, chunk.length - pos);
        chunk.copy(body.data, body.filled, pos, pos + n);
        body.filled += n;
        pos += n;
        if (body.filled === body.data.length) {
          const { data, sha, type } = body;
          body = undefined;
          afterBody = true;
          answer(sha, { data, type });
        }
      } else if (afterBody) {
        // The newline that ends every object's content.
        afterBody = false;
        pos += 1;
      } else {
        const end = chunk.indexOf(NEWLINE, pos);
        if (end === -1) {
          header += chunk.toString("latin1", pos);
          pos = chunk.length;
        } else {
          const line = header + chunk.toString("latin1", pos, end);
          header = "";
          pos = end + 1;
          onHeader(line);
        }
      }
    }
  };
  child.stdout.on("data", (chunk: Buffer) => {
    // Nothing thrown while reading may stop the reads being answered: an
    // exception in an event handler would leave them waiting for ever.
    try {
      read(chunk);
    } catch (error) {
      fail(
        new GitError(
          `git cat-file --batch: reading its answer failed: ${error instanceof Error ? error.message : String(error)}`
        )
      );
      child.kill();
    }
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  // Writing to a process that has exited; `close` below reports why.
  child.stdin.on("error", () => undefined);
  child.on("error", (error) =>
    fail(new GitError(`git cat-file --batch: ${error.message}`))
  );
  const exited = new Promise<void>((resolve) => {
    child.on("close", (code, signal) => {
      if (waiting.length > 0 || !closing) {
        fail(
          new GitError(
            `git cat-file --batch stopped (${ending(code, signal)}): ${stderr.trim()}`
          )
        );
      }
      resolve();
    });
  });

  return {
    close: () => {
      if (!closing) {
        closing = true;
        child.stdin.end();
      }
      return exited;
    },
    read: (sha) => {
      if (failure) {
        return Promise.reject(failure);
      }
      if (closing) {
        return Promise.reject(new GitError("the object reader is closed"));
      }
      if (!SHA1.test(sha)) {
        return Promise.reject(new GitError(`not a full SHA-1: ${sha}`));
      }
      return new Promise((resolve, reject) => {
        waiting.push({ reject, resolve, sha });
        child.stdin.write(`${sha}\n`);
      });
    },
  };
}

function isObjectType(type: string): type is ObjectType {
  return (
    type === "blob" || type === "commit" || type === "tag" || type === "tree"
  );
}
