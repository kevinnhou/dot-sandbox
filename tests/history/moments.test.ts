// Moments and history.json (VERSION_CONTROL.md §10): what each writing
// commit records, made only for a chain that keeps every rule, and the files
// the build writes for pages.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "@/lib/history/check";
import type { History } from "@/lib/history/history";
import { historyOf, writeHistory } from "@/lib/history/history";
import type { Diff } from "@/lib/history/moments";
import { diffsOf, sameJson } from "@/lib/history/moments";
import { PARSER_VERSION, READ_WITH } from "@/lib/history/version";
import { byString, extractFrom } from "../helpers/oracle";
import type { TestRepo } from "../helpers/repo";
import { createRepo } from "../helpers/repo";

const text = (title: string, extra = "", body = "Text.\n") =>
  `---\ntitle: ${title}\n${extra}---\n${body}`;

/** The history of a repository's HEAD, and each moment's diffs by SHA. */
async function historyIn(
  repo: TestRepo
): Promise<{ diffs: Record<string, Record<string, Diff>>; history?: History }> {
  const extraction = await extractFrom(repo);
  const checked = check(extraction);
  return {
    diffs: Object.fromEntries(
      checked.written.map((w) => [w.commit.sha, diffsOf(w, extraction.texts)])
    ),
    history: historyOf(extraction, checked),
  };
}

/** A commit's committer time, as Git reads it. */
const timeOf = (repo: TestRepo, sha: string) =>
  Number(repo.git(["show", "-s", "--format=%ct", sha]).trim());

/** A commit's day as Git prints it in the committer's own time zone. */
const dayOfCommit = (repo: TestRepo, sha: string) =>
  repo
    .git(["show", "-s", "--format=%cd", "--date=format:%Y-%m-%d", sha])
    .trim();

