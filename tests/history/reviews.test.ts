// Reviews (VERSION_CONTROL.md §11): which findings a history has at its tip,
// and each outcome of a review (F1–F8). A finding reads as "<dependant>
// <type> <target>, baseline <n>, since <n>", numbering commits from 0 and
// marking with * a commit that made no moment.
import { describe, expect, test } from "bun:test";
import { check } from "@/lib/history/check";
import { historyOf } from "@/lib/history/history";
import type { At } from "@/lib/history/reviews";
import { extractFrom } from "../helpers/oracle";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

/** A commit as a finding names it, its time and day as Git itself prints them. */
const at = (repo: TestRepo, rev: string): At => ({
  at: Number(repo.git(["show", "-s", "--format=%ct", rev]).trim()),
  day: repo
    .git(["show", "-s", "--format=%cd", "--date=format:%Y-%m-%d", rev])
    .trim(),
  moment: true,
  sha: repo.sha(rev),
});

const BODY = "Attention is scarce. Time is short.\n";

const text = (title: string, extra = "", body = BODY) =>
  `---\ntitle: ${title}\n${extra}---\n${body}`;

/** Frontmatter for one edge, with quotes if any are given. */
const edge = (type: string, target: string, ...quotes: string[]) =>
  quotes.length === 0
    ? `${type}: [${target}]\n`
    : `${type}:\n  - id: ${target}\n    quote: ${JSON.stringify(quotes)}\n`;

/** Writes each file, or removes it for null, then commits, even nothing. */
function commit(
  repo: TestRepo,
  message: string,
  files: Record<string, string | null> = {}
): void {
  for (const [path, content] of Object.entries(files)) {
    if (content === null) {
      repo.remove(path);
    } else {
      repo.write(path, content);
    }
  }
  repo.commit(message, { allowEmpty: true });
}

/** Commit 0 adds `a`, and commit 1 adds `b`, which relies on it. */
function withAB(relies = edge("assumes", "a")): TestRepo {
  const repo = createRepo();
  commit(repo, "dot: A\n\nDot: a\n", { "dots/a.mdx": text("A") });
  commit(repo, "dot: B\n\nDot: b\n", { "dots/b.mdx": text("B", relies) });
  return repo;
}

/** A revise of `a` to this text. */
const reviseA = (repo: TestRepo, body: string, extra = "") =>
  commit(repo, "revise: A\n\nRethought.\n\nDot: a\n", {
    "dots/a.mdx": text("A", extra, body),
  });

const CHANGED = "Attention is plentiful. Time is short.\n";

/** The findings at HEAD, as text; fails if the history breaks a rule. */
async function findingsIn(repo: TestRepo): Promise<string[]> {
  const shas = repo.git(["rev-list", "--reverse", "HEAD"]).trim().split("\n");
  const n = ({ moment, sha }: At) => `${shas.indexOf(sha)}${moment ? "" : "*"}`;
  const { findings, problems } = check(await extractFrom(repo));
  expect(problems.map((p) => `${p.rule} ${p.problem}`)).toEqual([]);
  return (findings ?? []).map((f) =>
    [
      `${f.dependent} ${f.type} ${f.target}`,
      `baseline ${n(f.baseline)}`,
      `since ${n(f.since)}`,
      ...(f.withdrawn ? ["withdrawn"] : []),
      ...(f.dependentWithdrawn ? ["dependant withdrawn"] : []),
      ...(f.deferredUntil ? [`deferred until ${f.deferredUntil}`] : []),
    ].join(", ")
  );
}

