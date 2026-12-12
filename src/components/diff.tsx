import type { Diff } from "@/lib/history/moments";
import { excerpt } from "@/lib/site/excerpt";

/** The words that changed in a body: what went struck through, what came underlined. */
export function WordDiff({ diff }: { diff: Diff }) {
  return (
    <p className="text-[16px] leading-[1.6] whitespace-pre-wrap">
      {excerpt(diff).map(({ op, text }, at) => {
        const key = `${at}-${op}`;
        if (op === "del") {
          return (
            <del className="text-faint decoration-soft" key={key}>
              {text}
            </del>
          );
        }
        if (op === "ins") {
          return (
            <ins
              className="decoration-ink underline underline-offset-4"
              key={key}
            >
              {text}
            </ins>
          );
        }
        return <span key={key}>{text}</span>;
      })}
    </p>
  );
}
