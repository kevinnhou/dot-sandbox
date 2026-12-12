// What an address in a dot's body names (ARCHITECTURE.md §2.6, §15.3 C2): a
// dot, a file in a dot's bundle, or something that is not the site's to
// check. The check reads the addresses as they are written; the compiler
// then turns each relative one into the address the build serves it at.
import { code } from "@/lib/history/problems";
import { isId } from "@/lib/history/text";

/** What C2 needs to know of a dot at HEAD: the files of its bundle. */
export interface Target {
  /** Every path in the bundle but `index.mdx`; empty for a single file. */
  assets: ReadonlySet<string>;
}

/** The dot at HEAD with an id, if there is one. */
export type Dots = (id: string) => Target | undefined;

/** The dot a body is in. */
export interface Own {
  /** Whether it is a bundle: a folder with an `index.mdx`. */
  bundle: boolean;
  id: string;
}

export type Resolved =
  /** The address the page links to, which differs from the one written only when it was relative. */
  | { address: string }
  /** Why it names nothing that exists, in plain words. */
  | { problem: string };

/** A scheme such as `https:` or `mailto:`. */
const SCHEME = /^[a-z][a-z0-9+.-]*:/iu;
const SUFFIX = /[?#]/u;

/**
 * Where an address goes. Only an address on the site that could be a dot's is
 * checked: by H2 that is one whose first segment is an id, and a relative
 * address, which belongs to the bundle it is written in.
 */
export function resolve(url: string, own: Own, dots: Dots): Resolved {
  const cut = url.search(SUFFIX);
  const path = cut === -1 ? url : url.slice(0, cut);
  const suffix = cut === -1 ? "" : url.slice(cut);
  // Another site, a fragment or query on this page, or nothing at all.
  if (path === "" || SCHEME.test(url) || url.startsWith("//")) {
    return { address: url };
  }
  const absolute = path.startsWith("/");
  const segments = path.slice(absolute ? 1 : 0).split("/");
  // `a/` and `a` are the same address: a trailing slash redirects.
  if (segments.at(-1) === "" && segments.length > 1) {
    segments.pop();
  }
  const named = segments.map(decode);
  if (named.includes(undefined)) {
    return { problem: `${code(url)} is not a well-formed address` };
  }
  const parts = named as string[];
  return absolute
    ? absolutely(url, parts, dots)
    : relatively(url, parts, suffix, own, dots);
}

function absolutely(url: string, parts: string[], dots: Dots): Resolved {
  const [first = "", ...rest] = parts;
  // The homepage, a page under `/-/` and a file such as `/feed.xml` cannot be a dot's (H2).
  if (!isId(first)) {
    return { address: url };
  }
  const dot = dots(first);
  if (!dot) {
    return {
      problem: `${code(url)} goes to ${code(first)}, which is not a dot`,
    };
  }
  if (rest.length === 0) {
    return { address: url };
  }
  const file = within(rest);
  return file !== undefined && dot.assets.has(file)
    ? { address: url }
    : {
        problem: `${code(url)} names no file in the bundle of ${code(first)}`,
      };
}

function relatively(
  url: string,
  parts: string[],
  suffix: string,
  own: Own,
  dots: Dots
): Resolved {
  if (!own.bundle) {
    return {
      problem: `${code(url)} is a relative address, but ${code(own.id)} is a single file with nothing beside it to name`,
    };
  }
  const file = within(parts);
  if (file === undefined) {
    return { problem: `${code(url)} leaves the bundle of ${code(own.id)}` };
  }
  if (!dots(own.id)?.assets.has(file)) {
    return {
      problem: `${code(url)} names no file in the bundle of ${code(own.id)}`,
    };
  }
  const served = file.split("/").map(encodeURIComponent).join("/");
  return { address: `/${own.id}/${served}${suffix}` };
}

/**
 * The path a list of segments names, with `.` and `..` read as a browser
 * reads them; undefined if it leaves the folder it starts in.
 */
function within(parts: readonly string[]): string | undefined {
  const kept: string[] = [];
  for (const part of parts) {
    if (part === "..") {
      if (kept.pop() === undefined) {
        return;
      }
    } else if (part !== ".") {
      kept.push(part);
    }
  }
  return kept.join("/");
}

function decode(segment: string): string | undefined {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
}

/**
 * The dots a body links to, by id, each once, in the order they are first
 * linked: the dots its page refers to, which is what a backlink is made from
 * (ARCHITECTURE.md §13.3). A link to a file in a bundle, or to the dot's own
 * page, refers to no other dot, and an address that is not a dot's names none.
 */
export function linkedDots(
  urls: readonly string[],
  own: Own,
  dots: Dots
): string[] {
  const found = new Set<string>();
  for (const url of urls) {
    const resolved = resolve(url, own, dots);
    if ("problem" in resolved || !resolved.address.startsWith("/")) {
      continue;
    }
    const path = resolved.address.slice(1).split(SUFFIX)[0] ?? "";
    const segments = path.split("/").filter((segment) => segment !== "");
    const id = segments.length === 1 ? decode(segments[0] ?? "") : undefined;
    if (id !== undefined && id !== own.id && dots(id)) {
      found.add(id);
    }
  }
  return [...found];
}
