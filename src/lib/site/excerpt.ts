// A long dot's diff, cut to the words that changed and a little around them,
// so a page shows what a moment did and not the whole body again. The full
// body is on the page above.
import type { Diff } from "@/lib/history/moments";

/** Words of unchanged text kept on each side of a change. */
const CONTEXT = 12;

const ELLIPSIS = "…";
const BREAK = /(?<=\s)/u;

/**
 * Each stretch of unchanged text keeps `CONTEXT` words next to a change, and
 * a stretch longer than twice that gives up the middle for an ellipsis. The
 * start and end of the body stand for themselves, so they keep their words
 * only on the side that meets a change.
 */
export function excerpt(diff: Diff): Diff {
  return diff.map((part, at) => {
    if (part.op !== "same") {
      return part;
    }
    const words = part.text.split(BREAK);
    const head = at > 0;
    const tail = at < diff.length - 1;
    if (words.length <= CONTEXT * (head && tail ? 2 : 1) + 1) {
      return part;
    }
    const before = head ? words.slice(0, CONTEXT).join("") : "";
    const after = tail ? words.slice(-CONTEXT).join("") : "";
    return { op: "same", text: `${before}${ELLIPSIS}${after}` };
  });
}
