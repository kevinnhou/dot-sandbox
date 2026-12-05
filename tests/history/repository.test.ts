import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GitError, openGit } from "@/lib/history/git";
import {
  findHead,
  HistoryError,
  requireObject,
} from "@/lib/history/repository";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo, createRepo, gitEnv } from "../helpers/repo";

const MISSING = "0123456789abcdef0123456789abcdef01234567";

const gitFor = (repo: TestRepo) => openGit({ cwd: repo.dir, env: repo.env });

function twoCommits(repo: TestRepo): string {
  repo.write("dots/a.mdx", "---\ntitle: A\n---\n");
  repo.commit("dot: A\n\nDot: a\n");
  repo.write("README.md", "Hello\n");
  return repo.commit("docs: add a readme\n");
}

describe("findHead", () => {
  test("gives HEAD's commit with one Git process", async () => {
    using repo = createRepo();
    const head = twoCommits(repo);
    const git = gitFor(repo);
    expect(await findHead(git)).toBe(head);
    expect(git.processes).toHaveLength(1);
  });

  test("follows a detached HEAD", async () => {
    using repo = createRepo();
    const head = twoCommits(repo);
    repo.git(["checkout", "--quiet", "--detach", "HEAD^"]);
    expect(await findHead(gitFor(repo))).not.toBe(head);
    expect(await findHead(gitFor(repo))).toBe(repo.sha("HEAD"));
  });

  test("gives no commit for an empty repository", async () => {
    using repo = createRepo();
    expect(await findHead(gitFor(repo))).toBeUndefined();
  });

  test("gives no commit for an unborn branch beside others", async () => {
    using repo = createRepo();
    twoCommits(repo);
    repo.git(["checkout", "--quiet", "--orphan", "fresh"]);
    expect(await findHead(gitFor(repo))).toBeUndefined();
  });

  test("refuses a damaged branch rather than read it as empty", async () => {
    using repo = createRepo();
    twoCommits(repo);
    writeFileSync(join(repo.dir, ".git", "refs", "heads", "main"), "damaged\n");
    await expect(findHead(gitFor(repo))).rejects.toThrow(
      "HEAD cannot be read: its branch refs/heads/main exists"
    );
  });

  test("refuses a repository that does not use SHA-1", async () => {
    using repo = createRepo({ objectFormat: "sha256" });
    await expect(findHead(gitFor(repo))).rejects.toThrow(
      "reads only SHA-1 repositories"
    );
  });

  test("refuses a shallow clone", async () => {
    using source = createRepo();
    twoCommits(source);
    using shallow = cloneRepo(source.dir, { depth: 1 });
    const error = await findHead(gitFor(shallow)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HistoryError);
    expect(String(error)).toContain("incomplete history");
  });

  test("fails clearly outside a repository", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dot-test-"));
    try {
      const env = gitEnv(dir);
      env.GIT_CEILING_DIRECTORIES = dir;
      const error = await findHead(openGit({ cwd: dir, env })).catch(
        (e: unknown) => e
      );
      expect(error).toBeInstanceOf(GitError);
      expect(String(error)).toContain("not a git repository");
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});

describe("requireObject", () => {
  test("gives an object of the expected type", async () => {
    using repo = createRepo();
    const head = twoCommits(repo);
    const objects = gitFor(repo).objects();
    const data = await requireObject(objects, head, "commit");
    expect(new TextDecoder().decode(data)).toStartWith("tree ");
    await objects.close();
  });

  test("calls a missing object incomplete history", async () => {
    using repo = createRepo();
    twoCommits(repo);
    writeFileSync(
      join(repo.dir, ".git", "refs", "heads", "main"),
      `${MISSING}\n`
    );
    const git = gitFor(repo);
    const head = await findHead(git);
    expect(head).toBe(MISSING);
    const objects = git.objects();
    await expect(requireObject(objects, MISSING, "commit")).rejects.toThrow(
      `incomplete history: commit ${MISSING} is not in this clone`
    );
    await objects.close();
  });

  test("catches a shallow clone's missing parent (A5)", async () => {
    using source = createRepo();
    twoCommits(source);
    using shallow = cloneRepo(source.dir, { depth: 1 });
    const parent = source.sha("HEAD^");
    expect(shallow.git(["cat-file", "-p", "HEAD"])).toContain(
      `\nparent ${parent}\n`
    );
    const objects = gitFor(shallow).objects();
    await expect(requireObject(objects, parent, "commit")).rejects.toThrow(
      "incomplete history"
    );
    await objects.close();
  });

  test("calls what a partial clone lacks missing, rather than fetch it", async () => {
    using source = createRepo();
    twoCommits(source);
    source.write("dots/a.mdx", "---\ntitle: A, again\n---\n");
    source.commit("revise: A\n\nWhy.\n\nDot: a\n");
    // Checking out fetches the files at HEAD; older versions stay remote.
    using partial = cloneRepo(source.dir, { filter: "blob:none" });
    const objects = gitFor(partial).objects();
    await expect(
      requireObject(objects, source.sha("HEAD~1:dots/a.mdx"), "blob")
    ).rejects.toThrow("incomplete history");
    await objects.close();
  });

  test("refuses an object of another type", async () => {
    using repo = createRepo();
    const head = twoCommits(repo);
    const objects = gitFor(repo).objects();
    await expect(requireObject(objects, head, "tree")).rejects.toThrow(
      "to be a tree, but it is a commit"
    );
    await objects.close();
  });
});
