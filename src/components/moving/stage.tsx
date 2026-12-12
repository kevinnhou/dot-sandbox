"use client";
import type { CSSProperties, ReactNode } from "react";
import { longDay } from "@/lib/site/days";
import { H, halfOf, lasted, OPENING, outlineOf } from "@/lib/site/pile";
import type { StageVersion } from "@/lib/site/stage";
// A dot's own page (ARCHITECTURE.md §13.3, §13.7): a stage of fixed places, so
// nothing moves when what is in them changes. On the left the dot's versions as
// a pile of blocks, on the right the dots around it, and between them the
// writing. The writing is the build's own rendering and is in the page before
// any script runs. Reaching for a block reads that version instead: its words
// as they were, with what it changed marked, in the source as it was written,
// because only the current writing is ever drawn as it was built (§13.3). How
// the pile moves is in `use-stage.ts`.
import { cx } from "../cx";
import { Block, Part } from "../pile";
import type { Around, StageProps } from "./stage-types";
import {
  useAddress,
  useArrival,
  useGlance,
  useLeafing,
  usePointer,
  useStage,
} from "./use-stage";
import { Words } from "./words";

export type { Around, StageProps } from "./stage-types";

/** Room to pull a block out of the pile. */
const REACH = 50;
const GAP_LABEL = 30;

/** One type size for all of a dot's versions: large for a short one, a reading size for a long one. */
const SIZES: [number, number][] = [
  [260, 28],
  [480, 25],
  [800, 22],
];
function sizeFor(versions: readonly StageVersion[]): number {
  const longest = Math.max(
    ...versions.map((v) =>
      v.parts
        .filter((p) => p.op !== "del")
        .reduce((all, p) => all + p.text.length, 0)
    )
  );
  return SIZES.find(([most]) => longest <= most)?.[1] ?? 21;
}

/** The line beside the pile, which says how long each stretch lasted while the pile is open. */
function Dims({
  at,
  spread,
  versions,
  y,
}: {
  at: number;
  spread: boolean;
  versions: StageVersion[];
  y: number[];
}) {
  const n = versions.length;
  const w = halfOf(OPENING);
  const mid = (i: number) => (y[i] ?? 0) + OPENING / 2 - H / 2;
  const gaps = versions.slice(1).map((v, i) => v.t - (versions[i]?.t ?? 0));
  const labelled = (days: number, i: number) =>
    spread && mid(i) - mid(i + 1) >= GAP_LABEL ? (
      <text
        key={`gap-${versions[i + 1]?.sha}`}
        x={w + 18}
        y={(mid(i) + mid(i + 1)) / 2 + 4}
      >
        {lasted(days)}
      </text>
    ) : null;
  return (
    <>
      {n > 1 && <path d={`M${w + 9} ${mid(n - 1)}V${mid(0)}`} />}
      {gaps.map(labelled)}
      {n > 1 && at === n - 1 && !spread && (
        <g
          className="hint"
          transform={`translate(0 ${(y[0] ?? 0) + OPENING + 40})`}
        >
          <text className="hover">rest on a block to open it up</text>
          <text className="touch">tap a block to go back</text>
        </g>
      )}
    </>
  );
}

function Tower({
  at,
  covers,
  gathered,
  over,
  room,
  spread,
  title,
  versions,
  y,
}: {
  at: number;
  covers: string[];
  gathered: boolean;
  over: number | null;
  room: number;
  spread: boolean;
  title: string;
  versions: StageVersion[];
  y: number[];
}) {
  const w = halfOf(OPENING);
  const width = 2 * w + REACH + 96;
  return (
    <svg
      className={cx("pile", gathered && "gathered")}
      height={room}
      viewBox={`${-w - REACH} 0 ${width} ${room}`}
      width={width}
    >
      <title>{`The versions of ${title}`}</title>
      <g className="dims" key={`${at}-${spread}-${gathered}`}>
        <Dims at={at} spread={spread} versions={versions} y={y} />
      </g>
      {versions.map((v, i) => (
        // biome-ignore lint/a11y/useSemanticElements: a block of an SVG drawing cannot be a <button>
        <g
          aria-label={`${longDay(v.day)}, ${v.headline}`}
          aria-pressed={i === at}
          className={cx(
            "layer",
            v.abandoned && "dead",
            i === at && "on",
            i > at && "above",
            over === i && "pull"
          )}
          data-i={i}
          key={v.sha}
          role="button"
          style={{ transform: `translateY(${y[i] ?? 0}px)` }}
          tabIndex={0}
        >
          <g className="block">
            <Block cover={covers[i]} side={OPENING} z={0} />
          </g>
          <g className="date">
            <path
              d={`M${(w + 4).toFixed(1)} ${OPENING / 2 - H / 2}H${(w + 14).toFixed(1)}`}
            />
            <text x={(w + 18).toFixed(1)} y={OPENING / 2 - H / 2 + 3.5}>
              {longDay(v.day)}
            </text>
          </g>
          <path className="hit" d={outlineOf(OPENING, 0)} />
        </g>
      ))}
    </svg>
  );
}

/** When the version in hand was, in words. */
function whenOf(at: number, last: number, version: StageVersion): string {
  if (at !== last) {
    return `as it was on ${longDay(version.day)}`;
  }
  return `${at ? "last changed" : "written"} ${longDay(version.day)}`;
}

