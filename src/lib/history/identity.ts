// What the readers are, for the caches (VERSION_CONTROL.md §13). A cache file
// records the identity of the readers that filled it, and a file made by any
// other is discarded whole. The identity is a digest of the readers' own
// source and of the installed versions of the packages they use, so that no
// edit can go unseen, whatever inputs a test holds: an edit to a reader, a
// comment included, empties the caches once, which costs time and nothing
// else. `PARSER_VERSION` stays the record of the changes made on purpose.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const SOURCE = /\.tsx?$/u;

/** This folder: the history engine's source, which is also its own reader. */
export const HISTORY_SOURCE = import.meta.dirname;

/**
 * A digest of every source file in `folders` (by name and bytes) and of the
 * installed version of each of `packages`, found as Node finds them, in the
 * `node_modules` nearest above the first folder. Undefined where that cannot
 * be known: a folder without source, as when the engine is bundled for
 * another runtime, or a package that is not installed.
 */
export function identityOf(
  folders: readonly string[],
  packages: readonly string[]
): string | undefined {
  const hash = createHash("sha1");
  try {
    for (const folder of folders) {
      const files = readdirSync(folder).filter((name) => SOURCE.test(name));
      if (files.length === 0) {
        return;
      }
      for (const name of files.sort()) {
        hash.update(`${basename(folder)}/${name}\0`);
        hash.update(readFileSync(join(folder, name)));
        hash.update("\0");
      }
    }
    for (const name of packages) {
      const version = installedVersion(name, folders[0] ?? ".");
      if (version === undefined) {
        return;
      }
      hash.update(`${name}@${version}\0`);
    }
  } catch {
    return;
  }
  return hash.digest("hex");
}

/** The version of a package, from the nearest `node_modules` above `from`. */
function installedVersion(name: string, from: string): string | undefined {
  for (let dir = from; ; dir = dirname(dir)) {
    const file = join(dir, "node_modules", name, "package.json");
    if (existsSync(file)) {
      const { version } = JSON.parse(readFileSync(file, "utf8")) as {
        version?: unknown;
      };
      return typeof version === "string" ? version : undefined;
    }
    if (dirname(dir) === dir) {
      return;
    }
  }
}

let known: { value: string | undefined } | undefined;

/**
 * The identity of the history readers: the source of this folder, which holds
 * parse, normalisation, edge extraction and fact extraction, and the `yaml`
 * and `diff` they read with. Computed once.
 */
export function readersIdentity(): string | undefined {
  known ??= { value: identityOf([HISTORY_SOURCE], ["yaml", "diff"]) };
  return known.value;
}
