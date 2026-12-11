// C2 (ARCHITECTURE.md §15.3): every address in a body whose first segment is an
// id names a dot at HEAD, one with a path after it names a file in that dot's
// bundle, and a relative address names a file in the dot's own bundle.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compile } from "@/lib/content/compile";
import type { Dots } from "@/lib/content/links";
import { resolve } from "@/lib/content/links";
import { contentProblems, dot, THOUGHT, withBody } from "../helpers/content";

/** A bundle `two` with a sketch and a file in a folder, and a single file `one`. */
const SITE = {
  "dots/one.mdx": withBody("One.\n"),
  "dots/two/index.mdx": withBody("Two.\n"),
  "dots/two/my pic.svg": "<svg/>",
  "dots/two/parts/a.png": "x",
  "dots/two/sketch.svg": "<svg/>",
};

/** Components that take addresses, as the site might have. */
const COMPONENTS = new Set(["Figure", "More"]);

/** The problems when `dots/main/index.mdx`, a bundle, has this body. */
const inBundle = (body: string) =>
  contentProblems(
    [
      {
        ...SITE,
        "dots/main/index.mdx": withBody(body),
        "dots/main/pic.svg": "x",
      },
    ],
    { components: COMPONENTS }
  );

/** The problems when `dots/main.mdx`, a single file, has this body. */
const inFile = (body: string) =>
  contentProblems([{ ...SITE, "dots/main.mdx": withBody(body) }]);

