// What the site serves at HEAD, as far as H2 needs it (VERSION_CONTROL.md
// §8.4): the names in `src/app/` and `public/`, read from HEAD's tree like
// everything else, so the check sees exactly what was committed. The check
// trusts only what it can read: anything else Next.js or Vercel could take
// addresses from fails it.
import type { Violation } from "./problems";
import { unsafe } from "./problems";
import { isId } from "./text";
import type { Entry, ReadTree } from "./tree";
import { isBlob, isTree, listTree } from "./tree";
import { byCodeUnits } from "./wellformed";

/** A folder's entries by name: a folder, or null for a file. */
export interface Folder {
  readonly entries: ReadonlyMap<string, Folder | null>;
}

export interface Site {
  /** `src/app/`, whole, if it is a folder. */
  app?: Folder;
  /** The names at the top of `public/`. */
  public: readonly string[];
  /**
   * What the check cannot read that could serve addresses: other places
   * Next.js or Vercel take routes from, and links or submodules where the
   * site's files go.
   */
  unread: readonly Unread[];
}

export interface Unread {
  path: string;
  why: "elsewhere" | "link";
}

/**
 * Where else Next.js and Vercel take addresses from, at the top of the
 * repository and in `src/`: the other app and pages folders, which Next.js
 * would read beside or instead of `src/app/`; a proxy, or middleware as it
 * was called, which can answer any address; Vercel's `api/` folder of
 * functions; and Vercel's configuration, in whichever language, which can
 * rewrite and redirect. Intercepting routes in `src/app/` are found as it is
 * read.
 */
const ELSEWHERE = {
  root: /^(?:api|app|pages|(?:middleware|proxy|vercel)\..+)$/u,
  src: /^(?:pages|(?:proxy|middleware)\..+)$/u,
};

/** Reads `src/app/` and the top of `public/` from a commit's root tree. */
export async function readSite(
  readTree: ReadTree,
  root: Uint8Array
): Promise<Site> {
  const unread: Unread[] = [];
  const top = listTree(root);
  for (const { name } of top) {
    if (ELSEWHERE.root.test(name)) {
      unread.push({ path: name, why: "elsewhere" });
    }
  }
  const src = folderIn(top, "src", "", unread);
  const inSrc = src ? listTree(await readTree(src)) : [];
  for (const { name } of inSrc) {
    if (ELSEWHERE.src.test(name)) {
      unread.push({ path: `src/${name}`, why: "elsewhere" });
    }
  }
  const app = folderIn(inSrc, "app", "src/", unread);
  const pub = folderIn(top, "public", "", unread);
  return {
    app: app ? await readFolder(readTree, app, "src/app", unread) : undefined,
    public: pub ? listTree(await readTree(pub)).map((e) => e.name) : [],
    unread: unread.sort((a, b) => byCodeUnits(a.path, b.path)),
  };
}

/**
 * The SHA of a folder in a listing, if it is one. Anything else under its
 * name, such as a link, could hold routes the check cannot see.
 */
function folderIn(
  listed: readonly { entry: Entry; name: string }[],
  name: string,
  under: string,
  unread: Unread[]
): string | undefined {
  const entry = listed.find((e) => e.name === name)?.entry;
  if (entry && !isTree(entry)) {
    unread.push({ path: `${under}${name}`, why: "link" });
  }
  return entry && isTree(entry) ? entry.sha : undefined;
}

async function readFolder(
  readTree: ReadTree,
  sha: string,
  path: string,
  unread: Unread[]
): Promise<Folder> {
  const listed = listTree(await readTree(sha));
  const entries = await Promise.all(
    listed.map(
      async ({ entry, name }): Promise<[string, Folder | null]> => [
        name,
        isTree(entry)
          ? await readFolder(readTree, entry.sha, `${path}/${name}`, unread)
          : null,
      ]
    )
  );
  for (const { entry, name } of listed) {
    // A link or a submodule: what it holds is not in this tree.
    if (!(isTree(entry) || (isBlob(entry) && entry.mode !== LINK))) {
      unread.push({ path: `${path}/${name}`, why: "link" });
    }
    // An intercepting route, which answers another route's address.
    if (isTree(entry) && INTERCEPTING.test(name)) {
      unread.push({ path: `${path}/${name}`, why: "elsewhere" });
    }
  }
  return { entries: new Map(entries) };
}

