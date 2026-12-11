// `bun dot new` (ARCHITECTURE.md §18.2, VERSION_CONTROL.md §14.1): a dot made
// and committed as `dot:`, with the exact commit checked first.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkChain, renderVerdict } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import { dot, dotAt } from "../helpers/cli";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const TODAY = "2026-12-06";
const COMMITTED_ON_ATTENTION =
  /^Committed [0-9a-f]{7}: dot: On attention \(dots\/on-attention\.mdx\)\n$/u;
const COMMITTED_DRAFT =
  /^Committed [0-9a-f]{7}: dot: My own draft \(dots\/habits\/my-own-draft\.mdx\)\n$/u;

/** The CLI with today fixed, so that `born` is the same everywhere. */
const make = (repo: TestRepo, ...args: string[]) =>
  dot(repo, "new", "--today", TODAY, ...args);

const message = (repo: TestRepo, revision = "HEAD") =>
  repo.git(["log", "-1", "--format=%B", revision]).trimEnd();

const files = (repo: TestRepo, revision = "HEAD") =>
  repo
    .git(["ls-tree", "-r", "--name-only", revision])
    .split("\n")
    .filter((name) => name !== "");

/** What the build says of the repository now. */
const verdict = async (repo: TestRepo) =>
  renderVerdict(await checkChain(openGit({ cwd: repo.dir, env: repo.env })));

