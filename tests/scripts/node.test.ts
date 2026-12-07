// The history engine runs on Node as well as Bun: the hooks and CI use Bun,
// and the site's build runs inside Next.js, on Node (ARCHITECTURE.md §18.4).
// Type-checking against Node's types cannot show that the two runtimes reach
// the same verdict, so this runs `bun dot check`, built for Node, on both.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importHistory } from "../helpers/import";
import type { TestRepo } from "../helpers/repo";
import { PROJECT } from "../helpers/repo";

const CLI = join(PROJECT, "scripts", "dot.ts");

// The bundle has no source on disk to identify its readers by, so it runs with
// no caches (VERSION_CONTROL.md §13): Node does all of the reading itself.
const SLOW = 30_000;
let built: string;
let folder: string;

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "dot-node-"));
  built = join(folder, "dot.mjs");
  const bundled = spawnSync("bun", [
    "build",
    CLI,
    "--target=node",
    `--outfile=${built}`,
  ]);
  expect(bundled.status).toBe(0);
});

afterAll(() => rmSync(folder, { force: true, recursive: true }));

/** How a command ran in the repository. */
function run(repo: TestRepo, command: string, args: string[]) {
  const result = spawnSync(command, args, { cwd: repo.dir, env: repo.env });
  if (result.error) {
    throw new Error(
      `${command} is needed for this test: ${result.error.message}`
    );
  }
  return {
    code: result.status,
    stderr: result.stderr.toString(),
    stdout: result.stdout.toString(),
  };
}

const text = (frontmatter: string) => `---\n${frontmatter}---\nText.\n`;

test(
  "bun dot check reaches the same verdict on Node as on Bun",
  () => {
    // Inputs where a runtime could show through: nesting deep enough to
    // exhaust Node's call stack, a name that is not UTF-8, many keys, and
    // rule problems in history and content alike.
    using repo = importHistory([
      {
        files: {
          "dots/a.mdx": text("kind: thought\ntitle: A\nborn: 2026-01-01\n"),
          "dots/deep.mdx": text(`x: ${"[".repeat(5000)}${"]".repeat(5000)}\n`),
          "dots/été.mdx": text("title: summer\n"),
          "dots/keys.mdx": text(
            Array.from({ length: 5000 }, (_, i) => `k${i}: ${i}\n`).join("")
          ),
        },
        message: "chore: texts\n",
      },
      {
        files: {
          "dots/a.mdx": text("kind: thought\ntitle: A\nborn: 2026-01-01\n"),
          "dots/b.mdx": text("kind: thought\ntitle: B\nborn: 2026-01-01\n"),
        },
        message: "revise: B\n\nDot: b\n",
      },
    ]);
    const bun = run(repo, "bun", [CLI, "check"]);
    expect(bun.code).toBe(1);
    expect(bun.stdout).toContain("collections nest more than 32 deep");
    expect(run(repo, "node", [built, "check"])).toEqual(bun);
  },
  SLOW
);

test(
  "bun dot check reaches the same verdict on Node as on Bun, on bodies nested far deeper than a call stack follows",
  () => {
    const dot = (title: string, body: string) =>
      `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n---\n${body}\n`;
    using repo = importHistory([
      {
        files: {
          // Quotes, lists and elements each nest as far as the text goes.
          "dots/a.mdx": dot("A", `${"> ".repeat(20_000)}deep [l](/nowhere)`),
          "dots/b.mdx": dot(
            "B",
            `${"<b>".repeat(5000)}x${"</b>".repeat(5000)}`
          ),
          "dots/c.mdx": dot("C", `${"- ".repeat(5000)}item {1 + 1}`),
        },
        message: "chore: bodies\n",
      },
    ]);
    const bun = run(repo, "bun", [CLI, "check"]);
    expect(bun.code).toBe(1);
    expect(bun.stdout).toContain("C2");
    expect(bun.stdout).toContain("C3");
    expect(run(repo, "node", [built, "check"])).toEqual(bun);
  },
  SLOW
);