describe("a finding", () => {
  test("says what changed since the dependant last looked, and from which commit", async () => {
    using repo = withAB();
    reviseA(repo, CHANGED);
    expect(check(await extractFrom(repo)).findings).toEqual([
      {
        baseline: at(repo, "HEAD~1"),
        deferredUntil: null,
        dependent: "b",
        dependentWithdrawn: false,
        from: repo.sha("HEAD~1:dots/a.mdx"),
        since: at(repo, "HEAD"),
        target: "a",
        to: repo.sha("HEAD:dots/a.mdx"),
        type: "assumes",
        withdrawn: false,
      },
    ]);
  });

  test("dates from the start of the current run of change", async () => {
    using repo = withAB();
    reviseA(repo, CHANGED);
    reviseA(repo, "Attention is plentiful. Time is long.\n");
    expect(await findingsIn(repo)).toEqual([
      "b assumes a, baseline 1, since 2",
    ]);
    // A change undone and made again dates from the second time.
    reviseA(repo, BODY);
    reviseA(repo, CHANGED);
    expect(await findingsIn(repo)).toEqual([
      "b assumes a, baseline 1, since 5",
    ]);
  });

  test("can start, or be dated from, a commit that makes no moment", async () => {
    using repo = withAB("");
    commit(repo, "chore: b relies on a\n", {
      "dots/b.mdx": text("B", edge("assumes", "a")),
    });
    commit(repo, "chore: edit a\n", { "dots/a.mdx": text("A", "", CHANGED) });
    expect(await findingsIn(repo)).toEqual([
      "b assumes a, baseline 2*, since 3*",
    ]);
  });

  test("comes from the target's body, assets and withdrawal, never its other frontmatter", async () => {
    using repo = withAB();
    reviseA(
      repo,
      "Attention   is scarce.\nTime is short.\n",
      `confidence: 60\n${edge("continues", "b")}`
    );
    expect(await findingsIn(repo)).toEqual([]);
    commit(repo, "revise: A\n\nWith a sketch.\n\nDot: a\n", {
      "dots/a.mdx": null,
      "dots/a/index.mdx": text("A", edge("continues", "b")),
      "dots/a/sketch.svg": "<svg/>\n",
    });
    expect(await findingsIn(repo)).toEqual([
      "b assumes a, baseline 1, since 3",
    ]);
  });

  test("is never made by an investigation's name, which history records as a field", async () => {
    using repo = withAB();
    commit(repo, "dot: C\n\nDot: c\n", {
      "dots/c.mdx": text("C", edge("continues", "a")),
    });
    const names = ["investigates: Why?\n", "investigates: Why now?\n", ""];
    for (const name of names) {
      reviseA(repo, BODY, name);
    }
    expect(await findingsIn(repo)).toEqual([]);
    const extraction = await extractFrom(repo);
    const history = historyOf(extraction, check(extraction));
    expect(
      history?.moments
        .slice(-names.length)
        .map(({ changes }) => changes.a?.fields)
    ).toEqual([
      { investigates: { to: "Why?" } },
      { investigates: { from: "Why?", to: "Why now?" } },
      { investigates: { from: "Why now?" } },
    ]);
  });

  test("with quotes, comes only from the quotes and withdrawal", async () => {
    using repo = withAB(edge("assumes", "a", "Time is short."));
    commit(repo, "revise: A\n\nWith a sketch.\n\nDot: a\n", {
      "dots/a.mdx": null,
      "dots/a/index.mdx": text(
        "A",
        "",
        "Attention is fleeting.\nTime   is short.\n"
      ),
      "dots/a/sketch.svg": "<svg/>\n",
    });
    expect(await findingsIn(repo)).toEqual([]);
    commit(repo, "revise: A\n\nLonger.\n\nDot: a\n", {
      "dots/a/index.mdx": text("A", "", "Time is long.\n"),
    });
    expect(await findingsIn(repo)).toEqual([
      "b assumes a, baseline 1, since 3",
    ]);
  });

  test("is marked withdrawn when the target is abandoned, for `continues` as for `assumes`", async () => {
    using repo = withAB(edge("continues", "a"));
    reviseA(repo, BODY, "status: abandoned\n");
    expect(await findingsIn(repo)).toEqual([
      "b continues a, baseline 1, since 2, withdrawn",
    ]);
    // Checked once abandoned, a later change is not a withdrawal.
    commit(repo, "revisit: B\n\nDot: b\nChecked: a\n");
    reviseA(repo, CHANGED, "status: abandoned\n");
    expect(await findingsIn(repo)).toEqual([
      "b continues a, baseline 3, since 4",
    ]);
  });

  test("starts afresh when its edge is removed and added back", async () => {
    using repo = withAB();
    reviseA(repo, CHANGED);
    commit(repo, "chore: b relies on nothing\n", { "dots/b.mdx": text("B") });
    commit(repo, "chore: b relies on a again\n", {
      "dots/b.mdx": text("B", edge("assumes", "a")),
    });
    expect(await findingsIn(repo)).toEqual([]);
  });

  test("is listed by since, then by dependant, type and target", async () => {
    using repo = createRepo();
    commit(repo, "dot: A and C\n\nDot: a\nDot: c\n", {
      "dots/a.mdx": text("A"),
      "dots/c.mdx": text("C"),
    });
    commit(repo, "dot: D and B\n\nDot: d\nDot: b\n", {
      "dots/b.mdx": text("B", `${edge("continues", "c")}assumes: [c, a]\n`),
      "dots/d.mdx": text("D", edge("assumes", "a")),
    });
    commit(repo, "revise: C\n\nRethought.\n\nDot: c\n", {
      "dots/c.mdx": text("C", "", CHANGED),
    });
    reviseA(repo, CHANGED);
    expect(await findingsIn(repo)).toEqual([
      "b assumes c, baseline 1, since 2",
      "b continues c, baseline 1, since 2",
      "b assumes a, baseline 1, since 3",
      "d assumes a, baseline 1, since 3",
    ]);
  });

  test("is not made for a chain that breaks a rule", async () => {
    using repo = withAB();
    commit(repo, "revise: A\n\nDot: a\n", {
      "dots/a.mdx": text("A", "", CHANGED),
    });
    const { findings, problems } = check(await extractFrom(repo));
    expect(problems.map((p) => p.rule)).toEqual(["R4"]);
    expect(findings).toBeUndefined();
  });

  test("is answered only by an editorial commit, after overrides", async () => {
    using repo = withAB();
    reviseA(repo, CHANGED);
    commit(repo, "revisit: B\n\nDot: b\nChecked: a\n");
    const exempt = repo.sha();
    commit(repo, "revisit: B\n\nDot: b\n");
    const plain = repo.sha();
    commit(repo, "chore: override two revisits\n", {
      "vcs/overrides.json": JSON.stringify([
        { commit: exempt, note: "Not a review after all." },
        {
          commit: plain,
          message: "revisit: B\n\nDot: b\nChecked: a\n",
          note: "The check was left out.",
        },
      ]),
    });
    reviseA(repo, "Attention is plentiful. Time is long.\n");
    expect(await findingsIn(repo)).toEqual([
      "b assumes a, baseline 4, since 6",
    ]);
  });
});

