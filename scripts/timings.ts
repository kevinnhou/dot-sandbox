// Times extraction on synthetic repositories of the size [dot] is built for
// (ROADMAP.md Phase 5, Step 5.3): the full check with no caches, with caches
// filling and with caches full, and what `post-commit` takes after one more
// commit, the one time with a target (ARCHITECTURE.md §17.2). The numbers
// belong to this machine, so they are recorded, with its name, in
// VERSION_CONTROL.md §19 rather than tested.
//
//   bun scripts/timings.ts [--folders 0,30] [--runs 5] [--dots n] [--commits n]
//
// Each layout is a repository made by scripts/synthetic.ts in a temporary
// folder, removed afterwards. `--folders 0` puts every dot directly in
// `dots/`, which makes the biggest tree. Exits 1 if `post-commit` takes a
// second or more.
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { openCaches } from "@/lib/history/cache";
import { check } from "@/lib/history/check";
import { extract } from "@/lib/history/extract";
import { openGit } from "@/lib/history/git";
import { DEFAULTS, writeSynthetic } from "./synthetic";

const CLI = join(import.meta.dirname, "dot.ts");
/** `post-commit` must finish within this, with warm caches (§17.2). */
const TARGET_MS = 1000;

const { values } = parseArgs({
  options: {
    commits: { type: "string" },
    dots: { type: "string" },
    folders: { type: "string" },
    runs: { type: "string" },
  },
});
const layouts = (values.folders ?? "0,30").split(",").map(Number);
const runs = Number(values.runs ?? 5);

const ms = (n: number) => `${n.toFixed(0)} ms`.padStart(9);
const seconds = (n: number) => `${(n / 1000).toFixed(2)} s`.padStart(8);
const timed = async <T>(run: () => Promise<T> | T) => {
  const start = performance.now();
  const result = await run();
  return { ms: performance.now() - start, result };
};

/** A command in the repository, failing loudly. */
function git(cwd: string, ...args: string[]): string {
  const result = spawnSync(
    "git",
    [
      "-c",
      "user.name=Timings",
      "-c",
      "user.email=timings@example.com",
      "-c",
      "core.hooksPath=/dev/null",
      ...args,
    ],
    { cwd, encoding: "utf8" }
  );
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  }
  return result.stdout;
}

/** One more `revise:` of the first dot in `dots/`, as one more commit. */
function reviseOnce(repo: string, n: number): void {
  const [file = ""] = git(repo, "ls-files", "dots").split("\n");
  const id = (file.split("/").pop() ?? "").replace(".mdx", "");
  appendFileSync(join(repo, file), `\nAnother thought, number ${n}.\n`);
  git(repo, "add", "--all");
  git(
    repo,
    "commit",
    "--quiet",
    "-m",
    `revise: more on ${id}\n\nWrote more.\n\nDot: ${id}`
  );
}

/** The wall-clock time of the `post-commit` hook's command, process start included. */
function postCommit(repo: string): number {
  const start = performance.now();
  const result = spawnSync("bun", [CLI, "check", "--hook", "post-commit"], {
    cwd: repo,
  });
  if (result.status !== 0) {
    throw new Error(`post-commit failed: ${result.stderr}`);
  }
  return performance.now() - start;
}

console.log(
  `${cpus()[0]?.model ?? "unknown CPU"}, Bun ${process.versions.bun}, ${git(".", "--version").trim()}`
);
let slow = false;
for (const folders of layouts) {
  const root = mkdtempSync(join(tmpdir(), "dot-timings-"));
  try {
    const repo = join(root, "repo");
    const options = {
      commits: Number(values.commits ?? DEFAULTS.commits),
      dots: Number(values.dots ?? DEFAULTS.dots),
      folders,
      seed: DEFAULTS.seed,
    };
    // biome-ignore lint/performance/noAwaitInLoops: one layout at a time keeps one repository on disk
    await writeSynthetic(repo, options);
    const caches = join(root, "caches");
    const open = () => openGit({ cwd: repo });
    console.log(
      `\n${options.dots} dots, ${options.commits} commits, ${folders === 0 ? "every dot directly in dots/" : `dots in ${folders} folders`}`
    );

    // The fold is the same with or without caches; only reading differs.
    const plain = await timed(() => extract(open()));
    const rules = await timed(() => check(plain.result));
    console.log(
      `  no caches            read Git ${seconds(plain.ms)}   rules ${seconds(rules.ms)}`
    );
    const filling = await timed(async () =>
      extract(open(), undefined, await openCaches(caches))
    );
    console.log(`  caches filling       read Git ${seconds(filling.ms)}`);
    const opening = await timed(() => openCaches(caches));
    const full = await timed(() => extract(open(), undefined, opening.result));
    console.log(
      `  caches full          read Git ${seconds(opening.ms + full.ms)}   (opening them ${ms(opening.ms)})`
    );

    // The hook, run as Git runs it: a new process, after one more commit.
    postCommit(repo);
    const times: number[] = [];
    for (let n = 1; n <= runs; n += 1) {
      reviseOnce(repo, n);
      times.push(postCommit(repo));
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)] ?? 0;
    slow ||= median >= TARGET_MS;
    console.log(
      `  post-commit, after one more commit: ${ms(times[0] ?? 0)} fastest, ${ms(median)} median, ${ms(times.at(-1) ?? 0)} slowest of ${runs}${median >= TARGET_MS ? "  OVER THE TARGET" : ""}`
    );
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}
process.exitCode = slow ? 1 : 0;
