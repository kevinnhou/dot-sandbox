// Builds small Git repositories for tests. Every repository is made the same
// way on any machine: personal and system Git settings are ignored, and the
// identity, dates, branch name, line endings and letter case are fixed, with
// signing and hooks off (ROADMAP.md, engineering ground rules). The same
// steps therefore give the same commit SHAs everywhere.
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** The committer time of a repository's first commit: 2026-01-01T00:00:00Z. */
export const FIRST_COMMIT_TIME = Date.UTC(2026, 0, 1) / 1000;

/** Seconds between one commit and the next. */
export const COMMIT_INTERVAL = 60;

const settings: Record<string, string> = {
  "commit.gpgSign": "false",
  "core.autocrlf": "false",
  "core.hooksPath": "/dev/null",
  // `git init` turns this on where the file system ignores case, as macOS
  // does, and fast-import then merges `a.mdx` and `A.mdx` into one file.
  "core.ignoreCase": "false",
  "core.quotePath": "false",
  "gc.auto": "0",
  "init.defaultBranch": "main",
  "maintenance.auto": "false",
  "tag.gpgSign": "false",
  "user.email": "author@example.com",
  "user.name": "Test Author",
};

/**
 * An environment for Git that ignores the caller's Git variables (a hook sets
 * GIT_DIR and GIT_INDEX_FILE, for example) and every config file outside the
 * repository, and applies `settings` instead.
 */
export function gitEnv(home: string): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("GIT_")) {
      delete env[key];
    }
  }
  const keys = Object.keys(settings);
  Object.assign(env, {
    GIT_CONFIG_COUNT: String(keys.length),
    GIT_CONFIG_GLOBAL: join(home, "gitconfig"),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    HOME: home,
    LANG: "C",
    LC_ALL: "C",
    TZ: "UTC",
    XDG_CONFIG_HOME: join(home, "config"),
  });
  keys.forEach((key, i) => {
    env[`GIT_CONFIG_KEY_${i}`] = key;
    env[`GIT_CONFIG_VALUE_${i}`] = settings[key];
  });
  return env;
}

export interface TestRepo {
  /**
   * Stages every change and commits it with the message exactly as given.
   * The commit is dated COMMIT_INTERVAL seconds after `HEAD`, or at
   * FIRST_COMMIT_TIME when there is no `HEAD`. Returns the new commit's SHA.
   */
  commit: (message: string, options?: { allowEmpty?: boolean }) => string;
  /** The working tree. */
  readonly dir: string;
  /** The environment every Git command for this repository runs with. */
  readonly env: NodeJS.ProcessEnv;
  /** Runs Git in the working tree and returns its output; throws if it fails. */
  git: (args: string[], input?: string | Uint8Array) => string;
  /** Runs Git like `git`, returning its output as bytes. */
  gitBytes: (args: string[], input?: string | Uint8Array) => Buffer;
  /** Moves a file or folder in the working tree, creating the new folders. */
  move: (from: string, to: string) => void;
  /** Removes a file or folder from the working tree. */
  remove: (path: string) => void;
  /** The SHA a revision names, such as `HEAD~1` or `HEAD:dots/a.mdx`. */
  sha: (revision?: string) => string;
  /** Writes a file in the working tree, creating its folders. */
  write: (path: string, content: string | Uint8Array) => void;
  /** Deletes the repository. */
  [Symbol.dispose]: () => void;
}

export interface RepoOptions {
  /** The repository's object format. Default "sha1". */
  objectFormat?: "sha1" | "sha256";
}

/** A new, empty repository on `main`. */
export function createRepo(options: RepoOptions = {}): TestRepo {
  return makeRepo((git) =>
    git([
      "init",
      "--quiet",
      `--object-format=${options.objectFormat ?? "sha1"}`,
      ".",
    ])
  );
}

export interface CloneOptions {
  /** Make a shallow clone holding this many commits. */
  depth?: number;
  /** Make a partial clone, such as `blob:none`. */
  filter?: string;
}

/** A clone of the repository folder `source`, with `main` checked out. */
export function cloneRepo(
  source: string,
  { depth, filter }: CloneOptions = {}
): TestRepo {
  return makeRepo((git) => {
    // --no-local clones over Git's transport, as from a server, so that
    // --depth and --filter apply.
    const args = ["clone", "--quiet", "--no-local", "--branch", "main"];
    if (depth !== undefined) {
      args.push("--depth", String(depth));
    }
    if (filter !== undefined) {
      // The serving side ignores the caller's settings, so the one that
      // allows filters goes on its command line.
      args.push(
        `--filter=${filter}`,
        "--upload-pack=git -c uploadpack.allowFilter=true upload-pack"
      );
    }
    git([...args, source, "."]);
  });
}

function makeRepo(init: (git: TestRepo["git"]) => void): TestRepo {
  const root = mkdtempSync(join(tmpdir(), "dot-test-"));
  const home = join(root, "home");
  const dir = join(root, "repo");
  mkdirSync(home);
  mkdirSync(dir);
  const env = gitEnv(home);

  const run = (
    args: string[],
    input?: string | Uint8Array,
    extraEnv?: Record<string, string>
  ) =>
    spawnSync("git", args, {
      cwd: dir,
      env: extraEnv ? { ...env, ...extraEnv } : env,
      input: input ?? "",
    });

  const gitBytes = (
    args: string[],
    input?: string | Uint8Array,
    extraEnv?: Record<string, string>
  ) => {
    const result = run(args, input, extraEnv);
    if (result.status !== 0) {
      throw new Error(
        `git ${args.join(" ")} failed (${result.status}): ${result.stderr.toString()}`
      );
    }
    return result.stdout;
  };
  const git = (
    args: string[],
    input?: string | Uint8Array,
    extraEnv?: Record<string, string>
  ) => gitBytes(args, input, extraEnv).toString();

  const nextCommitTime = () => {
    const head = run(["log", "-1", "--format=%ct", "HEAD"]);
    return head.status === 0
      ? Number(head.stdout.toString()) + COMMIT_INTERVAL
      : FIRST_COMMIT_TIME;
  };

  init((args, input) => git(args, input));

  const path = (relative: string) => join(dir, relative);

  return {
    dir,
    env,
    git: (args, input) => git(args, input),
    gitBytes: (args, input) => gitBytes(args, input),
    write(file, content) {
      mkdirSync(dirname(path(file)), { recursive: true });
      writeFileSync(path(file), content);
    },
    remove(file) {
      rmSync(path(file), { recursive: true });
    },
    move(from, to) {
      mkdirSync(dirname(path(to)), { recursive: true });
      renameSync(path(from), path(to));
    },
    commit(message, options = {}) {
      git(["add", "--all"]);
      const date = `@${nextCommitTime()} +0000`;
      const args = [
        "commit",
        "--quiet",
        "--cleanup=verbatim",
        "--allow-empty-message",
        "--file=-",
      ];
      if (options.allowEmpty) {
        args.push("--allow-empty");
      }
      git(args, message, { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
      return git(["rev-parse", "HEAD"]).trim();
    },
    sha(revision = "HEAD") {
      return git(["rev-parse", "--verify", revision]).trim();
    },
    [Symbol.dispose]() {
      rmSync(root, { force: true, recursive: true });
    },
  };
}
