// Edges (VERSION_CONTROL.md §5): the shapes W6 accepts and rejects.
import { describe, expect, test } from "bun:test";
import type { Edges } from "@/lib/history/edges";
import { edgeKey, readEdges } from "@/lib/history/edges";
import type { JsonObject } from "@/lib/history/parse";

const edges = (frontmatter: JsonObject) => {
  const read = readEdges(frontmatter);
  if (!read.ok) {
    throw new Error(`expected well-shaped edges, but: ${read.problem}`);
  }
  return read.edges;
};

const problem = (frontmatter: JsonObject) => {
  const read: Edges = readEdges(frontmatter);
  if (read.ok) {
    throw new Error("expected edges that are not well-shaped");
  }
  return read.problem;
};

describe("readEdges accepts edges", () => {
  test("absent or empty", () => {
    expect(edges({ title: "A" })).toEqual([]);
    expect(edges({ assumes: [], continues: [] })).toEqual([]);
  });

  test("as ids or mappings, with quotes as a set", () => {
    expect(
      edges({
        assumes: [
          "b",
          { id: "c" },
          { id: "d", quote: "One" },
          { id: "e", quote: ["Two", "One", "Two"] },
        ],
        continues: ["a"],
      })
    ).toEqual([
      { quotes: [], target: "a", type: "continues" },
      { quotes: [], target: "b", type: "assumes" },
      { quotes: [], target: "c", type: "assumes" },
      { quotes: ["One"], target: "d", type: "assumes" },
      { quotes: ["One", "Two"], target: "e", type: "assumes" },
    ]);
  });

  test("naming one dot under both types", () => {
    expect(edges({ assumes: ["a"], continues: ["a"] })).toHaveLength(2);
  });

  test("as values: the same type, target and quotes are the same edge", () => {
    const key = (frontmatter: JsonObject) =>
      edges(frontmatter).map(edgeKey).join();
    const quoted = (quote: string | string[]) => ({
      assumes: [{ id: "a", quote }],
    });
    expect(key(quoted(["x", "y"]))).toBe(key(quoted(["y", "x", "x"])));
    expect(key(quoted("x y"))).toBe(key(quoted([" x\n\ty ", "x  y"])));
    expect(key(quoted("x"))).not.toBe(key(quoted(["x", "y"])));
    expect(key(quoted("xy"))).not.toBe(key(quoted("x y")));
    expect(key({ assumes: ["a"] })).not.toBe(key({ continues: ["a"] }));
  });
});

describe("readEdges rejects edges", () => {
  test("that are not a list", () => {
    expect(problem({ continues: "a" })).toBe("`continues` is not a list");
    expect(problem({ assumes: null })).toBe("`assumes` is not a list");
    expect(problem({ assumes: { id: "a" } })).toBe("`assumes` is not a list");
  });

  test("with an entry that is not an id or a mapping", () => {
    expect(problem({ continues: ["On-Attention"] })).toBe(
      '`continues` lists `"On-Attention"`, which is not an id'
    );
    expect(problem({ continues: [12] })).toBe(
      "`continues` lists `12`; each entry is an id or a mapping with `id` and `quote`"
    );
    expect(problem({ continues: [["a"]] })).toBe(
      '`continues` lists `["a"]`; each entry is an id or a mapping with `id` and `quote`'
    );
  });

  test("with a mapping missing its id, or with another key", () => {
    expect(problem({ assumes: [{ quote: "x" }] })).toBe(
      "an entry in `assumes` has no `id`"
    );
    expect(problem({ assumes: [{ id: "index" }] })).toBe(
      'an entry in `assumes` has the id `"index"`, which is not an id'
    );
    expect(problem({ assumes: [{ id: "a", quotes: "x" }] })).toBe(
      "an entry in `assumes` has the key `quotes`; only `id` and `quote` are allowed"
    );
  });

  test("with a quote that is empty, whitespace or not text", () => {
    expect(problem({ assumes: [{ id: "a", quote: "" }] })).toBe(
      "the quote on `assumes: a` is empty"
    );
    expect(problem({ assumes: [{ id: "a", quote: " \n\t" }] })).toBe(
      "the quote on `assumes: a` is empty"
    );
    expect(problem({ assumes: [{ id: "a", quote: [] }] })).toBe(
      "the quote on `assumes: a` is an empty list"
    );
    expect(problem({ assumes: [{ id: "a", quote: ["x", 1] }] })).toBe(
      "the quote on `assumes: a` has `1`, which is not text"
    );
  });

  test("naming one dot twice under one type", () => {
    expect(problem({ continues: ["a", { id: "a", quote: "x" }] })).toBe(
      "`continues` names `a` more than once"
    );
  });
});
