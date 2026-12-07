// Commit messages (VERSION_CONTROL.md §7): the grammar, the trailers and the
// class of every commit. The message is already normalised (§7.1).
import { foldCase, isId, isWhitespace, normaliseMessage, SPACE } from "./text";

export const KINDS = ["dot", "revise", "revisit"] as const;

export type Kind = (typeof KINDS)[number];

/** The conventional types of code commits (§7.4). */
export const CODE_TYPES: ReadonlySet<string> = new Set([
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "fix",
  "perf",
  "refactor",
  "revert",
  "style",
  "test",
]);

/** The trailer keys a writing commit may have (§7.3); case matters. */
const KEYS = ["Dot", "Checked", "Defer", "Co-authored-by", "Signed-off-by"];

export interface Deferral {
  id: string;
  /** A date, `YYYY-MM-DD`, in that form but not yet known to exist (K4). */
  until: string;
}

/** A writing commit's message, read by the grammar (§7.2–7.3). */
export interface Editorial {
  /** Checked(c), in order. */
  checked: readonly string[];
  class: "editorial";
  /** Defer(c), in order. */
  deferred: readonly Deferral[];
  /** T(c): the `Dot` values, in order. */
  dots: readonly string[];
  /** Every paragraph between the subject and the trailers; may be empty. */
  reason: string;
  /** type(c): the subject's kind. */
  type: Kind;
}

export type Classification =
  | Editorial
  | { class: "non-editorial" }
  /** Why it is neither, in plain words, most basic first. */
  | { class: "rejected"; why: readonly string[] };

/** What a writing commit's message is made of (§7.2–7.3). */
export interface Draft {
  checked?: readonly string[];
  deferred?: readonly Deferral[];
  dots: readonly string[];
  /** Why. Its paragraphs are tidied to the grammar's one empty line. */
  reason?: string;
  /** The text after the kind on the subject line. */
  summary: string;
  type: Kind;
}

/**
 * The message the grammar reads back as `draft` (§7.2): the subject, the
 * reason if any, then the trailers as the final paragraph. It writes what it
 * is given and never judges it: a summary that runs over two lines, or a
 * reason with a `Dot:` line in it, comes out as the message the rules reject,
 * and the check that precedes every commit says why.
 */
export function compose({
  checked = [],
  deferred = [],
  dots,
  reason = "",
  summary,
  type,
}: Draft): string {
  const trailers = [
    ...dots.map((id) => `Dot: ${id}`),
    ...checked.map((id) => `Checked: ${id}`),
    ...deferred.map(({ id, until }) => `Defer: ${id} ${until}`),
  ];
  const paragraphs = [
    `${type}: ${summary.trim()}`,
    normaliseMessage(reason).replace(EMPTY_LINES, "\n\n"),
    trailers.join("\n"),
  ];
  return `${paragraphs.filter((paragraph) => paragraph !== "").join("\n\n")}\n`;
}

const EMPTY_LINES = /\n{3,}/gu;

const NON_EDITORIAL: Classification = { class: "non-editorial" };

/** §7.4's subject word: `/^\s*([A-Za-z]+)\s*:/`. */
const SUBJECT_WORD = new RegExp(`^${SPACE}*([A-Za-z]+)${SPACE}*:`, "u");
/** The original writing kinds reserve their scoped and marked spellings too. */
const MARKED_KIND = new RegExp(
  `^${SPACE}*(dot|revise|revisit)(?:\\([^()\\r\\n]*\\))?!?${SPACE}*:`,
  "u"
);
/** A line that names any trailer history reads, matched after folding case. */
const READ_LINE = new RegExp(`^${SPACE}*(dot|checked|defer)${SPACE}*:`, "u");
const KEY = /^[A-Za-z0-9-]+$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;

/**
 * The class of a commit (§7.4): editorial, non-editorial or rejected, from
 * its normalised message and whether that message was valid UTF-8 (§7.1).
 */
export function classify(message: string, isUtf8 = true): Classification {
  if (!isUtf8) {
    return near(message)
      ? { class: "rejected", why: ["the message is not valid UTF-8"] }
      : NON_EDITORIAL;
  }
  const read = readEditorial(message);
  if (read.class === "editorial") {
    return read;
  }
  return near(message) ? read : NON_EDITORIAL;
}

/**
 * near(c): a subject word outside the code types, a known writing kind with
 * a scope or marker, or any line that names a trailer history reads.
 */
function near(message: string): boolean {
  const lines = message.split("\n");
  const subject = lines[0] ?? "";
  const word = subjectWord(subject);
  return (
    (word !== undefined && !CODE_TYPES.has(word)) ||
    (word === undefined && MARKED_KIND.test(foldCase(subject))) ||
    lines.some((line) => READ_LINE.test(foldCase(line)))
  );
}

function subjectWord(subject: string): string | undefined {
  return SUBJECT_WORD.exec(subject)?.[1]?.toLowerCase();
}

interface Trailer {
  key: string;
  line: string;
  value: string;
}

/**
 * The message read as a writing commit (§7.2–7.4), or every reason it is
 * not one.
 */