describe("a moment", () => {
  test("is on the day its committer wrote it, in the committer's own time zone", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    const days: string[] = [];
    // 22:30 UTC on the 8th is 09:30 on the 9th at +11:00 and 14:30 on the 8th
    // at -08:00: the day a person would call it.
    for (const [index, zone] of ["+1100", "-0800"].entries()) {
      repo.write("dots/a.mdx", text("A", "", `Changed ${index}.\n`));
      repo.git(["add", "--all"]);
      const at = Date.UTC(2026, 11, 8, 22, 30) / 1000;
      const object = [
        `tree ${repo.git(["write-tree"]).trim()}`,
        `parent ${repo.sha("HEAD")}`,
        `author A <a@example.com> ${at} ${zone}`,
        `committer A <a@example.com> ${at} ${zone}`,
        "",
        `revise: Changed ${index}`,
        "",
        "Because.",
        "",
        "Dot: a",
        "",
      ].join("\n");
      const sha = repo
        .git(["hash-object", "-t", "commit", "-w", "--stdin"], object)
        .trim();
      repo.git(["update-ref", "refs/heads/main", sha]);
      days.push(dayOfCommit(repo, sha));
    }
    const { history } = await historyIn(repo);
    expect(history?.moments.slice(1).map((m) => m.day)).toEqual([
      "2026-12-09",
      "2026-12-08",
    ]);
    expect(days).toEqual(["2026-12-09", "2026-12-08"]);
  });

  test("records a dot's birth: every field with only `to`, each asset added, the body inserted", async () => {
    using repo = createRepo();
    repo.write("dots/x/b/index.mdx", text("B", "confidence: 60\n"));
    repo.write("dots/x/b/p.png", "png");
    const born = repo.commit("dot: B\n\nFirst thoughts.\n\nDot: b\n");
    const { diffs, history } = await historyIn(repo);
    expect(history?.moments).toEqual([
      {
        at: timeOf(repo, born),
        day: dayOfCommit(repo, born),
        changes: {
          b: {
            assets: [{ op: "add", path: "p.png" }],
            fields: { confidence: { to: 60 }, title: { to: "B" } },
            from: null,
          },
        },
        checked: [],
        deferred: [],
        ids: ["b"],
        reason: "First thoughts.",
        sha: born,
        type: "dot",
        versions: { b: repo.sha("HEAD:dots/x/b") },
      },
    ]);
    expect(diffs[born]).toEqual({ b: [{ op: "ins", text: "Text.\n" }] });
  });

  test("records a revise: the fields that differ, a move and the words", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A", "confidence: 60\n", "It is scarce.\n"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.remove("dots/a.mdx");
    repo.write(
      "dots/y/a.mdx",
      text("A, really", "status: draft\n", "It is not scarce.\n")
    );
    const revised = repo.commit(
      "revise: A, really\n\nI changed my mind.\n\nDot: a\n"
    );
    const { diffs, history } = await historyIn(repo);
    expect(history?.moments[1]?.changes).toEqual({
      a: {
        assets: [],
        fields: {
          confidence: { from: 60 },
          status: { to: "draft" },
          title: { from: "A", to: "A, really" },
        },
        from: repo.sha("HEAD~1:dots/a.mdx"),
        path: { from: "dots/a.mdx", to: "dots/y/a.mdx" },
      },
    });
    expect(diffs[revised]).toEqual({
      a: [
        { op: "same", text: "It is " },
        { op: "ins", text: "not " },
        { op: "same", text: "scarce.\n" },
      ],
    });
  });

  test("records each asset added, deleted and modified, in path order", async () => {
    using repo = createRepo();
    repo.write("dots/b/index.mdx", text("B"));
    repo.write("dots/b/p.png", "p");
    repo.write("dots/b/q.png", "q");
    repo.commit("dot: B\n\nDot: b\n");
    repo.write("dots/b/p.png", "p2");
    repo.remove("dots/b/q.png");
    repo.write("dots/b/images/r.png", "r");
    const redrawn = repo.commit("revise: B\n\nRedrawn.\n\nDot: b\n");
    const { diffs, history } = await historyIn(repo);
    expect(history?.moments[1]?.changes.b?.assets).toEqual([
      { op: "add", path: "images/r.png" },
      { op: "mod", path: "p.png" },
      { op: "del", path: "q.png" },
    ]);
    expect(history?.moments[1]?.changes.b?.fields).toEqual({});
    expect(diffs[redrawn]).toEqual({ b: [{ op: "same", text: "Text.\n" }] });
  });

  test("records a revisit's checks and deferrals, with no changes or diffs", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/b.mdx", text("B", "assumes: [a]\n"));
    repo.commit("dot: B\n\nDot: b\n");
    const checked = repo.commit("revisit: B\n\nDot: b\nChecked: a\n", {
      allowEmpty: true,
    });
    const later = repo.commit("revisit: B\n\nDot: b\nDefer: a 2028-02-29\n", {
      allowEmpty: true,
    });
    const { diffs, history } = await historyIn(repo);
    const version = repo.sha("HEAD:dots/b.mdx");
    expect(history?.moments.slice(2)).toEqual([
      {
        at: timeOf(repo, checked),
        day: dayOfCommit(repo, checked),
        changes: {},
        checked: ["a"],
        deferred: [],
        ids: ["b"],
        reason: null,
        sha: checked,
        type: "revisit",
        versions: { b: version },
      },
      {
        at: timeOf(repo, later),
        day: dayOfCommit(repo, later),
        changes: {},
        checked: [],
        deferred: [{ id: "a", until: "2028-02-29" }],
        ids: ["b"],
        reason: null,
        sha: later,
        type: "revisit",
        versions: { b: version },
      },
    ]);
    expect(diffs[checked]).toEqual({});
  });

  test("names several dots, and records their changes, in trailer order", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.write("dots/b.mdx", text("B"));
    repo.commit("dot: B and A\n\nDot: b\nDot: a\n");
    const { history } = await historyIn(repo);
    expect(history?.moments[0]?.ids).toEqual(["b", "a"]);
    expect(Object.keys(history?.moments[0]?.changes ?? {})).toEqual(["b", "a"]);
  });

  test("compares fields as JSON, and keeps a field named `__proto__`", async () => {
    using repo = createRepo();
    const fields = (map: string, list: string, proto: string) =>
      `map: ${map}\nlist: ${list}\n__proto__: ${proto}\n`;
    repo.write("dots/a.mdx", text("A", fields("{x: 1, y: 2}", "[1, 2]", "1")));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A", fields("{y: 2, x: 1}", "[2, 1]", "2")));
    repo.commit("revise: A\n\nReordered.\n\nDot: a\n");
    const { history } = await historyIn(repo);
    const changed = history?.moments[1]?.changes.a?.fields ?? {};
    expect(Object.keys(changed)).toEqual(["__proto__", "list"]);
    expect(
      Object.getOwnPropertyDescriptor(changed, "__proto__")?.value
    ).toEqual({ from: 1, to: 2 });
    expect(
      JSON.parse(JSON.stringify(history)).moments[1].changes.a.fields
    ).toEqual(
      JSON.parse(
        '{"__proto__":{"from":1,"to":2},"list":{"from":[1,2],"to":[2,1]}}'
      )
    );
  });
});

test("JSON deep equality ignores key order, not list order", () => {
  expect(
    sameJson({ a: [1, { b: null }], c: "x" }, { c: "x", a: [1, { b: null }] })
  ).toBe(true);
  expect(sameJson([1, 2], [2, 1])).toBe(false);
  expect(sameJson({ a: 1 }, { a: 1, b: 1 })).toBe(false);
  expect(sameJson({ a: 1, b: 1 }, { a: 1, c: 1 })).toBe(false);
  expect(sameJson([], {})).toBe(false);
  expect(sameJson(null, {})).toBe(false);
  expect(sameJson(0, -0)).toBe(true);
  expect(sameJson("1", 1)).toBe(false);
});

