// The timeline and a moment's page (ARCHITECTURE.md §13.4): every moment once,
// newest first by month, and what each did to the dots it touched; a dot taken
// off the site is its id and nothing more.
import { describe, expect, test } from "bun:test";
import { prepare } from "@/lib/build";
import type { History } from "@/lib/history/history";
import { momentPageOf, timelineOf } from "@/lib/site/moment-pages";
import { exported } from "@/lib/site/source";
import { createRepo } from "../helpers/repo";

const dot = (title: string, body: string) =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n---\n${body}\n`;

describe("the timeline", () => {
  test("lists moments newest first by their time, a month at a time", async () => {
    const moment = (sha: string, day: string, at: number) => ({
      at,
      changes: {},
      checked: [],
      day,
      deferred: [],
      ids: ["a"],
      reason: null,
      sha,
      type: "dot",
      versions: {},
    });
    // The chain's order and the clock's differ for the second and third.
    const history = {
      moments: [
        moment("1", "2026-01-31", 100),
        moment("2", "2026-02-02", 300),
        moment("3", "2026-02-01", 200),
        moment("4", "2026-03-01", 400),
      ],
    } as unknown as History;
    const months = await timelineOf({
      diffs: () => Promise.resolve({}),
      history: () => Promise.resolve(history),
      index: () => Promise.resolve({ dots: {}, files: {} } as never),
    });
    expect(
      months.map(({ month, moments }) => [month, moments.map((m) => m.sha)])
    ).toEqual([
      ["2026-03", ["4"]],
      ["2026-02", ["2", "3"]],
      ["2026-01", ["1"]],
    ]);
  });
});

describe("a moment's page", () => {
  test("shows what the moment did to each dot, and only the id of one taken off the site", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A", "Stays."));
    repo.write("dots/b.mdx", dot("B", "Goes."));
    const born = repo.commit("dot: A and B\n\nDot: a\nDot: b\n");
    repo.write("dots/a.mdx", dot("A", "Stays, and more."));
    const revised = repo.commit("revise: A\n\nIt was thin.\n\nDot: a\n");
    repo.remove("dots/b.mdx");
    const taken = repo.commit("chore: take b off the site\n");
    repo.write(
      "vcs/overrides.json",
      JSON.stringify([{ commit: taken, note: "Published by mistake." }])
    );
    repo.commit("chore: override the removal\n");
    await prepare(repo.dir, repo.env);
    const site = exported(repo.dir);

    const first = await momentPageOf(site, born);
    expect(first?.type).toBe("dot");
    expect(first?.dots.map(({ ref }) => ref)).toEqual([
      { id: "a", title: "A" },
      { id: "b", title: null },
    ]);
    expect(first?.dots[0]?.change?.birth).toBe(true);
    // The site no longer says what b said, so there is no change to show.
    expect(first?.dots[1]?.change).toBeUndefined();

    const second = await momentPageOf(site, revised);
    expect(second?.reason).toBe("It was thin.");
    expect(second?.dots[0]?.change?.diff?.map(({ op }) => op)).toContain("ins");

    expect(await momentPageOf(site, "0".repeat(40))).toBeUndefined();
    const months = await timelineOf(site);
    expect(months.flatMap(({ moments }) => moments.map((m) => m.sha))).toEqual([
      revised,
      born,
    ]);
  });
});
