// T9, local agreement (VERSION_CONTROL.md §17): the CLI makes a commit exactly
// when the build accepts the commit Git would make from the same index and
// the same message, and `pre-push` stops exactly what the build rejects.
// Every scenario is built twice, from the same steps. In the first the CLI
// runs; in the second plain Git makes the commit the CLI describes, and a
// fresh clone gives the build's verdict on it. Scenarios include files partly
// staged, `commit -a` and amends, and the CLI half of T9 holds only if every
// scenario agrees and both outcomes occur.
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { checkChain } from "@/lib/check";
import { openGit } from "@/lib/history/git";
import { dot } from "../helpers/cli";
import type { TestRepo } from "../helpers/repo";
import { createRepo, PROJECT } from "../helpers/repo";

const text = (title: string, body = "Text.", extra = "") =>
  `---\ntitle: ${title}\nkind: thought\nborn: 2026-12-06\n${extra}---\n\n${body}\n`;

/** `a`, and `b`, which assumes `a`. */
function history(repo: TestRepo) {
  repo.write("dots/a.mdx", text("A"));
  repo.commit("dot: A\n\nDot: a\n");
  repo.write("dots/b.mdx", text("B", "Text.", "assumes:\n  - a\n"));
  repo.commit("dot: B\n\nDot: b\n");
}

/** `history`, then a change to `a`, which `b` assumes: a finding for `b`. */
function changed(repo: TestRepo) {
  history(repo);
  repo.write("dots/a.mdx", text("A", "Changed."));
  repo.commit("revise: a\n\nWhy.\n\nDot: a\n");
}

const amend = (repo: TestRepo, message: string) =>
  repo.git(
    ["commit", "--amend", "--quiet", "--cleanup=verbatim", "-F", "-"],
    message
  );

interface Scenario {
  /** What the CLI is run with, after `bun dot`. */
  command: string[];
  /** The message it composes. */
  message: string;
  name: string;
  /** What the author did: history, edits and what is staged. */
  setup: (repo: TestRepo) => void;
  /** What the command stages, as `git add --all` would. */
  stage: string[];
}

const revise = (...extra: string[]) => [
  "revise",
  "a",
  "--summary",
  "s",
  ...extra,
];

const SCENARIOS: Scenario[] = [
  {
    command: revise("--reason", "r"),
    message: "revise: s\n\nr\n\nDot: a\n",
    name: "a revision with its reason",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Changed."));
    },
    stage: ["dots/a.mdx"],
  },
  {
    command: revise(),
    message: "revise: s\n\nDot: a\n",
    name: "a revision without a reason",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Changed."));
    },
    stage: ["dots/a.mdx"],
  },
  {
    command: revise("--reason", "r"),
    message: "revise: s\n\nr\n\nDot: a\n",
    name: "a revision of a dot that did not change",
    setup: history,
    stage: ["dots/a.mdx"],
  },
  {
    command: revise("--reason", "r"),
    message: "revise: s\n\nr\n\nDot: a\n",
    name: "a revision with something else staged",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Changed."));
      repo.write("notes.txt", "x\n");
      repo.git(["add", "notes.txt"]);
    },
    stage: ["dots/a.mdx"],
  },
  {
    command: revise("--reason", "r"),
    message: "revise: s\n\nr\n\nDot: a\n",
    name: "a revision of a file staged in part: the index holds one change, the working tree another",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Staged."));
      repo.git(["add", "dots/a.mdx"]);
      repo.write("dots/a.mdx", text("A", "Staged, and then more."));
    },
    stage: ["dots/a.mdx"],
  },
  {
    command: revise("--reason", "r"),
    message: "revise: s\n\nr\n\nDot: a\n",
    name: "a revision while another dot is edited but not staged",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Changed."));
      repo.write("dots/b.mdx", text("B", "Edited too.", "assumes:\n  - a\n"));
    },
    stage: ["dots/a.mdx"],
  },
  {
    command: revise("--reason", "r", "--checked", "b"),
    message: "revise: s\n\nr\n\nDot: a\nChecked: b\n",
    name: "a revision that checks what the dot does not rely on",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Changed."));
    },
    stage: ["dots/a.mdx"],
  },
  {
    command: ["revise", "b", "--summary", "s", "--reason", "r"],
    message: "revise: s\n\nr\n\nDot: b\n",
    name: "a revision on top of a `commit -a` that changed a dot it did not name",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Changed."));
      repo.write("dots/b.mdx", text("B", "Changed.", "assumes:\n  - a\n"));
      repo.git(
        ["commit", "--all", "--quiet", "--cleanup=verbatim", "-F", "-"],
        "revise: both\n\nBecause.\n\nDot: a\n"
      );
      repo.write(
        "dots/b.mdx",
        text("B", "Changed again.", "assumes:\n  - a\n")
      );
    },
    stage: ["dots/b.mdx"],
  },
  {
    command: revise("--reason", "r"),
    message: "revise: s\n\nr\n\nDot: a\n",
    name: "a revision on top of an amended commit",
    setup(repo) {
      history(repo);
      repo.write("dots/b.mdx", text("B", "Changed.", "assumes:\n  - a\n"));
      repo.git(
        ["commit", "--all", "--quiet", "--cleanup=verbatim", "-F", "-"],
        "revise: b\n"
      );
      amend(repo, "revise: b\n\nNow with its reason.\n\nDot: b\n");
      repo.write("dots/a.mdx", text("A", "Changed."));
    },
    stage: ["dots/a.mdx"],
  },
  {
    command: ["revisit", "a", "--summary", "s"],
    message: "revisit: s\n\nDot: a\n",
    name: "a plain revisit",
    setup: history,
    stage: [],
  },
  {
    command: ["revisit", "a", "--summary", "s"],
    message: "revisit: s\n\nDot: a\n",
    name: "a revisit with a change staged",
    setup(repo) {
      history(repo);
      repo.write("dots/a.mdx", text("A", "Changed."));
      repo.git(["add", "dots/a.mdx"]);
    },
    stage: [],
  },
  {
    command: ["revisit", "b", "--summary", "s", "--defer", "a:2027-02-30"],
    message: "revisit: s\n\nDot: b\nDefer: a 2027-02-30\n",
    name: "a revisit that defers to a date that does not exist",
    setup: history,
    stage: [],
  },
  {
    command: ["review", "b", "--checked", "a"],
    message: "revisit: still holds against a\n\nDot: b\nChecked: a\n",
    name: "a review that says a changed dot still holds",
    setup: changed,
    stage: [],
  },
  {
    command: ["review", "b", "--defer", "a:2027-02-30"],
    message: "revisit: review of a postponed\n\nDot: b\nDefer: a 2027-02-30\n",
    name: "a review that defers to a date that does not exist",
    setup: changed,
    stage: [],
  },
  {
    command: ["review", "b", "--checked", "a"],
    message: "revisit: still holds against a\n\nDot: b\nChecked: a\n",
    name: "a review with a change staged",
    setup(repo) {
      changed(repo);
      repo.write("dots/b.mdx", text("B", "Edited.", "assumes:\n  - a\n"));
      repo.git(["add", "dots/b.mdx"]);
    },
    stage: [],
  },
  {
    command: ["new", "--id", "c"],
    message: "dot: C\n\nDot: c\n",
    name: "a new dot written by hand",
    setup(repo) {
      history(repo);
      repo.write("dots/c.mdx", text("C", "New.", "continues:\n  - a\n"));
    },
    stage: ["dots/c.mdx"],
  },
  {
    command: ["new", "--id", "c"],
    message: "dot: C\n\nDot: c\n",
    name: "a new dot that continues a dot that is not there",
    setup(repo) {
      history(repo);
      repo.write("dots/c.mdx", text("C", "New.", "continues:\n  - nowhere\n"));
    },
    stage: ["dots/c.mdx"],
  },
  {
    command: ["new", "--id", "c"],
    message: "dot: C\n\nDot: c\n",
    name: "a new bundle with no asset",
    setup(repo) {
      history(repo);
      repo.write("dots/c/index.mdx", text("C"));
    },
    stage: ["dots/c"],
  },
];