describe("bun dot new", () => {
  test("makes the dot and commits it as `dot:`, saying the id once", async () => {
    using repo = createRepo();
    const ran = make(repo, "On attention", "--body", "Attention is scarce.");
    expect(ran).toEqual({
      code: 0,
      stderr: "",
      stdout: expect.stringMatching(COMMITTED_ON_ATTENTION),
    });
    expect(readFileSync(join(repo.dir, "dots/on-attention.mdx"), "utf8")).toBe(
      "---\ntitle: On attention\nkind: thought\nborn: 2026-12-06\n---\n\nAttention is scarce.\n"
    );
    // The stored message is the composed one, verbatim.
    expect(
      repo
        .git(["cat-file", "commit", "HEAD"])
        .split("\n\n")
        .slice(1)
        .join("\n\n")
    ).toBe("dot: On attention\n\nDot: on-attention\n");
    expect(files(repo)).toEqual(["dots/on-attention.mdx"]);
    expect(repo.git(["status", "--porcelain"])).toBe("");
    expect(await verdict(repo)).toStartWith(
      "Checked HEAD, 1 commit and 1 dot: no problems."
    );
  });

  test("proposes the id from the title, or takes the one given", () => {
    using repo = createRepo();
    expect(make(repo, "Attention isn't the problem", "--body", "x").code).toBe(
      0
    );
    expect(
      make(repo, "A title", "--id", "other-name", "--body", "x").code
    ).toBe(0);
    expect(files(repo)).toEqual([
      "dots/attention-isnt-the-problem.mdx",
      "dots/other-name.mdx",
    ]);
    expect(message(repo)).toBe("dot: A title\n\nDot: other-name");
  });

  test("makes a question that continues a dot, and a note with its source", async () => {
    using repo = createRepo();
    make(repo, "On attention", "--body", "x");
    const question = make(
      repo,
      "Where does it point?",
      "--question",
      "--continues",
      "on-attention",
      "--born",
      "2026-10-15",
      "--body",
      "Toward what?"
    );
    expect(question.code).toBe(0);
    expect(
      readFileSync(join(repo.dir, "dots/where-does-it-point.mdx"), "utf8")
    ).toBe(
      "---\ntitle: Where does it point?\nkind: question\nborn: 2026-10-15\ncontinues:\n  - on-attention\n---\n\nToward what?\n"
    );
    const note = make(
      repo,
      "Deep work, chapter 2",
      "--note",
      "--source",
      "Deep Work",
      "--source-url",
      "https://example.com/deep-work",
      "--body",
      "Rituals matter.",
      "--reason",
      "Read it on the train."
    );
    expect(note.code).toBe(0);
    expect(message(repo)).toBe(
      "dot: Deep work, chapter 2\n\nRead it on the train.\n\nDot: deep-work-chapter-2"
    );
    expect(await verdict(repo)).toStartWith(
      "Checked HEAD, 3 commits and 3 dots: no problems."
    );
  });

  test("works in a repository with no commits, and from a folder inside it", async () => {
    using repo = createRepo();
    expect(
      dotAt(join(repo.dir), repo.env, "", "new", "First", "--body", "x").code
    ).toBe(0);
    repo.write("docs/notes.txt", "x");
    repo.commit("docs: add notes\n");
    const inside = dotAt(
      join(repo.dir, "docs"),
      repo.env,
      "",
      "new",
      "Second",
      "--body",
      "y"
    );
    expect(inside.code).toBe(0);
    expect(files(repo)).toEqual([
      "docs/notes.txt",
      "dots/first.mdx",
      "dots/second.mdx",
    ]);
    expect(await verdict(repo)).toStartWith(
      "Checked HEAD, 3 commits and 2 dots"
    );
  });

  test("refuses an id that was ever used, even by a dot since removed from the tree", () => {
    using repo = createRepo();
    make(repo, "On attention", "--body", "x");
    const head = repo.sha();
    for (const args of [
      ["On attention"],
      ["Another", "--id", "on-attention"],
    ]) {
      const ran = make(repo, ...args, "--body", "y");
      expect([ran.code, ran.stdout]).toEqual([1, ""]);
      expect(ran.stderr).toBe(
        "[dot] Nothing was changed: the id on-attention has been used already, by a dot that exists or once did, and ids are permanent. Choose another with --id <id>.\n"
      );
    }
    // A dot taken off the site by an override, or any id in ever(HEAD), is in the same case:
    // here the file is simply deleted in a later commit, which G4 would reject.
    repo.remove("dots/on-attention.mdx");
    repo.commit("chore: delete a dot, which the rules forbid\n");
    const again = make(repo, "On attention", "--body", "y");
    expect(again.code).toBe(1);
    expect(again.stderr).toContain("has been used already");
    expect(repo.sha("HEAD~1")).toBe(head);
  });

  test("proposes nothing for a title with no usable words, and says so", () => {
    using repo = createRepo();
    for (const title of ["?!", "2026"]) {
      const ran = make(repo, title, "--body", "x");
      expect(ran.code).toBe(2);
      expect(ran.stderr).toStartWith(
        "The title gives no id to propose, so choose one with --id <id>.\n\nUsage: bun dot new"
      );
    }
    expect(make(repo, "2026", "--id", "year", "--body", "x").code).toBe(0);
  });

  test("is told what it is missing, with its usage, and changes nothing", () => {
    using repo = createRepo();
    repo.write("README.md", "x");
    repo.commit("docs: readme\n");
    const head = repo.sha();
    for (const [args, said] of [
      [[], 'Give the dot a title of one line: bun dot new "<title>"'],
      [
        ["A", "B"],
        "new takes one title, in quotes if it has spaces, but was given 2.",
      ],
      [
        ["T", "--id", "Not Id"],
        "Not Id is not an id: lowercase letters, digits and single hyphens, starting with a letter.",
      ],
      [
        ["T", "--question", "--note", "--source", "S"],
        "A dot is a question or a note, not both.",
      ],
      [["T", "--note"], "A note needs its source: --source <title>."],
      [["T", "--source", "S"], "--source is for a note: add --note."],
      [
        ["T", "--source-url", "https://example.com"],
        "--source-url needs --source.",
      ],
      [
        ["T", "--born", "2026-02-30"],
        "2026-02-30 is not a date written YYYY-MM-DD.",
      ],
      [["T\nU"], 'Give the dot a title of one line: bun dot new "<title>"'],
      [["T", "--fast"], "Unknown option '--fast'"],
    ] as const) {
      const ran = make(repo, ...args);
      expect([args, ran.code, ran.stdout]).toEqual([args, 2, ""]);
      expect(ran.stderr).toContain(said);
      expect(ran.stderr).toContain("\n\nUsage: bun dot new");
    }
    expect([repo.sha(), repo.git(["status", "--porcelain"])]).toEqual([
      head,
      "",
    ]);
  });
});

