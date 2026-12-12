// The day a commit is on (VERSION_CONTROL.md §5): the calendar day by the
// offset its committer line records, which is the author's own day. A
// commit written at 09:00 at +11:00 is on that morning's date, not the night
// before's, and no clock or local setting is read, so every machine gives the
// same day.

const FIRST = -62_167_219_200_000; // 0000-01-01T00:00:00Z
const LAST = 253_402_300_799_999; // 9999-12-31T23:59:59.999Z

/**
 * `seconds` since the Unix epoch, `offset` minutes east of UTC, as
 * `YYYY-MM-DD`. A time outside years 0 to 9999 gives the nearest day in range,
 * so that a commit with an absurd date still has one.
 */
export function dayOf(seconds: number, offset: number): string {
  const ms = (seconds + offset * 60) * 1000;
  return new Date(Math.min(LAST, Math.max(FIRST, ms)))
    .toISOString()
    .slice(0, 10);
}
