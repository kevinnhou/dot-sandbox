// The caches (VERSION_CONTROL.md §13): they can spare reading an object and
// never change what extraction gives (T7). Each case below compares the
// extraction of a history with no cache, with a cache filling and with the
// cache full, on seeded histories that cover what the readers read.
import { afterAll, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { projectCaches } from "@/lib/check";
import type { Caches } from "@/lib/history/cache";
import { CACHE_DIR, Cache, openCaches } from "@/lib/history/cache";
import { check } from "@/lib/history/check";
import type { Extraction } from "@/lib/history/extract";
import { extract } from "@/lib/history/extract";
import type { Facts } from "@/lib/history/facts";
import type { Git, ObjectReader } from "@/lib/history/git";
import { openGit } from "@/lib/history/git";
import { readersIdentity } from "@/lib/history/identity";
import type { Reading } from "@/lib/history/reading";
import { HistoryError } from "@/lib/history/repository";
import { PARSER_VERSION } from "@/lib/history/version";
import { walkChain } from "@/lib/history/walk";
import { randomHistory } from "../helpers/random-history";
import type { TestRepo } from "../helpers/repo";
import { writingHistory } from "../helpers/writing-history";

/** A folder that is removed when the test is done. */
function tempDir() {
  const path = mkdtempSync(join(tmpdir(), "dot-cache-"));
  return { path, [Symbol.dispose]: () => rmSync(path, { recursive: true }) };
}

const DIGEST = /^[0-9a-f]{40}$/u;
const HEX_RUN = /[0-9a-f]{40}/u;
const MISSING_COMMIT =
  /incomplete history: commit .* is missing or unreadable in this clone/u;

const gitOf = (repo: TestRepo) => openGit({ cwd: repo.dir, env: repo.env });

/** A repository's extraction with these caches, which it then writes. */
const extractWith = (repo: TestRepo, caches?: Caches, git = gitOf(repo)) =>
  extract(git, undefined, caches);

/** The verdict a history gives, as far as caches could change it. */
function verdictOf(extraction: Extraction) {
  const { findings, problems, unwritten, written } = check(extraction);
  return { findings, problems, unwritten, written: written.length };
}

/** Wraps a Git so that it counts the objects read, by type. */
function counting(git: Git) {
  const counts: Partial<Record<string, number>> = {};
  const wrapped: Git = {
    ...git,
    objects: () => {
      const reader = git.objects();
      return {
        close: () => reader.close(),
        read: async (sha) => {
          const object = await reader.read(sha);
          const type = object?.type ?? "missing";
          counts[type] = (counts[type] ?? 0) + 1;
          return object;
        },
      };
    },
  };
  return { counts, git: wrapped };
}

/**
 * Each seeded history is built once, whichever tests read it, and removed
 * when the file is done. No test here writes to one.
 */
const built = new Map<string, TestRepo>();
function seeded(name: string, make: () => TestRepo): TestRepo {
  const known = built.get(name);
  if (known) {
    return known;
  }
  const repo = make();
  built.set(name, repo);
  return repo;
}
afterAll(() => {
  for (const repo of built.values()) {
    repo[Symbol.dispose]();
  }
});
const writing = (seed: number, commits: number) =>
  seeded(`writing ${seed} ${commits}`, () => writingHistory(seed, commits));
const random = (seed: number, commits: number) =>
  seeded(`random ${seed} ${commits}`, () => randomHistory(seed, commits));

/** Histories with edges, quotes, bundles and moves, and with every oddity. */
const HISTORIES: [string, () => TestRepo][] = [
  ["writing, seed 1", () => writing(1, 40)],
  ["writing, seed 2", () => writing(2, 40)],
  ["random, seed 1", () => random(1, 25)],
  ["random, seed 2", () => random(2, 25)],
];

/**
 * Writes caches into `dir` that hold the commits and texts `keep` picks, by
 * their place in the extraction. Each value is the one a full run stores.
 */
async function hold(
  from: Extraction,
  keep: (index: number, length: number) => boolean,
  dir: string
): Promise<void> {
  const stamp = {
    fingerprint: readersIdentity() ?? "",
    parser: PARSER_VERSION,
  };
  const facts = await Cache.open<Facts>(join(dir, "facts.json"), stamp);
  for (const [i, { facts: known, sha }] of from.chain.entries()) {
    if (keep(i, from.chain.length)) {
      facts.set(sha, known);
    }
  }
  const blobs = await Cache.open<Reading>(join(dir, "blobs.json"), stamp);
  for (const [i, [sha, reading]] of [...from.texts].entries()) {
    if (keep(i, from.texts.size)) {
      blobs.set(sha, reading);
    }
  }
  await Promise.all([facts.save(), blobs.save()]);
}

describe("T7 cache soundness", () => {
  for (const [name, make] of HISTORIES) {
    test(`gives the same extraction with no cache, a filling one and a full one, on a ${name} history`, async () => {
      const repo = make();
      using dir = tempDir();
      const plain = await extractWith(repo);
      const filling = await extractWith(repo, await openCaches(dir.path));
      const caches = await openCaches(dir.path);
      const full = await extractWith(repo, caches);
      expect(filling).toEqual(plain);
      expect(full).toEqual(plain);
      expect(verdictOf(full)).toEqual(verdictOf(plain));
      // Nothing was computed the second time, so it is the cache that agrees.
      expect(caches.facts.misses).toBe(0);
      expect(caches.blobs.misses).toBe(0);
      expect(caches.facts.hits).toBe(plain.chain.length);
    });
  }

  const SUBSETS: [string, (index: number, length: number) => boolean][] = [
    ["the older commits", (i, n) => i < n / 2],
    ["the newer commits", (i, n) => i >= n / 2],
    ["every other commit", (i) => i % 2 === 0],
    ["one commit in three", (i) => i % 3 === 1],
    ["none", () => false],
  ];

  for (const [name, make] of HISTORIES) {
    test(`gives the same extraction when the caches hold only some of a ${name} history`, async () => {
      const repo = make();
      const plain = await extractWith(repo);
      await Promise.all(
        SUBSETS.map(async ([, keep]) => {
          using dir = tempDir();
          await hold(plain, keep, dir.path);
          const caches = await openCaches(dir.path);
          expect(await extractWith(repo, caches)).toEqual(plain);
        })
      );
    });
  }

  test("gives a cache's values to a clone: they are keyed by object, not by repository", async () => {
    using first = writingHistory(1, 20);
    using second = writingHistory(1, 20);
    using dir = tempDir();
    await extractWith(first, await openCaches(dir.path));
    const caches = await openCaches(dir.path);
    const reused = await extractWith(second, caches);
    expect(caches.facts.misses).toBe(0);
    expect(reused).toEqual(await extractWith(second));
  });

  test("reads only the commits, and what HEAD holds besides its dots, when the caches are full", async () => {
    const repo = writing(1, 40);
    using dir = tempDir();
    const cold = counting(gitOf(repo));
    await extractWith(repo, await openCaches(dir.path), cold.git);
    const warm = counting(gitOf(repo));
    const full = await extractWith(repo, await openCaches(dir.path), warm.git);
    // The confirming pass asks for every commit; no blob is read that the
    // fold does not need, and no tree but HEAD's root and the folders H2 reads.
    expect(warm.counts.commit).toBe(full.chain.length);
    expect(warm.counts.blob ?? 0).toBeLessThanOrEqual(1);
    expect(warm.counts.tree ?? 0).toBeLessThanOrEqual(3);
    expect(cold.counts.tree ?? 0).toBeGreaterThan(10 * (warm.counts.tree ?? 0));
    expect(cold.counts.blob ?? 0).toBeGreaterThan(10);
  });

  test("starts the same Git processes with the caches as without", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    const plain = gitOf(repo);
    await extractWith(repo, undefined, plain);
    const cached = gitOf(repo);
    await extractWith(repo, await openCaches(dir.path), cached);
    expect(cached.processes).toEqual(plain.processes);
  });

  test("still fails when a commit the caches describe is missing from the repository", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    const caches = await openCaches(dir.path);
    const { chain } = await extractWith(repo, caches);
    const lost = chain[7]?.sha ?? "";
    const git = gitOf(repo);
    const objects = git.objects();
    // The commit is in the cache, but the repository no longer has it.
    const without: ObjectReader = {
      close: () => objects.close(),
      read: (sha) =>
        sha === lost ? Promise.resolve(undefined) : objects.read(sha),
    };
    try {
      const walk = walkChain(without, chain.at(-1)?.sha ?? "", caches.facts);
      await expect(walk).rejects.toThrow(HistoryError);
      await expect(walk).rejects.toThrow(MISSING_COMMIT);
    } finally {
      await objects.close();
    }
  });
});

