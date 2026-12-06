// What every command of the authoring CLI shares (ARCHITECTURE.md §18.2): the
// context it runs in, how it is declared, and the two ways it can decline.
import type { ParseArgsConfig } from "node:util";
import type { Verdict } from "@/lib/check";
import type { Caches } from "@/lib/history/cache";
import type { Git } from "@/lib/history/git";

/** Exit codes: everything is right, something is wrong, or the command is. */
export const OK = 0;
export const WRONG = 1;
export const MISUSED = 2;

/**
 * A command that declines to go ahead, having changed nothing. It is either
 * `misused`, typed wrongly, so that its usage follows the message, or
 * refused for a reason about the repository or the writing. The message is
 * in plain words and is all the author sees.
 */
export class Declined extends Error {
  override name = "Declined";
  readonly misused: boolean;

  constructor(message: string, misused: boolean, cause?: unknown) {
    super(message, { cause });
    this.misused = misused;
  }
}

/** The command was typed wrongly: the message says how. */
export const misuse = (message: string) => new Declined(message, true);

/** The command cannot go ahead, whatever was typed. */
export const refusal = (message: string, cause?: unknown) =>
  new Declined(message, false, cause);

/**
 * Asks the author a question, offering `fallback` as the answer to an empty
 * line. It exists only when a person is there to answer (stdin and stdout are
 * a terminal); every question can be answered by a flag instead
 * (ARCHITECTURE.md §18.4).
 */
export type Ask = (question: string, fallback?: string) => Promise<string>;

/** What a command works with. */
export interface Context {
  ask?: Ask;
  caches?: Caches;
  /** Checks a chain, keeping its verdict for the debug switch. */
  check: (tip?: string) => Promise<Verdict>;
  /**
   * Opens a file in the author's editor and waits until it is closed; absent
   * when there is no one to edit or no editor is set.
   */
  edit?: (path: string) => Promise<void>;
  git: Git;
  /** The working tree's top folder; absent for a repository without one. */
  root?: string;
  /** The date deferrals are compared with, `YYYY-MM-DD`. */
  today: string;
}

type Options = NonNullable<ParseArgsConfig["options"]>;

/** What `parseArgs` gives for options declared as `O`. */
export type Values<O extends Options> = {
  -readonly [K in keyof O]?: O[K] extends { type: "string"; multiple: true }
    ? string[]
    : O[K] extends { type: "string" }
      ? string
      : O[K] extends { type: "boolean"; multiple: true }
        ? boolean[]
        : boolean;
};

/** What `parseArgs` gives for options it was not told the names of. */
export interface Parsed {
  positionals: string[];
  values: Record<string, string | boolean | (string | boolean)[] | undefined>;
}

/** What a command is declared with: its input is typed by its own options. */
interface Spec<O extends Options> {
  name: string;
  /** What `parseArgs` is told; `--debug`, `--today` and `--help` are added. */
  options: O;
  /** Gives the exit code. Throws `misuse` or `refusal` to decline. */
  run: (
    context: Context,
    input: { positionals: string[]; values: Values<O> }
  ) => Promise<number>;
  /** One line for the list of commands. */
  summary: string;
  /** What `--help` prints, starting `Usage: bun dot <name>`. */
  usage: string;
}

export interface Command {
  name: string;
  options: Options;
  run: (context: Context, input: Parsed) => Promise<number>;
  summary: string;
  usage: string;
}

/** Declares a command, typing its input by the options it declares. */
export function defineCommand<const O extends Options>(spec: Spec<O>): Command {
  return spec as unknown as Command;
}
