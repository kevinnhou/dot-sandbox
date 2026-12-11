// `bun dot status` and `bun dot find` (ARCHITECTURE.md §8.6, §18.2): views of
// what history already says, which change nothing.
import { describe, expect, test } from "bun:test";
import { dot } from "../helpers/cli";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

/** The day of a test repository's first commit, which findings begin on. */
const FIRST_DAY = "2026-01-01";

const dotFile = (
  title: string,
  { body = "Text.", extra = "", kind = "thought" } = {}
) =>
  `---\ntitle: ${title}\nkind: ${kind}\nborn: 2026-12-06\n${extra}---\n\n${body}\n`;

/** Writes a dot and commits it as a `dot:`. */
const born = (repo: TestRepo, id: string, title: string, options = {}) => {
  repo.write(`dots/${id}.mdx`, dotFile(title, options));
  repo.commit(`dot: ${title}\n\nDot: ${id}\n`);
};

/** Changes a dot's body and commits it as a `revise:`. */
const revised = (
  repo: TestRepo,
  id: string,
  title: string,
  body: string,
  extra = ""
) => {
  repo.write(`dots/${id}.mdx`, dotFile(title, { body, extra }));
  repo.commit(`revise: ${title}\n\nBecause.\n\nDot: ${id}\n`);
};

const status = (repo: TestRepo, ...args: string[]) =>
  dot(repo, "status", "--today", "2026-12-06", ...args);

describe("bun dot status", () => {
  test("says there is nothing to do when there is nothing to do", () => {
    using repo = createRepo();
    born(repo, "a", "A");
    expect(status(repo)).toEqual({
      code: 0,
      stderr: "",
      stdout: "No findings outstanding.\n",
    });
  });

  test("lists the open questions, and only the open ones", () => {
    using repo = createRepo();
    born(repo, "open", "Is it open?", { kind: "question" });
    born(repo, "done", "Is it done?", {
      extra: "status: resolved\n",
      kind: "question",
    });
    born(repo, "gone", "Is it gone?", {
      extra: "status: abandoned\n",
      kind: "question",
    });
    born(repo, "thought", "Not a question");
    expect(status(repo).stdout).toBe(
      "No findings outstanding.\n\n1 open question:\n  `open`  Is it open?\n"
    );
  });

  test("groups the findings by the dot that changed, withdrawn first and `assumes` before `continues`", () => {
    using repo = createRepo();
    born(repo, "p", "P");
    born(repo, "q", "Q");
    born(repo, "c", "C", { extra: "continues:\n  - p\n" });
    born(repo, "d", "D", { extra: "assumes:\n  - p\n  - q\n" });
    born(repo, "e", "E", { extra: "assumes:\n  - q\n" });
    revised(repo, "p", "P", "Changed.");
    revised(repo, "q", "Q", "Abandoned.", "status: abandoned\n");
    expect(status(repo).stdout).toBe(
      [
        "4 findings outstanding.",
        "",
        `\`q\` has been abandoned, and has differed since ${FIRST_DAY}. These rely on it:`,
        "  `d` assumes it",
        "  `e` assumes it",
        "",
        `\`p\` has changed since ${FIRST_DAY}. These rely on it:`,
        "  `d` assumes it",
        "  `c` continues it",
        "",
      ].join("\n")
    );
  });

  test("hides a finding deferred to a later date, counting it, and lists it with --all or once it is due", () => {
    using repo = createRepo();
    born(repo, "p", "P");
    born(repo, "b", "B", { extra: "assumes:\n  - p\n" });
    revised(repo, "p", "P", "Changed.");
    repo.commit("revisit: later\n\nDot: b\nDefer: p 2027-01-15\n", {
      allowEmpty: true,
    });
    expect(status(repo).stdout).toBe(
      "1 finding outstanding, 1 of them deferred to a later date.\n"
    );
    expect(status(repo, "--all").stdout).toBe(
      [
        "1 finding outstanding, 1 of them deferred to a later date.",
        "",
        `\`p\` has changed since ${FIRST_DAY}. These rely on it:`,
        "  `b` assumes it, deferred to 2027-01-15",
        "",
      ].join("\n")
    );
    expect(dot(repo, "status", "--today", "2027-01-15").stdout).toBe(
      [
        "1 finding outstanding.",
        "",
        `\`p\` has changed since ${FIRST_DAY}. These rely on it:`,
        "  `b` assumes it, which you deferred to 2027-01-15, so it is due",
        "",
      ].join("\n")
    );
  });

  test("leaves the findings of an abandoned dot out of the counts, and lists them only with --all", () => {
    using repo = createRepo();
    born(repo, "p", "P");
    born(repo, "b", "B", { extra: "assumes:\n  - p\n" });
    revised(repo, "p", "P", "Changed.");
    revised(
      repo,
      "b",
      "B",
      "Given up.",
      "assumes:\n  - p\nstatus: abandoned\n"
    );
    expect(status(repo).stdout).toBe("No findings outstanding.\n");
    expect(status(repo, "--all").stdout).toBe(
      [
        "No findings outstanding.",
        "",
        `\`p\` has changed since ${FIRST_DAY}. These rely on it:`,
        "  `b` assumes it, but is abandoned, so it is not counted",
        "",
      ].join("\n")
    );
  });

  test("does not change the exit code for findings, and lists the broken rules instead when there are some", () => {
    using repo = createRepo();
    born(repo, "p", "P");
    born(repo, "b", "B", { extra: "assumes:\n  - p\n" });
    revised(repo, "p", "P", "Changed.");
    expect(status(repo).code).toBe(0);
    repo.write("dots/p.mdx", dotFile("P", { body: "Again." }));
    repo.commit("revise: P\n\nDot: p\n");
    repo.commit("revise: P again\n\nDot: p\n", { allowEmpty: true });
    const broken = status(repo);
    expect(broken.code).toBe(1);
    expect(broken.stdout).toBe("");
    expect(broken.stderr).toStartWith(
      "[dot] The build would reject this history, so findings are not worked out."
    );
    expect(broken.stderr).toContain("R4");
  });

  test("takes no argument", () => {
    using repo = createRepo();
    const ran = status(repo, "p");
    expect(ran.code).toBe(2);
    expect(ran.stderr).toStartWith(
      "status takes no arguments, but was given p."
    );
  });
});

