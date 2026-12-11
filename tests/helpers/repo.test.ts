import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  COMMIT_INTERVAL,
  cloneRepo,
  createRepo,
  FIRST_COMMIT_TIME,
  writeHostileSettings,
} from "./repo";

const saved = { ...process.env };
afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in saved)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, saved);
});

const steps = (repo: ReturnType<typeof createRepo>) => {
  repo.write("dots/a.mdx", "---\ntitle: A\n---\nText\n");
  repo.commit("dot: A\n\nDot: a\n");
  repo.move("dots/a.mdx", "dots/folder/a.mdx");
  return repo.commit("chore: move a\n");
};

describe("test repositories", () => {
  test("ignore personal and system Git settings", () => {
    using repo = createRepo();
    const scopes = repo
      .git(["config", "--list", "--show-scope"])
      .trim()
      .split("\n")
      .map((line) => line.split("\t")[0]);
    expect(new Set(scopes)).toEqual(new Set(["command", "local"]));
  });

  test("give the same SHAs under hostile personal and system settings", () => {
    // CRLF text would meet the settings for line endings and the filter.
    const crlfSteps = (repo: ReturnType<typeof createRepo>) => {
      repo.write("dots/b.mdx", "---\r\ntitle: B\r\n---\r\nText\r\n");
      repo.commit("dot: B\n\nDot: b\n");
      return steps(repo);
    };
    using clean = createRepo();
    const expected = crlfSteps(clean);

    const home = mkdtempSync(join(tmpdir(), "dot-test-"));
    try {
      writeHostileSettings(home);
      Object.assign(process.env, {
        GIT_CONFIG_GLOBAL: join(home, ".gitconfig"),
        GIT_CONFIG_SYSTEM: join(home, ".gitconfig"),
        HOME: home,
        XDG_CONFIG_HOME: join(home, ".config"),
      });
      using hostile = createRepo();
      expect(crlfSteps(hostile)).toBe(expected);
    } finally {
      rmSync(home, { force: true, recursive: true });
    }
  });

  test("keep names that differ only in letter case apart", () => {
    using repo = createRepo();
    repo.git(
      ["fast-import", "--quiet"],
      [
        "commit refs/heads/main",
        "committer A <a@example.com> 0 +0000",
        "data 0",
        "M 100644 inline a",
        "data 0",
        "M 100644 inline A",
        "data 0",
        "",
      ].join("\n")
    );
    expect(repo.git(["ls-tree", "--name-only", "main"])).toBe("A\na\n");
  });

  test("ignore the caller's Git variables", () => {
    process.env.GIT_DIR = "/nonexistent/.git";
    process.env.GIT_INDEX_FILE = "/nonexistent/index";
    process.env.GIT_AUTHOR_NAME = "Someone Else";
    using repo = createRepo();
    steps(repo);
    expect(repo.git(["log", "-1", "--format=%an"]).trim()).toBe("Test Author");
  });

  test("give the same SHAs for the same steps", () => {
    using first = createRepo();
    using second = createRepo();
    expect(steps(first)).toBe(steps(second));
  });

  test("start on main with fixed, evenly spaced dates", () => {
    using repo = createRepo();
    steps(repo);
    expect(repo.git(["symbolic-ref", "--short", "HEAD"]).trim()).toBe("main");
    const times = repo.git(["log", "--format=%ct %at"]).trim().split("\n");
    expect(times).toEqual([
      `${FIRST_COMMIT_TIME + COMMIT_INTERVAL} ${FIRST_COMMIT_TIME + COMMIT_INTERVAL}`,
      `${FIRST_COMMIT_TIME} ${FIRST_COMMIT_TIME}`,
    ]);
  });

  test("commit the message exactly as given", () => {
    using repo = createRepo();
    const message = "\nrevise: A  \r\n\n#not a comment\n\nDot: a\n\n\n";
    repo.write("x.txt", "x");
    const sha = repo.commit(message);
    const object = repo.git(["cat-file", "commit", sha]);
    expect(object.slice(object.indexOf("\n\n") + 2)).toBe(message);
  });

  test("keep CRLF line endings", () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", "---\r\ntitle: A\r\n---\r\n");
    repo.commit("dot: A\n\nDot: a\n");
    expect(repo.git(["cat-file", "blob", "HEAD:dots/a.mdx"])).toBe(
      "---\r\ntitle: A\r\n---\r\n"
    );
  });

  test("run no hooks", () => {
    using repo = createRepo();
    const hook = join(repo.dir, ".git", "hooks", "pre-commit");
    writeFileSync(hook, "#!/bin/sh\nexit 1\n");
    chmodSync(hook, 0o755);
    repo.write("x.txt", "x");
    expect(() => repo.commit("chore: x\n")).not.toThrow();
  });

  test("can be empty, SHA-256 or a shallow clone", () => {
    using empty = createRepo();
    expect(() => empty.sha()).toThrow();

    using sha256 = createRepo({ objectFormat: "sha256" });
    expect(sha256.git(["rev-parse", "--show-object-format"]).trim()).toBe(
      "sha256"
    );

    using source = createRepo();
    steps(source);
    using shallow = cloneRepo(source.dir, { depth: 1 });
    expect(shallow.git(["rev-parse", "--is-shallow-repository"]).trim()).toBe(
      "true"
    );
    expect(shallow.sha()).toBe(source.sha());
  });

  test("date a clone's next commit after its history", () => {
    using source = createRepo();
    steps(source);
    using clone = cloneRepo(source.dir);
    clone.write("x.txt", "x");
    clone.commit("chore: x\n");
    expect(Number(clone.git(["log", "-1", "--format=%ct"]))).toBe(
      FIRST_COMMIT_TIME + 2 * COMMIT_INTERVAL
    );
  });
});
