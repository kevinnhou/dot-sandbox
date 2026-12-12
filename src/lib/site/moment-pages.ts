// What the timeline and a moment's page show (ARCHITECTURE.md §13.4), worked
// out once from what the build exported, so the pages only draw it. A dot
// taken off the site (§2.7) is its id and nothing else: what it said is not
// shown, because the site no longer says it.
import type { Id } from "@/lib/history/moments";
import type { Change, Occasion, Reader, Ref } from "./dot-page";
import { changeOf, initialStatus, occasionOf, refsOf } from "./dot-page";

/** A moment as the timeline lists it. */
export interface Entry extends Occasion {
  /** The dots it changed, in the order it names them. */
  dots: Ref[];
}

/** The moments of one month, newest first. */
export interface Month {
  moments: Entry[];
  /** `YYYY-MM`. */
  month: string;
}

/** One dot a moment changed; a dot off the site has no change to show. */
export interface Touched {
  change?: Change;
  ref: Ref;
}

export interface MomentPage extends Occasion {
  dots: Touched[];
}

/**
 * Every moment, newest first, grouped by the month of its day. The chain's
 * order is not always the order of the clock, so they are sorted by the time
 * each was committed, the later of two at the same time first.
 */
export async function timelineOf(reader: Reader): Promise<Month[]> {
  const [index, history] = await Promise.all([
    reader.index(),
    reader.history(),
  ]);
  const ref = refsOf(index);
  const months: Month[] = [];
  const newest = [...history.moments].reverse().sort((a, b) => b.at - a.at);
  for (const moment of newest) {
    const month = moment.day.slice(0, "YYYY-MM".length);
    const entry = { ...occasionOf(moment, ref), dots: moment.ids.map(ref) };
    if (months.at(-1)?.month === month) {
      months.at(-1)?.moments.push(entry);
    } else {
      months.push({ month, moments: [entry] });
    }
  }
  return months;
}

/** The page of the moment with this commit; undefined if there is none. */
export async function momentPageOf(
  reader: Reader,
  sha: string
): Promise<MomentPage | undefined> {
  const [index, history] = await Promise.all([
    reader.index(),
    reader.history(),
  ]);
  const moment = history.moments.find((m) => m.sha === sha);
  if (!moment) {
    return;
  }
  const ref = refsOf(index);
  const diffs = await reader.diffs(sha);
  const touched = (id: Id): Touched => {
    const own = Object.hasOwn(index.dots, id) ? index.dots[id] : undefined;
    return own
      ? {
          change: changeOf(
            moment,
            id,
            diffs[id],
            initialStatus(own.frontmatter.kind)
          ),
          ref: ref(id),
        }
      : { ref: ref(id) };
  };
  return { ...occasionOf(moment, ref), dots: moment.ids.map(touched) };
}
