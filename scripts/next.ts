// Running Next.js for the build and the development server. It runs on the
// Node that package.json names, which is the one Vercel and CI use, and not
// on whichever the shell finds first or on Bun's own compatibility layer: the
// history engine runs inside Next.js on Node (ARCHITECTURE.md §18.4).
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

/** Node is not the one the project asks for, or is missing. */
export class NodeError extends Error {
  override name = "NodeError";
}

const LINE = /^(?<major>\d+)\.x$/u;

/** The major version of Node that `engines.node` in package.json asks for. */
function wanted(root: string): number {
  const { engines } = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8")
  ) as { engines?: { node?: string } };
  const major = LINE.exec(engines?.node ?? "")?.groups?.major;
  if (major === undefined) {
    throw new NodeError("package.json must name a line of Node, as `26.x`.");
  }
  return Number(major);
}

/** Fails, in plain words, unless `node` is the line package.json names. */
export function requireNode(root: string): void {
  const result = spawnSync("node", ["--version"], { encoding: "utf8" });
  if (result.error) {
    throw new NodeError(
      "Node is needed to run Next.js, and `node` was not found."
    );
  }
  const found = result.stdout.trim();
  const major = Number(found.slice(1).split(".")[0]);
  if (major !== wanted(root)) {
    throw new NodeError(
      `package.json names Node ${wanted(root)}.x, but \`node\` is ${found}. Use that line, as Vercel and CI do.`
    );
  }
}

/** What `runNext` is asked to do while Next.js runs. */
interface Running {
  /** Called with each piece of what Next.js prints, which is also shown. */
  onOutput?: (text: string) => void;
}

/** Runs `next <args>` in `root`, and gives its exit code. */
export function runNext(
  root: string,
  args: readonly string[],
  { onOutput }: Running = {}
): { done: Promise<number>; stop: () => void } {
  // Found as Node finds it, so a project in a folder of another's still works.
  const next = createRequire(join(root, "package.json")).resolve(
    "next/dist/bin/next"
  );
  const child = spawn("node", [next, ...args], {
    cwd: root,
    // Piping its output keeps nothing of a terminal, so colour is asked for.
    env: onOutput ? { ...process.env, FORCE_COLOR: "1" } : process.env,
    stdio: ["inherit", onOutput ? "pipe" : "inherit", "inherit"],
  });
  child.stdout?.on("data", (chunk: Buffer) => {
    process.stdout.write(chunk);
    onOutput?.(chunk.toString());
  });
  return {
    done: new Promise((resolve) => {
      child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
    }),
    stop: () => {
      child.kill("SIGTERM");
    },
  };
}