describe("bun dot new, when the commit would break a rule", () => {
  test("commits nothing, keeps the file and leaves the index as it was", () => {
    using repo = createRepo();
    make(repo, "On attention", "--body", "x");
    const head = repo.sha();
    repo.write("notes.txt", "staged for something else\n");
    repo.git(["add", "notes.txt"]);
    const ran = make(repo, "Stray", "--continues", "nowhere", "--body", "y");
    expect([ran.code, ran.stdout]).toEqual([1, ""]);
    expect(ran.stderr).toContain(
      "[dot] Nothing was committed: the build would reject this commit."
    );
    expect(ran.stderr).toContain("W7 (§6)  `stray` continues `nowhere`");
    expect(ran.stderr).toContain(
      "Your dot is kept at dots/stray.mdx. Fix what is listed, then commit it with: bun dot new --id stray"
    );
    // E2 too: the staged file is not the dot's. Both are reported at once.
    expect(ran.stderr).toContain("E2");
    expect(repo.sha()).toBe(head);
    expect(repo.git(["status", "--porcelain"])).toBe(
      "A  notes.txt\n?? dots/stray.mdx\n"
    );
  });

  test("quotes a title or source that holds `#` or `&`, so that all of it is kept", async () => {
    using repo = createRepo();
    const ran = make(
      repo,
      "Issue #3 & after",
      "--id",
      "issue-three",
      "--note",
      "--source",
      "&Co #1",
      "--body",
      "x"
    );
    expect(ran.code).toBe(0);
    expect(message(repo)).toBe("dot: Issue #3 & after\n\nDot: issue-three");
    expect(await verdict(repo)).toStartWith(
      "Checked HEAD, 1 commit and 1 dot: no problems."
    );
  });

  test("commits nothing of a hand-written title that `#` cuts short", () => {
    using repo = createRepo();
    repo.write(
      "dots/cut.mdx",
      "---\ntitle: Issue #3\nkind: thought\nborn: 2026-12-06\n---\n"
    );
    const ran = dot(repo, "new", "--id", "cut");
    expect(ran.code).toBe(1);
    expect(ran.stderr).toContain(
      "line 2 has a `#` that YAML takes as a comment"
    );
    expect(repo.git(["rev-list", "--all", "--count"]).trim()).toBe("0");
  });

  test("commits the kept file as it is, once it is fixed", () => {
    using repo = createRepo();
    make(repo, "On attention", "--body", "x");
    expect(
      make(repo, "Stray", "--continues", "nowhere", "--body", "y").code
    ).toBe(1);
    repo.write(
      "dots/stray.mdx",
      "---\ntitle: Stray thought\nkind: thought\nborn: 2026-12-06\ncontinues:\n  - on-attention\n---\n\ny\n"
    );
    const ran = dot(repo, "new", "--id", "stray");
    expect(ran.code).toBe(0);
    // The title is read from the file, not remembered from the first try.
    expect(ran.stdout).toContain(": dot: Stray thought (dots/stray.mdx)\n");
    expect(message(repo)).toBe("dot: Stray thought\n\nDot: stray");
  });

  test("puts a reason the grammar cannot hold into the same refusal as any other mistake", () => {
    using repo = createRepo();
    const ran = make(repo, "T", "--reason", "Dot: sneaky", "--body", "x");
    expect(ran.code).toBe(1);
    expect(ran.stderr).toContain("G2");
    // Nothing was committed, so there is still no commit.
    expect(repo.run(["rev-parse", "--verify", "--quiet", "HEAD"]).code).toBe(1);
  });
});

