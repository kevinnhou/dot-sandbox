// parse (VERSION_CONTROL.md §5), with a test for each case §19 lists.
import { describe, expect, test } from "bun:test";
import type { Parsed } from "@/lib/history/parse";
import { parse } from "@/lib/history/parse";

const encoder = new TextEncoder();
const read = (text: string) => parse(encoder.encode(text));
const dot = (yaml: string, body = "Body\n") => read(`---\n${yaml}---\n${body}`);

const accepted = (result: Parsed) => {
  if (!result.ok) {
    throw new Error(`expected parse to accept, but: ${result.problem}`);
  }
  return result;
};

const rejected = (result: Parsed) => {
  if (result.ok) {
    throw new Error(
      `expected parse to reject, but got ${JSON.stringify(result.frontmatter)}`
    );
  }
  return result.problem;
};

describe("parse accepts", () => {
  test("frontmatter and body", () => {
    const result = accepted(
      dot("title: On attention\nkind: thought\n", "Text\n\nMore text.\n")
    );
    expect(result.frontmatter).toEqual({
      kind: "thought",
      title: "On attention",
    });
    expect(result.body).toBe("Text\n\nMore text.\n");
  });

  test("dates as strings", () => {
    expect(accepted(dot("born: 2026-10-15\n")).frontmatter).toEqual({
      born: "2026-10-15",
    });
  });

  test("yes and no as strings", () => {
    expect(accepted(dot("a: yes\nb: no\nc: true\n")).frontmatter).toEqual({
      a: "yes",
      b: "no",
      c: true,
    });
  });

  test("CRLF line endings, read as LF", () => {
    const crlf = accepted(read("---\r\ntitle: A\r\n---\r\nLine\r\nLine\r\n"));
    expect(crlf).toEqual(accepted(read("---\ntitle: A\n---\nLine\nLine\n")));
  });

  test("a closing line at the end of the file", () => {
    expect(accepted(read("---\ntitle: A\n---")).body).toBe("");
  });

  test("later `---` lines as part of the body", () => {
    expect(accepted(dot("title: A\n", "One\n---\nTwo\n")).body).toBe(
      "One\n---\nTwo\n"
    );
  });

  test("`<<` as an ordinary key, not a merge", () => {
    expect(accepted(dot("<<: {b: 1}\n")).frontmatter).toEqual({
      "<<": { b: 1 },
    });
  });

  test("`__proto__` as an ordinary key", () => {
    const { frontmatter } = accepted(dot("__proto__: {a: 1}\n"));
    expect(Object.getPrototypeOf(frontmatter)).toBe(Object.prototype);
    expect(JSON.stringify(frontmatter)).toBe('{"__proto__":{"a":1}}');
  });

  test("core schema tags", () => {
    expect(accepted(dot("a: !!str 12\nb: ! 12\n")).frontmatter).toEqual({
      a: "12",
      b: "12",
    });
  });

  test("whole numbers up to ±(2^53 − 1)", () => {
    expect(
      accepted(dot("a: 9007199254740991\nb: -9007199254740991\nc: 1.5\n"))
        .frontmatter
    ).toEqual({ a: 9_007_199_254_740_991, b: -9_007_199_254_740_991, c: 1.5 });
  });

  test("collections nested 32 deep, block or flow", () => {
    const flow = `a: ${"[".repeat(31)}${"]".repeat(31)}\n`;
    const block = Array.from({ length: 32 }, (_, i) => `${" ".repeat(i)}k:`)
      .join("\n")
      .concat(" 1\n");
    accepted(dot(flow));
    accepted(dot(block));
  });

  test("many keys, each checked once for repeats", () => {
    const keys = Array.from({ length: 50_000 }, (_, i) => `k${i}: ${i}\n`);
    expect(Object.keys(accepted(dot(keys.join(""))).frontmatter)).toHaveLength(
      50_000
    );
    expect(rejected(dot(`${keys.join("")}k7: again\n`))).toBe(
      "line 50002: keys must be unique"
    );
  });

  test("edges in both forms", () => {
    const yaml =
      "assumes:\n  - other\n  - id: third\n    quote:\n      - one\n      - two\n";
    expect(accepted(dot(yaml)).frontmatter).toEqual({
      assumes: ["other", { id: "third", quote: ["one", "two"] }],
    });
  });
});

