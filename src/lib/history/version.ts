// PARSER_VERSION (VERSION_CONTROL.md §13). Increment it whenever parse,
// normalisation, edge extraction, fact extraction or diff output changes,
// including a change to the pinned `yaml` or `diff` version. Cached results
// carry it, so a new value makes every cache entry stale at once.
export const PARSER_VERSION = 1;

/**
 * The versions of the packages that decide how history is read, as they
 * were when PARSER_VERSION last changed. A test fails if an installed
 * version differs, so changing one cannot happen without incrementing it.
 */
export const READ_WITH = {
  yaml: "2.9.1",
} as const;
