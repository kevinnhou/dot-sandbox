// `bun dot review` (ARCHITECTURE.md §7.7, §18.2): findings shown with their
// change, and each decision recorded as a commit (VERSION_CONTROL.md §11.3).
import { describe, expect, spyOn, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkChain } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import review from "../../scripts/commands/review";
import { contextFor, dot } from "../helpers/cli";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const TODAY = "2026-12-06";
const HOLDS = /^Committed [0-9a-f]{7}: revisit: still holds against a\n$/u;

const dotFile = (title: string, body: string, extra = "") =>
  `---\ntitle: ${title}\nkind: thought\nborn: ${TODAY}\n${extra}---\n\n${body}\n`;

/** `a`, which `b` assumes and `c` continues, then a change to `a`. */
function changed(repo: TestRepo, after = "The sky is green.") {
  repo.write("dots/a.mdx", dotFile("A", "The sky is blue."));
  repo.commit("dot: A\n\nDot: a\n");
  repo.write("dots/b.mdx", dotFile("B", "Because of a.", "assumes:\n  - a\n"));
  repo.commit("dot: B\n\nDot: b\n");
  repo.write("dots/c.mdx", dotFile("C", "After a.", "continues:\n  - a\n"));
  repo.commit("dot: C\n\nDot: c\n");
  repo.write("dots/a.mdx", dotFile("A", after));
  repo.commit("revise: a\n\nI looked up.\n\nDot: a\n");
}

const review_ = (repo: TestRepo, ...args: string[]) =>
  dot(repo, "review", "--today", TODAY, ...args);

const message = (repo: TestRepo) =>
  repo.git(["log", "-1", "--format=%B"]).trimEnd();

const findings = async (repo: TestRepo) =>
  (await checkChain(openGit({ cwd: repo.dir, env: repo.env }))).findings ?? [];

