// The day a commit is on (VERSION_CONTROL.md §5): the committer's own, by the
// offset the commit records.
import { describe, expect, test } from "bun:test";
import { decodeCommit } from "@/lib/history/commit";
import { dayOf } from "@/lib/history/day";

const SHA = "a".repeat(40);

const commitAt = (committer: string) =>
  new TextEncoder().encode(
    `tree ${SHA}\nauthor A <a@example.com> 0 +0000\ncommitter ${committer}\n\ndot: A\n`
  );

describe("the day a commit is on", () => {
  test("is the committer's own day, so a morning at +11:00 is not the night before", () => {
    const at = Date.UTC(2026, 11, 8, 22, 30) / 1000;
    expect(dayOf(at, 0)).toBe("2026-12-08");
    expect(dayOf(at, 11 * 60)).toBe("2026-12-09");
    expect(dayOf(at, -8 * 60)).toBe("2026-12-08");
    expect(dayOf(Date.UTC(2026, 11, 9, 1, 0) / 1000, -8 * 60)).toBe(
      "2026-12-08"
    );
  });

  test("moves by half and quarter hours too", () => {
    const at = Date.UTC(2026, 0, 1, 18, 29) / 1000;
    expect(dayOf(at, 330)).toBe("2026-01-01");
    expect(dayOf(at + 60, 330)).toBe("2026-01-02");
    const nepal = Date.UTC(2026, 0, 1, 18, 14) / 1000;
    expect(dayOf(nepal, 345)).toBe("2026-01-01");
    expect(dayOf(nepal + 60, 345)).toBe("2026-01-02");
  });

  test("gives a day in range for a time that is not a date", () => {
    expect(dayOf(Number.MAX_SAFE_INTEGER, 0)).toBe("9999-12-31");
    expect(dayOf(-Number.MAX_SAFE_INTEGER, 0)).toBe("0000-01-01");
  });

  test("is read from the committer line's own offset", () => {
    expect(
      decodeCommit(SHA, commitAt("A <a@example.com> 1767225660 +1100"))
        .committedOffset
    ).toBe(660);
    expect(
      decodeCommit(SHA, commitAt("A <a@example.com> 1767225660 -0830"))
        .committedOffset
    ).toBe(-510);
    expect(
      decodeCommit(SHA, commitAt("A <a@example.com> 1767225660 +0000"))
        .committedOffset
    ).toBe(0);
  });
});
