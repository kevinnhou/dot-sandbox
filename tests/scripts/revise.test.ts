// `bun dot revise` and `bun dot revisit` (ARCHITECTURE.md §18.2,
// VERSION_CONTROL.md §14.1): writing commits made from the author's changes,
// the exact commit checked first.
import { describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkChain } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import revise from "../../scripts/commands/revise";
import { contextFor, dot } from "../helpers/cli";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const TODAY = "2026-12-06";
const REVISED = /^Committed [0-9a-f]{7}: revise: more thought\n$/u;
const REVISED_S = /^Committed [0-9a-f]{7}: revise: s\n$/u;
const REVISITED = /^Committed [0-9a-f]{7}: revisit: still right\n$/u;

const dotFile = (title: string, body = "Text.", extra = "") =>
  `---\ntitle: ${title}\nkind: thought\nborn: ${TODAY}\n${extra}---\n\n${body}\n`;

/** `a`, and `b`, which assumes `a`: a change to `a` is a finding for `b`. */
function seed(repo: TestRepo) {
  repo.write("dots/a.mdx", dotFile("A"));
  repo.commit("dot: A\n\nDot: a\n");
  repo.write("dots/b.mdx", dotFile("B", "Text.", "assumes:\n  - a\n"));
  repo.commit("dot: B\n\nDot: b\n");
}

const run = (repo: TestRepo, command: string, ...args: string[]) =>
  dot(repo, command, "--today", TODAY, ...args);

const message = (repo: TestRepo) =>
  repo.git(["log", "-1", "--format=%B"]).trimEnd();

const findings = async (repo: TestRepo) =>
  (await checkChain(openGit({ cwd: repo.dir, env: repo.env }))).findings ?? [];

