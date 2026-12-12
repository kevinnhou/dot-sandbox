// PARSER_VERSION (VERSION_CONTROL.md §13) counts the changes to how history
// is read. Whenever parse, normalisation, edge extraction, fact extraction
// or diff output changes, or a package below changes version, add a reading
// at the top that names both packages and, from the fingerprint test's
// message, the readers' fingerprint; never edit one. Cached results carry
// the count, so a new reading makes every cache entry stale at once. Older
// readings name only what history was read with then.
const READINGS = [
  {
    reason:
      "A commit's facts hold the committer's offset from UTC, and a moment the day it is on.",
    diff: "9.0.0",
    fingerprint: "2c595bb2c8d31cd5ea888008aabdabff2c21266e",
    yaml: "2.9.1",
  },
  {
    reason:
      "Frontmatter holds data alone: comments and anchors are refused, as tags and aliases are, and no reading notes where one was.",
    diff: "9.0.0",
    fingerprint: "7294552d0d7cc0bf2211ec6f58401275b68431f5",
    yaml: "2.9.1",
  },
  {
    reason:
      "A dot's reading says where its frontmatter first has a comment or an anchor, which leave typed text out.",
    diff: "9.0.0",
    fingerprint: "5c105be74223164dea6004639ba925ecb10f88e9",
    yaml: "2.9.1",
  },
  {
    reason:
      "Flow sequence pairs count toward frontmatter's depth limit as the mappings they compose.",
    diff: "9.0.0",
    fingerprint: "320115a11d5f62df334f9c921f482a9ace4fc361",
    yaml: "2.9.1",
  },
  {
    reason:
      "A dot's reading says which line its body starts on, so that errors in the body can be placed from the top of the file.",
    diff: "9.0.0",
    fingerprint: "8ab2189858c356f0be06b84f965d90c9246701a6",
    yaml: "2.9.1",
  },
  {
    reason:
      "A commit's facts hold its tree, so that they can come from a cache.",
    diff: "9.0.0",
    fingerprint: "ed7b33af5838d22bee7608612a43926e0ea1a5b1",
    yaml: "2.9.1",
  },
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
 * What history is read with: the newest reading. A test fails if an installed
 * package differs from it, or the readers' fingerprint, so changing either
 * means adding a reading.
 */
export const [READ_WITH] = READINGS;
