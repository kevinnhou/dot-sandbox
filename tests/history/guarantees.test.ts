// The guarantees (VERSION_CONTROL.md §17). Each holds whenever the build
// succeeds, so each test builds histories the build accepts, from seeded
// writing histories (tests/helpers/writing-history.ts) that Git itself has
// confirmed, and measures the guarantee on them in a way that does not use
// the code that gives it. Where a guarantee is "only if", a history that
// lacks the cause shows the build refusing. T7 is in cache.test.ts, T13's
// precondition in next-config.test.ts, and the CLI half of T9 in
// tests/scripts/agreement.test.ts. RANDOM_SEEDS and RANDOM_COMMITS explore further.
import { afterAll, expect, setSystemTime, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { check } from "@/lib/history/check";
import type { Extraction } from "@/lib/history/extract";
import { extract } from "@/lib/history/extract";
import type { Facts } from "@/lib/history/facts";
import type { Folded } from "@/lib/history/fold";
import type { ObjectReader } from "@/lib/history/git";
import { openGit } from "@/lib/history/git";
import { historyOf } from "@/lib/history/history";
import { classify } from "@/lib/history/message";
import type { Moment } from "@/lib/history/moments";
import { momentOf } from "@/lib/history/moments";
import { NO_OVERRIDES } from "@/lib/history/overrides";
import { HistoryError } from "@/lib/history/repository";
import type { Finding } from "@/lib/history/reviews";
import { walkChain } from "@/lib/history/walk";
import { appendHistory, importHistory } from "../helpers/import";
import type { FoldedStep, Plain } from "../helpers/oracle";
import { byString, extractFrom, foldAgreesWithGit } from "../helpers/oracle";
import { randomHistory } from "../helpers/random-history";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, PROJECT } from "../helpers/repo";
import { Definitions, keyOf } from "../helpers/review-oracle";
import { writingHistory } from "../helpers/writing-history";

const SEEDS = Number(process.env.RANDOM_SEEDS ?? 8);
const COMMITS = Number(process.env.RANDOM_COMMITS ?? 30);
const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);

/** Each test here can start Bun and Git a number of times. */
const SLOW = { timeout: 60_000 };

/** A history, with what Git confirms of every commit's dots (§12.3). */
interface Confirmed {
  extraction: Extraction;
  folded: Folded;
  repo: TestRepo;
  steps: FoldedStep[];
}

const repos: TestRepo[] = [];
afterAll(() => {
  for (const repo of repos) {
    repo[Symbol.dispose]();
  }
});

/** Folds a history and checks it against Git, once, for any test that asks. */
function confirm(make: () => TestRepo): () => Promise<Confirmed> {
  let known: Promise<Confirmed> | undefined;
  return () => {
    known ??= (async () => {
      const repo = make();
      repos.push(repo);
      return { repo, ...(await foldAgreesWithGit(repo)) };
    })();
    return known;
  };
}

const writings = new Map(
  seeds.map((seed) => [seed, confirm(() => writingHistory(seed, COMMITS))])
);
/** Seeded writing histories, which keep every rule. */
const writing = (seed: number) =>
  (writings.get(seed) as () => Promise<Confirmed>)();

const randoms = new Map(
  seeds
    .slice(0, 4)
    .map((seed) => [seed, confirm(() => randomHistory(seed, 25))])
);
/** Seeded random histories, which break rules of every kind. */
const random = (seed: number) =>
  (randoms.get(seed) as () => Promise<Confirmed>)();
const randomSeeds = [...randoms.keys()];

/** Every seeded history of each kind, folded and confirmed against Git. */
const allWriting = () => Promise.all(seeds.map(writing));
const allRandom = () => Promise.all(randomSeeds.map(random));

const gitOf = (repo: TestRepo) => openGit({ cwd: repo.dir, env: repo.env });

/** How many times each kind of case turned up. */
function counter() {
  const seen = new Map<string, number>();
  return {
    count: (key: string, n = 1) => seen.set(key, (seen.get(key) ?? 0) + n),
    kinds: () =>
      [...seen]
        .filter(([, n]) => n > 0)
        .map(([key]) => key)
        .sort(byString),
  };
}

