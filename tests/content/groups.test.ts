// Groups and investigations (ARCHITECTURE.md §4.2, §13.2): which dots each
// holds and in what order. Each row of the table in §4.2 has a test, the last
// two on real histories, and seeded random graphs compare the walk with one
// that follows the definitions as written.
import { describe, expect, test } from "bun:test";
import { groupsOf } from "@/lib/content/groups";
import { check } from "@/lib/history/check";
import type { JsonObject } from "@/lib/history/parse";
import { byCodeUnits } from "@/lib/history/wellformed";
import { extractFrom } from "../helpers/oracle";
import { generator } from "../helpers/random-history";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

type Dots = Record<string, JsonObject>;

const read = (dots: Dots) => groupsOf(new Map(Object.entries(dots)));

/** The groups with a name. */
const investigations = (dots: Dots) =>
  read(dots).filter((group) => group.name !== undefined);

/** Each investigation as "start: members", then the dots in none. */
function shape(dots: Dots) {
  const found = investigations(dots);
  const held = new Set(found.flatMap((group) => group.members));
  const alone = Object.keys(dots).filter((id) => !held.has(id));
  return [
    ...found.map((i) => `${i.start}: ${i.members.join(" ")}`),
    `alone: ${alone.sort(byCodeUnits).join(" ")}`,
  ];
}

/** Every group as its dots, with its name after any it has. */
const listed = (dots: Dots) =>
  read(dots).map(
    (g) => `${g.members.join(" ")}${g.name ? ` (${g.name})` : ""}`
  );

const named = (name: string, ...targets: string[]): JsonObject => ({
  investigates: name,
  ...(targets.length > 0 ? { continues: targets } : {}),
});
const after = (...targets: string[]): JsonObject => ({ continues: targets });

describe("a group", () => {
  test("starts at a dot that continues nothing, with no name needed", () => {
    expect(read({ c: after("b"), b: after("a"), a: {}, loose: {} })).toEqual([
      { members: ["a", "b", "c"], start: "a" },
      { members: ["loose"], start: "loose" },
    ]);
  });

  test("starts again at a named dot partway down", () => {
    expect(listed({ a: {}, b: named("B?", "a"), c: after("b") })).toEqual([
      "a b c",
      "b c (B?)",
    ]);
  });

  test("stays apart from another that shares a dot", () => {
    expect(listed({ a: {}, b: {}, both: after("a", "b") })).toEqual([
      "a both",
      "b both",
    ]);
  });

  test("lists each dot after all it continues, then by born date", () => {
    const born = (day: string, ...targets: string[]): JsonObject => ({
      born: day,
      ...after(...targets),
    });
    expect(
      listed({
        z: born("2026-01-01"),
        // `a` is the earlier thought, but it develops `b`.
        a: born("2025-05-05", "b"),
        b: born("2026-03-01", "z"),
        m: born("2026-02-01", "z"),
      })
    ).toEqual(["z m b a"]);
  });

  test("lists one day's dots by id, as far as their links allow", () => {
    const today = (...targets: string[]): JsonObject => ({
      born: "2026-01-01",
      ...after(...targets),
    });
    expect(
      listed({ z: today(), a: today("y"), y: today("z"), b: today("z") })
    ).toEqual(["z b y a"]);
  });

  test("keeps one order of dots from group to group", () => {
    expect(
      listed({
        p: { born: "2026-01-01" },
        q: { born: "2026-04-01" },
        // `early` waits for `q`, wherever it is listed.
        early: { born: "2026-02-01", continues: ["p", "q"] },
        late: { born: "2026-03-01", continues: ["p"] },
      })
    ).toEqual(["p late early", "q early"]);
  });

  // A working tree can hold what no commit can (VERSION_CONTROL.md W6–W8).
  test("holds every dot, on a loop or off a missing target", () => {
    expect(
      listed({
        a: after("b"),
        b: after("a"),
        gone: after("nowhere"),
        odd: { continues: "a" },
      })
    ).toEqual(["a b", "gone", "odd"]);
  });
});

describe("an investigation", () => {
  test("is its starting dot and every dot that continues it, at any depth", () => {
    expect(
      investigations({
        c: after("b"),
        b: after("z"),
        z: named("How?"),
        d: {},
      })
    ).toEqual([{ members: ["z", "b", "c"], name: "How?", start: "z" }]);
  });

  test("is listed by its starting dot's id, however the dots arrive", () => {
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
    ).toEqual(["a: a inner leaf side", "inner: inner leaf", "alone: "]);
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

/** The same groups, found by following the definitions as they are written. */
function slowly(dots: Dots) {
  const ids = Object.keys(dots).sort(byCodeUnits);
  const targets = (id: string) =>
    ((dots[id]?.continues ?? []) as string[]).filter((t) => t in dots);
  const born = (id: string) => (dots[id]?.born ?? "") as string;
  const order: string[] = [];
  while (order.length < ids.length) {
    const left = ids.filter((id) => !order.includes(id));
    const ready = left.filter((id) =>
      targets(id).every((t) => order.includes(t))
    );
    const [next = ""] = (ready.length > 0 ? ready : left).sort(
      (a, b) => byCodeUnits(born(a), born(b)) || byCodeUnits(a, b)
    );
    order.push(next);
  }
  const from = (start: string) => {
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
    return members;
  };
  const starts = ids.filter(
    (id) => dots[id]?.investigates !== undefined || targets(id).length === 0
  );
  const held = new Set(starts.flatMap((start) => [...from(start)]));
  for (const id of ids) {
    if (!held.has(id)) {
      starts.push(id);
      for (const member of from(id)) {
        held.add(member);
      }
    }
  }
  return starts.sort(byCodeUnits).map((start) => {
    const members = from(start);
    const name = dots[start]?.investigates;
    return {
      members: order.filter((id) => members.has(id)),
      ...(name === undefined ? {} : { name }),
      start,
    };
  });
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

describe("groups on random graphs", () => {
  test("are the ones the definitions give, loops and shared dots included", () => {
    let cycles = 0;
    let shared = 0;
    for (let seed = 1; seed <= 2000; seed += 1) {
      const dots = randomDots(seed);
      const groups = read(dots);
      expect(groups).toEqual(slowly(dots) as typeof groups);
      const memberships = groups.flatMap((g) => g.members);
      expect(new Set(memberships).size).toBe(Object.keys(dots).length);
      shared += memberships.length > Object.keys(dots).length ? 1 : 0;
      // The starting dot continues one of its own members.
      cycles += groups.some(({ members, start }) =>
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
