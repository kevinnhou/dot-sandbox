// The feed (ARCHITECTURE.md §13.5): every moment is an item, newest first, a
// moment's SHA is its identity and its page is its link, titles use the dots'
// titles as they are now, and text is escaped.
import { describe, expect, test } from "bun:test";
import { prepare } from "@/lib/build";
import { FEED_LIMIT, feedOf } from "@/lib/site/feed";
import { originOf } from "@/lib/site/origin";
import { exported } from "@/lib/site/source";
import { createRepo } from "../helpers/repo";

const dot = (title: string, body: string) =>
  `---\nkind: thought\ntitle: ${title}\nborn: 2026-01-01\n---\n${body}\n`;

const ITEM = /<item>.*?<\/item>/gsu;
const TITLE = /<title>(?<text>.*?)<\/title>/u;

describe("the feed", () => {
  test("has an item for each moment, newest first, with titles as the dots are now and the text escaped", async () => {
    using repo = createRepo();
    repo.write("dots/a.mdx", dot("A <b> & co", "One."));
    repo.write("dots/b.mdx", dot("B", "Two."));
    const born = repo.commit("dot: A and B\n\nDot: a\nDot: b\n");
    repo.write("dots/a.mdx", dot("A <b> & co", "One, and more."));
    const revised = repo.commit("revise: A\n\nIt was <thin>.\n\nDot: a\n");
    repo.remove("dots/b.mdx");
    const taken = repo.commit("chore: take b off the site\n");
    repo.write(
      "vcs/overrides.json",
      JSON.stringify([{ commit: taken, note: "Published by mistake." }])
    );
    repo.commit("chore: override the removal\n");
    await prepare(repo.dir, repo.env);
    const xml = await feedOf(exported(repo.dir), "https://example.org");
    const items = xml.match(ITEM) ?? [];
    expect(items).toHaveLength(2);
    expect(items[0]).toContain(`<guid isPermaLink="false">${revised}</guid>`);
    expect(items[0]).toContain(
      `<link>https://example.org/-/moment/${revised}</link>`
    );
    expect(items[0]).toContain("Revised: A &lt;b&gt; &amp; co");
    // The reason and the words that changed are HTML, escaped once for it and once for XML.
    expect(items[0]).toContain("It was &amp;lt;thin&amp;gt;.");
    expect(items[0]).toContain("&lt;ins&gt;");
    // b was taken off the site: its id, and not what it said.
    expect(items[1]).toContain("New: A &lt;b&gt; &amp; co, b");
    expect(items[1]).not.toContain("Two.");
    expect(items[1]).toContain(born);
    expect(xml).toContain("<pubDate>Thu, 01 Jan 2026");
    expect(xml.indexOf(revised)).toBeLessThan(xml.indexOf(born));
  });

  test("holds no more than its limit, and works with no moments", async () => {
    expect(FEED_LIMIT).toBe(50);
    const none = {
      diffs: () => Promise.resolve({}),
      history: () => Promise.resolve({ moments: [] } as never),
      index: () => Promise.resolve({ dots: {}, files: {} } as never),
    };
    const xml = await feedOf(none, "https://example.org");
    expect(xml).toContain("<channel>");
    expect(xml.match(ITEM)).toBeNull();
    expect(TITLE.exec(xml)?.groups?.text).toBe("[dot]");
  });
});

describe("the address the site is served from", () => {
  test("is the one given, else Vercel's production address, else local", () => {
    expect(originOf({ DOT_SITE_URL: "https://x.org/" })).toBe("https://x.org");
    expect(originOf({ VERCEL_PROJECT_PRODUCTION_URL: "dot.vercel.app" })).toBe(
      "https://dot.vercel.app"
    );
    expect(originOf({})).toBe("http://localhost:3000");
  });
});
