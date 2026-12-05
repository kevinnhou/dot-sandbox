// PARSER_VERSION (VERSION_CONTROL.md §13) counts the changes to how history
// is read. Whenever parse, normalisation, edge extraction, fact extraction
// or diff output changes, or a package below changes version, add a reading
// at the top; never edit one. Cached results carry the count, so a new
// reading makes every cache entry stale at once.
const READINGS = [{ reason: "The first reader.", yaml: "2.9.1" }] as const;

export const PARSER_VERSION = READINGS.length;

/**
 * The package versions history is read with: the newest reading. A test
 * fails if an installed one differs, so changing one means adding a reading.
 */
export const [READ_WITH] = READINGS;
