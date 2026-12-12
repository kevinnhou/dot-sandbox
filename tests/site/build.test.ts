// The build (VERSION_CONTROL.md §15.3, ROADMAP.md Phase 7): `bun scripts/build.ts`
// reaches the verdict `bun dot check` does, and only then builds the site. These
// run it on a copy of this project's site, in a repository of each test's own.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TestRepo } from "../helpers/repo";
import { cloneRepo } from "../helpers/repo";
import { siteRepo } from "../helpers/site";

const SLOW = 120_000;
const H1_DOT_A = /<h1[^>]*>Dot A<\/h1>/u;
const H1_DOT_C = /<h1[^>]*>Dot C<\/h1>/u;
const ANY_H1 = /<h1[ >]/gu;
const H2_TOP = /<h2[^>]*>Top<\/h2>/u;
const PLAIN_B = /<span[^>]*>b<\/span>/u;
const TILE = /<a class="stack"[^>]*? href="\/(?<id>[^"]+)"/gu;
const ROW = /<span class="t"><a href="\/(?<id>[^"]+)"/gu;
const VERDICT = /^Checked HEAD, 2 commits and 3 dots: no problems\./u;

/** The addresses a site has whatever its dots are. */
const NOT_DOTS = new Set([
  "/",
  "/_global-error",
  "/_not-found",
  "/favicon.ico",
  "/feed.xml",
]);

