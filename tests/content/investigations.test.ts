// Investigations (ARCHITECTURE.md §4.2): which dots belong to each. Each row
// of the table there has a test, the last two on real histories, and seeded
// random graphs compare the walk with a simpler one.
import { describe, expect, test } from "bun:test";
import { investigationsOf } from "@/lib/content/investigations";
import { check } from "@/lib/history/check";
import type { JsonObject } from "@/lib/history/parse";
import { byCodeUnits } from "@/lib/history/wellformed";
import { extractFrom } from "../helpers/oracle";
import { generator } from "../helpers/random-history";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

type Dots = Record<string, JsonObject>;

const read = (dots: Dots) => investigationsOf(new Map(Object.entries(dots)));

/** Each investigation as "start: members", then the dots in none. */
function shape(dots: Dots) {
  const { alone, investigations } = read(dots);
  return [
    ...investigations.map((i) => `${i.start}: ${i.members.join(" ")}`),
    `alone: ${alone.join(" ")}`,
  ];
}

const named = (name: string, ...targets: string[]): JsonObject => ({
  investigates: name,
  ...(targets.length > 0 ? { continues: targets } : {}),
});
const after = (...targets: string[]): JsonObject => ({ continues: targets });

describe("an investigation", () => {
  test("is its starting dot and every dot that continues it, at any depth", () => {
    expect(
      read({
        c: after("b"),
        b: after("z"),
        z: named("How?"),
        d: {},
      })
    ).toEqual({
      alone: ["d"],
      investigations: [{ members: ["z", "b", "c"], name: "How?", start: "z" }],
    });
  });

  test("lists its dots oldest first, though never before one it continues", () => {
    const born = (day: string, ...targets: string[]): JsonObject => ({
      born: day,
      ...after(...targets),
    });
    expect(
      shape({
        z: { ...born("2026-01-01"), investigates: "Z?" },
        // `a` is the earlier thought, but it develops `b`.
        a: born("2025-05-05", "b"),
        b: born("2026-03-01", "z"),
        m: born("2026-02-01", "z"),
      })
    ).toEqual(["z: z m b a", "alone: "]);
  });

  test("lists one day's dots by the length of their chain, then by id", () => {
    const today = (...targets: string[]): JsonObject => ({
      born: "2026-01-01",
      ...after(...targets),
    });
    expect(
      shape({
        z: { ...today(), investigates: "Z?" },
        a: today("y"),
        y: today("z"),
        b: today("z"),
      })
    ).toEqual(["z: z b y a", "alone: "]);
  });

  test("lists investigations by their starting dot's id, however the dots arrive", () => {
    expect(shape({ c: named("C?"), a: named("A?"), b: named("B?") })).toEqual([
      "a: a",
      "b: b",
      "c: c",
      "alone: ",
    ]);
  });

  test("holds a dot that continues members of two, and every dot that continues it", () => {
    expect(
      shape({
        a: named("A?"),
        b: named("B?"),
        both: after("a", "b"),
        below: after("both"),
      })
    ).toEqual(["a: a both below", "b: b both below", "alone: "]);
  });

  test("can hold a second investigation, whose dots are in both", () => {
    expect(
      shape({
        a: named("A?"),
        inner: named("Inner?", "a"),
        leaf: after("inner"),
        side: after("a"),
      })
    ).toEqual(["a: a inner side leaf", "inner: inner leaf", "alone: "]);
  });

  test("leaves out a dot with no name at or before it", () => {
    expect(shape({ above: {}, asking: named("Q?", "above") })).toEqual([
      "asking: asking",
      "alone: above",
    ]);
  });

  test("grows by `continues` alone, never by `assumes` or a body link", () => {
    expect(
      shape({
        a: named("A?"),
        quoting: { continues: [{ id: "a", quote: "words" }] },
        relying: { assumes: ["a"] },
      })
    ).toEqual(["a: a quoting", "alone: relying"]);
  });

  test("is declared only by a name with something in it", () => {
    expect(
      shape({
        a: { investigates: "  " },
        b: { investigates: 3 },
        c: { investigates: null },
      })
    ).toEqual(["alone: a b c"]);
  });

  test("keeps two dots that give the same name apart", () => {
    expect(shape({ a: named("Why?"), b: named("Why?") })).toEqual([
      "a: a",
      "b: b",
      "alone: ",
    ]);
  });

  // A working tree can hold what no commit can (VERSION_CONTROL.md W6–W8).
  test("ends on a cycle, a missing target and edges that are not well-shaped", () => {
    expect(
      shape({
        a: named("A?", "c"),
        b: after("a"),
        c: after("b"),
        itself: named("Me?", "itself"),
        gone: after("nowhere"),
        odd: { continues: "a" },
      })
    ).toEqual(["a: a b c", "itself: itself", "alone: gone odd"]);
  });
});

