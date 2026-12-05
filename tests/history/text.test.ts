// Text rules shared by history (VERSION_CONTROL.md §5, §7.1).
import { describe, expect, test } from "bun:test";
import {
  foldCase,
  isId,
  isWhitespace,
  norm,
  normaliseMessage,
  WHITESPACE,
} from "@/lib/history/text";

const JS_WHITESPACE = /\s/u;

describe("whitespace", () => {
  test("the fixed set is what JavaScript's \\s matches", () => {
    const differ: string[] = [];
    for (let code = 0; code <= 0x10_ff_ff; code += 1) {
      const char = String.fromCodePoint(code);
      const listed = char.length === 1 && isWhitespace(char.charCodeAt(0));
      if (
        JS_WHITESPACE.test(char) !== WHITESPACE.test(char) ||
        listed !== WHITESPACE.test(char)
      ) {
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
});

describe("norm", () => {
  test("turns each run of whitespace into one space, with none at the ends", () => {
    expect(norm(" \t one\r\n\r\ntwo\u00a0\u3000three \n")).toBe(
      "one two three"
    );
  });

  test("gives the empty string for whitespace alone", () => {
    expect(norm("")).toBe("");
    expect(norm(" \n\t\ufeff")).toBe("");
  });

  test("keeps Markdown as written", () => {
    expect(norm("*Emphasis*  and [a link](/a)")).toBe(
      "*Emphasis* and [a link](/a)"
    );
  });
});

describe("ids", () => {
  test("are lowercase letters, digits and single hyphens, from a letter", () => {
    const valid = ["a", "on-attention", "x2", "a-1-b", "indexes", "index-2"];
    expect(valid.filter((id) => !isId(id))).toEqual([]);
  });

  test("are never index, empty, numeric or anything with other characters", () => {
    const invalid = [
      "",
      "index",
      "-",
      "1a",
      "a-",
      "-a",
      "a--b",
      "A",
      "on_attention",
      "a.mdx",
      "é",
      "a b",
      "a\n",
    ];
    expect(invalid.filter(isId)).toEqual([]);
  });
});

test("case folding changes only the letters A to Z", () => {
  expect(foldCase("Habits/ÉTÉ-K\u212a")).toBe("habits/ÉtÉ-k\u212a");
});
