// Commit messages (VERSION_CONTROL.md §7): the grammar, trailers and the
// class of each commit, with the reason a rejected one gives.
import { describe, expect, test } from "bun:test";
import { classify, compose } from "@/lib/history/message";
import { normaliseMessage } from "@/lib/history/text";

const read = (message: string) => classify(normaliseMessage(message));

const why = (message: string, isUtf8 = true) => {
  const result = classify(normaliseMessage(message), isUtf8);
  if (result.class !== "rejected") {
    throw new Error(`expected a rejected message, but it is ${result.class}`);
  }
  return result.why;
};

describe("editorial commits", () => {
  test("name their dots in a final paragraph of trailers", () => {
    expect(read("dot: Writing to think\n\nDot: writing-to-think\n")).toEqual({
      checked: [],
      class: "editorial",
      deferred: [],
      dots: ["writing-to-think"],
      reason: "",
      type: "dot",
    });
  });

  test("keep every paragraph before the trailers as the reason", () => {
    const message = [
      "revise: attention isn't the problem",
      "",
      "A month mostly off my phone.",
      "Notes: the next line is still the reason.",
      "",
      "Second paragraph.",
      "",
      "Dot: on-attention",
      "Dot: on-direction",
      "Checked: on-scarcity",
      "Defer: on-time 2027-02-01",
      "Co-authored-by: Someone <someone@example.com>",
      "Signed-off-by: Someone <someone@example.com>",
    ].join("\n");
    expect(read(message)).toEqual({
      checked: ["on-scarcity"],
      class: "editorial",
      deferred: [{ id: "on-time", until: "2027-02-01" }],
      dots: ["on-attention", "on-direction"],
      reason:
        "A month mostly off my phone.\nNotes: the next line is still the reason.\n\nSecond paragraph.",
      type: "revise",
    });
  });

  test("are read after normalising: CRLF, trailing spaces, outer blank lines", () => {
    expect(
      read("\n\nrevisit: still holds  \r\n\r\nDot: a\t\r\n\n")
    ).toMatchObject({ class: "editorial", dots: ["a"], type: "revisit" });
  });

  test("may start the title with any character but whitespace", () => {
    expect(read("dot: Été\n\nDot: ete")).toMatchObject({ type: "dot" });
    expect(read("dot: `code` first\n\nDot: a")).toMatchObject({ type: "dot" });
  });

  test("are told apart from look-alikes by A to Z only", () => {
    // U+212A, the Kelvin sign, folds to k in Unicode but is not a letter A–Z.
    expect(read("dot: A\n\nChec\u212aed: b\n\nDot: a")).toMatchObject({
      class: "editorial",
      reason: "Chec\u212aed: b",
    });
  });
});

describe("non-editorial commits", () => {
  test("have a conventional code type or no subject word", () => {
    for (const message of [
      "chore: move a dot",
      "feat(ui): a scope makes no subject word",
      "feat!: nor does a bang",
      "fix(ui)!: scoped breaking change",
      "other(ui): an unreserved scoped subject",
      "Update on-attention.mdx",
      "Merge branch 'spike'",
      "",
      "fix: the dot: format, mid-line",
      "chore: x\n\nThe Dot: line must start the line",
      "docs: the Checked: and Defer: lines, mid-line",
    ]) {
      expect({ class: read(message).class, message }).toEqual({
        class: "non-editorial",
        message,
      });
    }
  });

  test("include every code type §7.4 lists, in any case", () => {
    for (const type of [
      "build",
      "chore",
      "ci",
      "docs",
      "feat",
      "fix",
      "perf",
      "refactor",
      "revert",
      "style",
      "test",
    ]) {
      expect([type, read(`${type}: x`).class]).toEqual([type, "non-editorial"]);
      expect(read(`${type.toUpperCase()} : x`).class).toBe("non-editorial");
    }
  });

  test("include messages that are not UTF-8 unless they are near", () => {
    expect(classify("chore: caf\ufffd", false)).toEqual({
      class: "non-editorial",
    });
  });
});

