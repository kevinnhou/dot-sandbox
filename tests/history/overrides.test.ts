// Overrides (VERSION_CONTROL.md §9): the file at HEAD (O1–O4, checked through
// H1), and what an override does to the commit it names and to the fold.
// Problems read as "<commit number> <rule> <problem>", numbered from 0.
import { describe, expect, test } from "bun:test";
import { check } from "@/lib/history/check";
import { extract } from "@/lib/history/extract";
import { openGit } from "@/lib/history/git";
import { renderProblems } from "@/lib/history/problems";
import type { Tree } from "../helpers/import";
import { appendHistory, importHistory } from "../helpers/import";
import { byString, extractFrom } from "../helpers/oracle";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const OVERRIDES = "vcs/overrides.json";
const BOM = String.fromCodePoint(0xfe_ff);
const NOT_A_SHA = /^2 O2 Entry \d .*, which is not a full commit SHA/u;
const REJECTED = /^1 G2 /u;

const text = (title: string, extra = "", body = "Text.\n") =>
  `---\ntitle: ${title}\n${extra}---\n${body}`;

/** A revise of `a` that gives a reason. */
const REASON = "revise: A\n\nSaid more plainly.\n\nDot: a\n";

/**
 * Commit 0 adds `a` and commit 1 revises it without a reason, breaking R4,
 * as Phase 1's deliberate mistake did.
 */
function withMistake(): TestRepo & { born: string; mistake: string } {
  const repo = createRepo();
  repo.write("dots/a.mdx", text("A"));
  const born = repo.commit("dot: A\n\nDot: a\n");
  repo.write("dots/a.mdx", text("A", "", "Better text.\n"));
  const mistake = repo.commit("revise: A\n\nDot: a\n");
  return Object.assign(repo, { born, mistake });
}

/** Commits the overrides file: text as given, anything else as JSON. */
function override(repo: TestRepo, file: unknown): string {
  repo.write(
    OVERRIDES,
    typeof file === "string" ? file : `${JSON.stringify(file, null, 2)}\n`
  );
  return repo.commit("chore: override\n");
}

/** Each problem, as "<commit number> <rule> <problem>". */
async function problemsOf(repo: TestRepo): Promise<string[]> {
  const shas = repo.git(["rev-list", "--reverse", "HEAD"]).trim().split("\n");
  return check(await extractFrom(repo)).problems.map(
    (p) => `${shas.indexOf(p.commit)} ${p.rule} ${p.problem}`
  );
}

/** The O problems of an overrides file committed after the mistake. */
async function fileProblems(
  file: (repo: { born: string; mistake: string }) => unknown
): Promise<string[]> {
  using repo = withMistake();
  override(repo, file(repo));
  return (await problemsOf(repo)).filter((p) => p.startsWith("2 O"));
}

