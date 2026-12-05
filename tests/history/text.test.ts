// Text rules shared by history (VERSION_CONTROL.md §5, §7.1).
import { expect, test } from "bun:test";
import { normaliseMessage, WHITESPACE } from "@/lib/history/text";

const JS_WHITESPACE = /\s/u;

test("the fixed whitespace set is what JavaScript's \\s matches", () => {
  const differ: string[] = [];
  for (let code = 0; code <= 0x10_ff_ff; code += 1) {
    const char = String.fromCodePoint(code);
    if (JS_WHITESPACE.test(char) !== WHITESPACE.test(char)) {
      differ.push(code.toString(16));
    }
  }
  expect(differ).toEqual([]);
});

// One pass over these spaces takes milliseconds; retrying from every start
// would take most of a minute and time the test out.
test("normalising a message takes one pass over a long run of spaces", () => {
  const run = " ".repeat(200_000);
  expect(normaliseMessage(`a${run}b${run}`)).toBe(`a${run}b`);
});
