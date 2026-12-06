// Proposing an id from a title (ARCHITECTURE.md §2.1).
import { describe, expect, test } from "bun:test";
import { MAX_ID_LENGTH, proposeId } from "@/lib/authoring/ids";
import { isId } from "@/lib/history/text";

describe("proposeId", () => {
  test("joins a title's words in lowercase with hyphens", () => {
    expect(proposeId("On attention")).toBe("on-attention");
    expect(proposeId("Writes and write-nots")).toBe("writes-and-write-nots");
    expect(proposeId("  Two   paths\t")).toBe("two-paths");
    expect(proposeId("Does rewriting count as thinking?")).toBe(
      "does-rewriting-count-as-thinking"
    );
  });

  test("drops accents and apostrophes instead of splitting a word at them", () => {
    expect(proposeId("Attention isn't the problem")).toBe(
      "attention-isnt-the-problem"
    );
    expect(proposeId("Attention isn’t the problem")).toBe(
      "attention-isnt-the-problem"
    );
    expect(proposeId("Café déjà vu")).toBe("cafe-deja-vu");
  });

  test("keeps digits inside the id and starts at the first word that starts with a letter", () => {
    expect(proposeId("10 small habits")).toBe("small-habits");
    expect(proposeId("Week 3 notes")).toBe("week-3-notes");
    expect(proposeId("2026")).toBeUndefined();
  });

  test("stops at the last whole word that fits, and cuts a first word that does not", () => {
    const id = proposeId(
      "A very long title that goes on and on about nothing in particular at all"
    );
    expect(id).toBe("a-very-long-title-that-goes-on-and-on");
    expect(id?.length).toBeLessThanOrEqual(MAX_ID_LENGTH);
    expect(proposeId("x".repeat(60))).toBe("x".repeat(MAX_ID_LENGTH));
  });

  test("gives nothing when no word is left, or when the words make only the reserved name", () => {
    expect(proposeId("")).toBeUndefined();
    expect(proposeId("?! …")).toBeUndefined();
    expect(proposeId("你好")).toBeUndefined();
    expect(proposeId("Index")).toBeUndefined();
  });

  test("always gives an id or nothing, whatever the title", () => {
    const alphabet = "aZ09 -_'’?!é你\n\t.:/";
    let seed = 20_261_206;
    const next = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed;
    };
    for (let n = 0; n < 500; n += 1) {
      let title = "";
      for (let i = next() % 90; i > 0; i -= 1) {
        title += alphabet[next() % alphabet.length];
      }
      const id = proposeId(title);
      expect(id === undefined || (isId(id) && id.length <= MAX_ID_LENGTH)).toBe(
        true
      );
    }
  });
});