describe("a cache file", () => {
  const FILES = ["facts.json", "blobs.json"];

  /** Fills the caches in a folder from a repository. */
  async function fill(repo: TestRepo, dir: string) {
    const plain = await extractWith(repo);
    await extractWith(repo, await openCaches(dir));
    return plain;
  }

  const damage: [string, (text: Buffer) => Buffer | string][] = [
    ["truncated", (text) => text.subarray(0, text.length / 2)],
    ["empty", () => ""],
    ["not JSON", () => "this is not a cache\n"],
    ["only a header", (text) => text.subarray(0, text.indexOf("\n") + 1)],
    [
      "changed in one character, so that it still reads as JSON",
      (text) => {
        // A digit of a SHA among the entries, which no JSON reader notices.
        const split = text.indexOf("\n") + 1;
        const entries = text.toString("utf8", split);
        const at = entries.search(HEX_RUN) + 39;
        const digit = entries[at] === "a" ? "b" : "a";
        return Buffer.concat([
          text.subarray(0, split),
          Buffer.from(
            `${entries.slice(0, at)}${digit}${entries.slice(at + 1)}`
          ),
        ]);
      },
    ],
    [
      "made by another PARSER_VERSION",
      (text) => stamped(text, { parser: PARSER_VERSION + 1 }),
    ],
    [
      "made by readers with another fingerprint",
      (text) => stamped(text, { fingerprint: "0".repeat(40) }),
    ],
  ];

  /** The file with fields of its header replaced, the rest as it was. */
  function stamped(text: Buffer, changes: Record<string, unknown>) {
    const end = text.indexOf("\n");
    const header = { ...JSON.parse(text.toString("utf8", 0, end)), ...changes };
    return Buffer.concat([
      Buffer.from(`${JSON.stringify(header)}\n`),
      text.subarray(end + 1),
    ]);
  }

  for (const [what, change] of damage) {
    test(`is discarded whole when it is ${what}, and the next run mends it`, async () => {
      const repo = writing(1, 20);
      using dir = tempDir();
      const plain = await fill(repo, dir.path);
      for (const file of FILES) {
        const path = join(dir.path, file);
        writeFileSync(path, change(readFileSync(path)));
      }
      const caches = await openCaches(dir.path);
      expect(caches.facts.size).toBe(0);
      expect(caches.blobs.size).toBe(0);
      expect(await extractWith(repo, caches)).toEqual(plain);
      expect(caches.facts.hits).toBe(0);
      const mended = await openCaches(dir.path);
      expect(mended.facts.size).toBe(plain.chain.length);
      expect(mended.blobs.size).toBeGreaterThan(0);
    });
  }

  test("is discarded when it is not a file", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    const plain = await fill(repo, dir.path);
    for (const file of FILES) {
      rmSync(join(dir.path, file));
      mkdirSync(join(dir.path, file));
    }
    const caches = await openCaches(dir.path);
    expect(caches.facts.size).toBe(0);
    // It cannot be written over either, which costs time and nothing else.
    expect(await extractWith(repo, caches)).toEqual(plain);
  });

  test("names the readers that filled it, and holds a digest of its entries", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    await fill(repo, dir.path);
    for (const file of FILES) {
      const text = readFileSync(join(dir.path, file), "utf8");
      const header = JSON.parse(text.slice(0, text.indexOf("\n")));
      expect(new Set(Object.keys(header))).toEqual(
        new Set(["digest", "fingerprint", "parser"])
      );
      expect(header.parser).toBe(PARSER_VERSION);
      expect(header.fingerprint).toMatch(DIGEST);
    }
  });

  test("is written whole under another name and renamed, leaving nothing half-written", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    await fill(repo, dir.path);
    expect(readdirSync(dir.path).sort()).toEqual(["blobs.json", "facts.json"]);
  });

  test("is not written again when nothing was added", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    await fill(repo, dir.path);
    const before = FILES.map((file) => statSync(join(dir.path, file)));
    await new Promise((resolve) => setTimeout(resolve, 20));
    await extractWith(repo, await openCaches(dir.path));
    const after = FILES.map((file) => statSync(join(dir.path, file)));
    expect(after.map((s) => [s.ino, s.mtimeMs])).toEqual(
      before.map((s) => [s.ino, s.mtimeMs])
    );
  });

  test("keeps what an earlier run added when a later run on a longer chain adds its own", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    const earlier = await extract(
      gitOf(repo),
      repo.sha("main~10"),
      await openCaches(dir.path)
    );
    const second = await openCaches(dir.path);
    expect(second.facts.size).toBe(earlier.chain.length);
    const later = await extract(gitOf(repo), undefined, second);
    expect(later.chain.length).toBeGreaterThan(earlier.chain.length);
    expect(second.facts.hits).toBe(earlier.chain.length);
    expect((await openCaches(dir.path)).facts.size).toBe(later.chain.length);
  });

  test("costs no verdict when it cannot be written", async () => {
    const repo = writing(1, 20);
    using dir = tempDir();
    // A file where its folder should be.
    const blocked = join(dir.path, "blocked");
    writeFileSync(blocked, "");
    const plain = await extractWith(repo);
    const caches = await openCaches(join(blocked, "dot"));
    expect(await extractWith(repo, caches)).toEqual(plain);
    expect(existsSync(join(blocked, "dot"))).toBe(false);
  });
});

describe("the caches of a project", () => {
  test("are in .next/cache/dot at the root of the nearest working tree", async () => {
    using dir = tempDir();
    mkdirSync(join(dir.path, "a", ".git"), { recursive: true });
    mkdirSync(join(dir.path, "a", "b", "c"), { recursive: true });
    const caches = await projectCaches(join(dir.path, "a", "b", "c"));
    const facts: Facts = {
      changes: [],
      committedAt: 1,
      committedOffset: 0,
      message: "",
      messageIsUtf8: true,
      otherChanged: false,
      parents: [],
      sameTree: true,
      tree: "0".repeat(40),
    };
    caches?.facts.set("1".repeat(40), facts);
    await caches?.save();
    expect(existsSync(join(dir.path, "a", CACHE_DIR, "facts.json"))).toBe(true);
  });

  test("are those of a linked worktree, whose .git is a file", async () => {
    using dir = tempDir();
    writeFileSync(join(dir.path, ".git"), "gitdir: /elsewhere\n");
    const caches = await projectCaches(dir.path);
    expect(caches).toBeDefined();
  });

  test("do not exist outside a working tree", async () => {
    using dir = tempDir();
    expect(await projectCaches(dir.path)).toBeUndefined();
  });
});