describe("bun dot review, without a terminal", () => {
  test("says there is nothing to review when there is nothing", () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dotFile("A", "Text."));
    repo.commit("dot: A\n\nDot: a\n");
    expect(review_(repo)).toEqual({
      code: 0,
      stderr: "",
      stdout: "Nothing to review.\n",
    });
  });

  test("shows each finding with the change to what it relies on, `assumes` first", () => {
    using repo = createRepo();
    changed(repo);
    expect(review_(repo)).toEqual({
      code: 0,
      stderr: "",
      stdout: [
        "`b` assumes `a`, which has changed since 2026-01-01.",
        "  The sky is [-blue-]{+green+}.",
        "",
        "`c` continues `a`, which has changed since 2026-01-01.",
        "  The sky is [-blue-]{+green+}.",
        "",
      ].join("\n"),
    });
  });

  test("shows only the findings of the dot named", () => {
    using repo = createRepo();
    changed(repo);
    expect(review_(repo, "c").stdout).toBe(
      "`c` continues `a`, which has changed since 2026-01-01.\n  The sky is [-blue-]{+green+}.\n"
    );
    expect(review_(repo, "a").stdout).toBe("Nothing to review.\n");
  });

  test("shows a bundle's change from its text, and an abandoned target as such", () => {
    using repo = createRepo();
    repo.write("dots/pic/index.mdx", dotFile("Pic", "One two three."));
    repo.write("dots/pic/s.svg", "<svg/>\n");
    repo.commit("dot: Pic\n\nDot: pic\n");
    repo.write("dots/b.mdx", dotFile("B", "Relies.", "assumes:\n  - pic\n"));
    repo.commit("dot: B\n\nDot: b\n");
    repo.write("dots/pic/index.mdx", dotFile("Pic", "One 2 three."));
    repo.commit("revise: pic\n\nWhy.\n\nDot: pic\n");
    expect(review_(repo).stdout).toBe(
      "`b` assumes `pic`, which has changed since 2026-01-01.\n  One [-two-]{+2+} three.\n"
    );
    repo.write(
      "dots/pic/index.mdx",
      dotFile("Pic", "One 2 three.", "status: abandoned\n")
    );
    repo.commit("revise: pic\n\nGave up.\n\nDot: pic\n");
    expect(review_(repo).stdout).toStartWith(
      "`b` assumes `pic`, which has been abandoned, and has differed since 2026-01-01.\n"
    );
  });

  test("says no more than that a target was abandoned when its text is the same", () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dotFile("A", "Some words."));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/b.mdx", dotFile("B", "Relies.", "assumes:\n  - a\n"));
    repo.commit("dot: B\n\nDot: b\n");
    repo.write(
      "dots/a.mdx",
      dotFile("A", "Some words.", "status: abandoned\n")
    );
    repo.commit("revise: a\n\nGave up.\n\nDot: a\n");
    expect(review_(repo).stdout).toBe(
      "`b` assumes `a`, which has been abandoned, and has differed since 2026-01-01.\n"
    );
  });

  test("cuts a long passage that did not change to the words next to the change", () => {
    using repo = createRepo();
    const long = `${"stable words ".repeat(30)}`;
    repo.write("dots/a.mdx", dotFile("A", `${long}old ending`));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/b.mdx", dotFile("B", "Relies.", "assumes:\n  - a\n"));
    repo.commit("dot: B\n\nDot: b\n");
    repo.write("dots/a.mdx", dotFile("A", `${long}new ending`));
    repo.commit("revise: a\n\nWhy.\n\nDot: a\n");
    const shown = review_(repo).stdout;
    expect(shown).toContain("  … ");
    expect(shown).toContain(" [-old-]{+new+} ending");
    expect(shown.length).toBeLessThan(250);
  });

  test("says when only the target's files changed, and the text did not", () => {
    using repo = createRepo();
    repo.write("dots/pic/index.mdx", dotFile("Pic", "Same words."));
    repo.write("dots/pic/s.svg", "<svg>1</svg>\n");
    repo.commit("dot: Pic\n\nDot: pic\n");
    repo.write("dots/b.mdx", dotFile("B", "Relies.", "assumes:\n  - pic\n"));
    repo.commit("dot: B\n\nDot: b\n");
    repo.write("dots/pic/s.svg", "<svg>2</svg>\n");
    repo.commit("revise: pic\n\nRedrawn.\n\nDot: pic\n");
    expect(review_(repo).stdout).toBe(
      "`b` assumes `pic`, which has changed since 2026-01-01.\n  Its text is the same: its files or its status changed.\n"
    );
  });

  test("records that it still holds, for a dot and the target it names, in one revisit", async () => {
    using repo = createRepo();
    changed(repo);
    const ran = review_(
      repo,
      "b",
      "--checked",
      "a",
      "--reason",
      "Blue or green, it is a sky."
    );
    expect(ran.code).toBe(0);
    expect(ran.stdout).toMatch(HOLDS);
    expect(message(repo)).toBe(
      "revisit: still holds against a\n\nBlue or green, it is a sky.\n\nDot: b\nChecked: a"
    );
    expect((await findings(repo)).map((f) => f.dependent)).toEqual(["c"]);
  });

  test("records a deferral, and hides the finding until its date", async () => {
    using repo = createRepo();
    changed(repo);
    expect(
      review_(repo, "c", "--defer", "a:2027-03-01", "--summary", "later").code
    ).toBe(0);
    expect(message(repo)).toBe("revisit: later\n\nDot: c\nDefer: a 2027-03-01");
    expect(review_(repo, "c").stdout).toBe("Nothing to review.\n");
    expect((await findings(repo)).map((f) => f.deferredUntil)).toEqual([
      null,
      "2027-03-01",
    ]);
    expect(dot(repo, "review", "c", "--today", "2027-03-01").stdout).toContain(
      "`c` continues `a`"
    );
  });

  test("refuses multiline summary and checked fields before recording a review", () => {
    using repo = createRepo();
    changed(repo);
    const before = repo.sha();
    const summary = review_(
      repo,
      "b",
      "--checked",
      "a",
      "--summary",
      "Good\n\nHidden reason"
    );
    expect(summary.code).toBe(2);
    expect(summary.stderr).toContain("Use --reason for paragraphs.");
    const checked = review_(repo, "b", "--checked", "a\nChecked: b");
    expect(checked.code).toBe(2);
    expect(checked.stderr).toContain("--checked takes one dot id per option");
    expect(repo.sha()).toBe(before);
  });

  test("refuses to record a decision about a finding the dot does not have, naming those it has", () => {
    using repo = createRepo();
    changed(repo);
    const head = repo.sha();
    const ran = review_(repo, "b", "--checked", "c");
    expect([ran.code, ran.stdout]).toEqual([1, ""]);
    expect(ran.stderr).toBe(
      "[dot] Nothing was changed: b has no finding about `c`. It has one about `a`.\n"
    );
    expect(review_(repo, "a", "--checked", "b").stderr).toContain(
      "It has none."
    );
    expect(repo.sha()).toBe(head);
  });

  test("is told what is missing or wrong, with its usage", () => {
    using repo = createRepo();
    changed(repo);
    const noDot = review_(repo, "--checked", "a");
    expect(noDot.code).toBe(2);
    expect(noDot.stderr).toStartWith(
      "Name the dot whose reliance you reviewed: bun dot review <id> --checked <target>\n\nUsage: bun dot review"
    );
    expect(review_(repo, "b", "c").code).toBe(2);
    const unknown = review_(repo, "nope");
    expect([unknown.code, unknown.stderr]).toEqual([
      1,
      "[dot] Nothing was changed: nope is not a dot at HEAD.\n",
    ]);
  });

  test("lists the rules broken instead of findings when the history breaks any", () => {
    using repo = createRepo();
    changed(repo);
    repo.commit("revise: no reason\n\nDot: a\n", { allowEmpty: true });
    const ran = review_(repo);
    expect(ran.code).toBe(1);
    expect(ran.stderr).toStartWith(
      "[dot] The build would reject this history, so findings are not worked out."
    );
  });
});