test("T1 totality: every commit is editorial, non-editorial or exempt, and none is rejected", async () => {
  const { count, kinds } = counter();
  for (const { extraction } of await allWriting()) {
    expect(check(extraction).problems).toEqual([]);
    for (const { facts, sha } of extraction.chain) {
      const override = extraction.overrides.byCommit.get(sha);
      if (override && override.message === undefined) {
        count("exempt");
      } else {
        // The message the rules read: its override's, or its own.
        const read = classify(
          override?.message ?? facts.message,
          override ? true : facts.messageIsUtf8
        );
        count(read.class);
      }
    }
  }
  expect(kinds()).toEqual(["editorial", "exempt", "non-editorial"]);

  // A commit that is none of the three fails the build, until an override
  // without a message makes it exempt.
  using repo = importHistory([
    { files: { "README.md": "a\n" }, message: "revise: not a revise\n" },
    { files: { "README.md": "b\n" }, message: "chore: next\n" },
  ]);
  const rejected = repo.sha("HEAD~1");
  const rules = async () =>
    check(await extractFrom(repo)).problems.map((p) => `${p.commit} ${p.rule}`);
  expect(await rules()).toEqual([`${rejected} G2`]);
  appendHistory(repo, [
    {
      files: {
        "README.md": "b\n",
        "vcs/overrides.json": JSON.stringify([
          { commit: rejected, note: "Exempt." },
        ]),
      },
      message: "chore: exempt it\n",
    },
  ]);
  expect(await rules()).toEqual([]);
});

test("T2 complete history: a missing commit fails the walk, with the facts cached or not", async () => {
  const { extraction, repo } = await writing(1);
  const { chain } = extraction;
  const tip = chain.at(-1)?.sha ?? "";
  const facts = new Map<string, Facts>();
  const objects = gitOf(repo).objects();
  try {
    await walkChain(objects, tip, facts);
    expect(facts.size).toBe(chain.length);
  } finally {
    await objects.close();
  }
  const lost = [chain[0], chain[Math.floor(chain.length / 2)], chain.at(-2)];
  await Promise.all(
    lost.flatMap((commit) =>
      [undefined, facts].map(async (cache) => {
        const reader = gitOf(repo).objects();
        const without: ObjectReader = {
          close: () => reader.close(),
          read: (sha) =>
            sha === commit?.sha ? Promise.resolve(undefined) : reader.read(sha),
        };
        try {
          const walk = walkChain(without, tip, cache);
          await expect(walk).rejects.toThrow(HistoryError);
          await expect(walk).rejects.toThrow(
            `incomplete history: commit ${commit?.sha} is missing or unreadable in this clone`
          );
        } finally {
          await reader.close();
        }
      })
    )
  );
  // A shallow clone lacks the commits behind its tip.
  using shallow = cloneRepo(repo.dir, { depth: 5 });
  await expect(extractFrom(shallow)).rejects.toThrow(HistoryError);
});

test("T3 every commit is a valid state: no commit that is not overridden is malformed, nor is HEAD", async () => {
  const { count, kinds } = counter();
  for (const { extraction, steps } of await allWriting()) {
    expect(check(extraction).problems).toEqual([]);
    for (const step of steps) {
      if (!extraction.overrides.byCommit.has(step.sha)) {
        expect(step.malformed).toEqual([]);
      }
    }
    expect(steps.at(-1)?.malformed).toEqual([]);
    expect(extraction.overrides.byCommit.has(steps.at(-1)?.sha ?? "")).toBe(
      false
    );
  }
  // Where a commit that is not overridden is malformed, the build fails at it.
  for (const { extraction, steps } of await allRandom()) {
    const { problems } = check(extraction);
    const failing = new Set(problems.map((p) => p.commit));
    for (const step of steps) {
      if (
        step.malformed.length > 0 &&
        !extraction.overrides.byCommit.has(step.sha)
      ) {
        count("malformed and not overridden");
        expect(failing.has(step.sha)).toBe(true);
      }
    }
    if (steps.at(-1)?.malformed.length) {
      expect(problems.length).toBeGreaterThan(0);
    }
  }
  expect(kinds()).toEqual(["malformed and not overridden"]);
});

