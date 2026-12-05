// Text rules shared by history (VERSION_CONTROL.md §5, §7.1).

/**
 * One whitespace character (VERSION_CONTROL.md §5): the characters
 * JavaScript's `\s` matched when this was written, listed so that a Unicode
 * update to the runtime cannot change how history is read.
 */
export const WHITESPACE =
  /[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/u;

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
  while (end > 0 && WHITESPACE.test(line.charAt(end - 1))) {
    end -= 1;
  }
  return line.slice(0, end);
}
