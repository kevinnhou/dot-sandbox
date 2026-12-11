// The working tree under `dots/`, read as Git would record it. A file is in it
// when Git would stage it (VERSION_CONTROL.md §5, "Working tree"), and what is
// in it is laid out by the same dot and bundle rules as a commit's tree. The
// authoring commands and the development preview both read it here, so they
// cannot disagree with each other or with the history check about which files
// there are and which dot each belongs to.
import type { Stats } from "node:fs";
import { lstat } from "node:fs/promises";
import { join } from "node:path";
import type { Change } from "@/lib/history/facts";
import type { Git } from "@/lib/history/git";
import { TREE_MODE } from "@/lib/history/tree";
import type { Dot } from "@/lib/history/tree-dots";
import { DOTS, parentOf, TreeDots } from "@/lib/history/tree-dots";
import { byCodeUnits, WellFormedness } from "@/lib/history/wellformed";

/**
 * The paths under `dots/` that `git ls-files` gives for these options, from
 * the top of the working tree. Git is the one that says which files count:
 * what it ignores, by `.gitignore`, `.git/info/exclude` or the author's own
 * ignore file, is not in the working tree, and no file name is special.
 */
async function listed(git: Git, selection: string[]): Promise<string[]> {
  const { stdout } = await git.run([
    "ls-files",
    ...selection,
    "--full-name",
    "-z",
    "--",
    `:(top,literal)${DOTS}`,
  ]);
  return stdout.split("\0").filter(Boolean);
}

/**
 * Whether Git looks at a file's execute bit: `core.fileMode`, which is on
 * unless the repository turns it off, as it must on a file system with no such
 * bit. When it is off, Git records every new file as `100644`.
 */
async function readsExecuteBit(git: Git): Promise<boolean> {
  const { stdout } = await git.run(
    ["config", "--type=bool", "--get", "core.fileMode"],
    [0, 1]
  );
  return stdout.trim() !== "false";
}

/** The owner's execute bit of a file's mode, as a unit: `0o100`. */
const OWNER_EXECUTE = 0o100;

/**
 * The mode Git would record for a file on disk: a link is `120000`, and a
 * regular file is `100644`, or `100755` where Git reads the execute bit and the
 * file has it set.
 */
function modeOf(file: Stats, executable: boolean): string {
  if (!file.isFile()) {
    return "120000";
  }
  // The owner's execute bit, read by arithmetic as the engine reads a mode.
  return executable && Math.floor(file.mode / OWNER_EXECUTE) % 2 === 1
    ? "100755"
    : "100644";
}

/** What is at a path, a link not followed, or nothing. */
async function statOf(path: string): Promise<Stats | undefined> {
  try {
    return await lstat(path);
  } catch (error) {
    // `ENOTDIR`: something above it is now a file.
    const { code } = error as NodeJS.ErrnoException;
    if (code !== "ENOENT" && code !== "ENOTDIR") {
      throw error;
    }
  }
}

/**
 * The files on disk at the paths Git lists under `dots/`. The names are Git's,
 * and the disk is asked only what is at each: a disk may find a file by a name
 * it does not list it under (macOS keeps an accented name in either of two
 * Unicode forms, and may ignore letter case), while a commit holds Git's name.
 *
 * A listed path has no file when it was deleted, when a folder now stands in
 * its place or when a folder above it is now a file or a link, which Git does
 * not look inside.
 */
async function onDisk(root: string, paths: readonly string[]) {
  const folders = new Map<string, Promise<boolean>>();
  const isFolder = (path: string): Promise<boolean> => {
    const known =
      folders.get(path) ??
      (async () =>
        (path === DOTS || (await isFolder(parentOf(path)))) &&
        ((await statOf(join(root, path)))?.isDirectory() ?? false))();
    folders.set(path, known);
    return known;
  };
  const found = await Promise.all(
    paths.map(async (path) => {
      // `dots` itself is listed when it is a file or a link, and holds no dot.
      if (!(path.startsWith(`${DOTS}/`) && (await isFolder(parentOf(path))))) {
        return [];
      }
      const file = await statOf(join(root, path));
      return file && !file.isDirectory() ? [{ file, path }] : [];
    })
  );
  return found.flat();
}

export async function readWorkingTree(root: string, git: Git) {
  const [tracked, untracked, executable] = await Promise.all([
    listed(git, ["--cached"]),
    listed(git, ["--others", "--exclude-standard"]),
    readsExecuteBit(git),
  ]);
  // A path in conflict is listed once for each side.
  const stageable = [...new Set([...tracked, ...untracked])].sort(byCodeUnits);
  // The paths serve as object names here. Only layout and modes are read, so
  // file content and object hashes are unnecessary.
  const entries = new Map<string, string>();
  for (const { file, path } of await onDisk(root, stageable)) {
    entries.set(path, modeOf(file, executable));
    for (
      let folder = parentOf(path);
      folder !== DOTS;
      folder = parentOf(folder)
    ) {
      entries.set(folder, TREE_MODE);
    }
  }
  const changes: Change[] = [...entries].map(([path, mode]) => ({
    from: null,
    path,
    to: { mode, sha: path },
  }));
  const tree = new TreeDots();
  const delta = tree.apply(changes);
  return {
    /** Every dot whose path gives this id: more than one when the id is claimed twice (W5). */
    candidates: (id: string): Dot[] =>
      [...tree.pathsOf(id)]
        .sort(byCodeUnits)
        .flatMap((path) => tree.dot(path) ?? []),
    ids: delta.ids,
    layoutProblems() {
      const check = new WellFormedness(tree);
      check.update(delta);
      return check.current();
    },
    /** The paths the index holds, those deleted from disk since included. */
    tracked: new Set(tracked),
  };
}
