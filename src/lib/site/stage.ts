// What the stage of a dot's page draws (ARCHITECTURE.md §13.3, §13.7): the
// dot's versions, each as its words with what that version changed marked, and
// the dots around it, each with how it stands and the words to read when it is
// pointed at. Worked out once from what the build exported; nothing here reads
// Git, and no date is worked out.
import { diffWordsWithSpace } from "diff";
import type { History } from "@/lib/history/history";
import type { Diff, Id } from "@/lib/history/moments";
import type { Finding } from "@/lib/history/reviews";
import type { Index } from "./content";
import { dayNumber, longDay } from "./days";
import type { DotPage, Reader } from "./dot-page";
import type { Version } from "./versions";
import { versionsOf } from "./versions";

/** A version as the stage plays it. */
export interface StageVersion {
  abandoned: boolean;
  changed: boolean;
  confidence: number | null;
  day: string;
  headline: string;
  letGo: boolean;
  note: string;
  /** The words of the version: what it added is `ins`, what it cut `del`. */
  parts: Diff;
  sha: string;
  /** Days since 1 January 1970, to space the versions truly. */
  t: number;
  type: Version["type"];
  was: number | null;
}

/** A dot around this one: one it assumes, or one that assumes it. */
export interface StageLink {
  abandoned: boolean;
  /** This dot assumes it, rather than the other way round. */
  below: boolean;
  id: Id;
  /** The words to read when it is pointed at. */
  parts: Diff;
  /** What it says of the link, in a sentence. */
  said: string;
  /** A finding is outstanding on the link. */
  stale: boolean;
  /** How the link stands, in a few words. */
  state: string;
  /** Its latest words, from which its picture is drawn. */
  text: string;
  title: string;
}

export interface Stage {
  links: StageLink[];
  versions: StageVersion[];
}

const opOf = (added: boolean, removed: boolean): Diff[number]["op"] => {
  if (added) {
    return "ins";
  }
  return removed ? "del" : "same";
};

/** The words that differ between two texts, as the build's word diffs are. */
const asDiff = (before: string, after: string): Diff =>
  diffWordsWithSpace(before, after).map(({ added, removed, value }) => ({
    op: opOf(added, removed),
    text: value,
  }));

/** The words of a version, with what it changed marked. */
export function partsOf(version: Version): Diff {
  return version.diff ?? [{ op: "same", text: version.text }];
}

/** The versions of a dot as the stage plays them, oldest first. */
export function stageVersions(versions: readonly Version[]): StageVersion[] {
  return versions.map((v) => ({
    abandoned: v.abandoned,
    changed: v.changed,
    confidence: v.confidence,
    day: v.day,
    headline: v.headline,
    letGo: v.letGo,
    note: v.note,
    parts: partsOf(v),
    sha: v.sha,
    t: dayNumber(v.day),
    type: v.type,
    was: v.was,
  }));
}

/** What a link says of itself and how it stands, from the end of it this dot is. */
function sayOf(
  below: boolean,
  finding: Finding | undefined,
  since: string
): { said: string; state: string } {
  if (below) {
    return finding
      ? {
          said: `This idea assumes it. It has changed since ${since}, so this idea needs a re-check.`,
          state: `changed since ${since}`,
        }
      : {
          said: "This idea assumes it. It has not changed since this idea last looked.",
          state: "unchanged",
        };
  }
  return finding
    ? {
        said: "It assumes this idea, which has changed since it was last checked. It needs a re-check.",
        state: "needs a re-check",
      }
    : { said: "It assumes this idea, and is up to date.", state: "up to date" };
}

/** What a dot's abandonment adds to what is said of it. */
const goneOf = (now: Version | undefined) =>
  now?.abandoned
    ? ` Abandoned on ${longDay(now.day)}${now.reason ? `: ${now.reason}` : "."}`
    : "";

/** The finding on an `assumes` edge from `dependent` to `target`, if one is outstanding. */
const openFinding = (history: History, dependent: Id, target: Id) =>
  history.findings.find(
    (f) =>
      f.type === "assumes" &&
      f.dependent === dependent &&
      f.target === target &&
      !f.dependentWithdrawn
  );

/** A dot around this one: how the link stands and the words to read for it; none for a dot off the site. */
async function linkOf(
  reader: Reader,
  [history, index]: [History, Index],
  id: Id,
  other: Id,
  below: boolean
): Promise<StageLink | undefined> {
  const own = Object.hasOwn(index.dots, other) ? index.dots[other] : undefined;
  if (!own) {
    return;
  }
  const theirs = await versionsOf(
    reader,
    history.moments,
    other,
    own.frontmatter.kind
  );
  const now = theirs.at(-1);
  const finding = below
    ? openFinding(history, id, other)
    : openFinding(history, other, id);
  const since = finding ? longDay(finding.since.day) : "";
  // What changed in what it assumes, since this dot last looked at it.
  const baseline = finding
    ? history.moments
        .filter((m) => m.ids.includes(other))
        .findIndex((m) => m.versions[other] === finding.from)
    : -1;
  const before = theirs[baseline]?.text;
  const text = now?.text ?? "";
  const { said, state } = sayOf(below, finding, since);
  return {
    abandoned: now?.abandoned ?? false,
    below,
    id: other,
    parts:
      below && before !== undefined
        ? asDiff(before, text)
        : [{ op: "same", text }],
    said: said + goneOf(now),
    stale: finding !== undefined,
    state,
    text,
    title: String(own.frontmatter.title ?? ""),
  };
}

/** The stage of a dot's page. */
export async function stageOf(
  reader: Reader,
  id: Id,
  dot: DotPage
): Promise<Stage> {
  const both: [History, Index] = await Promise.all([
    reader.history(),
    reader.index(),
  ]);
  const [history, index] = both;
  const versions = await versionsOf(
    reader,
    history.moments,
    id,
    index.dots[id]?.frontmatter.kind
  );
  const links = await Promise.all([
    ...dot.assumedBy.map((to) => linkOf(reader, both, id, to.id, false)),
    ...dot.assumes.map((to) => linkOf(reader, both, id, to.id, true)),
  ]);
  return {
    links: links.filter((l): l is StageLink => l !== undefined),
    versions: stageVersions(versions),
  };
}