describe("bun dot review at a terminal", () => {
  const quietly = <T>(go: () => Promise<T>) => {
    const log = spyOn(console, "log").mockImplementation(() => undefined);
    const error = spyOn(console, "error").mockImplementation(() => undefined);
    return go().finally(() => {
      log.mockRestore();
      error.mockRestore();
    });
  };
  const walk = (
    context: Parameters<typeof review.run>[0],
    positionals: string[] = []
  ) => quietly(() => review.run(context, { positionals, values: {} }));

  test("asks about each finding in turn, and records each answer as a commit", async () => {
    using repo = createRepo();
    changed(repo);
    const { asked, context } = await contextFor(repo, {
      answers: ["h", "It does.", "d", "2027-03-01", "Busy."],
    });
    expect(await walk(context)).toBe(0);
    expect(asked.map(({ question }) => question)).toEqual([
      expect.stringContaining("Does it still hold (h)"),
      "Why does it still hold? (Enter to skip)",
      expect.stringContaining("Does it still hold (h)"),
      "Defer until which date (YYYY-MM-DD)?",
      "Why? (Enter to skip)",
    ]);
    expect(
      repo
        .git(["log", "-2", "--format=%B%x00"])
        .split("\0\n")
        .slice(0, 2)
        .map((m) => m.trim())
    ).toEqual([
      "revisit: review of a postponed\n\nBusy.\n\nDot: c\nDefer: a 2027-03-01",
      "revisit: still holds against a\n\nIt does.\n\nDot: b\nChecked: a",
    ]);
  });

  test("lets a finding wait, and stops when asked", async () => {
    using repo = createRepo();
    changed(repo);
    const head = repo.sha();
    const skipped = await contextFor(repo, { answers: ["s", "q"] });
    expect(await walk(skipped.context)).toBe(0);
    expect(skipped.asked).toHaveLength(2);
    // The default for a bare Enter is to skip.
    const bare = await contextFor(repo, { answers: ["", ""] });
    expect(await walk(bare.context)).toBe(0);
    expect(bare.asked).toHaveLength(2);
    expect(repo.sha()).toBe(head);
  });

  test("goes through the findings of one dot only, when one is named", async () => {
    using repo = createRepo();
    changed(repo);
    const { asked, context } = await contextFor(repo, { answers: ["s"] });
    expect(await walk(context, ["c"])).toBe(0);
    expect(asked).toHaveLength(1);
  });

  test("opens the dot for a revision, then commits it as a response that checks the target", async () => {
    using repo = createRepo();
    changed(repo);
    const opened: string[] = [];
    const { context } = await contextFor(repo, {
      answers: ["r", "Now green", "Changed to match.", "q"],
      edit: (path) => {
        opened.push(path);
        writeFileSync(
          join(repo.dir, path),
          dotFile("B", "Because of a, which is green.", "assumes:\n  - a\n")
        );
        return Promise.resolve();
      },
    });
    expect(await walk(context)).toBe(0);
    expect(opened).toEqual(["dots/b.mdx"]);
    expect(message(repo)).toBe(
      "revise: Now green\n\nChanged to match.\n\nDot: b\nChecked: a"
    );
  });

  test("says what to do when there is no editor, and goes on", async () => {
    using repo = createRepo();
    changed(repo);
    const head = repo.sha();
    const { asked, context } = await contextFor(repo, { answers: ["r", "s"] });
    const log = spyOn(console, "log").mockImplementation(() => undefined);
    try {
      expect(await review.run(context, { positionals: [], values: {} })).toBe(
        0
      );
      expect(log.mock.calls.flat().join("\n")).toContain(
        "No editor is set (VISUAL or EDITOR). Edit dots/b.mdx yourself, then run: bun dot revise b --checked a"
      );
    } finally {
      log.mockRestore();
    }
    expect(asked).toHaveLength(2);
    expect(repo.sha()).toBe(head);
  });

  test("stops at a decision the rules refuse, committing nothing for it", async () => {
    using repo = createRepo();
    changed(repo);
    const head = repo.sha();
    const { asked, context } = await contextFor(repo, {
      answers: ["d", "2027-02-30", ""],
    });
    expect(await walk(context)).toBe(1);
    expect(asked).toHaveLength(3);
    expect(repo.sha()).toBe(head);
  });

  test("puts a finding that a revision answers or begins to the author after the revision, once", async () => {
    using repo = createRepo();
    changed(repo);
    // `c` assumes `b`, so revising `b` in response gives `c` a finding too.
    repo.write(
      "dots/c.mdx",
      dotFile("C", "After a.", "continues:\n  - a\nassumes:\n  - b\n")
    );
    repo.commit("revise: c leans on b\n\nIt does.\n\nDot: c\n");
    const { asked, context } = await contextFor(repo, {
      answers: ["r", "Reworked", "Because.", "s", "s", "s"],
      edit: (path) => {
        writeFileSync(
          join(repo.dir, path),
          dotFile("B", "Reworked entirely.", "assumes:\n  - a\n")
        );
        return Promise.resolve();
      },
    });
    expect(await walk(context)).toBe(0);
    // b/a, then c/a and, now that b has changed, c/b: each once.
    expect(
      asked
        .map((a) => a.question)
        .filter((q) => q.startsWith("Does it still hold"))
    ).toHaveLength(3);
  });
});
