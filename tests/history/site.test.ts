// H2 (VERSION_CONTROL.md §8.4): no address the site serves, other than dot
// pages and their assets, could be a dot's.
import { describe, expect, test } from "bun:test";
import { isMetadataRouteFile } from "next/dist/lib/metadata/is-metadata-route";
import { check } from "@/lib/history/check";
import { metadataServes } from "@/lib/history/site";
import type { Tree } from "../helpers/import";
import { importHistory } from "../helpers/import";
import { extractFrom } from "../helpers/oracle";
import { createRepo } from "../helpers/repo";

const DOT = { "dots/a.mdx": "---\ntitle: A\n---\nA\n" };

/** The site as ARCHITECTURE.md §13.1 plans it, and every safe way to grow. */
const SAFE_SITE: Tree = {
  "public/-/notes.txt": "",
  "public/favicon.ico": "",
  "public/robots.txt": "",
  "src/app/(site)/-/about/page.tsx": "",
  "src/app/-/moment/[sha]/page.tsx": "",
  "src/app/-/timeline/page.tsx": "",
  "src/app/@modal/default.tsx": "",
  "src/app/[id]/[...path]/route.ts": "",
  "src/app/[id]/_parts/aside.tsx": "",
  "src/app/[id]/layout.tsx": "",
  "src/app/[id]/loading.tsx": "",
  "src/app/[id]/not-found.tsx": "",
  "src/app/[id]/page.tsx": "",
  "src/app/_lib/helpers.ts": "",
  "src/app/favicon.ico": "",
  "src/app/feed.xml/route.ts": "",
  "src/app/globals.css": "",
  "src/app/icon.svg": "",
  "src/app/layout.tsx": "",
  "src/app/manifest.ts": "",
  "src/app/not-found.tsx": "",
  "src/app/opengraph-image.png": "",
  "src/app/opengraph-image.alt.txt": "",
  "src/app/page.tsx": "",
  "src/app/robots.ts": "",
  "src/app/sitemap.xml": "",
};

/** The problems in a history of the site, then a dot, with their rules. */
async function routeProblems(files: Tree): Promise<string[]> {
  using repo = importHistory([
    { files, message: "feat: the site\n" },
    { files: { ...DOT, ...files }, message: "dot: A\n\nDot: a\n" },
  ]);
  return check(await extractFrom(repo)).problems.map(
    (p) => `${p.rule} ${p.problem}`
  );
}

