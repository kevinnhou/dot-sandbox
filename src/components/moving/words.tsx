"use client";
// The words of a version, one span for each, so a change can be drawn on the
// words themselves: what the version cut is struck through and what it added is
// underlined, and the words that are new can arrive from the block they came
// with. The text is the source as it was written, with its line breaks.
import type { ReactNode } from "react";
import { useLayoutEffect, useRef } from "react";
import type { Diff } from "@/lib/history/moments";

export type Kind =
  /** A related dot's words, the changes since this dot last looked marked. */
  | "glance"
  /** A version pointed at, not yet chosen. */
  | "peek"
  /** A version chosen, its cut words gone. */
  | "settled"
  /** A version just chosen: its cut words are struck, its new words arriving. */
  | "arrive";

const CHUNK = /\S+\s*|\s+/gu;
const WORD = /^(?<word>\S*)(?<space>\s*)$/u;
const NEWLINE = /\n/u;
const KIND = { del: "cut", ins: "add", same: "same" } as const;

/** What a word of a part is: the first version's words are all born, not added. */
const kindOf = (op: Diff[number]["op"], born: boolean) =>
  op === "ins" && born ? "born" : KIND[op];

/** A word with the spaces after it, apart from any line break, which the text keeps outside. */
function split(chunk: string): { inline: string; rest: string; word: string } {
  const { space = "", word = "" } = WORD.exec(chunk)?.groups ?? {};
  const at = space.search(NEWLINE);
  return at === -1
    ? { inline: space, rest: "", word }
    : { inline: space.slice(0, at), rest: space.slice(at), word };
}

/** The place of a word among those that stay, and among those that arrive. */
interface Count {
  arrival: number;
  /** Spans made so far, to key each by. */
  made: number;
  place: number;
}

function partNodes(
  part: Diff[number],
  born: boolean,
  count: Count
): ReactNode[] {
  const kind = kindOf(part.op, born);
  const arrives = kind === "add" || kind === "born";
  return (part.text.match(CHUNK) ?? []).flatMap((chunk) => {
    const { inline, rest, word } = split(chunk);
    if (word === "") {
      return kind === "cut" ? [] : [chunk];
    }
    const span = (
      <span
        className={`w ${kind}`}
        data-n={arrives ? count.arrival : undefined}
        data-w={kind === "cut" ? undefined : count.place}
        key={`w${count.made}`}
      >
        {word}
        {inline}
        {kind === "cut" ? <u /> : null}
      </span>
    );
    count.made += 1;
    count.arrival += arrives ? 1 : 0;
    count.place += kind === "cut" ? 0 : 1;
    return rest && kind !== "cut" ? [span, rest] : [span];
  });
}

function spans(parts: Diff, born: boolean): ReactNode[] {
  const count: Count = { arrival: 0, made: 0, place: 0 };
  return parts.flatMap((part) => partNodes(part, born, count));
}

const CLASS = {
  arrive: "text",
  glance: "text peeking glance",
  peek: "text peeking",
  settled: "text settled",
} as const;

export function Words({
  born = false,
  kind,
  parts,
}: {
  born?: boolean;
  kind: Kind;
  parts: Diff;
}) {
  const box = useRef<HTMLDivElement>(null);
  // A cut word keeps its width until the page settles, then closes up. The
  // words are drawn once for each version, so this is done once.
  useLayoutEffect(() => {
    for (const cut of box.current?.querySelectorAll<HTMLElement>(".w.cut") ??
      []) {
      cut.style.width = `${cut.getBoundingClientRect().width}px`;
    }
  }, []);
  return (
    <div className={CLASS[kind]} ref={box}>
      {spans(parts, born)}
    </div>
  );
}