const thought = (title: string, body: string, extra = "") =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n${extra}---\n${body}\n`;

/** Runs the build in a site's folder, and gives how it ended. */
function build(repo: TestRepo, env: Record<string, string> = {}) {
  const result = spawnSync("bun", ["scripts/build.ts"], {
    cwd: repo.dir,
    encoding: "utf8",
    env: { ...repo.env, ...env },
  });
  return {
    code: result.status,
    stderr: result.stderr,
    stdout: result.stdout,
  };
}

const at = (repo: TestRepo, ...path: string[]) => join(repo.dir, ...path);
const app = (repo: TestRepo, file: string) =>
  at(repo, ".next", "server", "app", file);

describe("the build", () => {
  test(
    "gives every dot a page at /<id> and every file of a bundle an address at /<id>/<path>",
    () => {
      using repo = siteRepo({
        "dots/a.mdx": thought("Dot A", "# Top\n\nSee [b](/b), and *this*."),
        "dots/folder/b/index.mdx": thought("Dot B", "![pic](pic.svg)"),
        "dots/folder/b/pic.svg": "<svg>one</svg>\n",
        // A title and no text, which capturing a thought may leave.
        "dots/c.mdx":
          "---\nkind: thought\ntitle: Dot C\nborn: 2026-01-01\n---\n",
      });
      const { code, stdout } = build(repo);
      expect(code).toBe(0);
      // The verdict, with the findings totals, comes before Next.js starts.
      expect(stdout).toMatch(VERDICT);
      const page = readFileSync(app(repo, "a.html"), "utf8");
      expect(page).toMatch(H1_DOT_A);
      expect(page).toContain('<a href="/b">b</a>');
      // The page's title is its one h1, so the body's own heading sits below it.
      expect(page.match(ANY_H1)).toHaveLength(1);
      expect(page).toMatch(H2_TOP);
      expect(page).toContain("<title>Dot A · [dot]</title>");
      expect(page).toContain('type="application/rss+xml"');
      expect(readFileSync(app(repo, "c.html"), "utf8")).toMatch(H1_DOT_C);
      // A relative address becomes the one the file is served at.
      expect(readFileSync(app(repo, "b.html"), "utf8")).toContain(
        '<img src="/b/pic.svg" alt="pic"/>'
      );
      expect(readFileSync(app(repo, "b/pic.svg.body"), "utf8")).toBe(
        "<svg>one</svg>\n"
      );
      expect(readFileSync(app(repo, "b/pic.svg.meta"), "utf8")).toContain(
        "image/svg+xml"
      );
      // Nothing is served at a folder's name, and only what exists is prerendered.
      expect(existsSync(app(repo, "folder.html"))).toBe(false);
      const manifest = JSON.parse(
        readFileSync(at(repo, ".next", "prerender-manifest.json"), "utf8")
      ) as {
        dynamicRoutes: Record<string, { fallback: unknown }>;
        routes: Record<string, unknown>;
      };
      expect(
        Object.keys(manifest.routes).filter(
          (route) => !(NOT_DOTS.has(route) || route.startsWith("/-/"))
        )
      ).toEqual(["/a", "/b", "/b/pic.svg", "/c"]);
      // An address that is nothing is a 404 in the site's own look, which has no dark theme.
      const missing = readFileSync(app(repo, "_not-found.html"), "utf8");
      expect(missing).toContain("There is nothing here");
      expect(missing).not.toContain("prefers-color-scheme");
      // The feed is written once, and a page says where it is.
      expect(readFileSync(app(repo, "feed.xml.body"), "utf8")).toContain(
        "<rss"
      );
      // The timeline, and a page for the one moment, which are under `/-/`.
      const moment = repo.sha("HEAD");
      expect(readFileSync(app(repo, "-/timeline.html"), "utf8")).toContain(
        `href="/-/moment/${moment}"`
      );
      expect(
        readFileSync(app(repo, `-/moment/${moment}.html`), "utf8")
      ).toContain('href="/a"');
      // `dynamicParams = false`: an address that is not one of them is a 404 without running code.
      expect(manifest.dynamicRoutes["/[id]"].fallback).toBe(false);
      expect(manifest.dynamicRoutes["/[id]/[...path]"].fallback).toBe(false);
    },
    SLOW
  );

  test(
    "shows the id of a dot taken off the site as plain text, with no page or link (§9.2)",
    () => {
      using repo = siteRepo({
        "dots/a.mdx": thought("Dot A", "Stays."),
        "dots/b.mdx": thought("Dot B", "Goes."),
      });
      repo.remove("dots/b.mdx");
      const removal = repo.commit("chore: take b off the site\n");
      repo.write(
        "vcs/overrides.json",
        JSON.stringify([{ commit: removal, note: "Published by mistake." }])
      );
      repo.commit("chore: override the removal\n");
      const { code } = build(repo);
      expect(code).toBe(0);
      // It was born with a, so a's history names it; it is text, and nothing links to it.
      const page = readFileSync(app(repo, "a.html"), "utf8");
      expect(page).toContain("Changed together with");
      expect(page).toMatch(PLAIN_B);
      expect(page).not.toContain('href="/b"');
      expect(existsSync(app(repo, "b.html"))).toBe(false);
    },
    SLOW
  );

  test(
    "draws each group of the homepage with exactly its dots, in the same order, in both drawings (§13.2)",
    () => {
      using repo = siteRepo({
        "dots/a.mdx": thought("Dot A", "Root.", "investigates: Where\n"),
        "dots/b.mdx": thought("Dot B", "One.", "continues: [a]\n"),
        "dots/c.mdx": thought("Dot C", "Two.", "continues: [a]\n"),
        "dots/d.mdx": thought("Dot D", "Under b.", "continues: [b]\n"),
        "dots/e.mdx": thought("Dot E", "Alone."),
      });
      expect(build(repo).code).toBe(0);
      const page = readFileSync(app(repo, "index.html"), "utf8");
      const [, rest = ""] = page.split('class="view-stacks');
      const [both = "", after = ""] = rest.split('class="view-timeline');
      // The dots in no group of their own follow the groups in each drawing.
      const [stacks = ""] = both.split("On their own");
      const [timeline = ""] = after.split("On their own");
      const ids = (html: string, pattern: RegExp) =>
        [...html.matchAll(pattern)].map((m) => m.groups?.id);
      const drawn = ids(stacks, TILE);
      expect(drawn).toEqual(["a", "b", "d", "c"]);
      expect(ids(timeline, ROW)).toEqual(drawn);
      // The dot in no group of its own is gathered after them, once.
      expect(ids(page, TILE).filter((id) => id === "e")).toEqual(["e"]);
    },
    SLOW
  );

  test(
    "builds a site with no dots at all",
    () => {
      using repo = siteRepo();
      const { code, stdout } = build(repo);
      expect(code).toBe(0);
      expect(stdout).toContain("no problems");
      expect(existsSync(app(repo, "index.html"))).toBe(true);
      expect(existsSync(app(repo, "a.html"))).toBe(false);
    },
    SLOW
  );
});

describe("a build that is refused", () => {
  /** What was left behind: the build must leave no page or file of a history it refused. */
  const nothingBuilt = (repo: TestRepo) => {
    expect(existsSync(at(repo, ".generated"))).toBe(false);
    expect(existsSync(at(repo, ".next", "server"))).toBe(false);
  };

  test("stops before Next.js starts, and says why, on frontmatter, a broken link and disallowed MDX", () => {
    const cases: [string, string, string][] = [
      [
        "C1",
        thought("A", "Text.", "confidence: high\n"),
        "In `dots/a.mdx`, `confidence` should be a number.",
      ],
      [
        "C2",
        thought("A", "See [it](/nowhere)."),
        "In `dots/a.mdx` at line 6, column 5, `/nowhere` goes to `nowhere`, which is not a dot.",
      ],
      [
        "C3",
        thought("A", 'import X from "y"'),
        "In `dots/a.mdx` at line 6, column 1, it has an `import` or `export`; dot files have neither.",
      ],
    ];
    for (const [rule, file, says] of cases) {
      using repo = siteRepo({ "dots/a.mdx": file });
      const { code, stderr, stdout } = build(repo);
      expect([rule, code]).toEqual([rule, 1]);
      expect(stderr).toContain("The build is stopped");
      expect(stderr).toContain(`${rule} (ARCHITECTURE.md §15.3)  ${says}`);
      expect(stdout).not.toContain("Next.js");
      nothingBuilt(repo);
    }
  });

  test("stops on a history that breaks a rule, and removes what an earlier build wrote", () => {
    using repo = siteRepo({ "dots/a.mdx": thought("A", "Text.") });
    expect(build(repo).code).toBe(0);
    expect(existsSync(at(repo, ".generated", "history.json"))).toBe(true);
    repo.write("dots/a.mdx", thought("A", "Changed."));
    repo.commit("revise: A\n\nDot: a\n");
    const { code, stderr } = build(repo);
    expect(code).toBe(1);
    expect(stderr).toContain("R4 (§8.2)  This revise gives no reason.");
    expect(existsSync(at(repo, ".generated"))).toBe(false);
  });

  test("stops on a clone that is shallow when it cannot fetch the rest, and says what to do", () => {
    using source = siteRepo({ "dots/a.mdx": thought("A", "Text.") });
    using clone = cloneRepo(source.dir, { depth: 1 });
    // The fallback is off: no place to fetch from, as outside Vercel.
    const { code, stderr } = build(clone);
    expect(code).toBe(1);
    expect(stderr).toContain("incomplete history: this is a shallow clone");
    expect(stderr).toContain("git fetch --unshallow");
    nothingBuilt(clone);
  });

  test("stops when the Node on the path is not the line package.json names", () => {
    using repo = siteRepo();
    using other = siteRepo();
    const fake = at(other, "fake-node");
    mkdirSync(fake);
    writeFileSync(join(fake, "node"), "#!/bin/sh\necho v20.1.2\n", {
      mode: 0o755,
    });
    const { code, stderr } = build(repo, {
      PATH: `${fake}:${process.env.PATH}`,
    });
    expect(code).toBe(1);
    expect(stderr).toContain(
      "package.json names Node 26.x, but `node` is v20.1.2."
    );
    nothingBuilt(repo);
  });
});
