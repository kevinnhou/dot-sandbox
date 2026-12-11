// A copy of this project's site, in a repository of its own whose history is
// the test's, so that the real build can run on it: `bun scripts/build.ts`
// checks that history and builds the site from it (ROADMAP.md Phase 7). The
// site's code is copied from this working tree and committed first, because
// the rules read it from HEAD, as they do in the real repository. Nothing of
// this repository's own dots or history comes along (Principle 9).
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Tree } from "./import";
import type { TestRepo } from "./repo";
import { createRepo, PROJECT } from "./repo";

/** What the site is made of, from the project's root. */
const SITE = [
  ".gitattributes",
  ".gitignore",
  "bunfig.toml",
  "next.config.ts",
  "package.json",
  "scripts",
  "src",
  "tsconfig.json",
];

/** The id a dot's path gives, as VERSION_CONTROL.md §5 reads it. */
function idOf(path: string): string | undefined {
  const parts = path.split("/");
  const name = parts.at(-1) ?? "";
  if (parts.length > 2 && parts.at(-2) !== "dots" && name === "index.mdx") {
    return parts.at(-2);
  }
  return name.endsWith(".mdx") && name !== "index.mdx"
    ? name.slice(0, -".mdx".length)
    : undefined;
}

/**
 * Where the sites are made: inside this project, so that each finds the
 * project's `node_modules` by looking upward, and Next.js takes the project
 * as the root it may compile from, which a link to it from elsewhere is not.
 * It is ignored by Git.
 */
const SITES = join(PROJECT, ".test-sites");

/**
 * A repository with the site, then these dots in a commit of their own (none
 * if there are none).
 */
export function siteRepo(dots: Tree = {}): TestRepo {
  const repo = createRepo({ parent: SITES });
  for (const path of SITE) {
    cpSync(join(PROJECT, path), join(repo.dir, path), { recursive: true });
  }
  // Next.js ignores a lockfile outside the repository it builds, and then
  // cannot find `node_modules` in the project above; its own advice is to name
  // the root. That is the only way the site tested differs from this one.
  const config = join(repo.dir, "next.config.ts");
  writeFileSync(
    config,
    readFileSync(config, "utf8").replace(
      "turbopack: {",
      `turbopack: {\n    root: ${JSON.stringify(PROJECT)},`
    )
  );
  repo.commit("feat: the site\n");
  const ids = new Set<string>();
  for (const [path, file] of Object.entries(dots)) {
    repo.write(path, typeof file === "string" ? file : "");
    const id = idOf(path);
    if (id) {
      ids.add(id);
    }
  }
  if (ids.size > 0) {
    repo.commit(
      `dot: Dots\n\n${[...ids].map((id) => `Dot: ${id}`).join("\n")}\n`
    );
  }
  return repo;
}
