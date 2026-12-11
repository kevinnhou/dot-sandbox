import { describe, expect, test } from "bun:test";
import { constants } from "node:buffer";
import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GitObject } from "@/lib/history/git";
import { openGit } from "@/lib/history/git";
import type { TestRepo } from "../helpers/repo";
import { createRepo, gitEnv } from "../helpers/repo";

/** Deterministic bytes, so the test repeats anywhere. */
function bytes(length: number, seed: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let block = 0; block * 32 < length; block += 1) {
    const digest = createHash("sha256").update(`${seed}:${block}`).digest();
    out.set(digest.subarray(0, length - block * 32), block * 32);
  }
  return out;
}

/** The SHA Git gives an object: proves its type and bytes are exact. */
function shaOf({ data, type }: GitObject): string {
  return createHash("sha1")
    .update(`${type} ${data.length}\0`)
    .update(data)
    .digest("hex");
}

const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);

/** Runs `use` with a stand-in for `git` that is this shell script. */
async function withStandIn<T>(
  script: string,
  use: (git: ReturnType<typeof openGit>) => Promise<T>
): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "dot-test-"));
  try {
    writeFileSync(join(dir, "git"), `#!/bin/sh\n${script}\n`);
    chmodSync(join(dir, "git"), 0o755);
    const env = { ...process.env, PATH: `${dir}:${process.env.PATH}` };
    return await use(openGit({ cwd: dir, env }));
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

/** How two reads of a misbehaving `git cat-file --batch` end. */
const reads = (script: string) =>
  withStandIn(script, async (git) => {
    const objects = git.objects();
    const settled = await Promise.allSettled([
      objects.read(A),
      objects.read(B),
    ]);
    await objects.close();
    return settled.map((result) =>
      result.status === "rejected" ? String(result.reason) : "read"
    );
  });

/** A command of a misbehaving `git`. */
const run = (script: string, answers?: readonly number[]) =>
  withStandIn(script, (git) => git.run(["status"], answers));

const MISSING = "0123456789abcdef0123456789abcdef01234567";

/** Fills `repo` with objects of every kind; returns their SHAs by name. */
function fill(repo: TestRepo): Record<string, string> {
  // Content that looks like cat-file's own framing must not confuse it.
  repo.write("framing.txt", `${MISSING} blob 12\nmissing\n\n`);
  repo.write("binary.bin", bytes(5000, 7));
  repo.write("large.bin", bytes(3_000_000, 11));
  repo.write("empty.txt", "");
  repo.write("dots/a.mdx", "---\ntitle: A\n---\n");
  repo.commit("chore: objects\n");
  const shas: Record<string, string> = {};
  for (const name of [
    "HEAD",
    "HEAD^{tree}",
    "HEAD:dots",
    "HEAD:framing.txt",
    "HEAD:binary.bin",
    "HEAD:large.bin",
    "HEAD:empty.txt",
  ]) {
    shas[name] = repo.git(["rev-parse", name]).trim();
  }
  return shas;
}

describe("the object reader", () => {
  test("reads every kind of object byte for byte", async () => {
    using repo = createRepo();
    const shas = fill(repo);
    const git = openGit({ cwd: repo.dir, env: repo.env });
    const objects = git.objects();
    const entries = Object.entries(shas);
    const answers = await Promise.all(
      entries.map(([, sha]) => objects.read(sha))
    );
    const types: Record<string, string> = {};
    entries.forEach(([name, sha], i) => {
      const object = answers[i];
      if (!object) {
        throw new Error(`${name} missing`);
      }
      expect(shaOf(object)).toBe(sha);
      types[name] = object.type;
    });
    await objects.close();
    expect(types).toEqual({
      HEAD: "commit",
      "HEAD:binary.bin": "blob",
      "HEAD:dots": "tree",
      "HEAD:empty.txt": "blob",
      "HEAD:framing.txt": "blob",
      "HEAD:large.bin": "blob",
      "HEAD^{tree}": "tree",
    });
  });

  test("answers many reads at once, in order, from one process", async () => {
    using repo = createRepo();
    const shas = fill(repo);
    const git = openGit({ cwd: repo.dir, env: repo.env });
    const objects = git.objects();
    const asked = Array.from({ length: 300 }, (_, i) =>
      i % 9 === 0 ? MISSING : Object.values(shas)[i % 7]
    );
    const answers = await Promise.all(asked.map((sha) => objects.read(sha)));
    answers.forEach((object, i) => {
      expect(object ? shaOf(object) : MISSING).toBe(asked[i]);
    });
    await objects.close();
    expect(git.processes).toEqual(["cat-file --batch"]);
  });

  test("reports a missing object and carries on", async () => {
    using repo = createRepo();
    const shas = fill(repo);
    const objects = openGit({ cwd: repo.dir, env: repo.env }).objects();
    expect(await objects.read(MISSING)).toBeUndefined();
    expect((await objects.read(shas.HEAD))?.type).toBe("commit");
    await objects.close();
  });

  test("refuses anything but a full SHA-1 and carries on", async () => {
    using repo = createRepo();
    const shas = fill(repo);
    const objects = openGit({ cwd: repo.dir, env: repo.env }).objects();
    await Promise.all(
      ["HEAD", shas.HEAD.slice(0, 12), `${shas.HEAD}\n`].map((name) =>
        expect(objects.read(name)).rejects.toThrow("not a full SHA-1")
      )
    );
    expect((await objects.read(shas.HEAD))?.type).toBe("commit");
    await objects.close();
  });

  test("refuses reads after it is closed", async () => {
    using repo = createRepo();
    const shas = fill(repo);
    const objects = openGit({ cwd: repo.dir, env: repo.env }).objects();
    await objects.close();
    await expect(objects.read(shas.HEAD)).rejects.toThrow("closed");
  });

  test("fails clearly outside a repository", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dot-test-"));
    try {
      const env = gitEnv(dir);
      env.GIT_CEILING_DIRECTORIES = dir;
      const objects = openGit({ cwd: dir, env }).objects();
      await expect(objects.read(MISSING)).rejects.toThrow(
        "not a git repository"
      );
      await objects.close();
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });

  test("rejects every read when Git dies, answers garbled or answers out of turn", async () => {
    expect(await reads("read a; printf 'x'; echo oops >&2; exit 3")).toEqual([
      expect.stringContaining("stopped (exit code 3): oops"),
      expect.stringContaining("stopped (exit code 3): oops"),
    ]);
    expect(await reads("read a; echo nonsense; exec sleep 5")).toEqual([
      expect.stringContaining("unexpected answer: nonsense"),
      expect.stringContaining("unexpected answer: nonsense"),
    ]);
    // Neither read may be left waiting: the test would time out.
    expect(await reads(`read a; echo '${C} missing'; exec sleep 5`)).toEqual([
      expect.stringContaining(`answered ${C} out of turn`),
      expect.stringContaining(`answered ${C} out of turn`),
    ]);
  });

  test("says which signal killed Git, not an exit code it never had", async () => {
    expect(await reads("read a; kill -KILL $$")).toEqual([
      expect.stringContaining("stopped (killed by SIGKILL)"),
      expect.stringContaining("stopped (killed by SIGKILL)"),
    ]);
  });

  test("rejects the reads for an object too large to hold, and does not wait", async () => {
    // Without a limit the buffer's own error was thrown inside an event
    // handler and the reads waited for ever.
    const sizes = [String(constants.MAX_LENGTH + 1), "99999999999999999999"];
    const answers = await Promise.all(
      sizes.map((size) =>
        reads(`read a; echo '${A} blob ${size}'; exec sleep 5`)
      )
    );
    answers.forEach((answer, i) => {
      expect(answer).toEqual([
        expect.stringContaining(
          `${A} is ${sizes[i]} bytes, more than the object reader can hold`
        ),
        expect.stringContaining("more than the object reader can hold"),
      ]);
    });
  });
});

describe("a command that runs to completion", () => {
  test("fails in Git's words for an exit code it does not answer with", async () => {
    await expect(
      run("echo 'fatal: nothing here' >&2; exit 128")
    ).rejects.toThrow("failed (exit code 128): fatal: nothing here");
    expect((await run("exit 1", [0, 1])).code).toBe(1);
  });

  test("says which signal killed it", async () => {
    // The code was shown as -1 and could even be listed as an answer.
    await expect(run("kill -TERM $$")).rejects.toThrow(
      "failed (killed by SIGTERM)"
    );
    await expect(run("kill -TERM $$", [0, -1])).rejects.toThrow(
      "failed (killed by SIGTERM)"
    );
  });
});