function readEditorial(
  message: string
): Editorial | { class: "rejected"; why: readonly string[] } {
  const why: string[] = [];
  const lines = message.split("\n");
  const subject = lines[0] ?? "";
  const type = KINDS.find((kind) => subject.startsWith(`${kind}: `));
  const title = type ? subject.slice(type.length + 2) : "";
  if (!type || title === "" || isWhitespace(title.charCodeAt(0))) {
    why.push(subjectProblem(subject, lines));
  }

  // message = subject [ LF LF body ], with exactly one empty line between
  // paragraphs. A body that follows the subject directly is still read, so
  // that what it says can be reported too.
  const separated = lines.length === 1 || lines[1] === "";
  if (!separated) {
    why.push("the subject is one line, followed by an empty line");
  }
  if (lines.some((line, i) => line === "" && lines[i + 1] === "")) {
    why.push("paragraphs are separated by exactly one empty line");
  }
  const body = lines.slice(separated ? 2 : 1);

  // The final paragraph is the trailer block; the reason is what precedes it.
  const start = body.lastIndexOf("") + 1;
  const block = body.slice(start);
  const trailers = block.map(readTrailer);
  const stray = block.find((_, i) => trailers[i] === undefined);
  if (stray !== undefined) {
    why.push(
      `the last paragraph holds only trailers such as \`Dot: <id>\`, and \`${stray}\` is not one`
    );
  }
  const found = trailers.filter((t): t is Trailer => t !== undefined);
  why.push(...trailerProblems(found, body.slice(0, start)));

  if (!type || why.length > 0) {
    return { class: "rejected", why };
  }
  const values = (key: string) =>
    found.filter((t) => t.key === key).map((t) => t.value);
  return {
    checked: values("Checked"),
    class: "editorial",
    deferred: values("Defer").map((value) => {
      const [id = "", until = ""] = value.split(" ");
      return { id, until };
    }),
    dots: values("Dot"),
    reason: body.slice(0, Math.max(0, start - 1)).join("\n"),
    type,
  };
}

/** `Key: value`, with a value that starts with a character that is not whitespace. */
function readTrailer(line: string): Trailer | undefined {
  const colon = line.indexOf(": ");
  const key = line.slice(0, colon);
  const value = line.slice(colon + 2);
  if (
    colon === -1 ||
    !KEY.test(key) ||
    value === "" ||
    isWhitespace(value.charCodeAt(0))
  ) {
    return;
  }
  return { key, line, value };
}

/**
 * Conditions 2 and 3 of `editorial(c)` (§7.4): at least one `Dot`, only
 * known keys, and every line naming a trailer history reads is one, in the
 * block, with a value of the right form.
 */
function trailerProblems(
  trailers: readonly Trailer[],
  before: readonly string[]
): string[] {
  const why: string[] = [];
  if (!trailers.some((t) => t.key === "Dot")) {
    why.push("no `Dot:` trailer names the dot");
  }
  for (const { key, line, value } of trailers) {
    if (!KEYS.includes(key)) {
      const exact = KEYS.find((k) => foldCase(k) === foldCase(key));
      why.push(
        exact
          ? `trailer keys are case-sensitive: \`${line}\` should start \`${exact}:\``
          : `\`${key}\` is not a trailer a writing commit can have; those are ${KEYS.map((k) => `\`${k}\``).join(", ")}`
      );
    } else if ((key === "Dot" || key === "Checked") && !isId(value)) {
      why.push(`in \`${line}\`, \`${value}\` is not an id`);
    } else if (key === "Defer" && !isDeferral(value)) {
      why.push(
        `\`${line}\` should be an id, one space and a date: \`Defer: <id> YYYY-MM-DD\``
      );
    }
  }
  for (const line of before) {
    if (READ_LINE.test(foldCase(line))) {
      why.push(
        `\`${line}\` names a trailer outside the last paragraph, where history would not read it`
      );
    }
  }
  return why;
}

function isDeferral(value: string): boolean {
  const [id = "", until = "", ...rest] = value.split(" ");
  return rest.length === 0 && isId(id) && DATE.test(until);
}

/** Why a subject is not `kind: text`, for the message most likely meant. */
function subjectProblem(subject: string, lines: readonly string[]): string {
  const word = subjectWord(subject);
  const kind =
    KINDS.find((name) => name === word) ??
    MARKED_KIND.exec(foldCase(subject))?.[1];
  if (kind) {
    return `the subject starts with \`${kind}: \` exactly, in lowercase with one space, then the title`;
  }
  if (word !== undefined && !CODE_TYPES.has(word)) {
    return `\`${word}:\` is neither a writing kind (\`dot:\`, \`revise:\`, \`revisit:\`) nor a code type such as \`fix:\` or \`chore:\``;
  }
  const line = lines.find((l) => READ_LINE.test(foldCase(l))) ?? "";
  const key = READ_LINE.exec(foldCase(line))?.[1] ?? "dot";
  const shown = `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
  return `a \`${shown}:\` line needs a subject that starts \`dot:\`, \`revise:\` or \`revisit:\`${line === subject ? "" : `, not \`${subject}\``}`;
}
