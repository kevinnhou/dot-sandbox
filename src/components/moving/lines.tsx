"use client";
import Link from "next/link";
import type { CSSProperties, PointerEvent } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dayName, longDay, shortDay } from "@/lib/site/days";
import type { Item, Lines as Model, Row, Sheet } from "@/lib/site/home";
// The groups as rows over true dates (ARCHITECTURE.md §13.2, "timeline"): each
// dot's life drawn along a line of days, with a tick for every version, and
// a row that opens into its versions as flat sheets, each joined to its day.
// A date on the axis can be dragged, or played, to see the dots as they stood
// then. The rows, the days and the words come from the server; this draws them
// and moves the date. A finding is drawn from the day it began, and only while
// it is outstanding: the build keeps findings as they are at `HEAD`, not the
// ones that were put right earlier.
import { cx } from "../cx";
import { WordDiff } from "../diff";

const PLAY_MS = 14_000;
const OPEN = 232;
const SPINE = 34;
const GAP = 10;
const NO_ROW = -1;

const pct = (t: number, span: number) => `${(t / span) * 100}%`;
const clamp = (n: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, n));

/** A row as it stands on a day. */
function standing(row: Row, time: number) {
  const seen = row.sheets.filter((s) => s.t <= time);
  const gone = seen.at(-1)?.abandoned ?? false;
  return {
    gone,
    moved: row.since !== undefined && row.since <= time && !gone,
    seen,
    unborn: (row.sheets[0]?.t ?? 0) > time,
  };
}

interface Tip {
  text: string;
  x: number;
  y: number;
}

/** What a row draws in its lane: its life, its versions and the lines to and from its neighbours. */
function Lane({
  lit,
  row,
  rows,
  span,
  time,
  months,
  onTick,
  onTip,
}: {
  lit: boolean;
  months: Model["months"];
  onTick: (k: number) => void;
  onTip: (tip: Tip | null) => void;
  row: Row;
  rows: Row[];
  span: number;
  time: number;
}) {
  const x = (t: number) => pct(t, span);
  const { gone, moved, seen, unborn } = standing(row, time);
  const index = new Map(rows.map((r, i) => [r.id, i]));
  const here = index.get(row.id) ?? NO_ROW;
  const born = row.sheets[0]?.t ?? 0;
  const last = seen.at(-1)?.t ?? born;
  // The lines of the children that hang from a row above this one or from this one.
  const joined = rows.flatMap((child, below) => {
    const up = child.parent === undefined ? undefined : index.get(child.parent);
    return up !== undefined &&
      up <= here &&
      here <= below &&
      (child.sheets[0]?.t ?? 0) <= time
      ? [{ below, child, up }]
      : [];
  });
  const at = (t: number): CSSProperties => ({ left: x(t) });
  return (
    <div aria-hidden="true" className="lane">
      {months.map((m, i) => (
        <i
          className={cx("grid", i % 4 === 0 && "q")}
          key={m.t}
          style={at(m.t)}
        />
      ))}
      {joined.map(({ below, child, up }) => (
        <i
          className="link"
          key={child.id}
          style={{
            ...at(child.sheets[0]?.t ?? 0),
            bottom: below === here ? "50%" : 0,
            top: up === here ? "50%" : 0,
          }}
        />
      ))}
      {unborn ? null : (
        <div className={lit ? "life on" : "life"}>
          <i
            className="line"
            style={{ left: x(born), width: pct(last - born, span) }}
          />
          {!gone && (
            <i
              className="more"
              style={{ left: x(last), width: pct(time - last, span) }}
            />
          )}
          {moved && row.since !== undefined && (
            <i
              className="unsettled"
              style={{
                left: x(row.since),
                width: pct(Math.max(time - row.since, 0), span),
              }}
            />
          )}
          {seen.map((s, k) => (
            <button
              aria-label={`${longDay(s.day)}, ${s.headline}`}
              className={cx("tick", s.letGo && "let")}
              key={s.sha}
              onClick={() => onTick(k)}
              onPointerLeave={() => onTip(null)}
              onPointerMove={(e) =>
                onTip({
                  text: `${shortDay(s.day)} · ${s.headline}`,
                  x: e.clientX,
                  y: e.clientY,
                })
              }
              style={at(s.t)}
              tabIndex={-1}
              type="button"
            />
          ))}
        </div>
      )}
    </div>
  );
}

const TYPES = { dot: "born", revise: "revised", revisit: "revisited" } as const;

/** What kind of version a sheet is, in a word. */
const kindOf = (sheet: Sheet) =>
  sheet.letGo ? "abandoned" : TYPES[sheet.type];