describe("rejected commits", () => {
  test("have a subject word that is neither a kind nor a code type", () => {
    expect(why("fixup: x")).toEqual([
      "`fixup:` is neither a writing kind (`dot:`, `revise:`, `revisit:`) nor a code type such as `fix:` or `chore:`",
      "no `Dot:` trailer names the dot",
    ]);
    expect(why("WIP: x\n\nDot: a")[0]).toContain("`wip:` is neither");
  });

  test("write the kind other than exactly, in lowercase with one space", () => {
    const exactly =
      "the subject starts with `revise: ` exactly, in lowercase with one space, then the title";
    for (const subject of [
      "Revise: x",
      "REVISE: x",
      "revise:x",
      "revise :x",
      "revise:  x",
      " revise: x",
      "revise:",
    ]) {
      expect({ subject, why: why(`${subject}\n\nReason.\n\nDot: a`) }).toEqual({
        subject,
        why: [exactly],
      });
    }
  });

  test("recognise scoped and marked writing kinds even without a trailer", () => {
    for (const [kind, subject] of [
      ["dot", "dot(ui): new"],
      ["revise", "revise!: change"],
      ["revisit", " Revisit(context)! : look again"],
    ]) {
      expect(why(subject)[0]).toContain(`starts with \`${kind}: \` exactly`);
      expect(why(`${subject}\n\nDot: a`)[0]).toContain(
        `starts with \`${kind}: \` exactly`
      );
    }
    expect(why("revise!: caf\ufffd", false)).toEqual([
      "the message is not valid UTF-8",
    ]);
  });

  test("have a Dot line under any other subject", () => {
    expect(why("feat: x\n\nDot: a")).toEqual([
      "a `Dot:` line needs a subject that starts `dot:`, `revise:` or `revisit:`, not `feat: x`",
    ]);
    expect(why("Update a.mdx\n\n  dot : a")[0]).toBe(
      "a `Dot:` line needs a subject that starts `dot:`, `revise:` or `revisit:`, not `Update a.mdx`"
    );
    // The fixed whitespace includes U+00A0.
    expect(why("chore: x\n\n\u00a0Dot: a")[0]).toBe(
      "a `Dot:` line needs a subject that starts `dot:`, `revise:` or `revisit:`, not `chore: x`"
    );
  });

  test("have a review line under any other subject", () => {
    expect(why("docs: notes\n\nChecked: a")).toEqual([
      "a `Checked:` line needs a subject that starts `dot:`, `revise:` or `revisit:`, not `docs: notes`",
      "no `Dot:` trailer names the dot",
    ]);
    expect(why("fix: x\n\nWhy.\n\n defer: a 2027-01-01")[0]).toBe(
      "a `Defer:` line needs a subject that starts `dot:`, `revise:` or `revisit:`, not `fix: x`"
    );
  });

  test("name no dot", () => {
    expect(why("revise: x")).toEqual(["no `Dot:` trailer names the dot"]);
    expect(why("revisit: x\n\nChecked: a")).toEqual([
      "no `Dot:` trailer names the dot",
    ]);
  });

  test("leave the subject without an empty line, or use two", () => {
    expect(why("revise: x\nDot: a")).toEqual([
      "the subject is one line, followed by an empty line",
    ]);
    expect(why("revise: x\n\nReason.\n\n\nDot: a")).toEqual([
      "paragraphs are separated by exactly one empty line",
    ]);
  });

  test("put text in the trailer paragraph", () => {
    expect(why("revise: x\n\nReason.\nDot: a")).toEqual([
      "the last paragraph holds only trailers such as `Dot: <id>`, and `Reason.` is not one",
    ]);
    expect(why("revise: x\n\nDot:on-attention")).toEqual([
      "the last paragraph holds only trailers such as `Dot: <id>`, and `Dot:on-attention` is not one",
      "no `Dot:` trailer names the dot",
    ]);
    expect(why("revise: x\n\nDot:  a")[0]).toContain("`Dot:  a` is not one");
  });

  test("put a trailer history reads anywhere but the last paragraph", () => {
    expect(why("revise: x\n\nChecked: a\n\nDot: b")).toEqual([
      "`Checked: a` names a trailer outside the last paragraph, where history would not read it",
    ]);
    expect(why("revise: x\n\ndefer : a 2027-01-01\n\nDot: b")).toHaveLength(1);
  });

  test("use keys in the wrong case, or keys history does not know", () => {
    expect(why("revise: x\n\nReason.\n\ndot: a")).toEqual([
      "no `Dot:` trailer names the dot",
      "trailer keys are case-sensitive: `dot: a` should start `Dot:`",
    ]);
    expect(
      why("revise: x\n\nReason.\n\nDot: a\nCo-Authored-By: B <b@b>")
    ).toEqual([
      "trailer keys are case-sensitive: `Co-Authored-By: B <b@b>` should start `Co-authored-by:`",
    ]);
    expect(why("revise: x\n\nReason.\n\nDot: a\nReviewed-by: B")).toEqual([
      "`Reviewed-by` is not a trailer a writing commit can have; those are `Dot`, `Checked`, `Defer`, `Co-authored-by`, `Signed-off-by`",
    ]);
  });

  test("give values of the wrong form", () => {
    expect(why("revise: x\n\nReason.\n\nDot: On-Attention")).toEqual([
      "in `Dot: On-Attention`, `On-Attention` is not an id",
    ]);
    expect(why("revisit: x\n\nDot: a\nChecked: index")).toEqual([
      "in `Checked: index`, `index` is not an id",
    ]);
    for (const value of [
      "b",
      "b soon",
      "b 2027-1-1",
      "b  2027-01-01",
      "b 2027-01-01 x",
      "b 2027-01-01x",
      "b x2027-01-01",
    ]) {
      expect(why(`revisit: x\n\nDot: a\nDefer: ${value}`)).toEqual([
        `\`Defer: ${value}\` should be an id, one space and a date: \`Defer: <id> YYYY-MM-DD\``,
      ]);
    }
  });

  test("are not UTF-8 but near", () => {
    expect(why("revise: caf\ufffd\n\nDot: a", false)).toEqual([
      "the message is not valid UTF-8",
    ]);
  });
});

