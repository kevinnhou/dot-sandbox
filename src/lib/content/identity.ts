// What the body reader is, for its cache (VERSION_CONTROL.md §13): the
// identity of the history readers, whose `parse` gives it the body, and the
// source of this folder, with the installed versions of `yaml`, `diff` and
// `@mdx-js/mdx` and of all they depend on, where the parsing is done. A cache
// file made by any other reader is discarded whole.
import { HISTORY_SOURCE, identityOf } from "@/lib/history/identity";

let known: { value: string | undefined } | undefined;

/** Undefined where the sources are not on disk, which leaves no cache. */
export function bodyIdentity(): string | undefined {
  known ??= {
    value: identityOf(
      [HISTORY_SOURCE, import.meta.dirname],
      ["yaml", "diff", "@mdx-js/mdx"]
    ),
  };
  return known.value;
}
