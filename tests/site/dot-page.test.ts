// What a dot's page shows (ARCHITECTURE.md §13.3), from what the build
// exported and derived: the relations in both directions, the investigations
// a dot is in, the history of the moments that touched it, and the quiet
// mark of a finding on what it relies on.
import { describe, expect, test } from "bun:test";
import { prepare } from "@/lib/build";
import { dotPageOf } from "@/lib/site/dot-page";
import { exported } from "@/lib/site/source";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const dot = (title: string, extra: string, body: string) =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n${extra}---\n${body}\n`;

/**
 * a, which b continues and c assumes with a quote; d links to a, starts an
 * investigation and continues nothing; a is then revised, which c and b
 * answer differently.
 */
function story(): TestRepo {
  const repo = createRepo();
  repo.write(
    "dots/a.mdx",
    dot("A", "investigates: What is A\n", "Time is short.")
  );
  repo.commit("dot: A\n\nDot: a\n");
  repo.write("dots/b.mdx", dot("B", "continues: [a]\n", "After [a](/a)."));
  repo.commit("dot: B\n\nDot: b\n");
  repo.write(
    "dots/c.mdx",
    dot("C", "assumes:\n  - id: a\n    quote: Time is short\n", "Relies on it.")
  );
  repo.commit("dot: C\n\nDot: c\n");
  repo.write(
    "dots/d.mdx",
    dot("D", "confidence: 40\n", "Mentions [a](/a#x) and [b](/b).")
  );
  repo.commit("dot: D\n\nDot: d\n");
  repo.write(
    "dots/a.mdx",
    dot("A", "investigates: What is A\n", "Time is short, and more.")
  );
  repo.commit("revise: A\n\nIt is long.\n\nDot: a\n");
  repo.commit("revisit: C\n\nDot: c\nChecked: a\n", { allowEmpty: true });
  return repo;
}

describe("a dot's page", () => {
  test("holds the relations in both directions, with the passages quoted, and the investigations", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const site = exported(repo.dir);
    const a = await dotPageOf(site, "a");
    expect(a?.continuedBy).toEqual([{ id: "b", title: "B" }]);
    expect(a?.assumedBy).toEqual([{ id: "c", title: "C" }]);
    expect(a?.referencedBy.map((r) => r.id)).toEqual(["b", "d"]);
    expect(a?.starts).toBe("What is A");
    expect(a?.investigations).toEqual([]);
    const b = await dotPageOf(site, "b");
    expect(b?.continues).toEqual([{ id: "a", quotes: [], title: "A" }]);
    expect(b?.investigations).toEqual([
      { name: "What is A", start: { id: "a", title: "A" } },
    ]);
    expect(b?.referencedBy.map((r) => r.id)).toEqual(["d"]);
    const c = await dotPageOf(site, "c");
    expect(c?.assumes).toEqual([
      { id: "a", quotes: ["Time is short"], title: "A" },
    ]);
    // It assumes and does not continue, so it is in no investigation.
    expect(c?.investigations).toEqual([]);
    expect((await dotPageOf(site, "d"))?.confidence).toBe(40);
    expect(await dotPageOf(site, "nowhere")).toBeUndefined();
  });

  test("marks what a dot relies on that changed, and its history reads newest first with the words that changed", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const site = exported(repo.dir);
    const history = await site.history();
    const a = await dotPageOf(site, "a");
    expect(a?.history.map((v) => v.type)).toEqual(["revise", "dot"]);
    expect(a?.history[0]?.reason).toBe("It is long.");
    expect(a?.history[0]?.diff?.map((part) => part.op)).toContain("ins");
    expect(a?.history[1]?.birth).toBe(true);
    expect(a?.history[1]?.diff).toBeUndefined();
    expect(a?.revisited).toBe(
      history.moments.find((m) => m.type === "revise")?.day
    );
    // b relies on a as a whole and has not looked again; c quotes a passage that is still there.
    expect((await dotPageOf(site, "b"))?.indicators).toEqual([
      {
        day: history.findings[0]?.since.day,
        target: { id: "a", title: "A" },
        type: "continues",
        withdrawn: false,
      },
    ]);
    expect((await dotPageOf(site, "c"))?.indicators).toEqual([]);
    const c = await dotPageOf(site, "c");
    expect(c?.history[0]?.type).toBe("revisit");
    expect(c?.history[0]?.checked).toEqual([{ id: "a", title: "A" }]);
  });
});
