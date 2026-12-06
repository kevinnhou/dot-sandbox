// The Node the build runs on (ROADMAP.md Phase 7). The history engine runs on
// Node inside Next.js (ARCHITECTURE.md §18.4), so the line it is built and
// type-checked on is named once, in `package.json`, and everything else
// follows it: Vercel reads `engines` itself, CI is told to read it, and
// `@types/node` is the same major.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROJECT } from "./helpers/repo";

const read = (file: string) => readFileSync(join(PROJECT, file), "utf8");
const manifest = JSON.parse(read("package.json")) as {
  devDependencies: Record<string, string>;
  engines: { node: string };
};

const LINE = /^(?<major>\d+)\.x$/u;
const SETUP_NODE = /uses: actions\/setup-node@[0-9a-f]{40}/u;

test("package.json names one line of Node, as `<major>.x`", () => {
  expect(manifest.engines.node).toMatch(LINE);
});

test("@types/node is pinned to the line the build runs on", () => {
  const major = LINE.exec(manifest.engines.node)?.groups?.major;
  expect(manifest.devDependencies["@types/node"]).toMatch(
    new RegExp(`^${major}\\.\\d+\\.\\d+$`, "u")
  );
});

test("CI sets up Node from package.json, not from the runner's image", () => {
  const workflow = read(".github/workflows/check.yml");
  expect(workflow).toMatch(SETUP_NODE);
  expect(workflow).toContain("node-version-file: package.json");
});