/** Paths outside `dots/` that a commit changed, from Git. */
function outsideDots(repo: TestRepo, sha: string, parent?: string): string[] {
  const out = parent
    ? repo.git(["diff-tree", "-r", "--no-renames", "--name-only", parent, sha])
    : repo.git([
        "diff-tree",
        "-r",
        "--root",
        "--no-commit-id",
        "--name-only",
        sha,
      ]);
  return out.split("\n").filter((path) => path && !path.startsWith("dots/"));
}

/** A value as JSON with every object's keys in order, for comparing values. */
const canon = (value: unknown): string =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => byString(a, b)))
      : v
  );

/** What a commit did to an asset, given its object before and after. */
function opOf(before?: string, after?: string): "add" | "del" | "mod" {
  if (!before) {
    return "add";
  }
  return after ? "mod" : "del";
}

/** A dot's frontmatter, from the reading of its text. */
const fieldsOf = (
  extraction: Extraction,
  dot?: Plain
): Record<string, unknown> => {
  const parsed = dot && extraction.texts.get(dot.text)?.parsed;
  return parsed?.ok ? parsed.frontmatter : {};
};

/** The moments of a chain, which is a prefix of the extraction's or all of it. */
function momentsOf(extraction: Extraction, chain = extraction.chain): Moment[] {
  const prefix = { ...extraction, chain, overrides: NO_OVERRIDES };
  return check(prefix).written.map((w) => momentOf(w, extraction.texts));
}

test("T4 faithful moments: a moment names the dots that changed, only them, and what it says each changed is what did", async () => {
  const { count, kinds } = counter();
  for (const { extraction, repo, steps } of await allWriting()) {
    const index = new Map(extraction.chain.map(({ sha }, i) => [sha, i]));
    for (const written of check(extraction).written) {
      const moment = momentOf(written, extraction.texts);
      count(moment.type);
      const i = index.get(moment.sha) ?? -1;
      const before = steps[i - 1]?.snapshot ?? new Map<string, Plain>();
      const after = steps[i]?.snapshot ?? new Map<string, Plain>();
      expect(outsideDots(repo, moment.sha, steps[i - 1]?.sha)).toEqual([]);
      const changed = [...new Set([...before.keys(), ...after.keys()])]
        .filter(
          (id) =>
            before.get(id)?.object !== after.get(id)?.object ||
            before.get(id)?.path !== after.get(id)?.path
        )
        .sort(byString);
      if (moment.type === "revisit") {
        expect(changed).toEqual([]);
        expect(moment.changes).toEqual({});
      } else {
        expect(changed).toEqual([...moment.ids].sort(byString));
        expect(Object.keys(moment.changes).sort(byString)).toEqual(changed);
      }
      for (const id of moment.ids) {
        const [b, a] = [before.get(id), after.get(id)];
        expect(moment.versions[id]).toBe(a?.object ?? "");
        const change = moment.changes[id];
        if (!change) {
          continue;
        }
        expect(change.from).toBe(b?.object ?? null);
        const moved = b && a && b.path !== a.path;
        count(moved ? "moved" : "stayed");
        expect(change.path).toEqual(
          moved ? { from: b.path, to: a.path } : undefined
        );
        // Fields: those whose value differs, with the value each side has.
        const [x, y] = [fieldsOf(extraction, b), fieldsOf(extraction, a)];
        const differing = [...new Set([...Object.keys(x), ...Object.keys(y)])]
          .filter((key) => canon(x[key]) !== canon(y[key]))
          .sort(byString);
        expect(Object.keys(change.fields).sort(byString)).toEqual(differing);
        for (const key of differing) {
          expect(canon(change.fields[key]?.from)).toBe(canon(x[key]));
          expect(canon(change.fields[key]?.to)).toBe(canon(y[key]));
        }
        // Assets: added, deleted or modified, in path order.
        const [p, q] = [b?.assets ?? {}, a?.assets ?? {}];
        const ops = [...new Set([...Object.keys(p), ...Object.keys(q)])]
          .sort(byString)
          .flatMap((path) => {
            if (p[path] === q[path]) {
              return [];
            }
            return [{ op: opOf(p[path], q[path]), path }];
          });
        count(ops.length > 0 ? "assets changed" : "no assets changed");
        expect(change.assets).toEqual(ops);
      }
    }
  }
  expect(kinds()).toEqual([
    "assets changed",
    "dot",
    "moved",
    "no assets changed",
    "revise",
    "revisit",
    "stayed",
  ]);
});