describe("bun dot revise", () => {
  test("commits the change made to a dot, staging it, with the summary, the reason and the `Dot:` line", () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Now with more thought."));
    const before = repo.sha();
    const ran = run(
      repo,
      "revise",
      "a",
      "--summary",
      "more thought",
      "--reason",
      "I thought about it.\n\nTwice."
    );
    expect(ran).toEqual({
      code: 0,
      stderr: "",
      stdout: expect.stringMatching(REVISED),
    });
    expect(message(repo)).toBe(
      "revise: more thought\n\nI thought about it.\n\nTwice.\n\nDot: a"
    );
    expect(repo.git(["diff", "--name-only", `${before}..HEAD`])).toBe(
      "dots/a.mdx\n"
    );
    expect(repo.git(["status", "--porcelain"])).toBe("");
  });

  test("stages the whole of a bundle, assets added, changed and removed", () => {
    using repo = createRepo();
    repo.write("dots/pic/index.mdx", dotFile("Pic"));
    repo.write("dots/pic/old.svg", "<svg/>\n");
    repo.write("dots/pic/keep.svg", "<svg>1</svg>\n");
    repo.commit("dot: Pic\n\nDot: pic\n");
    repo.remove("dots/pic/old.svg");
    repo.write("dots/pic/new.svg", "<svg>new</svg>\n");
    repo.write("dots/pic/keep.svg", "<svg>2</svg>\n");
    const ran = run(
      repo,
      "revise",
      "pic",
      "--summary",
      "redraw",
      "--reason",
      "Better."
    );
    expect(ran.code).toBe(0);
    expect(repo.git(["show", "--name-status", "--format=", "HEAD"])).toBe(
      "M\tdots/pic/keep.svg\nA\tdots/pic/new.svg\nD\tdots/pic/old.svg\n"
    );
  });

  test("stages both sides of a move or change of form by id", () => {
    using repo = createRepo();
    seed(repo);
    const reviseA = () =>
      run(
        repo,
        "revise",
        "a",
        "--summary",
        "Changed a",
        "--reason",
        "An update."
      );
    repo.remove("dots/a.mdx");
    repo.write("dots/a/index.mdx", dotFile("A", "With an image."));
    repo.write("dots/a/image.svg", "<svg/>\n");
    expect(reviseA().stderr).toBe("");
    expect(repo.git(["status", "--porcelain"])).toBe("");

    repo.remove("dots/a/index.mdx");
    repo.remove("dots/a/image.svg");
    repo.git(["add", "--all", "--", "dots/a/index.mdx"]);
    repo.write("dots/a/unrelated.mdx", dotFile("Unrelated"));
    repo.write("dots/a.mdx", dotFile("A", "Without an image."));
    expect(reviseA().stderr).toBe("");
    expect(repo.git(["status", "--porcelain", "--untracked-files=all"])).toBe(
      "?? dots/a/unrelated.mdx\n"
    );

    repo.remove("dots/a.mdx");
    repo.write("dots/other/a.mdx", dotFile("A", "Now in another folder."));
    expect(reviseA().stderr).toBe("");
    expect(repo.git(["ls-tree", "-r", "--name-only", "HEAD", "dots"])).toBe(
      "dots/b.mdx\ndots/other/a.mdx\n"
    );
  });

  test("keeps a pasted summary or trailer value from becoming more fields", () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    const before = repo.sha();
    for (const command of ["revise", "revisit"]) {
      const summary = run(repo, command, "a", "--summary", "Title\n\nA reason");
      expect(summary.code).toBe(2);
      expect(summary.stderr).toContain("Use --reason for paragraphs.");
      const checked = run(
        repo,
        command,
        "b",
        "--summary",
        "Title",
        "--checked",
        "a\nChecked: b"
      );
      expect(checked.code).toBe(2);
      expect(checked.stderr).toContain("--checked takes one dot id per option");
    }
    const defer = run(
      repo,
      "revisit",
      "b",
      "--summary",
      "Title",
      "--defer",
      "a:2027-02-01\nChecked: b"
    );
    expect(defer.code).toBe(2);
    expect(defer.stderr).toContain("is not a deferral");
    expect(repo.sha()).toBe(before);
    expect(repo.git(["diff", "--cached", "--name-only"])).toBe("");
  });

  test("commits several dots in one moment, in the order named", () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/b.mdx", dotFile("B", "Changed.", "assumes:\n  - a\n"));
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    const ran = run(
      repo,
      "revise",
      "b",
      "a",
      "--summary",
      "both",
      "--reason",
      "Together."
    );
    expect(ran.code).toBe(0);
    expect(message(repo)).toBe("revise: both\n\nTogether.\n\nDot: b\nDot: a");
  });

  test("works from a folder inside the repository, whichever folder the dot is in", () => {
    using repo = createRepo();
    repo.write("dots/habits/a.mdx", dotFile("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/habits/a.mdx", dotFile("A", "Changed."));
    const ran = dot(repo, "revise", "a", "--summary", "s", "--reason", "r");
    expect(ran.code).toBe(0);
    expect(repo.git(["show", "--name-only", "--format=", "HEAD"])).toBe(
      "dots/habits/a.mdx\n"
    );
  });

  test("commits nothing without a reason, leaving the change in the working tree and nothing staged", () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    const head = repo.sha();
    const ran = run(repo, "revise", "a", "--summary", "s");
    expect([ran.code, ran.stdout]).toEqual([1, ""]);
    expect(ran.stderr).toContain("R4");
    expect(ran.stderr).toContain(
      "Your changes are still in your working tree."
    );
    expect(repo.sha()).toBe(head);
    expect(repo.git(["status", "--porcelain"])).toBe(" M dots/a.mdx\n");
  });

  test("commits nothing for a dot that has not changed, or when something else is staged", () => {
    using repo = createRepo();
    seed(repo);
    const head = repo.sha();
    const unchanged = run(
      repo,
      "revise",
      "a",
      "--summary",
      "s",
      "--reason",
      "r"
    );
    expect(unchanged.code).toBe(1);
    expect(unchanged.stderr).toContain("R2");

    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    repo.write("notes.txt", "unrelated\n");
    repo.git(["add", "notes.txt"]);
    const crowded = run(repo, "revise", "a", "--summary", "s", "--reason", "r");
    expect(crowded.code).toBe(1);
    expect(crowded.stderr).toContain("E2");
    expect(repo.sha()).toBe(head);
    expect(repo.git(["status", "--porcelain"])).toBe(
      " M dots/a.mdx\nA  notes.txt\n"
    );
  });

  test("says what is wrong with the dot named or the way it was typed", () => {
    using repo = createRepo();
    seed(repo);
    const none = run(repo, "revise", "--summary", "s", "--reason", "r");
    expect(none.code).toBe(2);
    expect(none.stderr).toStartWith(
      "Name the dot you revised: bun dot revise <id>\n\nUsage: bun dot revise"
    );
    const unknown = run(
      repo,
      "revise",
      "nope",
      "--summary",
      "s",
      "--reason",
      "r"
    );
    expect(unknown).toMatchObject({ code: 1, stdout: "" });
    expect(unknown.stderr).toStartWith(
      "[dot] Nothing was changed: nope is not a dot at HEAD"
    );
    const nothing = run(repo, "revise", "a", "--reason", "r");
    expect(nothing.code).toBe(2);
    expect(nothing.stderr).toStartWith(
      'Say what changed in a few words: bun dot revise <id> --summary "<text>"'
    );
    const loose = run(
      repo,
      "revise",
      "a",
      "--summary",
      "s",
      "--reason",
      "r",
      "--defer",
      "b"
    );
    expect(loose.code).toBe(2);
    expect(loose.stderr).toStartWith(
      '"b" is not a deferral: write --defer <id>:<date>'
    );
  });

  test("reviews what the dot relies on: --checked clears the finding, and only the one it names", async () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    expect(
      run(repo, "revise", "a", "--summary", "s", "--reason", "r").code
    ).toBe(0);
    expect(
      (await findings(repo)).map(({ dependent, target }) => [dependent, target])
    ).toEqual([["b", "a"]]);

    repo.write(
      "dots/b.mdx",
      dotFile("B", "Looked again.", "assumes:\n  - a\n")
    );
    const ran = run(
      repo,
      "revise",
      "b",
      "--summary",
      "still holds",
      "--reason",
      "It does not depend on the change.",
      "--checked",
      "a"
    );
    expect(ran.code).toBe(0);
    expect(message(repo)).toBe(
      "revise: still holds\n\nIt does not depend on the change.\n\nDot: b\nChecked: a"
    );
    expect(await findings(repo)).toEqual([]);
  });

  test("defers a review with --defer, which keeps the finding on record", async () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    run(repo, "revise", "a", "--summary", "s", "--reason", "r");
    const ran = run(
      repo,
      "revisit",
      "b",
      "--summary",
      "later",
      "--defer",
      "a:2027-01-15"
    );
    expect(ran.code).toBe(0);
    expect(message(repo)).toBe("revisit: later\n\nDot: b\nDefer: a 2027-01-15");
    expect((await findings(repo)).map((f) => f.deferredUntil)).toEqual([
      "2027-01-15",
    ]);
  });

  test("refuses to say it checked what the dot does not rely on, or a deferral that is no date", () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    const wrong = run(
      repo,
      "revise",
      "a",
      "--summary",
      "s",
      "--reason",
      "r",
      "--checked",
      "b"
    );
    expect(wrong.code).toBe(1);
    expect(wrong.stderr).toContain("K2");
    const date = run(
      repo,
      "revise",
      "a",
      "--summary",
      "s",
      "--reason",
      "r",
      "--defer",
      "b:2027-02-30"
    );
    expect(date.code).toBe(1);
    expect(date.stderr).toContain("K4");
  });

  test("tells the author what post-commit said, new findings included", () => {
    using repo = createRepo({ hooks: true });
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    const ran = run(repo, "revise", "a", "--summary", "s", "--reason", "r");
    expect(ran.code).toBe(0);
    expect(ran.stderr).toContain("[dot] A new finding:");
    expect(ran.stderr).toContain("`b` assumes `a`");
    expect(ran.stderr).toContain("[dot] 1 finding outstanding.");
  });

  test("says so, and fails, when Git makes a merge commit and not the one it checked", () => {
    using repo = createRepo();
    seed(repo);
    repo.git(["branch", "side"]);
    repo.git(["switch", "--quiet", "side"]);
    repo.commit("docs: nothing to merge\n", { allowEmpty: true });
    repo.git(["switch", "--quiet", "main"]);
    repo.git(["merge", "--no-ff", "--no-commit", "side"]);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    const ran = run(repo, "revise", "a", "--summary", "s", "--reason", "r");
    expect(ran.code).toBe(1);
    expect(ran.stdout).toMatch(REVISED_S);
    expect(ran.stderr).toContain(
      "[dot] Git made a different commit from the one that was checked: its parents differ."
    );
    expect(ran.stderr).toContain("G1");
  });
});

