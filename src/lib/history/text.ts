// Text rules shared by history (VERSION_CONTROL.md §5, §7.1).

/**
 * The whitespace characters (VERSION_CONTROL.md §5) as a character class:
 * the ones JavaScript's `\s` matched when this was written, listed so that a
 * Unicode update to the runtime cannot change how history is read. Patterns
 * that the spec writes with `\s` are built with this instead.
 */
export const SPACE =
  "[\\t\\n\\v\\f\\r \\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]";

/** One whitespace character. */
export const WHITESPACE = new RegExp(SPACE, "u");

/**
 * Whether a UTF-16 code unit is whitespace: the same set as WHITESPACE,
 * whose characters are all single code units, without a regular expression
 * per character.
 */
export function isWhitespace(code: number): boolean {
  return (
    (code >= 0x09 && code <= 0x0d) ||
    code === 0x20 ||
    code === 0xa0 ||
    code === 0x16_80 ||
    (code >= 0x20_00 && code <= 0x20_0a) ||
    code === 0x20_28 ||
    code === 0x20_29 ||
    code === 0x20_2f ||
    code === 0x20_5f ||
    code === 0x30_00 ||
    code === 0xfe_ff
  );
}

/**
 * Normalised text (VERSION_CONTROL.md §5): every maximal run of whitespace
 * becomes one space, with none at either end. CRLF needs no step of its own,
 * because both of its characters are whitespace.
 */
export function norm(text: string): string {
  const words: string[] = [];
  let start = -1;
  for (let i = 0; i <= text.length; i += 1) {
    const space = i === text.length || isWhitespace(text.charCodeAt(i));
    if (space && start !== -1) {
      words.push(text.slice(start, i));
      start = -1;
    } else if (!(space || start !== -1)) {
      start = i;
    }
  }
  return words.join(" ");
}

/** The line, counting from 1, that holds an offset into a text. */
export function lineOf(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i += 1) {
    if (text.charCodeAt(i) === NEWLINE) {
      line += 1;
    }
  }
  return line;
}

const NEWLINE = 0x0a;

/**
 * A commit message as rules see it (VERSION_CONTROL.md §7.1): CRLF becomes
 * LF, trailing whitespace is removed from each line and leading and trailing
 * blank lines are removed.
 */
export function normaliseMessage(message: string): string {
  const lines = message.replaceAll("\r\n", "\n").split("\n").map(trimEnd);
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start] === "") {
    start += 1;
  }
  while (end > start && lines[end - 1] === "") {
    end -= 1;
  }
  return lines.slice(start, end).join("\n");
}

/**
 * `line` without its trailing whitespace. A pattern anchored to the end
 * would retry from every start, so a long run of spaces mid-line would take
 * time growing with the square of its length; this scans once.
 */
function trimEnd(line: string): string {
  let end = line.length;
  while (end > 0 && isWhitespace(line.charCodeAt(end - 1))) {
    end -= 1;
  }
  return line.slice(0, end);
}

/**
 * The id pattern (VERSION_CONTROL.md §5): lowercase letters, digits and
 * single hyphens, starting with a letter, other than `index`.
 */
export const ID = /^(?!index$)[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

export function isId(text: string): boolean {
  return ID.test(text);
}

const UPPER = /[A-Z]+/gu;

/**
 * Text as a case-insensitive comparison sees it (VERSION_CONTROL.md §5): only
 * the letters A–Z fold, so no Unicode table in the runtime decides.
 */
export function foldCase(text: string): string {
  return text.replace(UPPER, (letters) => letters.toLowerCase());
}
