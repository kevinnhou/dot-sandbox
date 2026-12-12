import type { Diff } from "@/lib/history/moments";
import { excerpt } from "@/lib/site/excerpt";

/** The words that changed in a body: what went struck through, what came underlined. */
export function WordDiff({
  diff,
  inline,
}: {
  diff: Diff;
  /** Set in the text around it, as a sheet's excerpt is, not as a paragraph of its own. */
  inline?: boolean;
}) {
  const Tag = inline ? "span" : "p";
  return (
    <Tag
      className={
        inline ? undefined : "text-[16px] leading-[1.6] whitespace-pre-wrap"
      }
    >
      {(inline ? diff : excerpt(diff)).map(({ op, text }, at) => {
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
    </Tag>
  );
}