test("F1 still holds: a revisit that checks the target moves the baseline to it", async () => {
  using repo = withAB();
  reviseA(repo, CHANGED);
  commit(repo, "revisit: B\n\nStill true.\n\nDot: b\nChecked: a\n");
  expect(await findingsIn(repo)).toEqual([]);
  reviseA(repo, "Attention is plentiful. Time is long.\n");
  expect(await findingsIn(repo)).toEqual(["b assumes a, baseline 3, since 4"]);
});

test("F2 revised in response: a revise of the dependant that checks the target moves the baseline", async () => {
  using repo = withAB();
  reviseA(repo, CHANGED);
  commit(repo, "revise: B\n\nIn response.\n\nDot: b\nChecked: a\n", {
    "dots/b.mdx": text("B", edge("assumes", "a"), "Plenty, then.\n"),
  });
  expect(await findingsIn(repo)).toEqual([]);
});

test("F3 no longer depends: any commit that removes the edge ends the finding", async () => {
  using repo = withAB();
  reviseA(repo, CHANGED);
  commit(repo, "chore: b relies on nothing\n", { "dots/b.mdx": text("B") });
  expect(await findingsIn(repo)).toEqual([]);
});

test("F4 reliance narrowed: new quotes start afresh, and rewrapped ones do not", async () => {
  using repo = withAB(edge("assumes", "a", "Attention is scarce."));
  reviseA(repo, CHANGED);
  commit(repo, "chore: rewrap the quote in b\n", {
    "dots/b.mdx": text("B", edge("assumes", "a", "Attention\n  is scarce.")),
  });
  expect(await findingsIn(repo)).toEqual(["b assumes a, baseline 1, since 2"]);
  commit(repo, "revise: B\n\nOnly time.\n\nDot: b\n", {
    "dots/b.mdx": text("B", edge("assumes", "a", "Time is short.")),
  });
  expect(await findingsIn(repo)).toEqual([]);
  reviseA(repo, "Attention is plentiful. Time is long.\n");
  expect(await findingsIn(repo)).toEqual(["b assumes a, baseline 4, since 5"]);
});

