// How a report says a commit is corrected (VERSION_CONTROL.md §9): a commit
// that is not pushed is changed, one that is pushed is never rewritten.
import { describe, expect, test } from "bun:test";
import type { Problem, Rule } from "@/lib/history/problems";
import { renderProblems } from "@/lib/history/problems";

const TIP = "b".repeat(40);
const EARLIER = "a".repeat(40);

const problem = (rule: Rule, commit = EARLIER): Problem => ({
  commit,
  fix: "Fix it.",
  ids: [],
  problem: `${rule} is broken.`,
  rule,
  subject: "revise: x",
});

describe("renderProblems", () => {
  test("says only what to fix when it is not told where the commits stand", () => {
    expect(renderProblems([problem("R4")])).toBe(
      "aaaaaaa revise: x\n  R4 (§8.2)  R4 is broken.\n      Fix: Fix it."
    );
  });

  test("gives both remedies when a replacement depends on the full change", () => {
    for (const rule of ["G2", "G5", "E2", "D2", "R2", "R4", "K3"] as const) {
      const text = renderProblems([problem(rule)], { tip: TIP });
      expect(text).toContain(
        "if the same changes can pass with a different message"
      );
      expect(text).toContain(
        "If no message can make those changes pass, use a note-only override"
      );
      expect(text).toContain(
        "Run `bun dot check` after committing the override"
      );
    }
  });

  test("and by exempting it when what it changed is wrong, or when any of its problems is", () => {
    for (const rules of [
      ["W5"],
      ["G4"],
      ["G6"],
      ["G1"],
      ["R4", "W7"],
    ] as const) {
      expect(
        renderProblems(
          rules.map((rule) => problem(rule)),
          { tip: TIP }
        )
      ).toEndWith(
        "\n      If it is already pushed: add an override for it, without a `message`, which exempts it from the rules (VERSION_CONTROL.md §9)."
      );
    }
  });

  test("says that the tip, which no override can name yet, is corrected in a new commit", () => {
    // With a rule read from HEAD alone beside it, the commit is still at fault.
    for (const rules of [["R4"], ["C2", "R4"]] as const) {
      expect(
        renderProblems(
          rules.map((rule) => problem(rule, TIP)),
          { tip: TIP }
        )
      ).toEndWith(
        "\n      If it is already pushed: fix it in a new commit, which can carry an override for this one (VERSION_CONTROL.md §9)."
      );
    }
  });

  test("and mentions no override for what is read from HEAD alone, which none could answer", () => {
    for (const rule of [
      "C1",
      "C2",
      "C3",
      "H2",
      "O1",
      "O2",
      "O3",
      "O4",
    ] as const) {
      const text = renderProblems([problem(rule, TIP)], { tip: TIP });
      expect(text).toEndWith(
        "\n      If it is already pushed: fix it in a new commit."
      );
    }
  });

  test("says nothing about being pushed of a commit that was checked but not made", () => {
    const text = renderProblems([problem("R4", TIP), problem("W7")], {
      tip: TIP,
      unmade: TIP,
    });
    const [made, unmade] = text.split("\n\n").reverse();
    expect(made).toContain("If it is already pushed: add an override");
    expect(unmade).not.toContain("pushed");
  });

  test("gives one line for each commit, however many rules it breaks", () => {
    const text = renderProblems(
      [problem("R4"), problem("R2"), problem("G2", TIP)],
      { tip: TIP }
    );
    expect(text.match(/If it is already pushed/gu)).toHaveLength(2);
  });
});