describe("bun dot revise at a terminal", () => {
  const quietly = <T>(go: () => Promise<T>) => {
    const log = spyOn(console, "log").mockImplementation(() => undefined);
    return go().finally(() => log.mockRestore());
  };

  test("asks for what was not given, and about each finding the dot has", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dotFile("A"));
    repo.write("dots/c.mdx", dotFile("C"));
    repo.commit("dot: A, C\n\nDot: a\nDot: c\n");
    repo.write("dots/b.mdx", dotFile("B", "Text.", "assumes:\n  - a\n  - c\n"));
    repo.commit("dot: B\n\nDot: b\n");
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    repo.write("dots/c.mdx", dotFile("C", "Changed."));
    repo.commit("revise: both\n\nBecause.\n\nDot: a\nDot: c\n");
    repo.write(
      "dots/b.mdx",
      dotFile("B", "Looked.", "assumes:\n  - a\n  - c\n")
    );
    const { asked, context } = await contextFor(repo, {
      answers: ["Looked again", "It holds for a, not for c.", "y", "n"],
    });
    const code = await quietly(() =>
      revise.run(context, { positionals: ["b"], values: {} })
    );
    expect(code).toBe(0);
    expect(asked.map(({ question }) => question.split(",")[0])).toEqual([
      "Summary?",
      "Why?",
      "b assumes a",
      "b assumes c",
    ]);
    expect(message(repo)).toBe(
      "revise: Looked again\n\nIt holds for a, not for c.\n\nDot: b\nChecked: a"
    );
    expect(readFileSync(join(repo.dir, "dots/b.mdx"), "utf8")).toContain(
      "Looked."
    );
  });

  test("asks about an abandoned target as abandoned, not only as changed", async () => {
    using repo = createRepo();
    seed(repo);
    // Only `a`'s status changes: its words are what `b` last saw.
    repo.write("dots/a.mdx", dotFile("A", "Text.", "status: abandoned\n"));
    repo.commit("revise: a\n\nWrong.\n\nDot: a\n");
    repo.write("dots/b.mdx", dotFile("B", "Looked.", "assumes:\n  - a\n"));
    const { asked, context } = await contextFor(repo, {
      answers: ["Looked again", "Still here.", "n"],
    });
    await quietly(() =>
      revise.run(context, { positionals: ["b"], values: {} })
    );
    expect(asked.map(({ question }) => question)).toContain(
      "b assumes a, which has been abandoned. Does that still hold? (y/n)"
    );
  });

  test("does not ask about findings when --checked answers for the author", async () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    repo.commit("revise: a\n\nBecause.\n\nDot: a\n");
    repo.write("dots/b.mdx", dotFile("B", "Looked.", "assumes:\n  - a\n"));
    const { asked, context } = await contextFor(repo);
    const code = await quietly(() =>
      revise.run(context, {
        positionals: ["b"],
        values: { checked: [], reason: "r", summary: "s" },
      })
    );
    expect(code).toBe(0);
    expect(asked).toEqual([]);
    expect(message(repo)).toBe("revise: s\n\nr\n\nDot: b");
  });
});