const dot = (extra = "") => `---\ntitle: T\n${extra}---\nText.\n`;

/** The investigations at the head of a history that keeps every rule. */
async function shapeAt(repo: TestRepo): Promise<string[]> {
  const extraction = await extractFrom(repo);
  const { problems, snapshot } = check(extraction);
  expect(problems.map((p) => `${p.rule} ${p.problem}`)).toEqual([]);
  const dots: Dots = {};
  for (const [id, { text }] of snapshot) {
    const parsed = extraction.texts.get(text)?.parsed;
    if (parsed?.ok) {
      dots[id] = parsed.frontmatter;
    }
  }
  return shape(dots);
}

/** `a` names an investigation, `b` continues it and `c` continues `b`. */
function chain(): TestRepo {
  const repo = createRepo();
  repo.write("dots/a.mdx", dot("investigates: A?\n"));
  repo.write("dots/b.mdx", dot("continues: [a]\n"));
  repo.write("dots/x/c.mdx", dot("continues: [b]\n"));
  repo.commit("dot: Three\n\nDot: a\nDot: b\nDot: c\n");
  return repo;
}

describe("an investigation, as history changes", () => {
  test("gains every dot below one that comes to continue a member", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("investigates: A?\n"));
    repo.write("dots/b.mdx", dot());
    repo.write("dots/c.mdx", dot("continues: [b]\n"));
    repo.commit("dot: Three\n\nDot: a\nDot: b\nDot: c\n");
    expect(await shapeAt(repo)).toEqual(["a: a", "alone: b c"]);
    repo.write("dots/b.mdx", dot("continues: [a]\n"));
    repo.commit("revise: T\n\nIt belongs here.\n\nDot: b\n");
    expect(await shapeAt(repo)).toEqual(["a: a b c", "alone: "]);
  });

  test("is unchanged when its starting dot or a member is abandoned", async () => {
    using repo = chain();
    repo.write("dots/a.mdx", dot("investigates: A?\nstatus: abandoned\n"));
    repo.write("dots/b.mdx", dot("continues: [a]\nstatus: abandoned\n"));
    repo.commit("revise: T\n\nGave up.\n\nDot: a\nDot: b\n");
    expect(await shapeAt(repo)).toEqual(["a: a b c", "alone: "]);
  });

  test("loses a dot taken off the site and everything that only it joined", async () => {
    using repo = chain();
    repo.remove("dots/b.mdx");
    repo.write("dots/x/c.mdx", dot());
    const removal = repo.commit("chore: take b off the site\n");
    repo.write(
      "vcs/overrides.json",
      JSON.stringify([{ commit: removal, note: "Published by mistake." }])
    );
    repo.commit("chore: override the removal\n");
    expect(await shapeAt(repo)).toEqual(["a: a", "alone: c"]);
  });
});

/**
 * Where each dot stands in the listing order, found the slow way: from all a
 * dot continues, however far up, its day is the latest born and its chain the
 * longest. A dot on or below a loop looks only at what is above the loop.
 */
