// Builds small Git repositories for tests. Every repository is made the same
// way on any machine: personal and system Git settings are ignored, and the
// identity, dates, branch name, line endings and letter case are fixed, with
// signing off and hooks off unless a test asks for this project's own
// (ARCHITECTURE.md §18.4). The same steps therefore give the
// same commit SHAs everywhere.
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** This project's root folder, from which tests run its hooks and CLI. */
export const PROJECT = join(import.meta.dirname, "..", "..");

/** The hooks `bun install` sets up for this project (VERSION_CONTROL.md §14). */
const HOOKS = ["post-commit", "post-rewrite", "pre-push"];

const SYMBOLIC = /^ref: (?<name>.+)$/u;
const OBJECT_NAME = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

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
 * repository, and applies `settings` instead. `hooks` is the folder Git runs
 * hooks from; by default it runs none.
 */
export function gitEnv(home: string, hooks = "/dev/null"): NodeJS.ProcessEnv {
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
    env[`GIT_CONFIG_VALUE_${i}`] =
      key === "core.hooksPath" ? hooks : settings[key];
  });
  return env;
}

/** What a Git command printed and how it exited. */
export interface GitResult {
  code: number;
  stderr: string;
  stdout: string;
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
  /** Runs Git in the working tree and gives what it printed, whatever its exit code. */
  run: (args: string[], input?: string | Uint8Array) => GitResult;
  /** The SHA a revision names, such as `HEAD~1` or `HEAD:dots/a.mdx`. */
  sha: (revision?: string) => string;
  /** Writes a file in the working tree, creating its folders. */
  write: (path: string, content: string | Uint8Array) => void;
  /** Deletes the repository. */
  [Symbol.dispose]: () => void;
}

export interface RepoOptions {
  /**
   * Run this project's hooks, `.githooks/post-commit`, `post-rewrite` and
   * `pre-push`, with `bun dot` running this project's CLI. Default false.
   */
  hooks?: boolean;
  /**
   * Git's `core.hooksPath`, as given, in place of `hooks`. A relative path
   * is read from each worktree's root, as this project's own is.
   */
  hooksPath?: string;
  /** The repository's object format. Default "sha1". */
  objectFormat?: "sha1" | "sha256";
  /**
   * The folder to make the repository's own folder in, in place of the
   * system's temporary one: a site built in it finds this project's
   * `node_modules` by looking upward from there.
   */
  parent?: string;
}

