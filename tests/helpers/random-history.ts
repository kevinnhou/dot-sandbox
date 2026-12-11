// Seeded random histories: dots written, moved and removed, bundles
// appearing and dissolving, files and folders swapping names, ids repeating,
// names differing only in case, files changing mode and edges appearing,
// breaking and forming loops, in combinations no one would think to write.
// A last commit overrides about a third of the others (VERSION_CONTROL.md
// §9.1). The same seed gives the same history on any machine.
import { createHash } from "node:crypto";
import type { File, ImportedCommit } from "./import";
import { appendHistory, importHistory } from "./import";
import type { TestRepo } from "./repo";

const FOLDERS = ["dots", "dots/a", "dots/a/b", "dots/c", "dots/A"];
const NAMES = ["a", "b", "c", "index", "A"];
const ASSETS = ["p.png", "x/q.svg", "index"];
const TEXTS = [
  "---\ntitle: One\n---\nOne\n",
  "---\ntitle: Two\n---\nTwo\n",
  "---\r\ntitle: One\r\n---\r\nOne\r\n",
  "No frontmatter\n",
  "---\ntitle: Three\ncontinues: [a, b, c]\n---\nThree\n",
  "---\ntitle: Four\ncontinues: [b, c]\n---\nFour\n",
  "---\ntitle: Five\nassumes:\n  - id: a\n    quote: One\n---\nFive\n",
  "---\ntitle: Six\ncontinues: c\n---\nSix\n",
];
const MODES = ["100644", "100755", "120000"];

/** Numbers in [0, 1), the same for the same seed on any machine. */
export function generator(seed: number): () => number {
  let count = 0;
  return () => {
    count += 1;
    const digest = createHash("sha256").update(`${seed}:${count}`).digest();
    return digest.readUInt32BE(0) / 2 ** 32;
  };
}

/**
 * A repository of `commits` random commits after a first one, then one that
 * overrides some of them. The files live in memory, and `git fast-import`
 * writes the history.
 */
export function randomHistory(seed: number, commits: number): TestRepo {
  const next = generator(seed);
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(next() * items.length)] as T;

  /** Every file, by path: the tree of the commit being made. */
  const files = new Map<string, string>([["README.md", "Start\n"]]);
  /** Files whose mode is not 100644. */
  const modes = new Map<string, string>();
  const within = (path: string) =>
    [...files.keys()].filter((f) => f === path || f.startsWith(`${path}/`));
  const isFolder = (path: string) => within(path).some((f) => f !== path);
  /** Every file and folder under `dots/`, in a fixed order. */
  const paths = () =>
    [
      ...new Set(
        within("dots").flatMap((file) =>
          file
            .split("/")
            .map((_, i, parts) => parts.slice(0, i + 1).join("/"))
            .slice(1)
        )
      ),
    ].sort((a, b) => (a < b ? -1 : 1));
  /** A file can go at `path`: it is not a folder and no file is above it. */
  const writable = (path: string) =>
    !isFolder(path) &&
    path
      .split("/")
      .every(
        (_, i, parts) => i === 0 || !files.has(parts.slice(0, i).join("/"))
      );
  const write = (path: string, content: string) => {
    if (writable(path)) {
      files.set(path, content);
    }
  };
  const remove = (path: string) => {
    for (const file of within(path)) {
      files.delete(file);
      modes.delete(file);
    }
  };

  const operations = [
    () => write(`${pick(FOLDERS)}/${pick(NAMES)}.mdx`, pick(TEXTS)),
    () => {
      const bundle = `${pick(FOLDERS)}/${pick(NAMES)}`;
      write(`${bundle}/index.mdx`, pick(TEXTS));
      write(`${bundle}/${pick(ASSETS)}`, pick(["1", "2"]));
    },
    () => write(`${pick(FOLDERS)}/${pick(ASSETS)}`, pick(["1", "2"])),
    () => {
      const path = `${pick(FOLDERS)}/index.mdx`;
      if (files.has(path)) {
        files.delete(path);
      } else {
        write(path, pick(TEXTS));
      }
    },
    () => {
      const path = pick(paths());
      if (path) {
        remove(path);
      }
    },
    () => {
      const from = pick(paths());
      const to = `${pick(FOLDERS)}/${pick(NAMES)}${pick(["", ".mdx"])}`;
      if (
        from &&
        within(to).length === 0 &&
        writable(to) &&
        !`${to}/`.startsWith(`${from}/`)
      ) {
        for (const file of within(from)) {
          const moved = `${to}${file.slice(from.length)}`;
          files.set(moved, files.get(file) ?? "");
          files.delete(file);
          const mode = modes.get(file);
          modes.delete(file);
          if (mode) {
            modes.set(moved, mode);
          }
        }
      }
    },
    () => {
      // A file becomes a folder of the same name, or the other way round.
      const path = pick(paths());
      if (path) {
        const folder = isFolder(path);
        remove(path);
        files.set(folder ? path : `${path}/index.mdx`, pick(TEXTS));
      }
    },
    () => files.set("README.md", `${next()}\n`),
    () => {
      // A file becomes executable or a symbolic link, or ordinary again.
      const path = pick(paths().filter((p) => files.has(p)));
      const mode = pick(MODES);
      if (path && mode === "100644") {
        modes.delete(path);
      } else if (path) {
        modes.set(path, mode);
      }
    },
  ];

  const commitsMade: ImportedCommit[] = [];
  for (let i = 0; i <= commits; i += 1) {
    if (i > 0) {
      for (let n = 1 + Math.floor(next() * 3); n > 0; n -= 1) {
        pick(operations)();
      }
    }
    const tree: Record<string, File> = {};
    for (const [path, content] of files) {
      const mode = modes.get(path);
      tree[path] = mode ? { content, mode } : content;
    }
    commitsMade.push({
      files: tree,
      message: i === 0 ? "chore: start\n" : `chore: step ${i}\n`,
    });
  }
  const repo = importHistory(commitsMade);
  // Overrides name commits by SHA, so they come once the commits exist.
  const overridden = repo
    .git(["rev-list", "--reverse", "main"])
    .trim()
    .split("\n")
    .filter(() => next() < 1 / 3)
    .map((commit) => ({ commit, note: "At random." }));
  appendHistory(repo, [
    {
      files: {
        ...commitsMade.at(-1)?.files,
        "vcs/overrides.json": JSON.stringify(overridden),
      },
      message: "chore: override some commits\n",
    },
  ]);
  return repo;
}
