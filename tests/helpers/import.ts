// Histories written straight into Git with one `git fast-import`, without a
// working tree: names that differ only in case, modes, symbolic links and
// names that are not UTF-8 all go in exactly as given, on any file system.
import type { TestRepo } from "./repo";
import { COMMIT_INTERVAL, createRepo, FIRST_COMMIT_TIME } from "./repo";

/**
 * A file's content, or its content and mode, such as "100755" or "120000",
 * or a submodule's commit.
 */
export type File =
  | string
  | { content: string; mode: string }
  | { submodule: string };

/**
 * A commit's whole tree, by path. A path in double quotes is passed to
 * fast-import as it is, so octal escapes such as `"dots/\\377.mdx"` give
 * names that are not UTF-8.
 */
export type Tree = Readonly<Record<string, File>>;

export interface ImportedCommit {
  files: Tree;
  message: string;
}

/** `data` in fast-import's format: a byte count, then the bytes. */
const data = (text: string) => `data ${Buffer.byteLength(text)}\n${text}\n`;

/**
 * fast-import's stream for commits on `main`, dated as TestRepo dates them.
 * `after` is the number of commits already on `main`, which these follow.
 */
export function importStream(
  commits: readonly ImportedCommit[],
  after = 0
): string {
  let stream = "";
  commits.forEach(({ files, message }, i) => {
    const time = FIRST_COMMIT_TIME + (after + i) * COMMIT_INTERVAL;
    stream += "commit refs/heads/main\n";
    stream += `committer Test Author <author@example.com> ${time} +0000\n`;
    stream += data(message);
    if (i === 0 && after > 0) {
      stream += "from refs/heads/main^0\n";
    }
    stream += "deleteall\n";
    for (const [path, file] of Object.entries(files)) {
      if (typeof file === "string") {
        stream += `M 100644 inline ${path}\n${data(file)}`;
      } else if ("submodule" in file) {
        stream += `M 160000 ${file.submodule} ${path}\n`;
      } else {
        stream += `M ${file.mode} inline ${path}\n${data(file.content)}`;
      }
    }
  });
  return stream;
}

/** A new repository holding these commits, oldest first, on `main`. */
export function importHistory(commits: readonly ImportedCommit[]): TestRepo {
  const repo = createRepo();
  repo.git(["fast-import", "--quiet"], importStream(commits));
  return repo;
}

/** Adds commits, oldest first, after those already on `main`. */
export function appendHistory(
  repo: TestRepo,
  commits: readonly ImportedCommit[]
): void {
  const after = Number(repo.git(["rev-list", "--count", "main"]).trim());
  repo.git(["fast-import", "--quiet"], importStream(commits, after));
}