describe("O1", () => {
  test("accepts a list of entries, each with a commit, a note and an optional message", async () => {
    using repo = withMistake();
    override(repo, [
      { commit: repo.mistake, message: REASON, note: "No reason given." },
      { commit: repo.born, note: "Read as it is." },
    ]);
    expect(await problemsOf(repo)).toEqual([]);
  });

  test("rejects a file that is not UTF-8 JSON, is not a list or repeats a key", async () => {
    const files = [
      new Uint8Array([0x5b, 0xff, 0x5d]),
      `${BOM}[]`,
      "[{ commit: 1 }]",
      '{ "commit": "x" }',
      '[{ "note": "a",\n   "note": "b" }]',
    ];
    const problems = await Promise.all(
      files.map(async (file) => {
        using repo = withMistake();
        repo.write(OVERRIDES, file);
        repo.commit("chore: override\n");
        return (await problemsOf(repo)).filter((p) => p.includes(" O"));
      })
    );
    expect(problems.flat()).toEqual([
      "2 O1 `vcs/overrides.json` is not valid UTF-8.",
      "2 O1 `vcs/overrides.json` is not valid JSON.",
      "2 O1 `vcs/overrides.json` is not valid JSON.",
      "2 O1 `vcs/overrides.json` is not a list of entries.",
      "2 O1 `vcs/overrides.json` repeats a key on line 2, so one of the two values would be lost.",
    ]);
  });

  test("rejects an entry that is not an object, lacks a key, has another or holds something other than text", async () => {
    expect(
      await fileProblems(({ born, mistake }) => [
        "not an entry",
        { note: "No commit." },
        { commit: mistake, extra: true, message: 1, note: "Odd." },
        { commit: born, note: "\ud800" },
      ])
    ).toEqual([
      "2 O1 Entry 1 in `vcs/overrides.json` is not an object.",
      "2 O1 Entry 2 in `vcs/overrides.json` has no `commit`.",
      "2 O1 Entry 3 in `vcs/overrides.json` has the key `extra`; an entry has only `commit`, `note` and `message`.",
      "2 O1 Entry 3 in `vcs/overrides.json` has a `message` that is not text.",
      "2 O1 Entry 4 in `vcs/overrides.json` has a `note` that is not text.",
    ]);
  });

  test("accepts an executable file, which is still a file", async () => {
    using repo = importHistory([
      { files: { "README.md": "Hi\n" }, message: "chore: start\n" },
    ]);
    appendHistory(repo, [
      {
        files: {
          [OVERRIDES]: {
            content: JSON.stringify([{ commit: repo.sha(), note: "Fine." }]),
            mode: "100755",
          },
        },
        message: "chore: override\n",
      },
    ]);
    expect(await problemsOf(repo)).toEqual([]);
    expect((await extractFrom(repo)).overrides.byCommit.size).toBe(1);
  });

  test("rejects a file nested deeper than parse allows, or with a repeated key, and applies none of it", async () => {
    const deep = (mistake: string) =>
      `[{ "commit": "${mistake}", "message": ${JSON.stringify(REASON)}, "note": "n" },\n${"[".repeat(40)}${"]".repeat(40)}]`;
    const repeated = (mistake: string) =>
      `[{ "commit": "${mistake}", "message": ${JSON.stringify(REASON)}, "note": "n" },\n { "note": "a", "note": "b" }]`;
    const problems = await Promise.all(
      [deep, repeated].map(async (file) => {
        using repo = withMistake();
        override(repo, file(repo.mistake));
        return await problemsOf(repo);
      })
    );
    // The entry for the mistake would hide R4, but none applies.
    expect(problems).toEqual([
      [
        "1 R4 This revise gives no reason.",
        "2 O1 `vcs/overrides.json` nests lists and objects more than 32 deep on line 2.",
      ],
      [
        "1 R4 This revise gives no reason.",
        "2 O1 `vcs/overrides.json` repeats a key on line 2, so one of the two values would be lost.",
      ],
    ]);
  });

  test("rejects a folder or a symbolic link where the file goes", async () => {
    const trees: Tree[] = [
      { "vcs/overrides.json/x": "[]" },
      { [OVERRIDES]: { content: "other.json", mode: "120000" } },
    ];
    const problems = await Promise.all(
      trees.map(async (files) => {
        using repo = importHistory([{ files, message: "chore: start\n" }]);
        return await problemsOf(repo);
      })
    );
    expect(problems.flat()).toEqual([
      "0 O1 `vcs/overrides.json` is a folder, not a file.",
      "0 O1 `vcs/overrides.json` is a symbolic link, not a file.",
    ]);
  });
});

describe("O2", () => {
  test("accepts the full SHA of a commit on the chain", async () => {
    expect(
      await fileProblems(({ mistake }) => [
        { commit: mistake, message: REASON, note: "No reason given." },
      ])
    ).toEqual([]);
  });

  test("rejects a short or uppercase SHA, or one that is not on the chain", async () => {
    const elsewhere = "0".repeat(40);
    expect(
      await fileProblems(({ born, mistake }) => [
        { commit: mistake.slice(0, 7), note: "Short." },
        { commit: born.toUpperCase(), note: "Loud." },
        { commit: elsewhere, note: "Not here." },
      ])
    ).toEqual([
      expect.stringMatching(NOT_A_SHA),
      expect.stringMatching(NOT_A_SHA),
      `2 O2 Entry 3 in \`vcs/overrides.json\` names \`${elsewhere}\`, which is not a commit in this history.`,
    ]);
  });
});

describe("O3", () => {
  test("accepts one entry for each commit", async () => {
    expect(
      await fileProblems(({ born, mistake }) => [
        { commit: born, note: "One." },
        { commit: mistake, message: REASON, note: "Two." },
      ])
    ).toEqual([]);
  });

  test("rejects two entries for one commit, applying the first", async () => {
    using repo = withMistake();
    override(repo, [
      { commit: repo.mistake, message: REASON, note: "First." },
      {
        commit: repo.mistake,
        message: "revise: A\n\nDot: a\n",
        note: "Second.",
      },
    ]);
    // R4 is gone: the first entry's message is read, not the second's.
    expect(await problemsOf(repo)).toEqual([
      `2 O3 Entries 1 and 2 in \`vcs/overrides.json\` both name \`${repo.mistake}\`.`,
    ]);
  });
});