/** The facts of the version in hand, in a line. */
function Facts({
  at,
  born,
  last,
  onBack,
  onPlay,
  running,
  version,
}: {
  at: number;
  born: string;
  last: number;
  onBack: () => void;
  onPlay: () => void;
  running: boolean;
  version: StageVersion;
}) {
  const facts = [
    whenOf(at, last, version),
    version.confidence === null ? null : `${version.confidence}% sure`,
    version.abandoned && at === last ? "abandoned" : null,
    `born ${longDay(born)}`,
  ].filter(Boolean);
  return (
    <div className="facts">
      {last > 0 && (
        <button
          aria-label={running ? "Pause" : "Play from the beginning"}
          className="play"
          onClick={onPlay}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 10 10">
            <path
              d={running ? "M1 0h3v10H1zM6 0h3v10H6z" : "M1 0l9 5-9 5z"}
              fill="currentColor"
            />
          </svg>
        </button>
      )}
      <span>
        {facts.join(" · ")}
        {at !== last && (
          <>
            {" · "}
            <button className="now" onClick={onBack} type="button">
              back to today
            </button>
          </>
        )}
      </span>
    </div>
  );
}

/** The dots around this one: what stands on it above, what it stands on below. */
function Neighbours({
  links,
  onGlance,
}: {
  links: Around[];
  onGlance: (link: Around | null) => void;
}) {
  const above = links.filter((l) => !l.below);
  const below = links.filter((l) => l.below);
  const row = (l: Around) => (
    <a
      className={cx("part", l.stale && "off")}
      href={`/${l.id}`}
      key={`${l.below}-${l.id}`}
      onBlur={() => onGlance(null)}
      onFocus={() => onGlance(l)}
      onPointerEnter={(e) => e.pointerType === "mouse" && onGlance(l)}
    >
      <span className="art">
        <Part cover={l.cover} dead={l.abandoned} />
      </span>
      <span>
        <b>{l.title}</b>
        <small>{l.state}</small>
      </span>
    </a>
  );
  return (
    <aside className="around" onPointerLeave={() => onGlance(null)}>
      <div className="up">
        {above.length > 0 && (
          <>
            <h2 style={{ marginTop: "auto" }}>ideas that assume this</h2>
            <div className="run">{above.map(row)}</div>
          </>
        )}
      </div>
      <div>
        <div className="run">
          <div className="part">
            <span className="art">
              <Part />
            </span>
            <span>
              <small>this idea</small>
            </span>
          </div>
        </div>
      </div>
      <div className="down">
        {links.length === 0 && (
          <p className="alone">
            No idea assumes this one, and it assumes none.
          </p>
        )}
        {below.length > 0 && (
          <>
            <h2>this idea assumes</h2>
            <div className="run">{below.map(row)}</div>
          </>
        )}
      </div>
    </aside>
  );
}

/** How the words are drawn: as a related dot's, as a version pointed at or chosen, or as just arrived. */
function wordsKind(peeking: boolean, settled: boolean) {
  if (peeking) {
    return "peek";
  }
  return settled ? "settled" : "arrive";
}

/** The place the writing is read: a related dot, a version, or, at rest, the writing as built. */
function Reading({
  children,
  glance,
  peeking,
  settled,
  shown,
  source,
  version,
}: {
  children: ReactNode;
  glance: Around | null;
  peeking: boolean;
  settled: boolean;
  shown: number;
  source: boolean;
  version: StageVersion;
}): ReactNode {
  if (glance) {
    return <Words key={glance.id} kind="glance" parts={glance.parts} />;
  }
  if (!source) {
    return <div className="text writing">{children}</div>;
  }
  return (
    <Words
      born={shown === 0}
      key={shown}
      kind={wordsKind(peeking, settled)}
      parts={version.parts}
    />
  );
}

export function Stage({
  above,
  born,
  children,
  covers,
  extras,
  id,
  links,
  title,
  under,
  versions,
}: StageProps) {
  const stage = useStage(versions);
  useAddress(stage, versions);
  useArrival(stage, versions, id);
  useLeafing(stage);
  const pointer = usePointer(stage);
  const glanceAt = useGlance(stage);
  const { at, glance, over, peek, pinned, room, running, settled } =
    stage.state;
  const last = versions.length - 1;

  const shown = peek ?? at;
  // The newest is read as built until a version has been chosen.
  const source = pinned || shown !== last;
  const reads = glance ? at : shown;
  const version = versions[reads] ?? (versions[last] as StageVersion);

  return (
    <article
      className="stage"
      style={
        {
          "--n": versions.length,
          "--size": `${sizeFor(versions)}px`,
        } as CSSProperties
      }
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the blocks inside are the controls; this reads what is pressed on them */}
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: as above */}
      <div
        className="tower"
        onClick={pointer.press}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            pointer.press(e);
          }
        }}
        onPointerLeave={pointer.leave}
        onPointerMove={pointer.move}
        ref={stage.tower}
      >
        <Tower
          at={at}
          covers={covers}
          gathered={stage.stand.gathered}
          over={over}
          room={room}
          spread={stage.stand.spread}
          title={title}
          versions={versions}
          y={stage.stand.y}
        />
      </div>
      <div className="head">
        {above}
        <h1>{title}</h1>
        <Facts
          at={reads}
          born={born}
          last={last}
          onBack={stage.back}
          onPlay={stage.playAll}
          running={running}
          version={version}
        />
        {under}
      </div>
      <div aria-live="polite" className="note">
        {glance ? (
          <p>
            <b>{glance.title}</b>
            {glance.said}
          </p>
        ) : (
          <>
            <p>
              <b>{version.headline}</b>
              {version.note}
            </p>
            {extras[reads]}
          </>
        )}
      </div>
      <div className="body" ref={stage.reading}>
        <Reading
          glance={glance}
          peeking={peek !== null && peek !== at}
          settled={settled}
          shown={shown}
          source={source}
          version={version}
        >
          {children}
        </Reading>
      </div>
      <Neighbours links={links} onGlance={glanceAt} />
    </article>
  );
}