test("F5 deferred: a deferral holds while the target stays as it was deferred", async () => {
  using repo = withAB();
  reviseA(repo, CHANGED);
  commit(repo, "revisit: B\n\nLater.\n\nDot: b\nDefer: a 2027-01-01\n");
  expect(await findingsIn(repo)).toEqual([
    "b assumes a, baseline 1, since 2, deferred until 2027-01-01",
  ]);
  // A further change sets it aside, and a return to the deferred state
  // brings it back.
  reviseA(repo, "Attention is plentiful. Time is long.\n");
  expect(await findingsIn(repo)).toEqual(["b assumes a, baseline 1, since 2"]);
  reviseA(repo, CHANGED);
  expect(await findingsIn(repo)).toEqual([
    "b assumes a, baseline 1, since 2, deferred until 2027-01-01",
  ]);
  // A revise can defer too, and the latest deferral is the one on record.
  commit(repo, "revise: B\n\nLater still.\n\nDot: b\nDefer: a 2028-02-29\n", {
    "dots/b.mdx": text("B", edge("assumes", "a"), "Wait and see.\n"),
  });
  expect(await findingsIn(repo)).toEqual([
    "b assumes a, baseline 1, since 2, deferred until 2028-02-29",
  ]);
  // A check after the deferral leaves it behind: back in the state it was
  // deferred in, the target has still changed since the check.
  reviseA(repo, "Time is short.\n");
  commit(repo, "revisit: B\n\nDot: b\nChecked: a\n");
  reviseA(repo, CHANGED);
  expect(await findingsIn(repo)).toEqual(["b assumes a, baseline 8, since 9"]);
});

test("F6 left unresolved: nothing answers a finding, not even revising the dependant", async () => {
  using repo = withAB();
  reviseA(repo, CHANGED);
  commit(repo, "revise: B\n\nUnrelated.\n\nDot: b\n", {
    "dots/b.mdx": text("B", edge("assumes", "a"), "Something else.\n"),
  });
  expect(await findingsIn(repo)).toEqual(["b assumes a, baseline 1, since 2"]);
});

test("F7 condition disappeared: the target returning to its state at the baseline ends the finding", async () => {
  using repo = withAB();
  reviseA(repo, CHANGED);
  reviseA(repo, "Attention is scarce.\nTime  is short.\n");
  expect(await findingsIn(repo)).toEqual([]);
});

test("F8 dependant retired: withdrawing the dependant keeps its findings, marked", async () => {
  using repo = withAB();
  reviseA(repo, CHANGED);
  commit(repo, "revise: B\n\nGiven up.\n\nDot: b\n", {
    "dots/b.mdx": text("B", `status: abandoned\n${edge("assumes", "a")}`),
  });
  expect(await findingsIn(repo)).toEqual([
    "b assumes a, baseline 1, since 2, dependant withdrawn",
  ]);
});