describe("O4", () => {
  test("accepts a note that says why", async () => {
    expect(
      await fileProblems(({ born }) => [{ commit: born, note: "Why." }])
    ).toEqual([]);
  });

  test("rejects a note that is empty or only whitespace", async () => {
    expect(
      await fileProblems(({ born, mistake }) => [
        { commit: born, note: "" },
        { commit: mistake, message: REASON, note: " \n　" },
      ])
    ).toEqual([
      "2 O4 Entry 1 in `vcs/overrides.json` has an empty note.",
      "2 O4 Entry 2 in `vcs/overrides.json` has an empty note.",
    ]);
  });
});

describe("H1", () => {
  test("accepts a history with no overrides file: a missing file means none", async () => {
    using repo = withMistake();
    expect(await problemsOf(repo)).toEqual([
      "1 R4 This revise gives no reason.",
    ]);
    expect((await extractFrom(repo)).overrides.byCommit.size).toBe(0);
  });

  test("rejects an overrides file that breaks O1–O4, reading only HEAD's", async () => {
    using repo = withMistake();
    override(repo, [{ commit: repo.mistake, message: REASON, note: "" }]);
    override(repo, "[{}]\n");
    expect(await problemsOf(repo)).toEqual([
      "1 R4 This revise gives no reason.",
      "3 O1 Entry 1 in `vcs/overrides.json` has no `commit`.",
      "3 O1 Entry 1 in `vcs/overrides.json` has no `note`.",
    ]);
  });
});