test("T5 one birth per dot: each id has one `dot` moment, unless its birth is exempt", async () => {
  const { count, kinds } = counter();
  for (const { extraction, folded, steps } of await allWriting()) {
    const births = new Map<string, number>();
    for (const written of check(extraction).written) {
      const moment = momentOf(written, extraction.texts);
      for (const id of moment.type === "dot" ? moment.ids : []) {
        births.set(id, (births.get(id) ?? 0) + 1);
      }
    }
    for (const id of folded.ever) {
      const first = steps.find((step) => step.snapshot.has(id))?.sha ?? "";
      const override = extraction.overrides.byCommit.get(first);
      const exempt = override !== undefined && override.message === undefined;
      count(exempt ? "birth exempt" : "birth a moment");
      expect({ id, births: births.get(id) ?? 0 }).toEqual({
        births: exempt ? 0 : 1,
        id,
      });
    }
  }
  expect(kinds()).toEqual(["birth a moment", "birth exempt"]);
});

test("T6 permanent ids: a dot present at a commit is present at every later one, and removing one fails the build", async () => {
  for (const { steps } of await allWriting()) {
    for (const [i, step] of steps.entries()) {
      for (const id of steps[i - 1]?.snapshot.keys() ?? []) {
        expect({ id, present: step.snapshot.has(id), sha: step.sha }).toEqual({
          id,
          present: true,
          sha: step.sha,
        });
      }
    }
  }
  using repo = importHistory([
    {
      files: { "dots/a.mdx": "---\ntitle: A\n---\nA\n" },
      message: "dot: A\n\nDot: a\n",
    },
    { files: { "README.md": "gone\n" }, message: "chore: drop a\n" },
  ]);
  const removal = repo.sha();
  const rules = async () =>
    check(await extractFrom(repo)).problems.map((p) => `${p.commit} ${p.rule}`);
  expect(await rules()).toEqual([`${removal} G4`]);
  // Only an override (§9.2) lets the build pass, and the id stays taken.
  appendHistory(repo, [
    {
      files: {
        "README.md": "gone\n",
        "vcs/overrides.json": JSON.stringify([
          { commit: removal, note: "Published by mistake." },
        ]),
      },
      message: "chore: take a off the site\n",
    },
  ]);
  const extraction = await extractFrom(repo);
  const checked = check(extraction);
  expect(checked.problems).toEqual([]);
  expect(historyOf(extraction, checked)?.removed).toEqual(["a"]);
});

test("T8 prefix stability: appending commits changes no moment", async () => {
  for (const { extraction } of await allWriting()) {
    const all = momentsOf(extraction);
    expect(all.length).toBeGreaterThan(0);
    for (let n = 1; n <= extraction.chain.length; n += 1) {
      const prefix = momentsOf(extraction, extraction.chain.slice(0, n));
      expect(all.slice(0, prefix.length)).toEqual(prefix);
    }
  }
  // Appending real commits, with the overrides the history already holds.
  using repo = writingHistory(3, 20);
  repo.git(["reset", "--hard", "--quiet"]);
  const before = momentsOf(await extractFrom(repo));
  const text = (body: string) => `---\ntitle: Added\n---\n${body}\n`;
  repo.write("dots/added.mdx", text("One."));
  repo.commit("dot: Added\n\nDot: added\n");
  repo.write("dots/added.mdx", text("Two."));
  repo.commit("revise: Added\n\nOne was thin.\n\nDot: added\n");
  const after = momentsOf(await extractFrom(repo));
  expect(after.slice(0, before.length)).toEqual(before);
  expect(after.length).toBe(before.length + 2);
});

/** The exit code of pre-push for a push of `sha`, run as Git runs it. */
function prePush(repo: TestRepo, sha: string): number | null {
  const line = `refs/heads/main ${sha} refs/heads/main ${"0".repeat(40)}\n`;
  return spawnSync(
    "bun",
    [join(PROJECT, "scripts", "dot.ts"), "check", "--hook", "pre-push"],
    {
      cwd: repo.dir,
      env: repo.env,
      input: line,
    }
  ).status;
}

