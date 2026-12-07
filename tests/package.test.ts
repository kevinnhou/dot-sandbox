// What package.json sets up for the build (ROADMAP.md Phase 7). The history
// engine runs on Node inside Next.js (ARCHITECTURE.md §18.4), so the line it is
// built and type-checked on is named once, and everything else follows it:
// Vercel reads `engines` itself, CI is told to read it, and `@types/node` is
// the same major.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROJECT } from "./helpers/repo";

const read = (file: string) => readFileSync(join(PROJECT, file), "utf8");
const manifest = JSON.parse(read("package.json")) as {
  devDependencies: Record<string, string>;
  engines: { node: string };
  scripts: Record<string, string>;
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

// Vercel and CI run `build`, so what it checks is what `bun dot check` does,
// and the site is built only after (VERSION_CONTROL.md §15.3).
test("build and dev run the scripts that check history before Next.js starts", () => {
  expect(manifest.scripts.build).toBe("bun scripts/build.ts");
  expect(manifest.scripts.dev).toBe("bun scripts/dev.ts");
});

// `next dev` leaves route types for whichever branch ran it in `.next/dev/types`,
// which tsconfig.json includes, and `next typegen` does not refresh them.
test("typecheck clears the types a development server left, then makes them again", () => {
  const { typecheck = "" } = manifest.scripts;
  expect(typecheck.indexOf("rm -rf .next/dev/types")).toBe(0);
  expect(typecheck.indexOf("next typegen")).toBeGreaterThan(0);
});

// A test that fits Bun's 5 s on one machine can miss it on a slower one, as a
// test that builds the site did in CI (ARCHITECTURE.md §18.4).
test("test gives every test 30 s, so that none depends on a fast machine", () => {
  expect(manifest.scripts.test).toBe("bun test --timeout 30000");
});
