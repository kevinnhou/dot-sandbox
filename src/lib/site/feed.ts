// The RSS feed (ARCHITECTURE.md §13.5): one item for each of the latest
// moments, from what the build exported. Titles use the dots' titles as they
// are now, a dot taken off the site is named by its id, and an item says what
// the moment did the way its page does.
import type { Diff } from "@/lib/history/moments";
import type { Change, Reader, Ref } from "./dot-page";
import { show } from "./dot-page";
import { excerpt } from "./excerpt";
import type { MomentPage } from "./moment-pages";
import { momentPageOf } from "./moment-pages";

/** How many moments the feed holds; the timeline keeps the rest. Not final. */
export const FEED_LIMIT = 50;

const NAMES = { dot: "New", revise: "Revised", revisit: "Revisited" };

const ESCAPES: Record<string, string> = {
  '"': "&quot;",
  "&": "&amp;",
  "'": "&apos;",
  "<": "&lt;",
  ">": "&gt;",
};
const xml = (text: string) => text.replace(/["&'<>]/gu, (c) => ESCAPES[c]);

const label = ({ id, title }: Ref) => title ?? id;

function diffHtml(diff: Diff): string {
  return excerpt(diff)
    .map(({ op, text }) => {
      const body = xml(text);
      if (op === "ins") {
        return `<ins>${body}</ins>`;
      }
      return op === "del" ? `<del>${body}</del>` : body;
    })
    .join("");
}

function changeHtml({ ref, change }: { change?: Change; ref: Ref }): string {
  const lines = change
    ? [
        ...(change.birth ? [] : change.fields).map(
          ({ from, name, to }) => `${name}: ${show(from)} → ${show(to)}`
        ),
        ...change.assets.map(({ op, path }) => `${op} ${path}`),
      ]
    : [];
  return [
    `<h3>${xml(label(ref))}</h3>`,
    ...(lines.length > 0
      ? [`<ul>${lines.map((l) => `<li>${xml(l)}</li>`).join("")}</ul>`]
      : []),
    ...(change?.diff ? [`<p>${diffHtml(change.diff)}</p>`] : []),
  ].join("");
}

/** What an item holds: the reason, what was looked at again, then each dot. */
function contentOf(moment: MomentPage, origin: string): string {
  const checked = moment.checked.map(label).join(", ");
  return [
    ...(moment.reason ? [`<p><em>${xml(moment.reason)}</em></p>`] : []),
    ...(checked === "" ? [] : [`<p>Looked again at ${xml(checked)}</p>`]),
    ...moment.deferred.map(
      ({ ref, until }) =>
        `<p>Put off looking again at ${xml(label(ref))} until ${until}</p>`
    ),
    ...moment.dots.map(changeHtml),
    `<p><a href="${origin}/-/moment/${moment.sha}">The whole moment</a></p>`,
  ].join("");
}

const titleOf = (moment: MomentPage) => {
  const names = moment.dots.map(({ ref }) => label(ref)).join(", ");
  return names === "" ? NAMES[moment.type] : `${NAMES[moment.type]}: ${names}`;
};

/** The feed as XML, newest first, with addresses made whole by `origin`. */
export async function feedOf(reader: Reader, origin: string): Promise<string> {
  const { moments } = await reader.history();
  const latest = [...moments]
    .reverse()
    .sort((a, b) => b.at - a.at)
    .slice(0, FEED_LIMIT);
  const pages = await Promise.all(
    latest.map(({ sha }) => momentPageOf(reader, sha))
  );
  const items = latest.flatMap((moment, at) => {
    const page = pages[at];
    return page
      ? [
          `<item><title>${xml(titleOf(page))}</title>` +
            `<link>${origin}/-/moment/${moment.sha}</link>` +
            `<guid isPermaLink="false">${moment.sha}</guid>` +
            `<pubDate>${new Date(moment.at * 1000).toUTCString()}</pubDate>` +
            `<description>${xml(contentOf(page, origin))}</description></item>`,
        ]
      : [];
  });
  const built = latest[0]
    ? `<lastBuildDate>${new Date(latest[0].at * 1000).toUTCString()}</lastBuildDate>`
    : "";
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<rss version="2.0"><channel><title>[dot]</title><link>${origin}/</link>` +
    `<description>Writing, and how it changed.</description>${built}` +
    `${items.join("")}</channel></rss>\n`
  );
}
