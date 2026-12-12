// What the site shows of the dots at HEAD (ARCHITECTURE.md §15.1, §16): the
// build writes each dot's text, as `parse` reads it, and each file of a
// bundle, as the commit holds them, and pages read only that. The site then
// shows exactly what the checks passed, however the working tree has changed
// since, and a page never reads Git (§16.1).
//
//   .generated/content/index.json            every dot, with its files
//   .generated/content/dots/<id>.json        one dot's frontmatter and body
//   .generated/content/files/<id>/<path>     one file of a bundle, as committed
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { analyse } from "@/lib/content/body";
import { linkedDots } from "@/lib/content/links";
import type { Extraction } from "@/lib/history/extract";
import type { Dot } from "@/lib/history/fold";
import type { Git } from "@/lib/history/git";
import type { JsonObject } from "@/lib/history/parse";
import { requireObject } from "@/lib/history/repository";
import { byCodeUnits } from "@/lib/history/wellformed";

/** One dot as pages read it. */
export interface Entry {
  /** The paths of the files in its bundle but `index.mdx`; none for a single file. */
  assets: string[];
  body: string;
  /** The line of the dot's file that its body starts on. */
  bodyLine: number;
  bundle: boolean;
  frontmatter: JsonObject;
  id: string;
  /** From the repository root: `dots/two-paths`. */
  path: string;
}

/** A dot as the index holds it: what a page needs to know of every dot. */
export interface Summary {
  assets: string[];
  bundle: boolean;
  /** As `parse` read it, so a title, an edge or a status needs no other file. */
  frontmatter: JsonObject;
  /** The dots its body links to (`linkedDots`). */
  links: string[];
}

/** Every dot, with what a page needs to know before it reads one. */
export interface Index {
  dots: Record<string, Summary>;
}

export const CONTENT = "content";
export const INDEX = "index.json";
export const DOTS = "dots";
export const FILES = "files";

/**
 * Writes the dots at HEAD to `dir`, replacing what it held. The snapshot is
 * of a chain that keeps every rule, so every dot's text parses.
 */
export async function writeContent(
  dir: string,
  git: Git,
  { texts }: Pick<Extraction, "texts">,
  snapshot: ReadonlyMap<string, Dot>
): Promise<void> {
  const next = `${dir}.next`;
  await rm(next, { force: true, recursive: true });
  await mkdir(join(next, DOTS), { recursive: true });
  const index: Index = { dots: {} };
  const known = (id: string) => {
    const dot = snapshot.get(id);
    return dot && { assets: new Set(dot.assets.keys()) };
  };
  const objects = git.objects();
  try {
    for (const [id, dot] of [...snapshot].sort(([a], [b]) =>
      byCodeUnits(a, b)
    )) {
      const parsed = texts.get(dot.text)?.parsed;
      if (!parsed?.ok) {
        throw new Error(`${dot.path} does not parse, so it cannot be shown.`);
      }
      const assets = [...dot.assets.keys()].sort(byCodeUnits);
      index.dots[id] = {
        assets,
        bundle: dot.bundle,
        frontmatter: parsed.frontmatter,
        links: linkedDots(
          analyse(parsed.body, parsed.bodyLine).links.map(({ url }) => url),
          { bundle: dot.bundle, id },
          known
        ),
      };
      const entry: Entry = {
        assets,
        body: parsed.body,
        bodyLine: parsed.bodyLine,
        bundle: dot.bundle,
        frontmatter: parsed.frontmatter,
        id,
        path: dot.path,
      };
      // biome-ignore lint/performance/noAwaitInLoops: one dot's files at a time
      await writeFile(join(next, DOTS, `${id}.json`), JSON.stringify(entry));
      for (const [path, sha] of dot.assets) {
        const target = inside(join(next, FILES, id), path);
        // biome-ignore lint/performance/noAwaitInLoops: one object at a time through one process
        const data = await requireObject(
          objects,
          sha,
          "blob",
          `${dot.path}/${path}`
        );
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, data);
      }
    }
  } finally {
    await objects.close();
  }
  await writeFile(join(next, INDEX), JSON.stringify(index));
  await rm(dir, { force: true, recursive: true });
  await rename(next, dir);
}

/** A path under `base`, which a name in a bundle can never leave. */
export function inside(base: string, path: string): string {
  const target = resolve(base, path);
  if (!target.startsWith(`${resolve(base)}${sep}`)) {
    throw new Error(`${path} would be written outside ${base}.`);
  }
  return target;
}
