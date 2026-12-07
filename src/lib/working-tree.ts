// The working tree under `dots/`, read as Git would record it. A file is in it
// when Git would stage it (VERSION_CONTROL.md §5, "Working tree"), and what is
// in it is laid out by the same dot and bundle rules as a commit's tree. The
// authoring commands and the development preview both read it here, so they
// cannot disagree with each other or with the history check about which files
// there are and which dot each belongs to.
import type { Dirent } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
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
async function modeOf(file: Dirent, path: string, executable: boolean) {
  if (!file.isFile()) {
    return "120000";
  }
  if (!executable) {
    return "100644";
  }
  // The owner's execute bit, read by arithmetic as the engine reads a mode.
  const { mode } = await lstat(path);
  return Math.floor(mode / OWNER_EXECUTE) % 2 === 1 ? "100755" : "100644";
}

/** Every file, link and folder on disk under `dots/`, none followed. */
async function onDisk(root: string) {
  const directory = join(root, DOTS);
  return await lstat(directory)
    .then((stat) =>
      stat.isDirectory()
        ? readdir(directory, { recursive: true, withFileTypes: true })
        : []
    )
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        return [];
      }
      throw error;
    });
}

export async function readWorkingTree(root: string, git: Git) {
  const [files, tracked, untracked, executable] = await Promise.all([
    onDisk(root),
    listed(git, ["--cached"]),
    listed(git, ["--others", "--exclude-standard"]),
    readsExecuteBit(git),
  ]);
  const stageable = new Set([...tracked, ...untracked]);
  const staged = files
    .filter((file) => !file.isDirectory())
    .map((file) => ({
      file,
      path: relative(root, join(file.parentPath, file.name))
        .split(sep)
        .join("/"),
    }))
    .filter(({ path }) => stageable.has(path));
  const modes = await Promise.all(
    staged.map(({ file, path }) => modeOf(file, join(root, path), executable))
  );
  // The paths serve as object names here. Only layout and modes are read, so
  // file content and object hashes are unnecessary.
  const entries = new Map<string, string>();
  for (const [index, { path }] of staged.entries()) {
    entries.set(path, modes[index] ?? "100644");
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
