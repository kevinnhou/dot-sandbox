// The drawings (ARCHITECTURE.md §13.7): the cover of a version, the PNG it is
// carried in, a dot's versions rebuilt from the build's word diffs, how a pile
// of versions stands, and what the stage and the timeline are given.
import { describe, expect, test } from "bun:test";
import { inflateSync } from "node:zlib";
import { prepare } from "@/lib/build";
import { coverOf, phrases, pieces, tiling } from "@/lib/site/cover";
import {
  dayName,
  dayNumber,
  longDay,
  monthsBetween,
  shortDay,
} from "@/lib/site/days";
import { dotPageOf } from "@/lib/site/dot-page";
import { homeOf } from "@/lib/site/home";
import { H, lasted, OPENING, standOf, stepOf } from "@/lib/site/pile";
import { pngOf } from "@/lib/site/png";
import { exported } from "@/lib/site/source";
import { stageOf } from "@/lib/site/stage";
import { nameOf, tally, versionsOf, windowOf } from "@/lib/site/versions";
import { createRepo } from "../helpers/repo";

const dot = (title: string, extra: string, body: string) =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n${extra}---\n${body}\n`;

const inked = (cover: { ink: Uint8Array }) =>
  cover.ink.reduce((all, bit) => all + bit, 0);

describe("a cover", () => {
  const text =
    "Taste looks like something people are born with. I do not think it is.";

  test("is the same wherever it is drawn, and changes where the words change", () => {
    const a = coverOf("taste", text, 106);
    expect([...coverOf("taste", text, 106).ink]).toEqual([...a.ink]);
    const b = coverOf("taste", `${text} It is practised.`, 106);
    expect([...b.ink]).not.toEqual([...a.ink]);
    // Another dot's words are another picture.
    expect([...coverOf("other", text, 106).ink]).not.toEqual([...a.ink]);
    expect(inked(a)).toBeGreaterThan(0);
  });

  test("is paler for a dot let go, and a rhombus as wide as the block is long", () => {
    const live = coverOf("taste", text, 106);
    const gone = coverOf("taste", text, 106, true);
    expect(inked(gone)).toBeLessThan(inked(live));
    expect([live.cols, live.rows]).toEqual([Math.ceil(2 * 106 * 0.866), 106]);
  });

  test("has a tile for each phrase, at most nine, and one for no words at all", () => {
    expect(phrases("One. Two, three; four\nfive")).toEqual([
      "One.",
      "Two,",
      "three;",
      "four",
      "five",
    ]);
    const long = Array.from({ length: 30 }, (_, i) => `Phrase ${i}.`).join(" ");
    expect(pieces(long)).toHaveLength(9);
    expect(tiling("x", long)).toHaveLength(9);
    expect(tiling("x", "")).toHaveLength(1);
  });

  test("is carried as a PNG that holds exactly its pixels", () => {
    const cover = coverOf("taste", text, 106);
    const png = pngOf(cover);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    // IHDR first: the size, then one bit of a palette.
    expect([
      png.readUInt32BE(16),
      png.readUInt32BE(20),
      png[24],
      png[25],
    ]).toEqual([cover.cols, cover.rows, 1, 3]);
    const at = png.indexOf("IDAT") + 4;
    const length = png.readUInt32BE(at - 8);
    const raw = inflateSync(png.subarray(at, at + length));
    const stride = Math.ceil(cover.cols / 8);
    expect(raw.length).toBe((stride + 1) * cover.rows);
    let bits = 0;
    for (let row = 0; row < cover.rows; row += 1) {
      for (let i = 0; i < stride; i += 1) {
        bits += (raw[row * (stride + 1) + 1 + i] ?? 0)
          .toString(2)
          .replaceAll("0", "").length;
      }
    }
    expect(bits).toBe(inked(cover));
  });
});

describe("days", () => {
  test("are counted, named and spaced from their text alone", () => {
    expect(dayNumber("2026-03-02") - dayNumber("2026-02-28")).toBe(2);
    expect(dayName(dayNumber("2026-12-08"))).toBe("2026-12-08");
    expect([shortDay("2026-03-08"), longDay("2026-03-08")]).toEqual([
      "8 Mar",
      "8 Mar 2026",
    ]);
    expect(monthsBetween("2025-11", "2026-02")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});

describe("a pile", () => {
  const gaps = [10, 40, 3, 90, 20];
  const base = {
    gaps,
    gathered: null,
    opened: false,
    room: 640,
    side: OPENING,
  };

  test("rests closed, newest on top, and opens by the time between versions", () => {
    const closed = standOf({ ...base, at: 5 });
    expect(closed.spread).toBe(false);
    expect(closed.y).toEqual([...closed.y].sort((a, b) => b - a));
    const open = standOf({ ...base, at: 5, opened: true });
    expect(open.spread).toBe(true);
    // The longer the stretch between two versions, the further apart they stand.
    const apart = (i: number) => (open.y[i] ?? 0) - (open.y[i + 1] ?? 0);
    expect(apart(3)).toBeGreaterThan(apart(2));
    expect(open.y[0]).toBeLessThanOrEqual(640);
  });

  test("with an older version in hand, stays open until gathered round the block reached for", () => {
    const older = standOf({ ...base, at: 2 });
    expect(older.spread).toBe(true);
    const gathered = standOf({ ...base, at: 2, gathered: { i: 3, y: 200 } });
    expect(gathered.gathered).toBe(true);
    expect(gathered.y[3]).toBe(200);
  });

  test("keeps a long history a pile, and names a stretch in its own unit", () => {
    expect(stepOf(2) * 1).toBeLessThanOrEqual(11);
    expect((100 - 1) * stepOf(100) + H).toBeLessThanOrEqual(141);
    expect([lasted(1), lasted(5), lasted(21), lasted(61)]).toEqual([
      "1 day",
      "5 days",
      "3 weeks",
      "2 months",
    ]);
  });
});

describe("a version", () => {
  test("is named by the first paragraph of its reason, and what it was before it has one", () => {
    expect(nameOf("It was thin.\n\nI had said it twice.", "revise")).toEqual({
      headline: "It was thin.",
      note: "I had said it twice.",
    });
    expect(nameOf(null, "dot").headline).toBe("First written");
    expect(nameOf(null, "revisit").headline).toBe("Looked at again");
  });

  test("shows what changed with a little around it, and counts the words", () => {
    const diff = [
      { op: "same" as const, text: "one two three four five six " },
      { op: "del" as const, text: "seven " },
      { op: "ins" as const, text: "eight " },
      {
        op: "same" as const,
        text: "nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
      },
    ];
    const shown = windowOf(diff, "");
    expect(shown.map((p) => p.op)).toEqual(["same", "del", "ins", "same"]);
    expect(shown[0]?.text).toBe("…four five six ");
    expect(shown.at(-1)?.text.endsWith("…")).toBe(true);
    expect(tally(diff, "")).toBe("+1 −1 words");
    expect(tally(undefined, "a b c")).toBe("3 words");
  });
});

/** a is revised twice, once with its confidence changed and once only looked at; b assumes a, and a is then let go. */
function story() {
  const repo = createRepo();
  repo.write(
    "dots/a.mdx",
    dot(
      "A",
      "confidence: 50\ninvestigates: What is A\n",
      "Time is short. It is short."
    )
  );
  repo.commit("dot: A\n\nDot: a\n");
  repo.write(
    "dots/b.mdx",
    dot("B", "assumes:\n  - id: a\n    quote: Time is short\n", "Relies on it.")
  );
  repo.commit("dot: B\n\nDot: b\n");
  repo.write(
    "dots/a.mdx",
    dot(
      "A",
      "confidence: 70\ninvestigates: What is A\n",
      "Time is short, and getting shorter. It is short."
    )
  );
  repo.commit("revise: A\n\nSharper.\n\nIt was vague.\n\nDot: a\n");
  repo.commit("revisit: A\n\nDot: a\n", { allowEmpty: true });
  repo.write(
    "dots/a.mdx",
    dot(
      "A",
      "confidence: 70\nstatus: abandoned\ninvestigates: What is A\n",
      "Time is short, and getting shorter. It is short."
    )
  );
  repo.commit("revise: A\n\nLet it go.\n\nDot: a\n");
  return repo;
}

describe("a dot's versions", () => {
  test("rebuild, from the moments' diffs, each version's words, confidence and state", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const site = exported(repo.dir);
    const history = await site.history();
    const versions = await versionsOf(site, history.moments, "a", "thought");
    expect(versions.map((v) => v.type)).toEqual([
      "dot",
      "revise",
      "revisit",
      "revise",
    ]);
    expect(versions[0]?.text).toBe("Time is short. It is short.\n");
    expect(versions[1]?.text).toBe(
      "Time is short, and getting shorter. It is short.\n"
    );
    // Looking again changes no words, and the last is the dot's words as built.
    expect(versions[2]?.changed).toBe(false);
    expect(versions[2]?.text).toBe(versions[1]?.text);
    expect((await site.entry("a"))?.body).toBe(versions.at(-1)?.text);
    expect(versions.map((v) => v.confidence)).toEqual([50, 70, 70, 70]);
    expect(versions.map((v) => v.was)).toEqual([null, 50, 70, 70]);
    expect(versions.map((v) => v.abandoned)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(versions.map((v) => v.letGo)).toEqual([false, false, false, true]);
    expect(versions[1]).toMatchObject({
      headline: "Sharper.",
      note: "It was vague.",
    });
  });
});

describe("the stage", () => {
  test("gives each version its words with what it changed marked, and each link how it stands", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const site = exported(repo.dir);
    const a = await dotPageOf(site, "a");
    const stage = a && (await stageOf(site, "a", a));
    expect(stage?.versions[0]?.parts.map((p) => p.op)).toEqual(["ins"]);
    expect(stage?.versions[1]?.parts.some((p) => p.op === "ins")).toBe(true);
    // A revisit's words are as they were.
    expect(stage?.versions[2]?.parts.map((p) => p.op)).toEqual(["same"]);
    // b assumes a, which changed after, so b needs a re-check and the link says so.
    const link = stage?.links[0];
    expect([link?.id, link?.below, link?.stale, link?.state]).toEqual([
      "b",
      false,
      true,
      "needs a re-check",
    ]);
    const b = await dotPageOf(site, "b");
    const own = b && (await stageOf(site, "b", b));
    const rests = own?.links[0];
    expect([rests?.id, rests?.below, rests?.stale]).toEqual(["a", true, true]);
    // What it is shown is what changed in a since b last looked: a's old words struck, new ones marked.
    expect(rests?.parts.some((p) => p.op === "ins")).toBe(true);
    expect(rests?.said).toContain("needs a re-check");
    expect(rests?.said).toContain("Abandoned on");
  });
});

describe("the timeline", () => {
  test("holds every dot once as a row over days, with a sheet for each version", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const { lines } = await homeOf(exported(repo.dir));
    const rows = [
      ...lines.sections.flatMap((s) => s.items),
      ...lines.alone.map((row) => ({ row })),
    ].flatMap((i) => ("row" in i ? [i.row] : []));
    expect(rows.map((r) => r.id).sort()).toEqual(["a", "b"]);
    const a = rows.find((r) => r.id === "a");
    expect(a?.sheets).toHaveLength(4);
    expect(a?.sheets.map((s) => s.tally)).toEqual([
      "6 words",
      "+4 −0 words",
      "words unchanged",
      "words unchanged",
    ]);
    expect(a?.sheets.map((s) => s.t)).toEqual(
      [...(a?.sheets.map((s) => s.t) ?? [])].sort((x, y) => x - y)
    );
    // The line starts a little before the first day and ends on the last.
    expect(lines.start).toBe(0);
    expect(Math.min(...rows.flatMap((r) => r.sheets.map((s) => s.t)))).toBe(6);
    expect(lines.end).toBeGreaterThanOrEqual(6);
    expect(lines.months.length).toBeGreaterThan(0);
  });
});