/** The exit code of the check the build runs, in a fresh clone at `sha`. */
function buildAt(source: TestRepo, sha: string): number | null {
  using fresh = cloneRepo(source.dir);
  // Only HEAD moves: the check reads Git's objects, never the files, and a
  // file system that ignores case cannot hold every random history's files.
  fresh.git(["update-ref", "--no-deref", "HEAD", sha]);
  return spawnSync("bun", [join(PROJECT, "scripts", "dot.ts"), "check"], {
    cwd: fresh.dir,
    env: fresh.env,
  }).status;
}

test(
  "T9 local agreement: pre-push accepts a commit exactly when the build accepts it",
  async () => {
    const verdicts = new Set<number | null>();
    const [first, second, third] = await Promise.all([
      writing(1),
      random(1),
      random(2),
    ]);
    for (const [name, confirmed] of [
      ["writing", first],
      ["random", second],
      ["random", third],
    ] as const) {
      const { chain } = confirmed.extraction;
      const picked = [0, Math.floor(chain.length / 2), chain.length - 1];
      for (const sha of picked.map((i) => chain[i]?.sha ?? "")) {
        const hook = prePush(confirmed.repo, sha);
        expect({ name, sha, verdict: hook }).toEqual({
          name,
          sha,
          verdict: buildAt(confirmed.repo, sha),
        });
        verdicts.add(hook);
      }
    }
    expect([...verdicts].sort((a, b) => Number(a) - Number(b))).toEqual([0, 1]);
  },
  SLOW
);

test("T10 durable versions: a stored version stays valid after a move and after the commits are rewritten", async () => {
  // A dot keeps its version through a move, and gains one with each revision.
  const text = (body: string) => `---\ntitle: A\n---\n${body}\n`;
  using moved = importHistory([
    { files: { "dots/a.mdx": text("One.") }, message: "dot: A\n\nDot: a\n" },
    { files: { "dots/notes/a.mdx": text("One.") }, message: "chore: move a\n" },
    {
      files: { "dots/notes/a.mdx": text("Two.") },
      message: "revise: A\n\nTwo is better.\n\nDot: a\n",
    },
  ]);
  const stored = [
    moved.sha("HEAD~2:dots/a.mdx"),
    moved.sha("HEAD:dots/notes/a.mdx"),
  ];
  const { versions } = check(await extractFrom(moved));
  expect([...(versions.get("a")?.keys() ?? [])].sort(byString)).toEqual(
    [...stored].sort(byString)
  );

  // Every commit of a seeded history rewritten, with its tree unchanged.
  const histories = (await allWriting()).slice(0, 2);
  await Promise.all(
    histories.map(async ({ repo }) => {
      const git = gitOf(repo);
      const tip = repo.sha("main~1");
      const old = await extract(git, tip);
      const rewrittenTip = rewrite(repo, tip);
      const rewritten = await extract(git, rewrittenTip);
      expect(rewritten.chain.map((c) => c.sha)).not.toContain(tip);
      expect(rewritten.chain.length).toBe(old.chain.length);
      const [kept, now] = [check(old), check(rewritten)];
      expect(kept.problems).toEqual([]);
      expect(now.problems).toEqual([]);
      for (const [id, objects] of kept.versions) {
        for (const object of objects.keys()) {
          expect({
            id,
            object,
            valid: now.versions.get(id)?.has(object),
          }).toEqual({ id, object, valid: true });
        }
      }
    })
  );
});

/**
 * Rewrites the chain that ends at `tip` as new commits with the same trees,
 * each message gaining a sign-off, and gives the new tip.
 */
function rewrite(repo: TestRepo, tip: string): string {
  const shas = repo
    .git(["rev-list", "--reverse", "--first-parent", tip])
    .trim()
    .split("\n");
  let parent: string[] = [];
  for (const sha of shas) {
    const tree = repo.sha(`${sha}^{tree}`);
    const message = repo.git(["show", "--no-patch", "--format=%B", sha]);
    const signed = `${message.trimEnd()}\nSigned-off-by: Rewriter <rewriter@example.com>`;
    parent = [
      repo
        .git([
          "commit-tree",
          tree,
          ...parent.flatMap((p) => ["-p", p]),
          "-m",
          signed,
        ])
        .trim(),
    ];
  }
  return parent[0] ?? "";
}