describe("an override", () => {
  test("is read from the commit being checked, as pre-push checks each commit it pushes", async () => {
    using repo = withMistake();
    const fixed = override(repo, [
      {
        commit: repo.mistake,
        message: REASON,
        note: "Pushed without a reason.",
      },
    ]);
    repo.write("README.md", "Hello\n");
    repo.commit("docs: add a readme\n");
    const at = async (tip?: string) =>
      check(
        await extract(openGit({ cwd: repo.dir, env: repo.env }), tip)
      ).problems.map((p) => p.rule);
    expect(await at(repo.mistake)).toEqual(["R4"]);
    expect(await at(fixed)).toEqual([]);
    expect(await at()).toEqual([]);
  });

  test("with a message reads the commit with it, normalised", async () => {
    using repo = withMistake();
    override(repo, [
      {
        commit: repo.mistake,
        message: `\n${REASON.replaceAll("\n", "  \r\n")}\n\n`,
        note: "Pushed without a reason.",
      },
    ]);
    expect(await problemsOf(repo)).toEqual([]);
    const { overrides } = await extractFrom(repo);
    expect(overrides.byCommit.get(repo.mistake)?.message).toBe(REASON.trim());
  });

  test("with a message keeps every rule, and is reported with that message", async () => {
    using repo = withMistake();
    override(repo, [
      {
        commit: repo.mistake,
        message: "revise: A, again\n\nDot: a\n",
        note: "Still no reason.",
      },
    ]);
    const { problems } = check(await extractFrom(repo));
    expect(problems.map((p) => [p.commit, p.subject, p.rule])).toEqual([
      [repo.mistake, "revise: A, again", "R4"],
    ]);
    expect(renderProblems(problems)).toStartWith(
      `${repo.mistake.slice(0, 7)} revise: A, again\n`
    );
  });

  test("offers both override forms when the same diagnostic admits different repairs", async () => {
    await Promise.all(
      [false, true].map(async (birth) => {
        using repo = createRepo();
        repo.write("dots/a.mdx", text("A"));
        repo.commit("dot: A\n\nDot: a\n");
        repo.write(
          birth ? "dots/b.mdx" : "dots/a.mdx",
          text(birth ? "B" : "A", "", "New text.\n")
        );
        repo.write("README.md", "New README\n");
        const commit = repo.commit(birth ? "dot: B\n\nDot: b\n" : REASON);
        const tip = repo.commit("chore: later\n", { allowEmpty: true });
        const { problems } = check(await extractFrom(repo));
        expect(problems.map(({ rule }) => rule)).toEqual(["E2"]);
        const advice = renderProblems(problems, { tip });
        expect(advice).toContain("with a corrected `message` if");
        expect(advice).toContain("use a note-only override");

        const note = "Writing and documentation were committed together.";
        override(repo, [{ commit, message: "chore: update files\n", note }]);
        expect(
          (await problemsOf(repo)).map((problem) => problem.split(" ")[1])
        ).toEqual(birth ? ["G5"] : []);
        if (birth) {
          override(repo, [{ commit, note }]);
          expect(await problemsOf(repo)).toEqual([]);
        }
      })
    );
  });

  test("without a message exempts the commit from every rule", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.remove("dots/a.mdx");
    repo.write("dots/b.mdx", text("B"));
    repo.write("README.md", "Hi\n");
    const bad = repo.commit("Dot: everything at once\n");
    expect(await problemsOf(repo)).toEqual([
      expect.stringMatching(REJECTED),
      "1 G4 The dot `a`, at `dots/a.mdx`, is gone.",
      "1 G5 `b` appears outside a `dot:` commit.",
    ]);
    override(repo, [{ commit: bad, note: "Pushed from the web editor." }]);
    expect(await problemsOf(repo)).toEqual([]);
    // Well-formed, it still changes the snapshot: `b` is born there (T5).
    const { ever, snapshot } = check(await extractFrom(repo));
    expect([[...ever].sort(byString), [...snapshot.keys()]]).toEqual([
      ["a", "b"],
      ["b"],
    ]);
  });

  test("holds the snapshot at a commit that is not well-formed, so the next is compared with the last valid state", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A", "", "Better text.\n"));
    repo.write("dots/notes.txt", "");
    const held = repo.commit("chore: a stray file, and a change to a\n");
    repo.remove("dots/notes.txt");
    repo.commit(REASON);
    expect(await problemsOf(repo)).toEqual([
      "1 W3 `dots/notes.txt` is neither a dot nor inside a bundle.",
      "2 R2 `a` is unchanged.",
      "2 R3 This commit names `a` but does not change it.",
    ]);
    override(repo, [{ commit: held, note: "A stray file." }]);
    // The revise is compared with the state before the stray file, when `a`
    // still had its first text.
    expect(await problemsOf(repo)).toEqual([]);
  });

  test("lets a dot first valid after a held commit be born in the next, which is its dot commit", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/b.mdx", text("B"));
    repo.write("dots/notes.txt", "");
    const held = repo.commit("chore: b, and a stray file\n");
    repo.remove("dots/notes.txt");
    repo.commit("dot: B\n\nDot: b\n");
    expect(await problemsOf(repo)).toEqual([
      "1 W3 `dots/notes.txt` is neither a dot nor inside a bundle.",
      "1 G5 `b` appears outside a `dot:` commit.",
      "2 D1 `b` existed before this commit.",
      "2 D2 This commit names `b` but does not change it.",
    ]);
    override(repo, [{ commit: held, note: "A stray file." }]);
    expect(await problemsOf(repo)).toEqual([]);
  });
});

test("taking a dot off the site (§9.2) keeps its id, so it is never reborn", async () => {
  using repo = createRepo();
  repo.write("dots/a.mdx", text("A", "", "A secret.\n"));
  repo.commit("dot: A\n\nDot: a\n");
  repo.write(
    "dots/b.mdx",
    text("B", "assumes:\n  - id: a\n    quote: A secret\n", "See [a](/a).\n")
  );
  repo.commit("dot: B\n\nDot: b\n");
  // One commit removes every edge and link to it, and the dot itself.
  repo.remove("dots/a.mdx");
  repo.write("dots/b.mdx", text("B", "", "On its own.\n"));
  const removal = repo.commit("chore: take a off the site\n");
  expect(await problemsOf(repo)).toEqual([
    "2 G4 The dot `a`, at `dots/a.mdx`, is gone.",
  ]);
  override(repo, [{ commit: removal, note: "Published by mistake." }]);
  expect(await problemsOf(repo)).toEqual([]);
  const { ever, snapshot } = check(await extractFrom(repo));
  expect([[...ever].sort(byString), [...snapshot.keys()]]).toEqual([
    ["a", "b"],
    ["b"],
  ]);
  repo.write("dots/a.mdx", text("A, again"));
  repo.commit("dot: A, again\n\nDot: a\n");
  expect(await problemsOf(repo)).toEqual([
    "4 D1 `a` existed before this commit.",
  ]);
});
