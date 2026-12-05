// Seeded random histories: dots written, moved and removed, bundles
// appearing and dissolving, files and folders swapping names and ids
// repeating, in combinations no one would think to write. The same seed
// gives the same history on any machine.
import { createHash } from "node:crypto";
import type { TestRepo } from "./repo";
import { COMMIT_INTERVAL, createRepo, FIRST_COMMIT_TIME } from "./repo";

const FOLDERS = ["dots", "dots/a", "dots/a/b", "dots/c"];
const NAMES = ["a", "b", "c", "index"];
const ASSETS = ["p.png", "x/q.svg"];
const TEXTS = [
  "---\ntitle: One\n---\nOne\n",
  "---\ntitle: Two\n---\nTwo\n",
  "---\r\ntitle: One\r\n---\r\nOne\r\n",
  "No frontmatter\n",
];

/** Numbers in [0, 1), the same for the same seed on any machine. */
function generator(seed: number): () => number {
  let count = 0;
  return () => {
    count += 1;
    const digest = createHash("sha256").update(`${seed}:${count}`).digest();
    return digest.readUInt32BE(0) / 2 ** 32;
  };
}

/** `data` in Git's fast-import format: a byte count, then the bytes. */
const data = (text: string) => `data ${Buffer.byteLength(text)}\n${text}\n`;

/**
 * A repository of `commits` random commits after a first one. The files
 * live in memory, and one `git fast-import` writes the whole history.
 */
export function randomHistory(seed: number, commits: number): TestRepo {
  const next = generator(seed);
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(next() * items.length)] as T;

  /** Every file, by path: the tree of the commit being made. */
  const files = new Map<string, string>([["README.md", "Start\n"]]);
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
          files.set(`${to}${file.slice(from.length)}`, files.get(file) ?? "");
          files.delete(file);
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
  ];

  let stream = "";
  for (let i = 0; i <= commits; i += 1) {
    if (i > 0) {
      for (let n = 1 + Math.floor(next() * 3); n > 0; n -= 1) {
        pick(operations)();
      }
    }
    const time = FIRST_COMMIT_TIME + i * COMMIT_INTERVAL;
    stream += "commit refs/heads/main\n";
    stream += `committer Test Author <author@example.com> ${time} +0000\n`;
    stream += data(i === 0 ? "chore: start\n" : `chore: step ${i}\n`);
    stream += "deleteall\n";
    for (const [path, content] of files) {
      stream += `M 100644 inline ${path}\n${data(content)}`;
    }
  }
  const repo = createRepo();
  repo.git(["fast-import", "--quiet"], stream);
  return repo;
}