describe("overrides decide which commits make moments", () => {
  test("a message replaces the commit's own, and none makes no moment", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A", "", "Better text.\n"));
    const plainer = repo.commit("revise: A\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A", "", "Better text, again.\n"));
    const exempt = repo.commit("revise: A\n\nDot: a\n");
    repo.write(
      "vcs/overrides.json",
      JSON.stringify([
        {
          commit: plainer,
          message: "revise: A\n\nSaid more plainly.\n\nDot: a\n",
          note: "Pushed without a reason.",
        },
        { commit: exempt, note: "Pushed without a reason, too." },
      ])
    );
    repo.commit("chore: override two commits\n");
    const { history } = await historyIn(repo);
    expect(history?.moments.map((m) => [m.sha, m.reason])).toEqual([
      [repo.sha("HEAD~3"), null],
      [plainer, "Said more plainly."],
    ]);
  });

  test("a dot taken off the site keeps its versions and is listed as removed", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.write("dots/b.mdx", text("B"));
    const born = repo.commit("dot: A and B\n\nDot: a\nDot: b\n");
    repo.remove("dots/b.mdx");
    const taken = repo.commit("chore: take b off the site\n");
    repo.write(
      "vcs/overrides.json",
      JSON.stringify([{ commit: taken, note: "Published by mistake." }])
    );
    const head = repo.commit("chore: override the removal\n");
    const { history } = await historyIn(repo);
    expect(history).toEqual({
      dots: { a: { path: "dots/a.mdx", version: repo.sha("HEAD:dots/a.mdx") } },
      findings: [],
      head,
      moments: [expect.objectContaining({ ids: ["a", "b"], sha: born })],
      parser: PARSER_VERSION,
      removed: ["b"],
      versions: {
        a: [{ commit: born, version: repo.sha("HEAD:dots/a.mdx") }],
        b: [{ commit: born, version: repo.sha(`${born}:dots/b.mdx`) }],
      },
    });
  });
});

describe("history", () => {
  test("lists each version of a dot once, with the first commit to hold it", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    const born = repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A", "", "Other text.\n"));
    const revised = repo.commit("revise: A\n\nTried this.\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A"));
    repo.commit("revise: A\n\nBack again.\n\nDot: a\n");
    const { history } = await historyIn(repo);
    expect(history?.versions).toEqual({
      a: [
        { commit: born, version: repo.sha(`${born}:dots/a.mdx`) },
        { commit: revised, version: repo.sha(`${revised}:dots/a.mdx`) },
      ],
    });
    expect(history?.moments).toHaveLength(3);
  });

  test("is not made for a chain that breaks a rule, or an empty one", async () => {
    using repo = createRepo();
    expect((await historyIn(repo)).history).toBeUndefined();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    expect((await historyIn(repo)).history).toBeDefined();
    repo.write("dots/a.mdx", text("A", "", "Better text.\n"));
    repo.commit("revise: A\n\nDot: a\n");
    expect((await historyIn(repo)).history).toBeUndefined();
  });
});

describe("writeHistory", () => {
  // Beside the working tree, which the repository's disposal removes with
  // it, so that no commit takes it in, as `.gitignore` sees to in a project.
  const out = (repo: TestRepo, path = "") =>
    join(repo.dir, "..", "generated", path);
  const write = async (repo: TestRepo) => {
    const extraction = await extractFrom(repo);
    return writeHistory(out(repo), extraction, check(extraction));
  };
  const read = (repo: TestRepo, path: string) =>
    JSON.parse(readFileSync(out(repo, path), "utf8"));
  const diffFiles = (repo: TestRepo) =>
    readdirSync(out(repo, "diffs")).sort(byString);

  test("writes history.json and one file of diffs per moment, replacing an earlier run's", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    const born = repo.commit("dot: A\n\nDot: a\n");
    repo.write("dots/a.mdx", text("A", "", "Other text.\n"));
    const first = repo.commit("revise: A\n\nFirst try.\n\nDot: a\n");
    const history = await write(repo);
    expect(read(repo, "history.json")).toEqual(
      JSON.parse(JSON.stringify(history))
    );
    expect(diffFiles(repo)).toEqual(
      [`${born}.json`, `${first}.json`].sort(byString)
    );
    expect(read(repo, `diffs/${first}.json`)).toEqual({
      a: [
        { op: "del", text: "Text" },
        { op: "ins", text: "Other text" },
        { op: "same", text: ".\n" },
      ],
    });

    repo.git(["reset", "--hard", born]);
    repo.write("dots/a.mdx", text("A", "", "Another text.\n"));
    const second = repo.commit("revise: A\n\nSecond try.\n\nDot: a\n");
    await write(repo);
    expect(read(repo, "history.json").head).toBe(second);
    expect(diffFiles(repo)).toEqual(
      [`${born}.json`, `${second}.json`].sort(byString)
    );
  });

  test("removes what it wrote when the chain breaks a rule", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", text("A"));
    repo.commit("dot: A\n\nDot: a\n");
    expect(await write(repo)).toBeDefined();
    repo.write("dots/a.mdx", text("A", "", "Better text.\n"));
    repo.commit("revise: A\n\nDot: a\n");
    expect(await write(repo)).toBeUndefined();
    expect(existsSync(out(repo, "history.json"))).toBe(false);
    expect(existsSync(out(repo, "diffs"))).toBe(false);
  });
});

test("history is read with the installed diff package", async () => {
  const diff = await import("diff/package.json");
  expect(diff.version).toBe(READ_WITH.diff);
});
