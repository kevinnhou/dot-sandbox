// Where a page gets its dots (ARCHITECTURE.md §15.1). In a build, from what the
// build exported after it had checked them (`content.ts`). In development, from
// the working tree as it is, so that a dot being written shows at once, before
// it is committed, and is checked as the build would check it.
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { analyse } from "@/lib/content/body";
import { bodyViolations, frontmatterViolations } from "@/lib/content/check";
import type { Dots } from "@/lib/content/links";
import { GENERATED } from "@/lib/history/history";
import { parse } from "@/lib/history/parse";
import { components } from "@/mdx/components";
import type { Entry, Index } from "./content";
import { CONTENT, DOTS, FILES, INDEX, inside } from "./content";

export interface Source {
  /** Every file of every bundle, for the routes that serve them. */
  assets: () => Promise<{ id: string; path: string }[]>;
  /** What a body's addresses are checked against: the dots there are. */
  dots: () => Promise<Dots>;
  /** A dot by its id; undefined if there is none. */
  entry: (id: string) => Promise<Entry | undefined>;
  /** A file of a bundle; undefined if there is none. */
  file: (id: string, path: string) => Promise<Uint8Array | undefined>;
  ids: () => Promise<string[]>;
}

const registered = new Set(Object.keys(components));

/** The source for this process: the working tree while developing. */
export function site(root = process.cwd()): Source {
  return process.env.NODE_ENV === "development"
    ? workingTree(root)
    : exported(root);
}

/** What the build exported, read once. */
export function exported(root: string): Source {
  const dir = join(root, GENERATED, CONTENT);
  let index: Promise<Index> | undefined;
  const read = () => {
    index ??= readFile(join(dir, INDEX), "utf8").then(
      (text) => JSON.parse(text) as Index,
      () => {
        throw new Error(
          "There is no exported content: run `bun run build`, which checks the dots and writes it."
        );
      }
    );
    return index;
  };
  const dots: Source["dots"] = async () => {
    const { dots: known } = await read();
    return (id) => {
      const dot = Object.hasOwn(known, id) ? known[id] : undefined;
      return dot && { assets: new Set(dot.assets) };
    };
  };
  return {
    assets: async () =>
      Object.entries((await read()).dots).flatMap(([id, { assets }]) =>
        assets.map((path) => ({ id, path }))
      ),
    dots,
    entry: async (id) =>
      Object.hasOwn((await read()).dots, id)
        ? (JSON.parse(
            await readFile(join(dir, DOTS, `${id}.json`), "utf8")
          ) as Entry)
        : undefined,
    file: async (id, path) => {
      const known = (await read()).dots;
      if (!(Object.hasOwn(known, id) && known[id]?.assets.includes(path))) {
        return;
      }
      return await readFile(inside(join(dir, FILES, id), path));
    },
    ids: async () => Object.keys((await read()).dots),
  };
}

/** A dot found in the working tree: where it is, and what is beside it. */
interface Found {
  assets: string[];
  bundle: boolean;
  /** The absolute path of its text. */
  file: string;
  /** The absolute path of its folder, for a bundle. */
  folder?: string;
  /** From the root: `dots/two-paths`. */
  path: string;
}

/**
 * The dots under `dots/` as they are on disk, found as VERSION_CONTROL.md §5
 * finds them: a folder with an `index.mdx` is one dot, and every other `.mdx`
 * file is one.
 */
async function scan(root: string): Promise<Map<string, Found>> {
  const found = new Map<string, Found>();
  const walk = async (folder: string): Promise<void> => {
    const entries = await readdir(folder, { withFileTypes: true }).catch(
      () => []
    );
    const isBundle =
      folder !== join(root, DOTS) &&
      entries.some((e) => e.isFile() && e.name === "index.mdx");
    if (isBundle) {
      const id = folder.slice(folder.lastIndexOf("/") + 1);
      const files = (
        await readdir(folder, { recursive: true, withFileTypes: true })
      )
        .filter((e) => e.isFile())
        .map((e) => relative(folder, join(e.parentPath, e.name)));
      found.set(id, {
        assets: files.filter((name) => name !== "index.mdx").sort(),
        bundle: true,
        file: join(folder, "index.mdx"),
        folder,
        path: relative(root, folder),
      });
      return;
    }
    for (const entry of entries) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        // biome-ignore lint/performance/noAwaitInLoops: one folder at a time keeps the order stable
        await walk(path);
      } else if (entry.name.endsWith(".mdx")) {
        found.set(entry.name.slice(0, -".mdx".length), {
          assets: [],
          bundle: false,
          file: path,
          path: relative(root, path),
        });
      }
    }
  };
  await walk(join(root, DOTS));
  return found;
}

/**
 * The working tree, read each time it is asked, and checked as the build
 * would check it: a dot that breaks a content rule is an error here, saying
 * which, rather than a page that hides it.
 */
export function workingTree(root: string): Source {
  const dots: Source["dots"] = async () => {
    const known = await scan(root);
    return (id) => {
      const dot = known.get(id);
      return dot && { assets: new Set(dot.assets) };
    };
  };
  return {
    assets: async () =>
      [...(await scan(root))].flatMap(([id, { assets }]) =>
        assets.map((path) => ({ id, path }))
      ),
    dots,
    entry: async (id) => {
      const known = await scan(root);
      const dot = known.get(id);
      if (!dot) {
        return;
      }
      const parsed = parse(await readFile(dot.file));
      if (!parsed.ok) {
        throw new Error(`${dot.path}: ${parsed.problem}`);
      }
      const entry: Entry = {
        assets: dot.assets,
        body: parsed.body,
        bodyLine: parsed.bodyLine,
        bundle: dot.bundle,
        frontmatter: parsed.frontmatter,
        id,
        path: dot.path,
      };
      const lookup: Dots = (other) => {
        const near = known.get(other);
        return near && { assets: new Set(near.assets) };
      };
      const problems = [
        ...frontmatterViolations(entry, entry.frontmatter),
        ...bodyViolations(
          entry,
          analyse(entry.body, entry.bodyLine),
          lookup,
          registered
        ),
      ];
      if (problems.length > 0) {
        throw new Error(
          problems
            .map(
              ({ fix, problem, rule }) => `${rule}  ${problem}\n    Fix: ${fix}`
            )
            .join("\n\n")
        );
      }
      return entry;
    },
    file: async (id, path) => {
      const dot = (await scan(root)).get(id);
      if (!(dot?.folder && dot.assets.includes(path))) {
        return;
      }
      return await readFile(inside(dot.folder, path));
    },
    ids: async () => [...(await scan(root)).keys()],
  };
}