/** How sure the dot was in a version, and whether that rose or fell. */
function sureOf({ confidence, was }: Sheet): string {
  if (confidence === null) {
    return "";
  }
  if (was === null || was === confidence) {
    return `${confidence}% sure`;
  }
  return `${confidence}% sure${confidence > was ? " ↑" : " ↓"}`;
}

/** One version as a sheet: its day, its name and the words it changed. */
function SheetCard({
  href,
  selected,
  shut,
  sheet,
  onPress,
}: {
  href: string;
  onPress: () => void;
  selected: boolean;
  shut: boolean;
  sheet: Sheet;
}) {
  return (
    <Link
      aria-label={`${longDay(sheet.day)}, ${sheet.headline}`}
      aria-pressed={selected}
      className={cx(
        "sheet",
        shut && "shut",
        selected && "sel",
        sheet.abandoned && "gone"
      )}
      href={href}
      onClick={(e) => {
        if (!selected) {
          e.preventDefault();
          onPress();
        }
      }}
    >
      <span className="top">
        <span>{longDay(sheet.day)}</span>
        <span>{kindOf(sheet)}</span>
      </span>
      <b>{sheet.headline}</b>
      <span className="x">
        {sheet.excerpt.length === 0 ? (
          <em>Looked at again. Kept as it was.</em>
        ) : (
          <WordDiff diff={sheet.excerpt} inline />
        )}
      </span>
      <span className="foot">
        <span>{sheet.tally}</span>
        <span>{sureOf(sheet)}</span>
      </span>
      <span className="spine">
        {shortDay(sheet.day)} <i>{sheet.headline}</i>
      </span>
    </Link>
  );
}

/** As many sheets open as will fit, newest first; the rest stand on edge. */
function fit(n: number, room: number, sel: number): Set<number> {
  const all = Array.from({ length: n }, (_, i) => i);
  if (n * (OPEN + GAP) <= room) {
    return new Set(all);
  }
  const many = Math.max(
    1,
    Math.floor((room - n * (SPINE + GAP) - 8) / (OPEN - SPINE))
  );
  const open = new Set(all.slice(-many));
  if (!open.has(sel)) {
    open.delete(Math.min(...open));
    open.add(sel);
  }
  return open;
}

