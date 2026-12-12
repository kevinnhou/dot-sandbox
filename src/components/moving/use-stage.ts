"use client";
// How a dot's own page moves (ARCHITECTURE.md §13.7). The pile rests closed.
// Resting on a block opens it by the time between versions; with an older
// version in hand it stays open, and reaching back into it gathers it up
// again, so it is easy to leaf through. What can happen is a small set of
// actions on one state; the hooks below only turn what the reader does (a
// press, the wheel, an arrow key, a pointer) into those actions.
import { useRouter } from "next/navigation";
import type { PointerEvent, RefObject } from "react";
import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { coverOf } from "@/lib/site/cover";
import { OPENING, standOf } from "@/lib/site/pile";
import type { StageVersion } from "@/lib/site/stage";
import { wordsAfter } from "@/lib/site/versions";
import {
  MOVE,
  MOVED,
  PEEK_AFTER,
  PLAY_STEP,
  REST,
  SETTLE,
  WHEEL_PAUSE,
  WHEEL_TRAVEL,
} from "./pace";
import type { Around } from "./stage-types";
import { transfer } from "./transfer";

const DEFAULT_ROOM = 640;
const HASH = /^#at-(?<sha>[0-9a-f]+)$/u;

export interface StageState {
  /** The version in hand. */
  at: number;
  /** The pile is gathered round the block at `i`, which stood at `y`. */
  gathered: { i: number; y: number } | null;
  /** A related dot being read in place of this one. */
  glance: Around | null;
  /** The newest is being read and the pile has been opened out. */
  opened: boolean;
  /** The block pulled out of the pile. */
  over: number | null;
  /** The version being previewed, not yet chosen. */
  peek: number | null;
  /** A version has been chosen: the newest is then read as its source, not as built. */
  pinned: boolean;
  /** The height the pile may use. */
  room: number;
  running: boolean;
  /** The words have arrived and the cut ones have closed up. */
  settled: boolean;
  /** Counts each choice, so each plays its arrival once. */
  shot: number;
}

type Action =
  | { last: number; type: "back" }
  | { link: Around | null; type: "glance" }
  | { to: { i: number; y: number }; type: "gather" }
  | { i: number | null; type: "over" }
  | { i: number | null; type: "peek" }
  | { k: number; last: number; still: boolean; type: "select" }
  | { on: boolean; type: "run" }
  | { room: number; type: "room" }
  | { type: "leave" | "open" | "settle" };

const reduce = (state: StageState, action: Action): StageState => {
  switch (action.type) {
    case "select":
      return {
        ...state,
        at: action.k,
        over: null,
        peek: null,
        pinned: true,
        settled: action.still,
        shot: state.shot + 1,
        ...(action.k === action.last ? { gathered: null, opened: false } : {}),
      };
    case "back":
      return {
        ...state,
        at: action.last,
        gathered: null,
        opened: false,
        peek: null,
        pinned: false,
        settled: true,
      };
    case "leave":
      return {
        ...state,
        gathered: null,
        opened: false,
        over: null,
        peek: null,
      };
    case "over":
      return { ...state, over: action.i };
    case "peek":
      return { ...state, peek: action.i };
    case "open":
      return { ...state, opened: true };
    case "gather":
      return { ...state, gathered: action.to };
    case "run":
      return { ...state, running: action.on };
    case "glance":
      return { ...state, glance: action.link };
    case "settle":
      return { ...state, settled: true };
    case "room":
      return { ...state, room: action.room };
    default:
      return state;
  }
};

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Timers and the pointer's last press, kept between drawings. */
interface Held {
  dwell: number;
  flight: () => void;
  intent: number;
  play: number[];
  press: { x: number; y: number } | null;
  wait: number;
}

/** What the handlers read of the page as it was last drawn, and the ways to change it. */
interface Live {
  go: (k: number, wait?: number) => void;
  last: number;
  rest: () => void;
  state: StageState;
  stopRun: () => void;
  y: number[];
}

export interface Stage {
  back: () => void;
  dispatch: (action: Action) => void;
  go: (k: number, wait?: number) => void;
  held: RefObject<Held>;
  live: RefObject<Live | null>;
  playAll: () => void;
  reading: RefObject<HTMLDivElement | null>;
  rest: () => void;
  stand: ReturnType<typeof standOf>;
  state: StageState;
  stopRun: () => void;
  tower: RefObject<HTMLDivElement | null>;
}

