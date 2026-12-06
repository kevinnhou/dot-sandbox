// PARSER_VERSION (VERSION_CONTROL.md §13) counts the changes to how history
// is read. Whenever parse, normalisation, edge extraction, fact extraction
// or diff output changes, or a package below changes version, add a reading
// at the top that names both packages; never edit one. Cached results carry
// the count, so a new reading makes every cache entry stale at once. Older
// readings name only what history was read with then.
const READINGS = [
  {
    reason: "Moments record word diffs, made with the diff package.",
    diff: "9.0.0",
    yaml: "2.9.1",
  },
  {
    reason:
      "Frontmatter has no tags, and every number keeps the value it is written with.",
    yaml: "2.9.1",
  },
  {
    reason:
      "Frontmatter nests at most 32 deep and repeated keys are found in one pass; tree modes are read as Git reads them.",
    yaml: "2.9.1",
  },
  { reason: "The first reader.", yaml: "2.9.1" },
] as const;

export const PARSER_VERSION = READINGS.length;

/**
 * The package versions history is read with: the newest reading. A test
 * fails if an installed one differs, so changing one means adding a reading.
 */
export const [READ_WITH] = READINGS;