/** Runs `run` with the system clock set to `date`, then sets it back. */
async function underClock<T>(date: string, run: () => Promise<T>): Promise<T> {
  setSystemTime(new Date(`${date}T12:00:00Z`));
  try {
    return await run();
  } finally {
    setSystemTime();
  }
}

test("T11 stable findings: the same chain and overrides give the same findings in any clone, at any time", async () => {
  const histories = (await allWriting()).slice(0, 4);
  const found = histories.map(({ extraction }) => check(extraction).findings);
  expect(found.flat().length).toBeGreaterThan(0);
  // A clone has other files and another work tree, but the same commits.
  const clones = await Promise.all(
    histories.map(async ({ repo }) => {
      using clone = cloneRepo(repo.dir);
      return check(await extractFrom(clone)).findings;
    })
  );
  expect(clones).toEqual(found);
  // Deferrals name dates, which the fold never compares with today.
  const later = await underClock("2031-12-31", () =>
    Promise.all(histories.map(({ repo }) => extractFrom(repo)))
  );
  expect(later.map((extraction) => check(extraction).findings)).toEqual(found);
  await underClock("2001-01-01", () => {
    expect(
      histories.map(({ extraction }) => check(extraction).findings)
    ).toEqual(found);
    return Promise.resolve();
  });
});

/**
 * Counts why each finding that ended at a commit ended, as §11's own words
 * give the reasons, and gives those it cannot explain.
 */
function endings(
  { extraction, steps }: Pick<Confirmed, "extraction" | "steps">,
  count: (reason: string) => void
): string[] {
  const { chain } = extraction;
  const unexplained: string[] = [];
  const definitions = new Definitions(extraction, steps, false);
  const at = chain.map((_, n) => {
    const prefix = {
      ...extraction,
      chain: chain.slice(0, n + 1),
      overrides: NO_OVERRIDES,
    };
    return check(prefix).findings ?? [];
  });
  const identity = (f: Finding) =>
    `${f.dependent} ${f.type} ${f.target} ${f.baseline.sha}`;
  for (let n = 1; n < chain.length; n += 1) {
    const now = new Set((at[n] ?? []).map(identity));
    const message = classify(
      chain[n]?.facts.message ?? "",
      chain[n]?.facts.messageIsUtf8
    );
    for (const f of at[n - 1] ?? []) {
      if (now.has(identity(f))) {
        continue;
      }
      // The edge instance the finding was about.
      const edge = definitions
        .edgesOf(steps[n - 1]?.snapshot.get(f.dependent))
        .filter((e) => e.type === f.type && e.target === f.target)
        .find(
          (e) =>
            definitions.finding(f.dependent, e, n - 1)?.finding.baseline.sha ===
            f.baseline.sha
        );
      expect(edge).toBeDefined();
      if (!edge) {
        continue;
      }
      const edges = definitions
        .edgesOf(steps[n]?.snapshot.get(f.dependent))
        .filter((e) => e.type === f.type && e.target === f.target);
      const baseline = steps.findIndex((step) => step.sha === f.baseline.sha);
      if (
        message.class === "editorial" &&
        message.dots.includes(f.dependent) &&
        message.checked.includes(f.target)
      ) {
        count("checked");
      } else if (edges.length === 0) {
        count("edge removed");
      } else if (!edges.some((e) => keyOf(e) === keyOf(edge))) {
        count("quotes changed");
      } else if (definitions.rel(edge, n) === definitions.rel(edge, baseline)) {
        count("target returned");
      } else {
        unexplained.push(`${identity(f)} ended at ${chain[n]?.sha}`);
      }
    }
  }
  return unexplained;
}

const dotText = (title: string, body: string, extra = "") =>
  `---\ntitle: ${title}\n${extra}---\n${body}\n`;

