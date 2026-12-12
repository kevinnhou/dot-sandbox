// What the homepage shows (ARCHITECTURE.md §13.2): the groups of dots as trees
// of what continues what, the most recently changed first, a dot drawn in full
// once, a group that starts inside another hanging inside it, the dots in no
// group of their own gathered at the end, and the latest revision in detail.
import { describe, expect, test } from "bun:test";
import { prepare } from "@/lib/build";
import type { Branch, Node } from "@/lib/site/home";
import { homeOf, RECENT } from "@/lib/site/home";
import { exported } from "@/lib/site/source";
import { createRepo } from "../helpers/repo";

const dot = (title: string, extra: string, body = "Words.") =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n${extra}---\n${body}\n`;

/** A branch as nested lists of ids, with an id in brackets where it is not drawn in full. */
function shape(node: Node): unknown {
  const name = node.elsewhere ? `[${node.id}]` : node.id;
  if (node.inside) {
    return { [node.inside.name ?? ""]: shape(node.inside.root) };
  }
  return node.children.length === 0
    ? name
    : [name, ...node.children.map(shape)];
}

const drawn = (branch: Branch): string[] => {
  const ids: string[] = [];
  const walk = (node: Node) => {
    if (!node.elsewhere) {
      ids.push(node.id);
    }
    if (node.inside) {
      ids.push(...drawn(node.inside));
    }
    for (const child of node.children) {
      walk(child);
    }
  };
  walk(branch.root);
  return ids;
};

function story() {
  const repo = createRepo();
  const make = (id: string, title: string, extra = "") => {
    repo.write(`dots/${id}.mdx`, dot(title, extra));
    repo.commit(`dot: ${title}\n\nDot: ${id}\n`);
  };
  // A line that is investigated: r, which s and t continue; n starts an
  // investigation of its own at s, and m continues n; u continues s and x.
  make("r", "R", "investigates: Root question\n");
  make("s", "S", "continues: [r]\n");
  make("t", "T", "continues: [r]\n");
  make("n", "N", "continues: [s]\ninvestigates: Inner question\n");
  make("m", "M", "continues: [n]\n");
  // A second line, which u also continues, and a dot on its own.
  make("x", "X");
  make("u", "U", "continues: [s, x]\n");
  make("z", "Z");
  // r is revised last of all, so its line is the most recently changed, and
  // x's line comes after it.
  repo.write("dots/x.mdx", dot("X", "", "Words, again."));
  repo.commit("revise: X\n\nIt was thin.\n\nDot: x\n");
  repo.write("dots/r.mdx", dot("R", "investigates: Root question\n", "More."));
  repo.commit("revise: R\n\nIt was short.\n\nDot: r\n");
  return repo;
}

describe("the homepage", () => {
  test("draws each group as a tree of what continues what, each dot in full once", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const home = await homeOf(exported(repo.dir));
    // Most recently changed first: r's group holds the latest moment's dot.
    expect(home.groups.map((g) => g.root.id)).toEqual(["r", "x"]);
    const [first, second] = home.groups;
    expect(first?.name).toBe("Root question");
    // u hangs from s here, and n's group hangs inside, under its name, from s.
    // u is in two groups and is drawn in full in the narrower, x's.
    expect(first && shape(first.root)).toEqual([
      "r",
      ["s", { "Inner question": ["n", "m"] }, "[u]"],
      "t",
    ]);
    expect(second && shape(second.root)).toEqual(["x", "u"]);
    expect(first && drawn(first)).toEqual(["r", "s", "n", "m", "t"]);
    expect(second && drawn(second)).toEqual(["x", "u"]);
    // The dots in no group of their own come after.
    expect(home.single.map((tile) => tile.id)).toEqual(["z"]);
  });

  test("says what it also continues, which dot is drawn where, and the dots with a finding", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const home = await homeOf(exported(repo.dir));
    // u hangs from x in the line it is drawn in, and says it also continues s.
    const u = home.groups[1]?.root.children[0];
    expect(u?.id).toBe("u");
    expect(u?.also.map((ref) => ref.id)).toEqual(["s"]);
    expect(u?.tile.title).toBe("U");
    // s, t and u continue r, which was revised after them.
    expect(home.attention).toBeGreaterThan(0);
    expect(u?.tile.finding).toBeDefined();
    expect(home.groups[0]?.root.tile.versions).toHaveLength(2);
    expect(home.groups[0]?.root.tile.finding).toBeUndefined();
  });

  test("shows the latest revision, and the recent moments newest first", async () => {
    using repo = story();
    await prepare(repo.dir, repo.env);
    const home = await homeOf(exported(repo.dir));
    expect(home.featured?.reason).toBe("It was short.");
    expect(
      home.featured?.dots[0]?.change?.diff?.some((p) => p.op === "ins")
    ).toBe(true);
    expect(home.recent).toHaveLength(Math.min(RECENT, 10));
    expect(home.recent[0]?.reason).toBe("It was short.");
  });
});
