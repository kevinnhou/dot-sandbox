// A dot's versions as the drawings show them (ARCHITECTURE.md §13.7): one for
// each moment that names the dot, with its words, its name and the state the dot
// was in then. The build keeps a dot's words as it is now and the word diff of
// each moment, never each version's text, so the text of a version is rebuilt
// here from those diffs: the words of a moment are what its diff leaves after
// the removals, and a moment that changed no words leaves the words before it.
import type { Kind } from "@/lib/history/message";
import type { Diff, Id, Moment } from "@/lib/history/moments";
import type { Json } from "@/lib/history/parse";
import type { Reader } from "./dot-page";
import { initialStatus } from "./dot-page";

/** One version of a dot. */
export interface Version {
  /** The dot is abandoned from this version on. */
  abandoned: boolean;
  /** The words of this version changed. */
  changed: boolean;
  /** The confidence in this version; null when it has none. */
  confidence: number | null;
  day: string;
  /** The word diff of the moment for this dot: all of its words for a first version; none for a revisit. */
  diff: Diff | undefined;
  /** What the version is called in a line: the first paragraph of its reason. */
  headline: string;
  /** The abandonment began in this version. */
  letGo: boolean;
  /** The rest of the reason. */
  note: string;
  /** The moment's own reason, whole; null when it gave none. */
  reason: string | null;
  sha: string;
  /** The words of the version, as written. */
  text: string;
  type: Kind;
  /** The confidence before this version. */
  was: number | null;
}

/** What a moment with no reason is called. */
const UNNAMED: Record<Kind, string> = {
  dot: "First written",
  revise: "Revised",
  revisit: "Looked at again",
};

const PARAGRAPHS = /\n{2,}/u;
const LINES = /\s*\n\s*/gu;

/** A reason's first paragraph names the version and the paragraphs after it are its note. */
export function nameOf(
  reason: string | null,
  type: Kind
): { headline: string; note: string } {
  if (reason === null) {
    return { headline: UNNAMED[type], note: "" };
  }
  const [first = "", ...rest] = reason.split(PARAGRAPHS);
  return {
    headline: first.replace(LINES, " "),
    note: rest.map((paragraph) => paragraph.replace(LINES, " ")).join(" "),
  };
}

const numberOr = (value: unknown): number | null =>
  typeof value === "number" ? value : null;

/** The words that a diff leaves: everything that was not removed. */
export const wordsAfter = (diff: Diff): string =>
  diff
    .filter(({ op }) => op !== "del")
    .map(({ text }) => text)
    .join("");

/** The moment's word diff for a dot, and whether it changed anything. */
export interface Step {
  diff: Diff | undefined;
  moment: Moment;
}

/**
 * Every version of a dot, oldest first, from the moments that name it. `diffs`
 * are the moments' word diffs for this dot in the same order, undefined for a
 * moment that records none (a revisit).
 */
export function versionsFrom(
  id: Id,
  kind: Json | undefined,
  steps: Step[]
): Version[] {
  const initial = initialStatus(kind);
  let text = "";
  let status = initial;
  let confidence: number | null = null;
  return steps.map(({ diff, moment }) => {
    const fields = moment.changes[id]?.fields ?? {};
    const was = confidence;
    if (Object.hasOwn(fields, "confidence")) {
      confidence = numberOr(fields.confidence?.to);
    }
    const before = status;
    if (Object.hasOwn(fields, "status")) {
      const to = fields.status?.to;
      status = typeof to === "string" ? to : initial;
    }
    const changed = diff?.some(({ op }) => op !== "same") ?? false;
    if (diff) {
      text = wordsAfter(diff);
    }
    const abandoned = status === "abandoned";
    return {
      abandoned,
      changed,
      confidence,
      day: moment.day,
      diff,
      letGo: abandoned && before !== "abandoned",
      reason: moment.reason,
      sha: moment.sha,
      text,
      type: moment.type,
      was,
      ...nameOf(moment.reason, moment.type),
    };
  });
}

/** The moments that name a dot, oldest first, each with the diff it holds for it. */
export async function stepsOf(
  reader: Pick<Reader, "diffs">,
  moments: readonly Moment[],
  id: Id
): Promise<Step[]> {
  return await Promise.all(
    moments
      .filter((moment) => moment.ids.includes(id))
      .map(async (moment) => ({
        diff:
          moment.type === "revisit"
            ? undefined
            : (await reader.diffs(moment.sha))[id],
        moment,
      }))
  );
}

/** Every version of a dot, oldest first. */
export async function versionsOf(
  reader: Pick<Reader, "diffs">,
  moments: readonly Moment[],
  id: Id,
  kind: Json | undefined
): Promise<Version[]> {
  return versionsFrom(id, kind, await stepsOf(reader, moments, id));
}

const SPACE = /\s+/u;

/** How many words a text or a stretch of a diff holds. */
export const wordCount = (text: string) =>
  text.split(SPACE).filter(Boolean).length;

/** The words a version added and cut, for a sheet's foot. */
export function tally(diff: Diff | undefined, text: string): string {
  if (!diff) {
    return `${wordCount(text)} words`;
  }
  const count = (op: "del" | "ins") =>
    diff
      .filter((part) => part.op === op)
      .reduce((all, part) => all + wordCount(part.text), 0);
  const added = count("ins");
  const cut = count("del");
  return added + cut === 0 ? "words unchanged" : `+${added} −${cut} words`;
}

/** Words kept before the first change in a sheet's excerpt, after the last, and between two. */
const BEFORE = 3;
const AFTER = 9;
const BETWEEN = 3;

const SPLIT_AFTER_SPACE = /(?<=\s)/u;
const words = (value: string) => value.split(SPLIT_AFTER_SPACE);

/**
 * The first place the words changed in a diff, with a little around it: what a
 * sheet shows of a version. A first version, and one that changed no words,
 * have no change to show, so they give the start of the text.
 */
export function windowOf(diff: Diff | undefined, text: string): Diff {
  const first = diff?.findIndex(({ op }) => op !== "same") ?? -1;
  if (!diff || first === -1) {
    return [{ op: "same", text }];
  }
  // Changes close together are one change.
  let last = first;
  for (let at = first + 1; at < diff.length; at += 1) {
    const part = diff[at];
    if (part && part.op !== "same") {
      last = at;
    } else if (words(part?.text ?? "").length > BETWEEN) {
      break;
    }
  }
  const out: Diff = [];
  const lead = diff[first - 1];
  if (lead) {
    const kept = words(lead.text);
    out.push({
      op: "same",
      text: `${kept.length > BEFORE ? "…" : ""}${kept.slice(-BEFORE).join("")}`,
    });
  }
  out.push(...diff.slice(first, last + 1));
  const trail = diff[last + 1];
  if (trail) {
    const kept = words(trail.text);
    out.push({
      op: "same",
      text: `${kept.slice(0, AFTER).join("")}${kept.length > AFTER ? "…" : ""}`,
    });
  }
  return out;
}