describe("bun dot new, for a dot already written", () => {
  const written =
    "---\ntitle: My own draft\nkind: thought\nborn: 2026-11-02\n---\n\nWritten in my editor.\n";

  test("commits a file anywhere under dots/ as it is, taking its title from it", async () => {
    using repo = createRepo();
    repo.write("dots/habits/my-own-draft.mdx", written);
    const ran = dot(repo, "new", "--id", "my-own-draft");
    expect(ran.code).toBe(0);
    expect(ran.stdout).toMatch(COMMITTED_DRAFT);
    expect(message(repo)).toBe("dot: My own draft\n\nDot: my-own-draft");
    expect(
      readFileSync(join(repo.dir, "dots/habits/my-own-draft.mdx"), "utf8")
    ).toBe(written);
    expect(await verdict(repo)).toStartWith("Checked HEAD, 1 commit and 1 dot");
  });

  test("finds a draft in a folder whose accented name is stored decomposed", () => {
    using repo = createRepo();
    // The form macOS's own apps may write, which Git records composed.
    repo.write("dots/cafe\u0301/my-own-draft.mdx", written);
    expect(make(repo, "A new title", "--id", "my-own-draft").code).toBe(0);
    // The draft itself, and no empty dot made beside it.
    expect(message(repo)).toBe("dot: My own draft\n\nDot: my-own-draft");
    expect(existsSync(join(repo.dir, "dots/my-own-draft.mdx"))).toBe(false);
    expect(files(repo)).toHaveLength(1);
    expect(repo.git(["status", "--porcelain"])).toBe("");
  });

  test("commits a bundle with its assets, whether or not they are staged yet", () => {
    using repo = createRepo();
    repo.write(
      "dots/two-paths/index.mdx",
      written.replace("My own draft", "Two paths")
    );
    repo.write("dots/two-paths/sketch.svg", "<svg/>\n");
    repo.write("dots/two-paths/extra/notes.txt", "more\n");
    repo.git(["add", "dots/two-paths/index.mdx"]);
    const ran = dot(repo, "new", "--id", "two-paths");
    expect(ran.code).toBe(0);
    expect(ran.stdout).toContain("(dots/two-paths/index.mdx)");
    expect(files(repo)).toEqual([
      "dots/two-paths/extra/notes.txt",
      "dots/two-paths/index.mdx",
      "dots/two-paths/sketch.svg",
    ]);
  });

  test("names every draft claiming an id and leaves them alone", () => {
    using repo = createRepo();
    repo.write("dots/alpha/my-own-draft.mdx", written);
    repo.write("dots/zeta/my-own-draft/index.mdx", written);
    repo.write("dots/zeta/my-own-draft/image.svg", "<svg/>\n");
    const ran = dot(repo, "new", "--id", "my-own-draft");
    expect(ran.code).toBe(1);
    expect(ran.stderr).toContain("dots/alpha/my-own-draft.mdx");
    expect(ran.stderr).toContain("dots/zeta/my-own-draft");
    expect(repo.git(["diff", "--cached", "--name-only"])).toBe("");
    expect(repo.run(["rev-parse", "--verify", "--quiet", "HEAD"]).code).toBe(1);
  });

  test("does not accept options that would write a file already there", () => {
    using repo = createRepo();
    repo.write("dots/my-own-draft.mdx", written);
    const ran = dot(
      repo,
      "new",
      "--id",
      "my-own-draft",
      "--question",
      "--body",
      "x"
    );
    expect(ran.code).toBe(2);
    expect(ran.stderr).toStartWith(
      "dots/my-own-draft.mdx is already written, so --body, --question would change nothing. Commit it as it is with: bun dot new --id my-own-draft\n\nUsage:"
    );
    expect(repo.git(["status", "--porcelain"])).toBe("?? dots/\n");
  });

  test("still needs a title when there is no file to take it from", () => {
    using repo = createRepo();
    const ran = dot(repo, "new", "--id", "nothing-here");
    expect(ran.code).toBe(2);
    expect(ran.stderr).toStartWith(
      'Give the dot a title of one line: bun dot new "<title>"'
    );
  });

  test("refuses a file that cannot be read as a dot or has no one-line title, saying how to go on", () => {
    using repo = createRepo();
    repo.write("dots/broken.mdx", "no frontmatter\n");
    const unreadable = dot(repo, "new", "--id", "broken");
    expect(unreadable.code).toBe(1);
    expect(unreadable.stderr).toStartWith(
      "[dot] Nothing was changed: dots/broken.mdx cannot be read as a dot: "
    );
    expect(unreadable.stderr).toEndWith(
      "Fix it, then commit it with: bun dot new --id broken\n"
    );
    repo.write(
      "dots/untitled.mdx",
      "---\nkind: thought\nborn: 2026-12-06\n---\n"
    );
    const untitled = dot(repo, "new", "--id", "untitled");
    expect(untitled.stderr).toContain(
      "dots/untitled.mdx needs a title of one line."
    );
  });
});