/** A row opened: its sheets under it, each joined by a line to its day. */
function Drawer({
  lane,
  row,
  sel,
  span,
  onSelect,
}: {
  lane: React.RefObject<HTMLDivElement | null>;
  onSelect: (k: number) => void;
  row: Row;
  sel: number;
  span: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [paths, setPaths] = useState<string[]>([]);
  const [pad, setPad] = useState(0);
  const open = useMemo(
    () => fit(row.sheets.length, room || 1e6, sel),
    [row.sheets.length, room, sel]
  );

  useLayoutEffect(() => {
    const root = box.current;
    const sheets = strip.current;
    const track = lane.current;
    if (!(root && sheets && track)) {
      return;
    }
    const measure = () => {
      setRoom(sheets.clientWidth);
      const r = root.getBoundingClientRect();
      const l = track.getBoundingClientRect();
      const tickX = (t: number) => l.left - r.left + (t / span) * l.width;
      const used = row.sheets.reduce(
        (w, _, i) => w + (open.has(i) ? OPEN : SPINE) + GAP,
        -GAP
      );
      const first = tickX(row.sheets[0]?.t ?? 0);
      const final = tickX(row.sheets.at(-1)?.t ?? 0);
      setPad(
        clamp(
          (first + final) / 2 - used / 2,
          1,
          Math.max(1, sheets.clientWidth - used - 6)
        )
      );
      setPaths(
        [...sheets.children].map((card, i) => {
          const c = card.getBoundingClientRect();
          const centre = clamp(c.left + c.width / 2 - r.left, 0, r.width);
          return `M${tickX(row.sheets[i]?.t ?? 0)} 0V6L${centre} 32V40`;
        })
      );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(root);
    sheets.addEventListener("scroll", measure);
    return () => {
      watch.disconnect();
      sheets.removeEventListener("scroll", measure);
    };
  }, [lane, open, row.sheets, span]);

  return (
    <div className="drawer" ref={box}>
      <svg aria-hidden="true" className="leaders" height={40} width="100%">
        {paths.map((d, i) => (
          <path
            className={i === sel ? "hot" : undefined}
            d={d}
            key={row.sheets[i]?.sha}
          />
        ))}
      </svg>
      <div className="sheets" ref={strip} style={{ paddingLeft: pad }}>
        {row.sheets.map((sheet, i) => (
          <SheetCard
            href={`/${row.id}#at-${sheet.sha.slice(0, 7)}`}
            key={sheet.sha}
            onPress={() => onSelect(i)}
            selected={i === sel}
            sheet={sheet}
            shut={!open.has(i)}
          />
        ))}
      </div>
      {row.finding ? (
        <p className="rests">
          <i />
          <span>
            {row.finding.type === "continues" ? "Continues" : "Assumes"}{" "}
            {row.finding.target.title ?? row.finding.target.id}, which has
            {row.finding.withdrawn ? " been abandoned" : " changed"} since{" "}
            {longDay(row.finding.since)}.
          </span>
        </p>
      ) : null}
    </div>
  );
}

interface RowProps {
  lane: React.RefObject<HTMLDivElement | null>;
  lit: string | null;
  months: Model["months"];
  onHover: (id: string | null) => void;
  onOpen: (id: string | null, k?: number) => void;
  onTip: (tip: Tip | null) => void;
  open: { id: string; k: number } | null;
  row: Row;
  rows: Row[];
  span: number;
  time: number;
}

/** What is said under a dot's name: what has changed under it, or what else it continues. */
function saidOf(row: Row, moved: boolean): string {
  const { finding } = row;
  return moved && finding
    ? `${finding.type} ${finding.target.title ?? finding.target.id}, which has changed`
    : row.also;
}

/** One dot: its name and the day it last changed, its days drawn in a lane, and, opened, its versions. */
function RowView({
  lane,
  lit,
  months,
  onHover,
  onOpen,
  onTip,
  open,
  row,
  rows,
  span,
  time,
}: RowProps) {
  const { gone, moved, unborn } = standing(row, time);
  const isOpen = open?.id === row.id;
  return (
    <div className="line">
      <div
        className={cx(
          "row",
          row.depth ? "child" : "root",
          gone && "gone",
          unborn && "unborn",
          moved && "moved",
          isOpen && "open",
          lit === row.id && "on"
        )}
        data-moved={moved ? "" : undefined}
        data-premise={row.premise ? "" : undefined}
        onPointerEnter={() => onHover(row.id)}
        onPointerLeave={() => onHover(null)}
        style={{ "--depth": row.depth } as CSSProperties}
      >
        <span className="t">
          <Link href={`/${row.id}`}>{row.title}</Link>
          <small className={moved ? "moved" : undefined}>
            {saidOf(row, moved)}
          </small>
        </span>
        <span className="d">{shortDay(row.sheets.at(-1)?.day ?? "")}</span>
        <button
          aria-expanded={isOpen}
          aria-label={`${isOpen ? "Close" : "Unfold"} the versions of ${row.title}`}
          className="fold"
          onClick={() => onOpen(isOpen ? null : row.id)}
          type="button"
        >
          {isOpen ? "−" : "+"}
        </button>
      </div>
      <div
        className="track"
        onPointerEnter={() => onHover(row.id)}
        onPointerLeave={() => onHover(null)}
        ref={isOpen ? lane : undefined}
      >
        <Lane
          lit={lit === row.id}
          months={months}
          onTick={(k) => onOpen(row.id, k)}
          onTip={onTip}
          row={row}
          rows={rows}
          span={span}
          time={time}
        />
      </div>
      {isOpen && open ? (
        <Drawer
          lane={lane}
          onSelect={(k) => onOpen(row.id, k)}
          row={row}
          sel={Math.min(open.k, row.sheets.length - 1)}
          span={span}
        />
      ) : null}
    </div>
  );
}

/** A group's rows, and a heading for each group that starts inside it. */
function Section({
  items,
  name,
  ...rest
}: Omit<RowProps, "lane" | "row" | "rows"> & {
  items: Item[];
  name?: string;
}) {
  const rows = items.flatMap((item) => ("row" in item ? [item.row] : []));
  const lane = useRef<HTMLDivElement>(null);
  return (
    <section className="idea">
      {name ? <h3 className="group-name">{name}</h3> : null}
      <div className="cols">
        {items.map((item) =>
          "row" in item ? (
            <RowView
              key={item.row.id}
              lane={lane}
              row={item.row}
              rows={rows}
              {...rest}
            />
          ) : (
            <h4
              className="sub-name"
              key={`name:${item.heading}`}
              style={{ paddingLeft: `${item.depth * 18}px` }}
            >
              {item.heading}
            </h4>
          )
        )}
      </div>
    </section>
  );
}

/** The date on the axis: months along it, the day being shown marked. */
function Axis({
  lines,
  playing,
  span,
  time,
  onPlay,
  onTime,
}: {
  lines: Model;
  onPlay: () => void;
  onTime: (t: number) => void;
  playing: boolean;
  span: number;
  time: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const scrub = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (r) {
      onTime(clamp((e.clientX - r.left) / r.width) * span);
    }
  };
  return (
    <div className="cols axis">
      <div>
        <button
          aria-label={playing ? "Pause" : "Play the whole history"}
          className="play"
          onClick={onPlay}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 10 10">
            {playing ? (
              <path d="M1 0h3v10H1zM6 0h3v10H6z" fill="currentColor" />
            ) : (
              <path d="M1 0l9 5-9 5z" fill="currentColor" />
            )}
          </svg>
        </button>
      </div>
      <div
        aria-label="Drag to see how things stood on a day"
        aria-valuemax={Math.round(span)}
        aria-valuemin={0}
        aria-valuenow={Math.round(time)}
        aria-valuetext={longDay(dayName(lines.start + time))}
        className="months"
        onKeyDown={(e) => {
          const step = { ArrowLeft: -7, ArrowRight: 7 }[e.key];
          if (step) {
            e.preventDefault();
            onTime(clamp((time + step) / span) * span);
          }
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          scrub(e);
        }}
        onPointerMove={(e) => e.buttons && scrub(e)}
        ref={box}
        role="slider"
        tabIndex={0}
      >
        <svg aria-hidden="true" height={28} width="100%">
          {lines.months.map((m, i) => {
            const at = (m.t / span) * 100;
            return (
              <g key={m.t}>
                <line
                  className="tick"
                  x1={`${at}%`}
                  x2={`${at}%`}
                  y1={21}
                  y2={27}
                />
                <text
                  className={i % 4 === 0 || m.year ? "q" : undefined}
                  textAnchor={at > 94 ? "end" : "start"}
                  x={`${at}%`}
                  y={15}
                >
                  {m.label}
                </text>
              </g>
            );
          })}
          {time < span && (
            <line
              className="now"
              x1={pct(time, span)}
              x2={pct(time, span)}
              y1={4}
              y2={28}
            />
          )}
        </svg>
      </div>
    </div>
  );
}

/** The timeline of the homepage. */
export function Lines({ lines }: { lines: Model }) {
  const span = Math.max(lines.end, 1);
  const [time, setTime] = useState(span);
  const [playing, setPlaying] = useState(false);
  const [open, setOpen] = useState<{ id: string; k: number } | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const frame = useRef(0);

  const halt = () => {
    cancelAnimationFrame(frame.current);
    setPlaying(false);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const play = () => {
    if (playing) {
      halt();
      return;
    }
    setOpen(null);
    const from = time >= span - 1 ? 0 : time;
    const began = performance.now();
    const length = PLAY_MS * ((span - from) / span);
    const step = (now: number) => {
      const p = clamp((now - began) / length);
      setTime(Math.round(from + (span - from) * p));
      if (p < 1) {
        frame.current = requestAnimationFrame(step);
      } else {
        setPlaying(false);
      }
    };
    setPlaying(true);
    frame.current = requestAnimationFrame(step);
  };

  const all = [
    ...lines.sections.flatMap((s) => s.items),
    ...lines.alone.map((row): Item => ({ row })),
  ];
  const born = all.filter(
    (item) => "row" in item && (item.row.sheets[0]?.t ?? 0) <= time
  ).length;
  const open_ = (id: string | null, k?: number) => {
    if (id === null) {
      setOpen(null);
      return;
    }
    const row = all
      .flatMap((i) => ("row" in i ? [i.row] : []))
      .find((r) => r.id === id);
    setOpen({ id, k: k ?? (row ? row.sheets.length - 1 : 0) });
  };

  return (
    <div className="lines">
      <Axis
        lines={lines}
        onPlay={play}
        onTime={(t) => {
          halt();
          setOpen(null);
          setTime(Math.round(t));
        }}
        playing={playing}
        span={span}
        time={time}
      />
      <p aria-live="polite" className="when">
        {time < span ? `${longDay(dayName(lines.start + time))} · ` : ""}
        {born} {born === 1 ? "idea" : "ideas"}
      </p>
      {lines.sections.map((section) => (
        <Section
          items={section.items}
          key={
            section.name ??
            ("row" in (section.items[0] ?? {})
              ? (section.items[0] as { row: Row }).row.id
              : "")
          }
          lit={lit}
          months={lines.months}
          name={section.name}
          onHover={setLit}
          onOpen={open_}
          onTip={setTip}
          open={open}
          span={span}
          time={time}
        />
      ))}
      {lines.alone.length > 0 && (
        <Section
          items={lines.alone.map((row) => ({ row }))}
          lit={lit}
          months={lines.months}
          name="On their own"
          onHover={setLit}
          onOpen={open_}
          onTip={setTip}
          open={open}
          span={span}
          time={time}
        />
      )}
      {tip ? (
        <div
          className="tip"
          style={{ left: Math.max(8, tip.x + 12), top: tip.y - 40 }}
        >
          {tip.text}
        </div>
      ) : null}
    </div>
  );
}
