// C3 (ARCHITECTURE.md §15.3): every body is MDX that keeps the content rules
// of §2.6: no imports, exports or computation, props that are plain data, no
// HTML elements, and only the components the site has.
import { describe, expect, test } from "bun:test";
import { analyse } from "@/lib/content/body";
import { contentProblems, withBody } from "../helpers/content";

const PLOT = new Set(["Plot", "Margin"]);

/** The problems when a dot has this body, which starts on line 6. */
const body = (text: string, components: ReadonlySet<string> = PLOT) =>
  contentProblems([{ "dots/a.mdx": withBody(text) }], { components });

describe("C3", () => {
  test("accepts Markdown, comments in braces and registered components with plain-data props", async () => {
    expect(
      await body(
        [
          "# A heading",
          "",
          "Some *emphasis*, a `code span`, `<b>` in code and a comment {/* kept out */}.",
          "",
          "<>A fragment</>",
          "",
          "<Margin>Written on the train.</Margin>",
          "",
          '<Plot points={[3, -5, +2, "a", true, null, 1.5]} label="n" meta={{ a: 1, "b": [2], 3: [] }} t={`plain`} shown />',
          "",
          "```js",
          "{ not: mdx } and import x from 'y'",
          "```",
        ].join("\n")
      )
    ).toEqual([]);
  });

  test("rejects an import or an export, wherever it is from the top of the file", async () => {
    expect(
      await body('Text.\n\nimport X from "y"\n\nexport const z = 1\n')
    ).toEqual([
      "C3 In `dots/a.mdx` at line 8, column 1, it has an `import` or `export`; dot files have neither.",
      "C3 In `dots/a.mdx` at line 10, column 1, it has an `import` or `export`; dot files have neither.",
    ]);
  });

  test("rejects computation in braces, in text or on a line of its own", async () => {
    expect(await body("A sum {1 + 1} and {props.x}.\n\n{call()}\n")).toEqual([
      "C3 In `dots/a.mdx` at line 6, column 7, it has an expression in braces, and dot files compute nothing; a component takes its data as props.",
      "C3 In `dots/a.mdx` at line 6, column 19, it has an expression in braces, and dot files compute nothing; a component takes its data as props.",
      "C3 In `dots/a.mdx` at line 8, column 1, it has an expression in braces, and dot files compute nothing; a component takes its data as props.",
    ]);
  });

  test("rejects a prop that is not plain data, and says what it is", async () => {
    const says = (prop: string) =>
      `C3 In \`dots/a.mdx\` at line 6, column 7, the prop \`p\` is ${prop}, and props are plain data: text, numbers, true or false, null, and lists and objects of those.`;
    const cases: [string, string][] = [
      ["() => 1", "a function"],
      ["fn()", "a function call"],
      ["x", "a variable"],
      ["a.b", "a variable's property"],
      ["[...r]", "a spread"],
      ["{ ...o }", "a spread"],
      ["{ [c]: 1 }", "a computed key or a shorthand"],
      ["{ n }", "a computed key or a shorthand"],
      // biome-ignore lint/suspicious/noTemplateCurlyInString: a prop that is a template with computation
      ["`a${x}`", "a template with computation in it"],
      ["<b />", "markup"],
      ["/x/", "a pattern"],
      ["1n", "a bigint"],
      ["[, 1]", "a gap in a list"],
      ["1 + 2", "computation"],
    ];
    for (const [prop, what] of cases) {
      // biome-ignore lint/performance/noAwaitInLoops: each case is its own history
      expect(await body(`<Plot p={${prop}} />\n`)).toEqual([says(what)]);
    }
  });

  test("rejects an address that is not text, which nothing could check", async () => {
    const says = (prop: string) =>
      `C3 In \`dots/a.mdx\` at line 6, column 7, the prop \`${prop}\` is an address, and an address is written as text.`;
    const cases: [string, string][] = [
      ['href={["/x"]}', "href"],
      ['href={{ pathname: "/x" }}', "href"],
      ["src={3}", "src"],
      ["src={null}", "src"],
      ["href", "href"],
    ];
    for (const [written, prop] of cases) {
      // biome-ignore lint/performance/noAwaitInLoops: each case is its own history
      expect(await body(`<Plot ${written} />\n`)).toEqual([says(prop)]);
    }
  });

  test("rejects props spread from somewhere else", async () => {
    expect(await body("<Plot {...rest} />\n")).toEqual([
      "C3 In `dots/a.mdx` at line 6, column 7, it spreads props with `{...}`; props are written out as plain data.",
    ]);
  });

  test("rejects an HTML element, whatever its name and attributes", async () => {
    const says = (column: number, name: string) =>
      `C3 In \`dots/a.mdx\` at line 6, column ${column}, \`<${name}>\` is an HTML element, and dot files have none.`;
    // `<margin>` is `<Margin>` mistyped. What an element holds is not judged.
    expect(
      await body(
        'A <b style="color: red">x</b> <script /> <margin p={fn()} /> <my-tag />\n'
      )
    ).toEqual([
      says(3, "b"),
      says(31, "script"),
      says(42, "margin"),
      says(62, "my-tag"),
    ]);
    expect(await body("<div>\n\nText.\n\n</div>\n")).toEqual([says(1, "div")]);
  });

  test("rejects a component the site does not have, however it is written", async () => {
    expect(
      await body("<Margin>ok</Margin> <Aside /> <Parts.Member /> <ns:name />\n")
    ).toEqual([
      "C3 In `dots/a.mdx` at line 6, column 21, `<Aside>` is not a component the site has.",
      "C3 In `dots/a.mdx` at line 6, column 31, `<Parts.Member>` is not a component the site has.",
      "C3 In `dots/a.mdx` at line 6, column 48, `<ns:name>` is not a component the site has.",
    ]);
    // With none registered, as now, the same body fails at its first one.
    expect(await body("<Margin>ok</Margin>\n", new Set())).toEqual([
      "C3 In `dots/a.mdx` at line 6, column 1, `<Margin>` is not a component the site has.",
    ]);
  });

  test("rejects a body that is not MDX, saying where from the top of the file", async () => {
    expect(await body("Fine.\n\nNot closed <Foo>\n\nbut then more\n")).toEqual([
      "C3 In `dots/a.mdx` at line 8, column 1, it is not valid MDX: expected a closing tag for `<Foo>` (8:12-8:17) before the end of `paragraph`.",
    ]);
    expect(await body("A brace {unclosed\n")).toEqual([
      "C3 In `dots/a.mdx` at line 6, column 18, it is not valid MDX: unexpected end of file in expression, expected a corresponding closing brace for `{`.",
    ]);
  });

  test("rejects an autolink, which MDX does not have, and says to write a link", async () => {
    const [problem] = await body("See <https://example.com/x>.\n");
    expect(problem).toStartWith(
      "C3 In `dots/a.mdx` at line 6, column 12, it is not valid MDX:"
    );
    expect(problem).toContain("use `[text](url)`");
  });
});

describe("a body's reading", () => {
  test("counts positions from the line the body starts on", () => {
    expect(analyse("[a](/x)\n\n[b](/y)\n", 1).links.map((l) => l.line)).toEqual(
      [1, 3]
    );
    expect(analyse("[a](/x)\n\n[b](/y)\n", 6).links.map((l) => l.line)).toEqual(
      [6, 8]
    );
  });

  test("lists what it uses and links to, and nothing else", () => {
    expect(
      analyse('<Plot points={[1]} /> [a](/x) <>text</> <Plot src="p.svg" />', 1)
    ).toEqual({
      issues: [],
      links: [
        { column: 23, line: 1, url: "/x" },
        { column: 47, line: 1, url: "p.svg" },
      ],
      uses: [
        { column: 1, line: 1, name: "Plot" },
        { column: 41, line: 1, name: "Plot" },
      ],
    });
  });

  test("reads a body nested far deeper than a call stack could follow", () => {
    const quotes = `${"> ".repeat(2000)}deep [a](/x)\n`;
    const found = analyse(quotes, 1);
    expect(found.issues).toEqual([]);
    expect(found.links.map((l) => l.url)).toEqual(["/x"]);
  });
});