/** A new, empty repository on `main`. */
export function createRepo(options: RepoOptions = {}): TestRepo {
  return makeRepo(
    (git) =>
      git([
        "init",
        "--quiet",
        `--object-format=${options.objectFormat ?? "sha1"}`,
        ".",
      ]),
    options.hooksPath ?? options.hooks,
    options.parent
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

function makeRepo(
  init: (git: TestRepo["git"]) => void,
  hooks: boolean | string = false,
  parent: string = tmpdir()
): TestRepo {
  mkdirSync(parent, { recursive: true });
  const root = mkdtempSync(join(parent, "dot-test-"));
  const home = join(root, "home");
  const dir = join(root, "repo");
  mkdirSync(home);
  mkdirSync(dir);
  const env = gitEnv(home, hooksFolder(root, hooks));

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

  // Each commit the helper makes is dated COMMIT_INTERVAL after HEAD, so
  // the time of each is kept and HEAD is read from the files in `.git`,
  // which saves two Git processes per commit. Any other HEAD is asked for.
  const gitDir = join(dir, ".git");
  const times = new Map<string, number>();
  const nextCommitTime = () => {
    const known = times.get(readHead(gitDir) ?? "");
    if (known !== undefined) {
      return known + COMMIT_INTERVAL;
    }
    const head = run(["log", "-1", "--format=%ct", "HEAD"]);
    return head.status === 0
      ? Number(head.stdout.toString()) + COMMIT_INTERVAL
      : FIRST_COMMIT_TIME;
  };

  init((args, input) => git(args, input));
  // As in this project, whose `.gitignore` lists `/.next/`: the CLI keeps its
  // caches there (VERSION_CONTROL.md §13), and `git add --all` must not take
  // them, nor anything the build generates.
  const exclude = join(gitDir, "info", "exclude");
  ignore(exclude, "/.next/");
  // The build writes what pages read there (VERSION_CONTROL.md §15.3).
  ignore(exclude, "/.generated/");
  if (hooks === true) {
    linkProjectCli(dir, exclude);
  }

  const path = (relative: string) => join(dir, relative);

  return {
    dir,
    env,
    git: (args, input) => git(args, input),
    gitBytes: (args, input) => gitBytes(args, input),
    run(args, input) {
      const result = run(args, input);
      return {
        code: result.status ?? -1,
        stderr: result.stderr.toString(),
        stdout: result.stdout.toString(),
      };
    },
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
      const time = nextCommitTime();
      const date = `@${time} +0000`;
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
      const sha = readHead(gitDir) ?? git(["rev-parse", "HEAD"]).trim();
      times.set(sha, time);
      return sha;
    },
    sha(revision = "HEAD") {
      return git(["rev-parse", "--verify", revision]).trim();
    },
    [Symbol.dispose]() {
      rmSync(root, { force: true, recursive: true });
    },
  };
}

/** The folder Git runs hooks from, given as the options give it. */
function hooksFolder(root: string, hooks: boolean | string) {
  if (typeof hooks === "string") {
    return hooks;
  }
  return hooks ? installHooks(root) : undefined;
}

/**
 * A folder of links to this project's own hooks, which Git runs as they
 * are. It leaves out pre-commit, which formats this project's code.
 */
function installHooks(root: string): string {
  const hooks = join(root, "hooks");
  mkdirSync(hooks);
  for (const name of HOOKS) {
    symlinkSync(join(PROJECT, ".githooks", name), join(hooks, name));
  }
  return hooks;
}

/**
 * The commit `HEAD` names, read from the files in `gitDir` without starting
 * Git; undefined where they do not say, such as an unborn branch or a packed
 * ref, when Git is asked instead.
 */
function readHead(gitDir: string): string | undefined {
  try {
    const head = readFileSync(join(gitDir, "HEAD"), "utf8").trim();
    const ref = SYMBOLIC.exec(head)?.groups?.name;
    const sha = ref ? readFileSync(join(gitDir, ref), "utf8").trim() : head;
    return OBJECT_NAME.test(sha) ? sha : undefined;
  } catch {
    return undefined;
  }
}

/** Has Git leave the paths matching `pattern` out of `git add --all`. */
function ignore(exclude: string, pattern: string): void {
  mkdirSync(dirname(exclude), { recursive: true });
  appendFileSync(exclude, `${pattern}\n`);
}

/**
 * Makes `bun dot` in the repository run this project's CLI, as it does in
 * this project, through a `package.json` that Git ignores. Bun runs a script
 * from the folder holding the nearest `package.json`, so the file must be in
 * the repository itself.
 */
function linkProjectCli(dir: string, exclude: string): void {
  const cli = join(PROJECT, "scripts", "dot.ts");
  writeFileSync(
    join(dir, "package.json"),
    `${JSON.stringify({ private: true, scripts: { dot: `bun ${JSON.stringify(cli)}` } })}\n`
  );
  ignore(exclude, "/package.json");
}

/**
 * Writes personal Git settings into `home` that would change what Git
 * stores or prints, as someone's own settings might: another identity, line
 * endings and a filter that rewrite file contents, a different encoding and
 * branch name, signing that fails, colour, quoting and short SHAs. Tests set
 * HOME to `home` to show that neither test repositories nor the CLI depend
 * on settings like these.
 */
export function writeHostileSettings(home: string): void {
  const attributes = join(home, "attributes");
  writeFileSync(attributes, "* filter=shout\n");
  const config = [
    "[user]\n\tname = Someone Else\n\temail = else@example.com",
    `[core]\n\tautocrlf = true\n\teol = crlf\n\tattributesFile = ${attributes}\n\tquotePath = true\n\tabbrev = 4\n\tignoreCase = true\n\thooksPath = ${join(home, "no-hooks")}`,
    '[filter "shout"]\n\tclean = tr a-z A-Z\n\tsmudge = tr A-Z a-z',
    "[i18n]\n\tcommitEncoding = ISO-8859-1\n\tlogOutputEncoding = ISO-8859-1",
    "[init]\n\tdefaultBranch = trunk",
    "[commit]\n\tgpgSign = true\n\tcleanup = strip",
    "[gpg]\n\tprogram = false",
    "[color]\n\tui = always",
    "[log]\n\tshowSignature = true",
  ].join("\n");
  writeFileSync(join(home, ".gitconfig"), `${config}\n`);
  mkdirSync(join(home, ".config", "git"), { recursive: true });
  writeFileSync(join(home, ".config", "git", "config"), `${config}\n`);
}
