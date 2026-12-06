// `bun dot new` at a terminal: what it asks, and what happens when the
// author's editor opens on the file. The CLI tests have no terminal, so these
// run the command in-process with scripted answers and a stand-in editor.
import { describe, expect, spyOn, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import newDot from "../../scripts/commands/new";
import { contextFor } from "../helpers/cli";
import { createRepo } from "../helpers/repo";

/** Runs `new` in-process, quietly, with what the command line would have given. */
const run = (
  context: Parameters<typeof newDot.run>[0],
  positionals: string[] = [],
  values: Record<string, string | boolean> = {}
) => {
  const log = spyOn(console, "log").mockImplementation(() => undefined);
  const error = spyOn(console, "error").mockImplementation(() => undefined);
  return newDot.run(context, { positionals, values }).finally(() => {
    log.mockRestore();
    error.mockRestore();
  });
};

describe("bun dot new at a terminal", () => {
  test("asks for the title and offers the id proposed from it", async () => {
    using repo = createRepo();
    const { asked, context } = await contextFor(repo, {
      answers: ["Attention isn't the problem", ""],
    });
    context.edit = (path) => {
      writeFileSync(
        join(repo.dir, path),
        `${readFileSync(join(repo.dir, path), "utf8")}\nPlenty.\n`
      );
      return Promise.resolve();
    };
    expect(await run(context)).toBe(0);
    expect(asked).toEqual([
      { question: "Title?" },
      { fallback: "attention-isnt-the-problem", question: "Id?" },
    ]);
    expect(repo.git(["log", "-1", "--format=%B"]).trimEnd()).toBe(
      "dot: Attention isn't the problem\n\nDot: attention-isnt-the-problem"
    );
  });

  test("lets the author choose another id than the one proposed", async () => {
    using repo = createRepo();
    const { context } = await contextFor(repo, { answers: ["shorter"] });
    context.edit = () => Promise.resolve();
    expect(await run(context, ["Attention isn't the problem"])).toBe(0);
    expect(repo.git(["ls-files"]).trim()).toBe("dots/shorter.mdx");
  });

  test("opens the editor on the file, and commits what the author wrote there", async () => {
    using repo = createRepo();
    const opened: string[] = [];
    const { context } = await contextFor(repo, {
      edit: (path) => {
        opened.push(path);
        // The author changes the title, adds a confidence and writes the body.
        writeFileSync(
          join(repo.dir, path),
          "---\ntitle: A better title\nkind: thought\nborn: 2026-12-06\nconfidence: 60\n---\n\nWritten in the editor.\n"
        );
        return Promise.resolve();
      },
    });
    expect(await run(context, ["A title"], { id: "a-title" })).toBe(0);
    expect(opened).toEqual(["dots/a-title.mdx"]);
    // The subject follows the file, not the title the author first typed.
    expect(repo.git(["log", "-1", "--format=%B"]).trimEnd()).toBe(
      "dot: A better title\n\nDot: a-title"
    );
    expect(repo.git(["show", "HEAD:dots/a-title.mdx"])).toContain(
      "confidence: 60"
    );
  });

  test("keeps what the author wrote when the commit would break a rule", async () => {
    using repo = createRepo();
    const { context } = await contextFor(repo, {
      edit: (path) => {
        writeFileSync(
          join(repo.dir, path),
          "---\ntitle: Too sure\nkind: thought\nborn: 2026-12-06\nconfidence: 200\n---\n\nA long argument.\n"
        );
        return Promise.resolve();
      },
    });
    expect(await run(context, ["Too sure"])).toBe(1);
    expect(repo.run(["rev-parse", "--verify", "--quiet", "HEAD"]).code).toBe(1);
    expect(readFileSync(join(repo.dir, "dots/too-sure.mdx"), "utf8")).toContain(
      "A long argument."
    );
  });

  test("asks for a note's source, and does not open the editor when the body is given", async () => {
    using repo = createRepo();
    const { asked, context } = await contextFor(repo, {
      answers: ["Deep Work"],
    });
    let opened = false;
    context.edit = () => {
      opened = true;
      return Promise.resolve();
    };
    expect(
      await run(context, ["Rituals"], {
        body: "Rituals matter.",
        id: "rituals",
        note: true,
      })
    ).toBe(0);
    expect(opened).toBe(false);
    expect(asked).toEqual([{ question: "Source?" }]);
    expect(repo.git(["show", "HEAD:dots/rituals.mdx"])).toContain(
      "source:\n  title: Deep Work\n"
    );
  });
});