/**
 * What the build says of a commit: its own function, on the commit's chain,
 * through a new Git process and with no caches, which can only spare reads
 * (T7). It reads Git's objects and never the files, so no clone is needed.
 */
async function buildAccepts(source: TestRepo, sha: string): Promise<boolean> {
  const { problems } = await checkChain(
    openGit({ cwd: source.dir, env: source.env }),
    sha
  );
  return problems.length === 0;
}

/** The exit code of pre-push for a push of `sha`, as Git runs it. */
function prePush(repo: TestRepo, sha: string): number | null {
  return spawnSync(
    "bun",
    [join(PROJECT, "scripts", "dot.ts"), "check", "--hook", "pre-push"],
    {
      cwd: repo.dir,
      env: repo.env,
      input: `refs/heads/main ${sha} refs/heads/main ${"0".repeat(40)}\n`,
    }
  ).status;
}

/**
 * Runs one scenario both ways and checks that they agree, and gives whether
 * the CLI committed.
 */
async function agrees(scenario: Scenario): Promise<boolean> {
  using cli = createRepo();
  using plain = createRepo();
  scenario.setup(cli);
  scenario.setup(plain);
  const before = cli.sha();
  const status = cli.git(["status", "--porcelain"]);

  const ran = dot(cli, ...scenario.command, "--today", "2026-12-06");
  const committed = cli.sha() !== before;

  // The same commit by plain Git, and the build's verdict on it.
  if (scenario.stage.length > 0) {
    plain.git(["add", "--all", "--", ...scenario.stage]);
  }
  plain.git(
    ["commit", "--quiet", "--allow-empty", "--cleanup=verbatim", "-F", "-"],
    scenario.message
  );
  const accepted = await buildAccepts(plain, plain.sha());

  expect({ committed, name: scenario.name }).toEqual({
    committed: accepted,
    name: scenario.name,
  });
  expect(prePush(plain, plain.sha())).toBe(accepted ? 0 : 1);
  if (committed) {
    // Exactly the commit Git would have made, and one the build accepts.
    expect(ran.code).toBe(0);
    expect(cli.sha("HEAD^{tree}")).toBe(plain.sha("HEAD^{tree}"));
    expect(cli.git(["log", "-1", "--format=%B"])).toBe(
      plain.git(["log", "-1", "--format=%B"])
    );
    expect(await buildAccepts(cli, cli.sha())).toBe(true);
  } else {
    // Nothing was committed, and nothing was left staged by the attempt.
    expect(ran.code).toBe(1);
    expect(cli.git(["status", "--porcelain"])).toBe(status);
  }
  return committed;
}

test("T9 local agreement: the CLI makes a commit exactly when the build accepts it, and pre-push agrees with the build", async () => {
  const outcomes = await Promise.all(SCENARIOS.map(agrees));
  // Both outcomes occurred, so the agreement is not a matter of one answer.
  expect(outcomes).toContain(true);
  expect(outcomes).toContain(false);
}, 60_000);
