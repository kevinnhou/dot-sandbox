// What the readers are, for the caches (VERSION_CONTROL.md §13). A cache file
// records the identity of the readers that filled it, and a file made by any
// other is discarded whole. The identity is a digest of the readers' own
// source and of the installed versions of the packages they use, and of all
// those depend on, so that no change can go unseen, whatever inputs a test holds: an edit to a reader, a
// comment included, empties the caches once, which costs time and nothing
// else. `PARSER_VERSION` stays the record of the changes made on purpose.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { byCodeUnits } from "./wellformed";

const SOURCE = /\.tsx?$/u;

/** This folder: the history engine's source, which is also its own reader. */
export const HISTORY_SOURCE = import.meta.dirname;

/**
 * A digest of every source file in `folders` (by name and bytes) and of the
 * installed version of each of `packages`, found from the first folder, and of
 * every package each depends on. Undefined where that cannot be known: a
 * folder without source, as when the engine is bundled for another runtime, or
 * a package that is needed and not installed.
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
    const versions = installed(packages, folders[0] ?? ".");
    if (versions === undefined) {
      return;
    }
    hash.update(versions.join("\0"));
  } catch {
    return;
  }
  return hash.digest("hex");
}

interface Manifest {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  version?: unknown;
}

/**
 * Each of `packages`, and every package it depends on, as `name@version` in
 * order. What is installed is what runs, so it is read from `node_modules`
 * and not from a list kept here or from the lockfile. A peer that is not
 * installed is left out, as one may be.
 */
function installed(
  packages: readonly string[],
  from: string
): string[] | undefined {
  const versions: string[] = [];
  const seen = new Set<string>();
  const pending = packages.map((name) => ({ from, name, needed: true }));
  for (let next = pending.pop(); next; next = pending.pop()) {
    const folder = packageFolder(next.name, next.from);
    if (folder === undefined) {
      if (next.needed) {
        return;
      }
      continue;
    }
    if (seen.has(folder)) {
      continue;
    }
    seen.add(folder);
    const { dependencies, peerDependencies, version } = JSON.parse(
      readFileSync(join(folder, "package.json"), "utf8")
    ) as Manifest;
    if (typeof version !== "string") {
      return;
    }
    versions.push(`${next.name}@${version}`);
    for (const [wanted, needed] of [
      [dependencies, true],
      [peerDependencies, false],
    ] as const) {
      for (const name of Object.keys(wanted ?? {})) {
        pending.push({ from: folder, name, needed });
      }
    }
  }
  return versions.sort(byCodeUnits);
}

/** A package's folder, as Node finds it: in the nearest `node_modules` above. */
function packageFolder(name: string, from: string): string | undefined {
  for (let dir = from; ; dir = dirname(dir)) {
    const folder = join(dir, "node_modules", name);
    if (existsSync(join(folder, "package.json"))) {
      return realpathSync(folder);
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
