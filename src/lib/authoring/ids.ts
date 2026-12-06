// Proposing an id from a title (ARCHITECTURE.md §2.1): the id is the dot's
// name and its address, so it is short and plain. The author may always give
// another; history decides whether an id is free (VERSION_CONTROL.md D1).
import { isId } from "@/lib/history/text";

/** An id stops growing at the last whole word that fits in this many characters. */
export const MAX_ID_LENGTH = 40;

const MARKS = /\p{M}/gu;
const APOSTROPHES = /['‘’]/gu;
const NOT_WORD = /[^a-z0-9]+/u;
const LEADING_DIGITS = /^[0-9]/u;

/**
 * The id a title suggests: its words in lowercase letters and digits, joined
 * by hyphens, without accents or apostrophes (`isn't` is `isnt`), as many
 * whole words as fit in MAX_ID_LENGTH, and starting at the first word that
 * starts with a letter. `undefined` when the title has no such word, or its
 * words make only `index`, which is reserved.
 */
export function proposeId(title: string): string | undefined {
  const words = title
    .normalize("NFKD")
    .replace(MARKS, "")
    .replace(APOSTROPHES, "")
    .toLowerCase()
    .split(NOT_WORD)
    .filter((word) => word !== "");
  const first = words.findIndex((word) => !LEADING_DIGITS.test(word));
  if (first === -1) {
    return;
  }
  let id = "";
  for (const word of words.slice(first)) {
    const next = id === "" ? word : `${id}-${word}`;
    if (next.length > MAX_ID_LENGTH) {
      break;
    }
    id = next;
  }
  // The first word alone may be too long: cut it, since an id has to exist.
  id ||= (words[first] ?? "").slice(0, MAX_ID_LENGTH);
  return isId(id) ? id : undefined;
}