/** The state of the stage and the few things done to it. */
export function useStage(versions: StageVersion[]): Stage {
  const last = versions.length - 1;
  const [state, dispatch] = useReducer(reduce, {
    at: last,
    gathered: null,
    glance: null,
    opened: false,
    over: null,
    peek: null,
    pinned: false,
    room: DEFAULT_ROOM,
    running: false,
    settled: true,
    shot: 0,
  });
  const tower = useRef<HTMLDivElement>(null);
  const reading = useRef<HTMLDivElement>(null);
  const held = useRef<Held>({
    dwell: 0,
    flight: () => undefined,
    intent: 0,
    play: [],
    press: null,
    wait: MOVE,
  });
  const live = useRef<Live | null>(null);

  const stand = standOf({
    at: state.at,
    gaps: versions.slice(1).map((v, i) => v.t - (versions[i]?.t ?? 0)),
    gathered: state.gathered,
    opened: state.opened,
    room: state.room,
    side: OPENING,
  });

  const rest = () => {
    clearTimeout(held.current.intent);
    clearTimeout(held.current.dwell);
  };
  const stopRun = () => {
    for (const t of held.current.play) {
      clearTimeout(t);
    }
    held.current.play = [];
    dispatch({ on: false, type: "run" });
  };
  /** Reads version `k`: the old words are struck, the new ones come off the block into place. */
  const go = (k: number, wait = MOVE) => {
    held.current.wait = wait;
    dispatch({ k: clamp(k, 0, last), last, still: reduced(), type: "select" });
  };
  const back = () => {
    stopRun();
    held.current.flight();
    dispatch({ last, type: "back" });
  };
  const playAll = () => {
    if (state.running) {
      stopRun();
      return;
    }
    held.current.flight();
    stopRun();
    dispatch({ on: true, type: "run" });
    const next = (k: number) => {
      go(k, 100);
      if (k < last) {
        held.current.play.push(window.setTimeout(() => next(k + 1), PLAY_STEP));
      } else {
        dispatch({ on: false, type: "run" });
      }
    };
    next(0);
  };

  useEffect(() => {
    live.current = { go, last, rest, state, stopRun, y: stand.y };
  });
  // The room the pile has follows the height the page gives it.
  useLayoutEffect(() => {
    const el = tower.current;
    if (!el) {
      return;
    }
    const measure = () =>
      dispatch({ room: el.clientHeight || DEFAULT_ROOM, type: "room" });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(
    () => () => {
      clearTimeout(held.current.intent);
      clearTimeout(held.current.dwell);
    },
    []
  );

  return {
    back,
    dispatch,
    go,
    held,
    live,
    playAll,
    reading,
    rest,
    stand,
    state,
    stopRun,
    tower,
  };
}

/** A version named in the address (`#at-<sha>`) is the one to read. */
export function useAddress(stage: Stage, versions: StageVersion[]) {
  useEffect(() => {
    const open = () => {
      const sha = HASH.exec(location.hash)?.groups?.sha;
      const k = sha ? versions.findIndex((v) => v.sha.startsWith(sha)) : -1;
      if (k >= 0) {
        stage.live.current?.go(k, 500);
      }
    };
    // `live` is set by the first drawing's effect, which has run by now.
    open();
    addEventListener("hashchange", open);
    return () => removeEventListener("hashchange", open);
  }, [stage.live, versions]);
}

/**
 * New words arrive from the block once it has finished moving, and are shown
 * whatever happens to the animation.
 */
export function useArrival(stage: Stage, versions: StageVersion[], id: string) {
  const { held, live, reading, tower } = stage;
  const { shot } = stage.state;
  useLayoutEffect(() => {
    if (shot === 0 || reduced()) {
      return;
    }
    for (const w of reading.current?.querySelectorAll<HTMLElement>(
      "[data-n]"
    ) ?? []) {
      w.style.opacity = "0";
    }
  }, [shot, reading]);
  useEffect(() => {
    if (shot === 0 || reduced()) {
      return;
    }
    const { wait } = held.current;
    const arriving = [
      ...(reading.current?.querySelectorAll<HTMLElement>("[data-n]") ?? []),
    ];
    const k = live.current?.state.at ?? 0;
    const version = versions[k];
    const first = setTimeout(
      () => {
        const text = wordsAfter(version?.parts ?? []);
        held.current.flight = transfer({
          arriving,
          cover: coverOf(id, text, OPENING, version?.abandoned),
          id,
          image:
            tower.current
              ?.querySelectorAll(".layer")
              [k]?.querySelector("image") ?? null,
          side: OPENING,
          text,
        });
      },
      Math.max(wait, MOVE)
    );
    const done = setTimeout(() => {
      stage.dispatch({ type: "settle" });
      for (const w of arriving) {
        w.style.opacity = "";
      }
    }, wait + SETTLE);
    return () => {
      clearTimeout(first);
      clearTimeout(done);
      held.current.flight();
    };
  }, [shot, versions, id, held, live, reading, tower, stage.dispatch]);
}

/** Leaf through with the wheel, and with the arrow keys. */
export function useLeafing(stage: Stage) {
  const { dispatch, held, live, tower } = stage;
  const router = useRouter();
  useEffect(() => {
    const el = tower.current;
    let travel = 0;
    let stepped = 0;
    const wheel = (e: WheelEvent) => {
      const l = live.current;
      const next = l ? l.state.at - Math.sign(e.deltaY) : -1;
      // At either end of the history the page scrolls as it normally would.
      if (!(l && e.deltaY) || next < 0 || next > l.last) {
        travel = 0;
        return;
      }
      e.preventDefault();
      travel += Math.abs(e.deltaY);
      if (performance.now() - stepped < WHEEL_PAUSE || travel < WHEEL_TRAVEL) {
        return;
      }
      travel = 0;
      stepped = performance.now();
      held.current.press = { x: e.clientX, y: e.clientY };
      l.rest();
      // Leafing through with the pointer on the pile keeps it gathered where it is.
      if (next < l.last && !l.state.gathered) {
        const i = l.state.over ?? l.state.at;
        dispatch({ to: { i, y: l.y[i] ?? 0 }, type: "gather" });
      }
      l.stopRun();
      l.go(next);
    };
    const keys = (e: KeyboardEvent) => {
      const l = live.current;
      if (!l || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (e.key === "Escape" && l.state.at < l.last) {
        l.stopRun();
        l.go(l.last, 0);
      } else if (e.key === "Escape") {
        router.push("/");
      } else if (step) {
        e.preventDefault();
        l.stopRun();
        l.go(l.state.at + step);
      }
    };
    // Where the last press was, so that a pointer sitting still on a new page is not read as reaching for it.
    const pressed = (e: globalThis.PointerEvent) => {
      held.current.press = { x: e.clientX, y: e.clientY };
    };
    el?.addEventListener("wheel", wheel, { passive: false });
    addEventListener("keydown", keys);
    addEventListener("pointerdown", pressed, true);
    return () => {
      el?.removeEventListener("wheel", wheel);
      removeEventListener("keydown", keys);
      removeEventListener("pointerdown", pressed, true);
    };
  }, [tower, live, held, dispatch, router]);
}

const blockOf = (e: { target: EventTarget }) =>
  e.target instanceof Element ? e.target.closest<SVGGElement>(".layer") : null;

/** What the pointer does on the pile: reach for a block, leave it, press it. */
export function usePointer(stage: Stage) {
  const { dispatch, held, live } = stage;
  /** Reaching for block `i`, or for none: it comes out, and a moment later is read. */
  const reach = (l: Live, i: number | null) => {
    l.rest();
    dispatch({ i, type: "over" });
    held.current.intent = window.setTimeout(
      () => dispatch({ i, type: "peek" }),
      i === null ? 0 : PEEK_AFTER
    );
    if (i === null) {
      return;
    }
    // Resting on a block opens the newest pile by time; an older one gathers round it.
    if (l.state.at !== l.last) {
      if (!l.state.gathered) {
        dispatch({ to: { i, y: l.y[i] ?? 0 }, type: "gather" });
      }
    } else if (!l.state.opened) {
      held.current.dwell = window.setTimeout(
        () => dispatch({ type: "open" }),
        REST
      );
    }
  };
  const move = (e: PointerEvent) => {
    const l = live.current;
    const last = held.current.press;
    if (!l || e.pointerType !== "mouse" || l.state.running) {
      return;
    }
    // After a press or a step, nothing more happens until the pointer has really moved.
    if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < MOVED) {
      return;
    }
    held.current.press = null;
    const block = blockOf(e);
    const i = block ? Number(block.dataset.i) : null;
    if (i !== l.state.over) {
      reach(l, i);
    }
  };
  const leave = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") {
      return;
    }
    live.current?.rest();
    held.current.press = null;
    dispatch({ type: "leave" });
  };
  const press = (e: { target: EventTarget }) => {
    const block = blockOf(e);
    const l = live.current;
    if (block && l) {
      l.rest();
      l.stopRun();
      l.go(Number(block.dataset.i));
    }
  };
  return { leave, move, press };
}

/** A related dot is read where this one is, after a moment's rest on it; leaving turns the page back. */
export function useGlance(stage: Stage) {
  const { dispatch, held, live } = stage;
  return (link: Around | null) => {
    clearTimeout(held.current.intent);
    if (!live.current?.state.running) {
      held.current.intent = window.setTimeout(
        () => dispatch({ link, type: "glance" }),
        link ? PEEK_AFTER : 0
      );
    }
  };
}
