// The body reader's fingerprint, as VERSION_CONTROL.md §13 has one for the
// readers of history: a digest of what `analyse` returns on fixed bodies that
// use everything it reads, and of the MDX package's version. What is kept of a
// body is a function of its text and of this, so a cache file records it and
// a changed reader never loads what an older one found. Changing `analyse`,
// or updating `@mdx-js/mdx`, changes the fingerprint, and a test compares it
// with the one recorded here.
import { createHash } from "node:crypto";
import { analyse } from "./body";

/** The version of `@mdx-js/mdx` that the fingerprint was recorded with. */
export const MDX_VERSION = "3.1.1";

/** What the readers' fingerprint was when it was last recorded. */
export const RECORDED = "424f7b88117959670703a33b66205ed68d6330c5";

/** Bodies that use every construct `analyse` reads, and each way it fails. */
const BODIES: readonly string[] = [
  'Plain words, a [dot](/a#part), an ![image](pic.svg "Title") and [a reference][ref].\n\n[ref]: ./sub/b.png\n',
  "MDX has no autolinks: <https://example.com/x>.\n",
  'import X from "y"\n\nexport const z = 1\n\nText.\n',
  "A sum {1 + 1}, a name {props.x} and a comment {/* kept */}.\n\n{call()}\n",
  '<Plot points={[3, -5, +2, "a", true, null, 1.5]} label="n" meta={{ a: 1, "b": [2] }} tpl={`plain`} />\n',
  // biome-ignore lint/suspicious/noTemplateCurlyInString: a body with computation in a template
  "<Bad f={() => 1} g={fn()} h={x} i={a.b} j={[...r]} k={{ ...o }} l={{ [c]: 1 }} m={{ n }} p={`a${x}`} q={<b />} r={/x/} s={1n} t={[, 1]} u={1 + 2} {...rest} />\n",
  '<a href="/a/pic.svg">x</a> <img src={"b.png"} alt="" /> <Parts.Member src="c.svg" /> <ns:name href="/d" />\n',
  "<>fragment <b>bold</b></>\n\n<Margin>aside</Margin>\n",
  "Not closed <Foo>\n\nunclosed {brace\n",
  "> quoted\n>\n> - [a](/a)\n\n```js\n{not: mdx}\n```\n",
  "",
];

/** What each fixed body is found to use. */
export function bodyReadings() {
  return BODIES.map((body) => analyse(body, 5));
}

/** A digest of the readings and the package's version. */
export function bodyFingerprint(): string {
  return createHash("sha1")
    .update(JSON.stringify({ mdx: MDX_VERSION, readings: bodyReadings() }))
    .digest("hex");
}