describe("bun dot find", () => {
  test("prints a link to paste for each dot that holds every word, title and id matches first", () => {
    using repo = createRepo();
    born(repo, "on-attention", "On attention", {
      body: "I used to think attention was scarce.",
    });
    born(repo, "direction", "Direction", {
      body: "Where my ATTENTION points.",
      kind: "question",
    });
    born(repo, "unrelated", "Unrelated", { body: "Nothing here." });
    expect(dot(repo, "find", "attention")).toEqual({
      code: 0,
      stderr: "",
      stdout:
        "[On attention](/on-attention)  (thought)\n[Direction](/direction)  (question)\n    Where my ATTENTION points.\n",
    });
    expect(dot(repo, "find", "attention", "points").stdout).toBe(
      "[Direction](/direction)  (question)\n    Where my ATTENTION points.\n"
    );
    expect(dot(repo, "find", "Attention", "scarce").stdout).toBe(
      "[On attention](/on-attention)  (thought)\n    I used to think attention was scarce.\n"
    );
  });

  test("says when nothing matches, and marks an abandoned dot", () => {
    using repo = createRepo();
    born(repo, "old", "Old idea", { extra: "status: abandoned\n" });
    expect(dot(repo, "find", "zebra", "idea")).toEqual({
      code: 0,
      stderr: "",
      stdout: "No dot has all of: zebra idea\n",
    });
    expect(dot(repo, "find", "old").stdout).toBe(
      "[Old idea](/old)  (thought, abandoned)\n"
    );
  });

  test("writes a title's brackets so that the link still works, and cuts a long passage with …", () => {
    using repo = createRepo();
    born(repo, "odd", "Arrays [0] and \\ more", {
      body: `${"word ".repeat(30)}needle ${"word ".repeat(30)}`,
    });
    const found = dot(repo, "find", "needle").stdout;
    expect(found).toStartWith(
      "[Arrays \\[0\\] and \\\\ more](/odd)  (thought)\n    …"
    );
    expect(found).toContain("needle");
    expect(found).toEndWith("…\n");
  });

  test("lists twenty and says how many more", () => {
    using repo = createRepo();
    for (let i = 0; i < 23; i += 1) {
      born(repo, `item-${String(i).padStart(2, "0")}`, `Item ${i}`);
    }
    const lines = dot(repo, "find", "item").stdout.trimEnd().split("\n");
    expect(lines).toHaveLength(21);
    expect(lines[0]).toBe("[Item 0](/item-00)  (thought)");
    expect(lines.at(-1)).toBe("…and 3 more. Add a word to narrow it.");
  });

  test("needs a word to look for", () => {
    using repo = createRepo();
    const ran = dot(repo, "find");
    expect(ran.code).toBe(2);
    expect(ran.stderr).toStartWith(
      "Give a word to look for: bun dot find <word>"
    );
  });
});
