// What the site serves at HEAD, as far as H2 needs it (VERSION_CONTROL.md
// §8.4): the names in `src/app/` and `public/`, read from HEAD's tree like
// everything else, so the check sees exactly what was committed.
import type { Violation } from "./problems";
import { unsafe } from "./problems";
import { isId } from "./text";
import type { ReadTree } from "./tree";
import { entryIn, isTree, listTree } from "./tree";

/** A folder's entries by name: a folder, or null for anything else. */
export interface Folder {
  readonly entries: ReadonlyMap<string, Folder | null>;
}

export interface Site {
  /** `src/app/`, whole, if it is a folder. */
  app?: Folder;
  /** The names at the top of `public/`. */
  public: readonly string[];
}

/** Reads `src/app/` and the top of `public/` from a commit's root tree. */
export async function readSite(
  readTree: ReadTree,
  root: Uint8Array
): Promise<Site> {
  const src = folderIn(root, "src");
  const app = src && folderIn(await readTree(src), "app");
  const pub = folderIn(root, "public");
  return {
    app: app ? await readFolder(readTree, app) : undefined,
    public: pub ? listTree(await readTree(pub)).map((e) => e.name) : [],
  };
}

function folderIn(tree: Uint8Array, name: string): string | undefined {
  const entry = entryIn(tree, name);
  return entry && isTree(entry) ? entry.sha : undefined;
}

async function readFolder(readTree: ReadTree, sha: string): Promise<Folder> {
  const listed = listTree(await readTree(sha));
  const entries = await Promise.all(
    listed.map(
      async ({ entry, name }): Promise<[string, Folder | null]> => [
        name,
        isTree(entry) ? await readFolder(readTree, entry.sha) : null,
      ]
    )
  );
  return { entries: new Map(entries) };
}

/**
 * H2: no address the site serves, other than dot pages and their assets,
 * has a first segment that matches the id pattern.
 */
export function routeProblems(site: Site): Violation[] {
  const found = site.public
    .filter(isId)
    .map((name) => unsafe.route(`public/${name}`, name));
  for (const { child, name, path } of site.app
    ? lookThrough(site.app, "src/app")
    : []) {
    if (child && name === DOT_ROUTE) {
      found.push(...dotRoute(child, path));
      continue;
    }
    const served = child ? [name] : metadataServes(name, true);
    for (const segment of served.filter(isId)) {
      found.push(unsafe.route(path, segment));
    }
  }
  return found;
}

/** The dot route and the asset route inside it (ARCHITECTURE.md §13.1). */
const DOT_ROUTE = "[id]";
const ASSET_ROUTE = "[...path]";

/**
 * Inside the dot route, only its page and the asset route may serve an
 * address: anything else would sit among a dot's assets.
 */
function dotRoute(folder: Folder, path: string): Violation[] {
  const found: Violation[] = [];
  for (const { child, name, path: at } of lookThrough(folder, path)) {
    const serves = child
      ? name !== ASSET_ROUTE
      : ROUTE_FILE.test(name) || metadataServes(name, false).length > 0;
    if (serves) {
      found.push(unsafe.dotRoute(at));
    }
  }
  return found;
}

/**
 * A folder's entries as URLs see them: a route group `(name)` or a slot
 * `@name` adds no segment, so its entries are read in its place, and a
 * private folder `_name` serves nothing.
 */
function* lookThrough(
  folder: Folder,
  path: string
): Generator<{ child: Folder | null; name: string; path: string }> {
  for (const [name, child] of folder.entries) {
    const at = `${path}/${name}`;
    if (child && (isGroup(name) || name.startsWith("@"))) {
      yield* lookThrough(child, at);
    } else if (!(child && name.startsWith("_"))) {
      yield { child, name, path: at };
    }
  }
}

function isGroup(name: string): boolean {
  return name.startsWith("(") && name.endsWith(")");
}

/** Next.js's default page extensions, which its metadata files also use. */
const CODE = ["js", "jsx", "ts", "tsx"];

/** A route handler, which serves its folder's address. */
const ROUTE_FILE = /^route\.(?:js|jsx|ts|tsx)$/u;

/** Static images each metadata image may be, by its name (§19). */
const IMAGES: Record<string, readonly string[]> = {
  "apple-icon": ["jpg", "jpeg", "png"],
  icon: ["ico", "jpg", "jpeg", "png", "svg"],
  "opengraph-image": ["jpg", "jpeg", "png", "gif"],
  "twitter-image": ["jpg", "jpeg", "png", "gif"],
};
const IMAGE = /^(?<image>icon|apple-icon|opengraph-image|twitter-image)\d?$/u;

/**
 * The first segments a metadata file serves, as Next.js names them (§19), or
 * none for any other file. A static file keeps its name. A generated image
 * drops its extension; in a route group or slot Next.js adds a suffix, such
 * as `/icon-1a2b3c`, which is just as id-like. A generated sitemap serves
 * `sitemap.xml` or, with `generateSitemaps`, the folder `sitemap/`. Robots,
 * the manifest and the favicon are metadata only at the top of the app.
 */
export function metadataServes(name: string, top: boolean): string[] {
  const dot = name.lastIndexOf(".");
  const stem = name.slice(0, dot);
  const ext = name.slice(dot + 1);
  const code = dot !== -1 && CODE.includes(ext);
  if (top && name === "favicon.ico") {
    return [name];
  }
  if (top && stem === "robots" && (code || ext === "txt")) {
    return ["robots.txt"];
  }
  if (top && stem === "manifest" && (ext === "json" || ext === "webmanifest")) {
    return [name];
  }
  if (top && stem === "manifest" && code) {
    return ["manifest.webmanifest"];
  }
  if (stem === "sitemap" && (ext === "xml" || code)) {
    return code ? ["sitemap.xml", "sitemap"] : [name];
  }
  const image = IMAGE.exec(stem)?.groups?.image;
  if (image && IMAGES[image]?.includes(ext)) {
    return [name];
  }
  return image && code ? [stem] : [];
}