describe("C2", () => {
  test("accepts links to dots, their files, the site's own pages and other sites", async () => {
    expect(
      await inBundle(
        [
          "A [dot](/one), a [bundle](/two), [its file](/two/sketch.svg), [a deeper one](/two/parts/a.png),",
          "[a trailing slash](/two/), [a fragment](/one#part), [a query](/two/sketch.svg?v=2),",
          "[encoded](/two/my%20pic.svg), [the timeline](/-/timeline), [the feed](/feed.xml),",
          "[home](/), [elsewhere](https://example.com/one), [mail](mailto:a@example.com),",
          "[protocol-relative](//example.com/one), [this page](#top), [a query only](?a=1) and [nothing]().",
        ].join("\n")
      )
    ).toEqual([]);
  });

  test("accepts a relative address that names a file in the dot's own bundle", async () => {
    expect(
      await inBundle(
        [
          "![here](pic.svg) ![dotted](./pic.svg) ![out and back](parts/../pic.svg)",
          "",
          "[reference][r]",
          "",
          "[r]: pic.svg",
          "",
          '<Figure src="pic.svg" alt="" /> <More href={"pic.svg"}>pic</More>',
        ].join("\n")
      )
    ).toEqual([]);
  });

  test("reads an address written as a template with nothing computed in it", async () => {
    expect(await inBundle("<Figure src={`pic.svg`} />\n")).toEqual([]);
    expect(await inBundle("<More href={`/nowhere`}>a</More>\n")).toEqual([
      "C2 In `dots/main/index.mdx` at line 6, column 7, `/nowhere` goes to `nowhere`, which is not a dot.",
    ]);
  });

  test("accepts what is written in a dot that is a single file, when it is absolute", async () => {
    expect(await inFile("[a](/one) and [b](/two/sketch.svg)\n")).toEqual([]);
  });

  test("rejects a link to a dot that is not there, and says where it is from the top of the file", async () => {
    expect(
      await inFile("Fine.\n\nSee [it](/no-such-dot) and ![x](/gone/pic.svg).\n")
    ).toEqual([
      "C2 In `dots/main.mdx` at line 8, column 5, `/no-such-dot` goes to `no-such-dot`, which is not a dot.",
      "C2 In `dots/main.mdx` at line 8, column 28, `/gone/pic.svg` goes to `gone`, which is not a dot.",
    ]);
  });

  test("rejects an address that names no file in the bundle it goes to", async () => {
    expect(
      await inBundle(
        "[a](/two/missing.svg) [b](/two/index.mdx) [c](/one/sketch.svg) [d](/two//sketch.svg)\n"
      )
    ).toEqual([
      "C2 In `dots/main/index.mdx` at line 6, column 1, `/two/missing.svg` names no file in the bundle of `two`.",
      "C2 In `dots/main/index.mdx` at line 6, column 23, `/two/index.mdx` names no file in the bundle of `two`.",
      "C2 In `dots/main/index.mdx` at line 6, column 43, `/one/sketch.svg` names no file in the bundle of `one`.",
      "C2 In `dots/main/index.mdx` at line 6, column 64, `/two//sketch.svg` names no file in the bundle of `two`.",
    ]);
  });

  test("rejects a relative address that names no file beside the dot's text, or leaves its bundle", async () => {
    expect(
      await inBundle(
        "![a](missing.svg) ![b](../two/sketch.svg) ![c](parts/) ![d](/main/missing.svg)\n"
      )
    ).toEqual([
      "C2 In `dots/main/index.mdx` at line 6, column 1, `missing.svg` names no file in the bundle of `main`.",
      "C2 In `dots/main/index.mdx` at line 6, column 19, `../two/sketch.svg` leaves the bundle of `main`.",
      "C2 In `dots/main/index.mdx` at line 6, column 43, `parts/` names no file in the bundle of `main`.",
      "C2 In `dots/main/index.mdx` at line 6, column 56, `/main/missing.svg` names no file in the bundle of `main`.",
    ]);
  });

  test("rejects a relative address in a dot that is a single file, which has nothing beside it", async () => {
    expect(await inFile("![a](pic.svg)\n")).toEqual([
      "C2 In `dots/main.mdx` at line 6, column 1, `pic.svg` is a relative address, but `main` is a single file with nothing beside it to name.",
    ]);
  });

  test("rejects an address that is not well formed, in a component or a definition", async () => {
    expect(
      await inBundle(
        '[a](/two/%E0%A4%A.svg)\n\n<More href="/nope">x</More>\n\n[r]: /nowhere\n'
      )
    ).toEqual([
      "C2 In `dots/main/index.mdx` at line 6, column 1, `/two/%E0%A4%A.svg` is not a well-formed address.",
      "C2 In `dots/main/index.mdx` at line 8, column 7, `/nope` goes to `nope`, which is not a dot.",
      "C2 In `dots/main/index.mdx` at line 10, column 1, `/nowhere` goes to `nowhere`, which is not a dot.",
    ]);
  });

  test("reads the dots at HEAD, not an earlier commit's", async () => {
    expect(
      await contentProblems([
        { ...SITE, "dots/main.mdx": withBody("[a](/one)\n") },
        {
          ...SITE,
          "dots/main.mdx": withBody("[a](/two)\n"),
          "dots/one.mdx": dot(...THOUGHT),
        },
      ])
    ).toEqual([]);
    expect(
      await contentProblems([
        { ...SITE, "dots/main.mdx": withBody("[a](/one)\n") },
        { "dots/main.mdx": withBody("[a](/one)\n") },
      ])
    ).toEqual([
      "C2 In `dots/main.mdx` at line 6, column 1, `/one` goes to `one`, which is not a dot.",
    ]);
  });
});

describe("an address", () => {
  const dots: Dots = (id) =>
    id === "two"
      ? { assets: new Set(["sketch.svg", "my pic.svg"]) }
      : undefined;
  const bundle = { bundle: true, id: "two" };

  test("is made absolute, and encoded, when it is relative", () => {
    expect(resolve("./my pic.svg#a", bundle, dots)).toEqual({
      address: "/two/my%20pic.svg#a",
    });
    expect(resolve("sketch.svg?v=1", bundle, dots)).toEqual({
      address: "/two/sketch.svg?v=1",
    });
  });

  test("is made absolute in the page, however its text is written", async () => {
    for (const src of ['"sketch.svg"', '{"sketch.svg"}', "{`sketch.svg`}"]) {
      // biome-ignore lint/performance/noAwaitInLoops: three small bodies
      const Content = await compile(`<img src=${src} />`, {
        bodyLine: 1,
        dots,
        own: bundle,
      });
      // React puts a preload before an image.
      expect(renderToStaticMarkup(createElement(Content))).toContain(
        '<img src="/two/sketch.svg"/>'
      );
    }
  });

  test("stays as written when it is absolute or not the site's", () => {
    for (const url of [
      "/two/sketch.svg",
      "/-/timeline",
      "https://a.example/b",
      "#x",
      "",
    ]) {
      expect(resolve(url, bundle, dots)).toEqual({ address: url });
    }
  });
});