describe("bun dot revisit", () => {
  test("commits nothing but the fact that a dot was looked at again", () => {
    using repo = createRepo();
    seed(repo);
    const tree = repo.sha("HEAD^{tree}");
    const ran = run(repo, "revisit", "a", "--summary", "still right");
    expect(ran).toEqual({
      code: 0,
      stderr: "",
      stdout: expect.stringMatching(REVISITED),
    });
    expect(message(repo)).toBe("revisit: still right\n\nDot: a");
    expect(repo.sha("HEAD^{tree}")).toBe(tree);
  });

  test("takes a reason when there is one, and several dots", () => {
    using repo = createRepo();
    seed(repo);
    run(
      repo,
      "revisit",
      "a",
      "b",
      "--summary",
      "both",
      "--reason",
      "A Sunday read."
    );
    expect(message(repo)).toBe(
      "revisit: both\n\nA Sunday read.\n\nDot: a\nDot: b"
    );
  });

  test("commits nothing while changes are staged, and leaves them staged", () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    repo.git(["add", "dots/a.mdx"]);
    const head = repo.sha();
    const ran = run(repo, "revisit", "a", "--summary", "s");
    expect(ran.code).toBe(1);
    expect(ran.stderr).toContain("V1");
    expect(repo.sha()).toBe(head);
    expect(repo.git(["status", "--porcelain"])).toBe("M  dots/a.mdx\n");
  });

  test("is told what is missing, with its usage", () => {
    using repo = createRepo();
    seed(repo);
    const none = run(repo, "revisit", "--summary", "s");
    expect(none.code).toBe(2);
    expect(none.stderr).toStartWith(
      "Name the dot you looked at again: bun dot revisit <id>"
    );
    const unknown = run(repo, "revisit", "nope", "--summary", "s");
    expect(unknown.code).toBe(1);
    expect(unknown.stderr).toBe(
      "[dot] Nothing was changed: nope is not a dot at HEAD, so there is nothing to revisit.\n"
    );
    expect(run(repo, "revisit", "a").code).toBe(2);
  });

  test("reviews what the dot relies on", async () => {
    using repo = createRepo();
    seed(repo);
    repo.write("dots/a.mdx", dotFile("A", "Changed."));
    repo.commit("revise: a\n\nBecause.\n\nDot: a\n");
    expect(await findings(repo)).toHaveLength(1);
    const ran = run(
      repo,
      "revisit",
      "b",
      "--summary",
      "still holds",
      "--checked",
      "a"
    );
    expect(ran.code).toBe(0);
    expect(message(repo)).toBe("revisit: still holds\n\nDot: b\nChecked: a");
    expect(await findings(repo)).toEqual([]);
  });
});