describe("parse rejects", () => {
  test("bytes that are not UTF-8", () => {
    const bytes = new Uint8Array([...encoder.encode("---\na: "), 0xff, 0x0a]);
    expect(parse(bytes)).toEqual({
      ok: false,
      problem: "the file is not valid UTF-8",
    });
  });

  test("a leading byte-order mark", () => {
    expect(rejected(read("\uFEFF---\ntitle: A\n---\n"))).toContain("start");
  });

  test("a file that does not open with `---`", () => {
    rejected(read("title: A\n---\n"));
    rejected(read("--- \ntitle: A\n---\n"));
    rejected(read("----\ntitle: A\n---\n"));
  });

  test("frontmatter with no closing line", () => {
    rejected(read("---\ntitle: A\n"));
    rejected(read("---\n"));
  });

  test("closing lines that are not exactly `---`", () => {
    expect(rejected(read("---\ntitle: A\n--- x\nBody\n"))).toContain("closing");
    expect(rejected(read("---\ntitle: A\n----\nBody\n"))).toContain("closing");
  });

  test("duplicate keys", () => {
    expect(rejected(dot("title: A\ntitle: B\n"))).toBe(
      "line 3: keys must be unique"
    );
    expect(rejected(dot('a: 1\n"a": 2\n'))).toBe("line 3: keys must be unique");
    expect(rejected(dot("a:\n  - {b: 1, 'b': 2}\n"))).toBe(
      "line 3: keys must be unique"
    );
  });

  test("collections nested more than 32 deep, on any runtime", () => {
    expect(rejected(dot(`a: ${"[".repeat(32)}${"]".repeat(32)}\n`))).toBe(
      "line 2: collections nest more than 32 deep"
    );
    const block = Array.from({ length: 33 }, (_, i) => `${" ".repeat(i)}k:`)
      .join("\n")
      .concat(" 1\n");
    expect(rejected(dot(block))).toBe(
      "line 34: collections nest more than 32 deep"
    );
    // Deep enough to exhaust the call stack, if anything recursed first.
    expect(
      rejected(dot(`a: ${"[".repeat(100_000)}${"]".repeat(100_000)}\n`))
    ).toBe("line 2: collections nest more than 32 deep");
  });

  test("a key longer than 1,024 characters", () => {
    expect(rejected(dot(`${"k".repeat(1025)}: 1\n`))).toContain("1024");
  });

  test("custom tags", () => {
    expect(rejected(dot("a: !custom x\n"))).toContain("Unresolved tag");
  });

  test("YAML 1.1 tags", () => {
    rejected(dot("a: !!timestamp 2026-10-15\n"));
    rejected(dot("a: !!binary aGVsbG8=\n"));
    rejected(dot("a: !!set {x, y}\n"));
  });

  test("aliases", () => {
    expect(rejected(dot("a: &x 1\nb: *x\n"))).toBe(
      "line 3: aliases are not allowed"
    );
    rejected(dot("<<: *x\n"));
  });

  test("an alias bomb", () => {
    const yaml = [
      "a: &a [x, x, x, x, x, x, x, x, x]",
      "b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a]",
      "c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b]",
      "d: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c]",
      "e: [*d, *d, *d, *d, *d, *d, *d, *d, *d]",
      "",
    ].join("\n");
    rejected(dot(yaml));
  });

  test("tab indentation", () => {
    rejected(dot("a:\n\t- 1\n"));
  });

  test("a %YAML directive", () => {
    rejected(dot("%YAML 1.1\na: 1\n"));
    rejected(dot("%YAML 1.2\na: 1\n"));
  });

  test("frontmatter that is not a mapping", () => {
    rejected(dot(""));
    rejected(dot("# only a comment\n"));
    rejected(dot("- a\n- b\n"));
    rejected(dot("just text\n"));
  });

  test("infinite numbers and NaN, which JSON turns into null", () => {
    rejected(dot("a: .inf\n"));
    rejected(dot("a: -.inf\n"));
    rejected(dot("a: .nan\n"));
    expect(rejected(dot("a: 1e400\n"))).toBe("line 2: numbers must be finite");
  });

  test("whole numbers beyond ±(2^53 − 1), which lose digits", () => {
    rejected(dot("a: 9007199254740993\n"));
    rejected(dot("a: -9007199254740993\n"));
    rejected(dot("a: 1e20\n"));
  });

  test("keys that are not strings", () => {
    expect(rejected(dot('1: a\n"1": b\n'))).toBe(
      "line 2: every key must be a string"
    );
    rejected(dot("true: a\n"));
    rejected(dot("null: a\n"));
    rejected(dot("? [a]\n: 1\n"));
    rejected(dot("? {a: 1}\n: 1\n"));
    rejected(dot("list:\n  - 1: a\n"));
  });
});