/** `b` relies on `a`, `a` changes, and `b` changes what it relies on. */
const requoted = () =>
  importHistory([
    {
      files: { "dots/a.mdx": dotText("A", "Alpha beta gamma.") },
      message: "dot: A\n\nDot: a\n",
    },
    {
      files: {
        "dots/a.mdx": dotText("A", "Alpha beta gamma."),
        "dots/b.mdx": dotText(
          "B",
          "B.",
          "assumes:\n  - id: a\n    quote: Alpha beta\n"
        ),
      },
      message: "dot: B\n\nDot: b\n",
    },
    {
      files: {
        "dots/a.mdx": dotText("A", "Delta epsilon."),
        "dots/b.mdx": dotText(
          "B",
          "B.",
          "assumes:\n  - id: a\n    quote: Alpha beta\n"
        ),
      },
      message: "revise: A\n\nThe passage went.\n\nDot: a\n",
    },
    {
      files: {
        "dots/a.mdx": dotText("A", "Delta epsilon."),
        "dots/b.mdx": dotText(
          "B",
          "B.",
          "assumes:\n  - id: a\n    quote: Delta epsilon\n"
        ),
      },
      message: "revise: B\n\nQuote what A says now.\n\nDot: b\n",
    },
  ]);

/** `b` continues `a`, `a` changes, and then changes back. */
const returned = () => {
  const b = dotText("B", "B.", "continues:\n  - a\n");
  const a = (body: string) => ({
    files: { "dots/a.mdx": dotText("A", body), "dots/b.mdx": b },
  });
  return importHistory([
    {
      files: { "dots/a.mdx": dotText("A", "One.") },
      message: "dot: A\n\nDot: a\n",
    },
    { ...a("One."), message: "dot: B\n\nDot: b\n" },
    { ...a("Two."), message: "revise: A\n\nTwo.\n\nDot: a\n" },
    { ...a("One."), message: "revise: A\n\nOne after all.\n\nDot: a\n" },
  ]);
};

test("T12 no silent acknowledgement: a finding ends only by a check, by its edge going or changing, or by its target returning", async () => {
  const { count, kinds } = counter();
  const unexplained: string[] = [];
  for (const confirmed of await allWriting()) {
    unexplained.push(...endings(confirmed, count));
  }
  // Seeded histories may not reach every way a finding ends; these do.
  using first = requoted();
  using second = returned();
  for (const confirmed of await Promise.all([
    foldAgreesWithGit(first),
    foldAgreesWithGit(second),
  ])) {
    unexplained.push(...endings(confirmed, count));
  }
  expect(unexplained).toEqual([]);
  expect(kinds()).toEqual([
    "checked",
    "edge removed",
    "quotes changed",
    "target returned",
  ]);
});

/** The site's files as a test tree: their names are all H2 reads. */
function siteOf(folder: string): Record<string, string> {
  if (!existsSync(join(PROJECT, folder))) {
    return {};
  }
  return Object.fromEntries(
    readdirSync(join(PROJECT, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => [
        join(
          folder,
          entry.parentPath.slice(join(PROJECT, folder).length),
          entry.name
        ),
        "",
      ])
  );
}

/** The problems H2 finds in a site, once a dot has been written. */
async function routeProblems(site: Record<string, string>): Promise<string[]> {
  using repo = importHistory([
    { files: site, message: "feat: the site\n" },
    {
      files: { ...site, "dots/a.mdx": "---\ntitle: A\n---\nA\n" },
      message: "dot: A\n\nDot: a\n",
    },
  ]);
  return check(await extractFrom(repo)).problems.map(
    (p) => `${p.rule} ${p.problem}`
  );
}

test("T13 no route collisions: this project's own site serves no address a dot could have", async () => {
  const site = { ...siteOf("src/app"), ...siteOf("public") };
  expect(Object.keys(site).length).toBeGreaterThan(0);
  expect(await routeProblems(site)).toEqual([]);
  // A route that could serve one fails the build, whatever the site holds.
  const routes = ["src/app/about/page.tsx", "public/notes/a.txt"];
  const rules = await Promise.all(
    routes.map(async (route) =>
      (await routeProblems({ ...site, [route]: "" })).map(
        (problem) => problem.split(" ")[0]
      )
    )
  );
  expect(rules).toEqual(routes.map(() => ["H2"]));
});