function placing(dots: Dots): (a: string, b: string) => number {
  const targets = (id: string) =>
    ((dots[id]?.continues ?? []) as string[]).filter((t) => t in dots);
  const above = (id: string) => {
    const seen = new Set<string>();
    const queue = targets(id);
    for (let next = queue.pop(); next; next = queue.pop()) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(...targets(next));
      }
    }
    return seen;
  };
  const looped = (id: string) =>
    [id, ...above(id)].some((x) => above(x).has(x));
  const born = (id: string) => (dots[id]?.born ?? "") as string;
  const day = (id: string): string =>
    [id, ...targets(id).filter((t) => !looped(t))]
      .map((x) => (x === id ? born(x) : day(x)))
      .sort(byCodeUnits)
      .at(-1) ?? "";
  const length = (id: string): number =>
    Math.max(
      0,
      ...targets(id)
        .filter((t) => !looped(t))
        .map((t) => length(t) + 1)
    );
  return (a, b) =>
    byCodeUnits(day(a), day(b)) || length(a) - length(b) || byCodeUnits(a, b);
}

/**
 * The same answer found the slow way: for each name, keep adding any dot
 * that continues a member until a pass adds none.
 */
function slowly(dots: Dots): string[] {
  const order = placing(dots);
  const ids = Object.keys(dots).sort(byCodeUnits);
  const targets = (id: string) => (dots[id]?.continues ?? []) as string[];
  const placed = new Set<string>();
  const lines = ids
    .filter((id) => dots[id]?.investigates !== undefined)
    .map((start) => {
      const members = new Set([start]);
      let size = 0;
      while (members.size > size) {
        ({ size } = members);
        for (const id of ids) {
          if (targets(id).some((target) => members.has(target))) {
            members.add(id);
          }
        }
      }
      for (const member of members) {
        placed.add(member);
      }
      const rest = ids
        .filter((id) => id !== start && members.has(id))
        .sort(order);
      return `${start}: ${[start, ...rest].join(" ")}`;
    });
  return [...lines, `alone: ${ids.filter((id) => !placed.has(id)).join(" ")}`];
}

/** A graph of up to twelve dots, cycles and missing targets included. */
function randomDots(seed: number): Dots {
  const next = generator(seed);
  const ids = "abcdefghijkl".slice(0, 1 + Math.floor(next() * 12)).split("");
  const pick = () =>
    next() < 0.05 ? "missing" : (ids[Math.floor(next() * ids.length)] ?? "a");
  return Object.fromEntries(
    ids.map((id) => {
      const targets = new Set(
        Array.from({ length: Math.floor(next() * next() * 4) }, pick)
      );
      return [
        id,
        {
          ...(next() < 0.25 ? { investigates: "Why?" } : {}),
          ...(next() < 0.7
            ? { born: `2026-01-0${1 + Math.floor(next() * 3)}` }
            : {}),
          ...(targets.size > 0 ? { continues: [...targets] } : {}),
          ...(next() < 0.2 ? { assumes: [pick()] } : {}),
        },
      ];
    })
  );
}

describe("investigations on random graphs", () => {
  test("agree with a slower walk, cycles and shared members included", () => {
    let cycles = 0;
    let shared = 0;
    for (let seed = 1; seed <= 2000; seed += 1) {
      const dots = randomDots(seed);
      expect(shape(dots)).toEqual(slowly(dots));
      const { investigations } = read(dots);
      const memberships = investigations.flatMap((i) => i.members);
      shared += memberships.length > new Set(memberships).size ? 1 : 0;
      // The starting dot continues one of its own members.
      cycles += investigations.some(({ members, start }) =>
        ((dots[start]?.continues ?? []) as string[]).some((t) =>
          members.includes(t)
        )
      )
        ? 1
        : 0;
    }
    // The cases the walk is here for do turn up.
    expect(Math.min(cycles, shared)).toBeGreaterThan(100);
  });
});