describe("H2", () => {
  test("accepts the planned site: pages under /-/, files with a dot, the dot route", async () => {
    expect(await routeProblems(SAFE_SITE)).toEqual([]);
  });

  test("rejects a top-level folder or file that serves an id-like address", async () => {
    expect(
      await routeProblems({
        ...SAFE_SITE,
        "public/files/a.txt": "",
        "public/plain": "",
        "src/app/(group)/blog/page.tsx": "",
        "src/app/(group)/opengraph-image.tsx": "",
        "src/app/@slot/elsewhere/page.tsx": "",
        "src/app/about/page.tsx": "",
        "src/app/apple-icon2.tsx": "",
        "src/app/icon.tsx": "",
        "src/app/sitemap.ts": "",
      })
    ).toEqual([
      "H2 `public/files` serves `/files`, an address a dot could have.",
      "H2 `public/plain` serves `/plain`, an address a dot could have.",
      "H2 `src/app/(group)/blog` serves `/blog`, an address a dot could have.",
      "H2 `src/app/(group)/opengraph-image.tsx` serves `/opengraph-image`, an address a dot could have.",
      "H2 `src/app/@slot/elsewhere` serves `/elsewhere`, an address a dot could have.",
      "H2 `src/app/about` serves `/about`, an address a dot could have.",
      "H2 `src/app/apple-icon2.tsx` serves `/apple-icon2`, an address a dot could have.",
      "H2 `src/app/icon.tsx` serves `/icon`, an address a dot could have.",
      "H2 `src/app/sitemap.ts` serves `/sitemap`, an address a dot could have.",
    ]);
  });

  test("rejects anything in the dot route but its page and asset route", async () => {
    expect(
      await routeProblems({
        ...SAFE_SITE,
        "src/app/[id]/(more)/extra/page.tsx": "",
        "src/app/[id]/icon.png": "",
        "src/app/[id]/opengraph-image.tsx": "",
        "src/app/[id]/route.ts": "",
        "src/app/[id]/sitemap.ts": "",
      })
    ).toEqual([
      "H2 `src/app/[id]/(more)/extra` serves an address among every dot's assets.",
      "H2 `src/app/[id]/icon.png` serves an address among every dot's assets.",
      "H2 `src/app/[id]/opengraph-image.tsx` serves an address among every dot's assets.",
      "H2 `src/app/[id]/route.ts` serves an address among every dot's assets.",
      "H2 `src/app/[id]/sitemap.ts` serves an address among every dot's assets.",
    ]);
  });

  test("rejects anywhere else Next.js or Vercel take addresses from, and links it cannot read", async () => {
    const SUBMODULE = { submodule: "a".repeat(40) };
    const LINK = { content: "../elsewhere", mode: "120000" };
    expect(
      await routeProblems({
        ...SAFE_SITE,
        "app/-/page.tsx": "",
        "middleware.js": "",
        "pages/-/x.tsx": "",
        "proxy.ts": "",
        "src/app/(.)blog/page.tsx": "",
        "src/app/-/(..)(..)x/page.tsx": "",
        "src/app/-/linked": LINK,
        "src/app/-/vendored": SUBMODULE,
        "src/app/[id]/route.go": "",
        "src/pages/-/x.tsx": "",
        "src/proxy.ts": "",
        "vercel.json": "{}",
      })
    ).toEqual([
      "H2 `app` can give the site addresses, and the route check does not read it.",
      "H2 `middleware.js` can give the site addresses, and the route check does not read it.",
      "H2 `pages` can give the site addresses, and the route check does not read it.",
      "H2 `proxy.ts` can give the site addresses, and the route check does not read it.",
      "H2 `src/app/(.)blog` can give the site addresses, and the route check does not read it.",
      "H2 `src/app/-/(..)(..)x` can give the site addresses, and the route check does not read it.",
      "H2 `src/app/-/linked` is a link or a submodule, so what it serves cannot be checked.",
      "H2 `src/app/-/vendored` is a link or a submodule, so what it serves cannot be checked.",
      "H2 `src/pages` can give the site addresses, and the route check does not read it.",
      "H2 `src/proxy.ts` can give the site addresses, and the route check does not read it.",
      "H2 `vercel.json` can give the site addresses, and the route check does not read it.",
      "H2 `src/app/[id]/route.go` serves an address among every dot's assets.",
    ]);
    expect(await routeProblems({ public: LINK, "src/app": LINK })).toEqual([
      "H2 `public` is a link or a submodule, so what it serves cannot be checked.",
      "H2 `src/app` is a link or a submodule, so what it serves cannot be checked.",
    ]);
  });

  test("accepts a folder that only starts like a route group, read as an ordinary folder", async () => {
    expect(
      await routeProblems({ ...SAFE_SITE, "src/app/(odd/notes/page.tsx": "" })
    ).toEqual([]);
  });

  test("reads HEAD as committed, not earlier commits or the working tree", async () => {
    using repo = createRepo();
    repo.write("src/app/about/page.tsx", "");
    repo.commit("feat: an about page\n");
    repo.remove("src/app/about");
    repo.write("src/app/-/about/page.tsx", "");
    repo.commit("fix: move the about page under /-/\n");
    repo.write("src/app/later/page.tsx", "");
    expect(check(await extractFrom(repo)).problems).toEqual([]);
  });

  test("names the commit at HEAD", async () => {
    using repo = importHistory([
      { files: { "src/app/about/page.tsx": "" }, message: "feat: about\n" },
    ]);
    const [problem] = check(await extractFrom(repo)).problems;
    expect([problem?.commit, problem?.subject]).toEqual([
      repo.sha(),
      "feat: about",
    ]);
  });
});

describe("metadata files", () => {
  // Every pairing of the names and extensions Next.js treats specially, and
  // some it does not.
  const stems = [
    "apple-icon",
    "apple-icon1",
    "favicon",
    "icon",
    "icon1",
    "icon12",
    "icon-x",
    "layout",
    "manifest",
    "opengraph-image",
    "opengraph-image9",
    "page",
    "robots",
    "route",
    "sitemap",
    "twitter-image",
  ];
  const extensions = [
    "css",
    "gif",
    "ico",
    "jpeg",
    "jpg",
    "js",
    "json",
    "jsx",
    "mdx",
    "png",
    "svg",
    "ts",
    "tsx",
    "txt",
    "webmanifest",
    "xml",
  ];
  const names = [
    ...stems.flatMap((stem) => extensions.map((ext) => `${stem}.${ext}`)),
    "opengraph-image.alt.txt",
    "icon",
  ];

  test("are the ones Next.js treats as metadata, at the top and in a folder", () => {
    const pages = ["tsx", "ts", "jsx", "js"];
    const differ = names.flatMap((name) =>
      [true, false].flatMap((top) => {
        const ours = metadataServes(name, top).length > 0;
        const next = isMetadataRouteFile(
          top ? `/${name}` : `/[id]/${name}`,
          pages,
          true
        );
        return ours === next ? [] : [`${top ? "/" : "/[id]/"}${name}`];
      })
    );
    expect(differ).toEqual([]);
  });

  test("keep their name when static and drop the extension when generated", () => {
    expect(metadataServes("icon.svg", true)).toEqual(["icon.svg"]);
    expect(metadataServes("icon.tsx", true)).toEqual(["icon"]);
    expect(metadataServes("robots.ts", true)).toEqual(["robots.txt"]);
    expect(metadataServes("manifest.ts", true)).toEqual([
      "manifest.webmanifest",
    ]);
    expect(metadataServes("sitemap.ts", false)).toEqual([
      "sitemap.xml",
      "sitemap",
    ]);
    expect(metadataServes("layout.tsx", true)).toEqual([]);
  });
});
