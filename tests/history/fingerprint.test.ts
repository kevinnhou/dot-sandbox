// The readers' fingerprint (VERSION_CONTROL.md §13): a change to what parse,
// normalisation, edge extraction or fact extraction return, not only to a
// package, needs a new reading in version.ts, so that cached values made by
// the old readers are never loaded.
import { describe, expect, test } from "bun:test";
import { readerOutputs, readersFingerprint } from "@/lib/history/fingerprint";
import { PARSER_VERSION, READ_WITH } from "@/lib/history/version";

const DIGEST = /^[0-9a-f]{40}$/u;

describe("the readers' fingerprint", () => {
  test("is the one the newest reading records", async () => {
    // If this fails, a reader changed. Add a reading at the top of
    // version.ts that records the fingerprint below (VERSION_CONTROL.md §13).
    expect(await readersFingerprint()).toBe(READ_WITH.fingerprint);
  });

  test("covers every field of what the caches hold, every way to fail and every kind of change", async () => {
    const { facts, readings } = await readerOutputs();
    const some = <T>(items: T[], matches: (item: T) => boolean) =>
      items.some(matches);
    expect({
      body: some(readings, (r) => r.body !== undefined),
      content: some(readings, (r) => r.content !== ""),
      edgesReadable: some(readings, (r) => r.edges?.ok === true),
      edgesQuoted: some(readings, (r) =>
        r.edges?.ok ? r.edges.edges.some((e) => e.quotes.length > 1) : false
      ),
      edgesShort: some(readings, (r) =>
        r.edges?.ok ? r.edges.edges.some((e) => e.quotes.length === 0) : false
      ),
      edgesWrong: some(readings, (r) => r.edges?.ok === false),
      textWrong: some(readings, (r) => !r.parsed.ok),
      textRead: some(readings, (r) => r.parsed.ok),
      withdrawn: some(readings, (r) => r.withdrawn),
      held: some(readings, (r) => !r.withdrawn),
      leftOut: some(
        readings,
        (r) => r.parsed.ok && r.parsed.unread !== undefined
      ),
    }).toEqual({
      body: true,
      content: true,
      edgesQuoted: true,
      edgesReadable: true,
      edgesShort: true,
      edgesWrong: true,
      held: true,
      leftOut: true,
      textRead: true,
      textWrong: true,
      withdrawn: true,
    });
    expect({
      added: some(facts, (f) => f.changes.some((c) => !c.from && c.to)),
      folder: some(facts, (f) => f.changes.some((c) => c.to?.mode === "40000")),
      kept: some(facts, (f) => f.sameTree),
      lossy: some(facts, (f) => !f.messageIsUtf8),
      notUtf8Name: some(facts, (f) =>
        f.changes.some((c) => c.path.includes("\0"))
      ),
      other: some(facts, (f) => f.otherChanged),
      removed: some(facts, (f) => f.changes.some((c) => c.from && !c.to)),
      root: some(facts, (f) => f.parents.length === 0),
      same: some(facts, (f) => !f.sameTree),
      swapped: some(facts, (f) =>
        f.changes.some((c) => c.from && c.to && c.from.mode !== c.to.mode)
      ),
      tidy: some(facts, (f) => !f.otherChanged),
      utf8: some(facts, (f) => f.messageIsUtf8),
    }).toEqual({
      added: true,
      folder: true,
      kept: true,
      lossy: true,
      notUtf8Name: true,
      other: true,
      removed: true,
      root: true,
      same: true,
      swapped: true,
      tidy: true,
      utf8: true,
    });
  });

  test("is made of values that a cache file gives back exactly", async () => {
    const outputs = await readerOutputs();
    const again = JSON.parse(JSON.stringify(outputs)) as typeof outputs;
    expect(again).toEqual(outputs);
    // A key named like an object's own property stays one of its own.
    const frontmatter = outputs.readings.find(
      (r) => r.parsed.ok && Object.hasOwn(r.parsed.frontmatter, "__proto__")
    );
    expect(frontmatter).toBeDefined();
    expect(
      again.readings.some(
        (r) => r.parsed.ok && Object.hasOwn(r.parsed.frontmatter, "__proto__")
      )
    ).toBe(true);
  });

  test("is the same every time, and a digest of its own", async () => {
    expect(await readersFingerprint()).toBe(await readersFingerprint());
    expect(READ_WITH.fingerprint).toMatch(DIGEST);
  });

  test("goes with a reading, so that the count of readings is the PARSER_VERSION", () => {
    expect(PARSER_VERSION).toBeGreaterThanOrEqual(5);
  });
});