const LINK = "120000";

/** `(.)name`, `(..)name`, `(..)(..)name` or `(...)name`. */
const INTERCEPTING = /^\(\.{1,3}\)/u;

/**
 * H2: no address the site serves, other than dot pages and their assets,
 * has a first segment that matches the id pattern, and nothing the check
 * cannot read could serve one.
 */
export function routeProblems(site: Site): Violation[] {
  const found = site.unread.map(unsafe.unread);
  found.push(
    ...site.public
      .filter(isId)
      .map((name) => unsafe.route(`public/${name}`, name))
  );
  for (const { child, grouped, name, path } of site.app
    ? lookThrough(site.app, "src/app")
    : []) {
    if (child && name === DOT_ROUTE) {
      found.push(...dotRoute(child, path));
      continue;
    }
    // A dynamic folder serves any address, including every dot's own.
    if (child && DYNAMIC.test(name)) {
      found.push(unsafe.dynamicRoute(path));
      continue;
    }
    const served = child ? [name] : metadataServes(name, !grouped);
    for (const segment of served.filter(isId)) {
      found.push(unsafe.route(path, segment));
    }
  }
  return found;
}

/** The dot route and the asset route inside it (ARCHITECTURE.md §13.1). */
const DOT_ROUTE = "[id]";
/** `[name]`, `[...name]` or `[[...name]]`: a folder that serves any address. */
const DYNAMIC = /^\[.+\]$/u;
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
 * `@name` adds no segment, so its entries are read in its place, marked
 * `grouped`, and a private folder `_name` serves nothing.
 */
function* lookThrough(
  folder: Folder,
  path: string,
  grouped = false
): Generator<{
  child: Folder | null;
  grouped: boolean;
  name: string;
  path: string;
}> {
  for (const [name, child] of folder.entries) {
    const at = `${path}/${name}`;
    if (child && (isGroup(name) || name.startsWith("@"))) {
      yield* lookThrough(child, at, true);
    } else if (!(child && name.startsWith("_"))) {
      yield { child, grouped, name, path: at };
    }
  }
}

function isGroup(name: string): boolean {
  return name.startsWith("(") && name.endsWith(")");
}

/** Next.js's default page extensions, which its metadata files also use. */
const CODE = ["js", "jsx", "ts", "tsx"];

/**
 * A route handler, which serves its folder's address, in any language:
 * Next.js also runs experimental Go handlers, `route.go`.
 */
const ROUTE_FILE = /^route\./u;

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
 * none for any other file. `root` means directly in `src/app`, not in a
 * folder, route group or slot. A static file keeps its name. A generated
 * image drops its extension. In a route group or slot Next.js adds a suffix
 * to either, such as `/icon-1a2b3c`, which leaves it just as id-like. A
 * generated sitemap serves `sitemap.xml` or, with `generateSitemaps`, the
 * folder `sitemap/`. Robots, the manifest and the favicon are metadata only
 * at the root.
 */
export function metadataServes(name: string, root: boolean): string[] {
  const dot = name.lastIndexOf(".");
  const stem = name.slice(0, dot);
  const ext = name.slice(dot + 1);
  const code = dot !== -1 && CODE.includes(ext);
  if (root && name === "favicon.ico") {
    return [name];
  }
  if (root && stem === "robots" && (code || ext === "txt")) {
    return ["robots.txt"];
  }
  if (
    root &&
    stem === "manifest" &&
    (ext === "json" || ext === "webmanifest")
  ) {
    return [name];
  }
  if (root && stem === "manifest" && code) {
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