describe("compose", () => {
  test("writes the subject, the reason and the trailers, as the grammar reads them back", () => {
    for (const type of ["dot", "revise", "revisit"] as const) {
      for (const dots of [["a"], ["a", "b-c"]]) {
        for (const reason of ["", "Why.", "One.\n\nTwo.\nStill two."]) {
          for (const review of [
            {},
            { checked: ["x"] },
            {
              checked: ["x", "y"],
              deferred: [{ id: "z", until: "2027-01-31" }],
            },
          ]) {
            const message = compose({
              dots,
              reason,
              summary: "Attention isn't the problem",
              type,
              ...review,
            });
            expect(message.endsWith("\n")).toBe(true);
            expect(read(message)).toEqual({
              checked: [],
              class: "editorial",
              deferred: [],
              dots,
              reason,
              type,
              ...review,
            });
          }
        }
      }
    }
  });

  test("tidies a reason to the grammar's one empty line and no trailing space", () => {
    const message = compose({
      dots: ["a"],
      reason: "\n\nFirst.  \r\n\r\n\r\n\n  \nSecond.\t\n\n",
      summary: "  Title  ",
      type: "revise",
    });
    expect(message).toBe("revise: Title\n\nFirst.\n\nSecond.\n\nDot: a\n");
    expect(read(message)).toMatchObject({
      class: "editorial",
      reason: "First.\n\nSecond.",
    });
  });

  test("writes what it is given, so that a summary over two lines or a trailer in the reason is rejected rather than changed", () => {
    expect(
      read(compose({ dots: ["a"], summary: "One\ntwo", type: "dot" })).class
    ).toBe("rejected");
    expect(
      read(
        compose({
          dots: ["a"],
          reason: "Dot: b",
          summary: "Title",
          type: "revise",
        })
      ).class
    ).toBe("rejected");
  });
});
