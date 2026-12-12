// From the cover to the page (ARCHITECTURE.md §13.7). A tile of the cover stands
// for a phrase, so the new words of a phrase are made of its tile's own pixels:
// they lift off the block, cross the page and settle as the words that are new.
// Drawing only: the words are on the page whether or not this runs, and the
// caller shows them again when it ends or is cancelled.
import type { Cover } from "@/lib/site/cover";
import { inkedOf, phraseOfWords } from "@/lib/site/cover";
import { EACH, FLIGHT, JOURNEY, SHOW, SPREAD } from "./pace";

const MOST_WORDS = 80;
const ARC = 40;

const clamp = (n: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, n));

let scratch: HTMLCanvasElement | null = null;

/** The pixels a word is made of, where it sits on the screen. */
function letters(span: HTMLElement): [number, number][] {
  const r = span.getBoundingClientRect();
  const style = getComputedStyle(span);
  scratch ??= document.createElement("canvas");
  scratch.width = Math.max(1, Math.ceil(r.width));
  scratch.height = Math.max(1, Math.ceil(r.height));
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return [];
  }
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.fillText((span.textContent ?? "").trim(), 0, scratch.height / 2);
  const { data } = ctx.getImageData(0, 0, scratch.width, scratch.height);
  const grain = Math.max(1.5, Number.parseFloat(style.fontSize) / 15);
  const out: [number, number][] = [];
  for (let y = 0; y < scratch.height; y += grain) {
    for (let x = 0; x < scratch.width; x += grain) {
      if (
        (data[(Math.floor(y) * scratch.width + Math.floor(x)) * 4 + 3] ?? 0) >
        100
      ) {
        out.push([r.left + x, r.top + y]);
      }
    }
  }
  return out;
}

interface Bit {
  wait: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * Pixels leave the cover in `image`, cross the page and settle as the words in
 * `arriving`. Each word is shown (its opacity cleared) when its last pixel is
 * home. Returns a function that stops it and shows every word at once.
 */
export function transfer({
  arriving,
  cover,
  id,
  image,
  side,
  text,
}: {
  arriving: HTMLElement[];
  cover: Cover;
  id: string;
  image: Element | null;
  side: number;
  text: string;
}): () => void {
  const show = (span: HTMLElement, ms: number, delay = 0) => {
    span.style.transition = `opacity ${ms}ms ${delay}ms`;
    span.style.opacity = "";
  };
  const onScreen = arriving
    .filter((w) => {
      const r = w.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0;
    })
    .slice(0, MOST_WORDS);
  for (const w of arriving) {
    if (!onScreen.includes(w)) {
      show(w, 800, 500);
    }
  }
  if (onScreen.length === 0 || !image) {
    return () => undefined;
  }
  const box = image.getBoundingClientRect();
  const scale = box.width / cover.cols;
  const phrase = phraseOfWords(text);
  const sources = new Map<number, [number, number][]>();
  const each = Math.min(EACH, FLIGHT / onScreen.length);
  let waiting = onScreen.map((span, n) => {
    const which = phrase[Number(span.dataset.w)] ?? 0;
    let from = sources.get(which);
    if (!from) {
      from = inkedOf(id, text, side, cover, which);
      sources.set(which, from);
    }
    const pool = from;
    const bits: Bit[] = letters(span).map(([x, y]) => {
      const [fx, fy] = pool[Math.floor(Math.random() * pool.length)] ?? [0, 0];
      return {
        wait: Math.random() * SPREAD,
        x0: box.left + fx * scale,
        x1: x,
        y0: box.top + fy * scale + scrollY,
        y1: y + scrollY,
      };
    });
    return { bits, span, start: n * each };
  });

  const air = document.createElement("canvas");
  air.className = "air";
  const dpr = devicePixelRatio || 1;
  air.width = innerWidth * dpr;
  air.height = innerHeight * dpr;
  document.body.appendChild(air);
  const ctx = air.getContext("2d");
  const ink = getComputedStyle(document.body).color;
  const began = performance.now();
  const [first] = onScreen;
  const big = Math.max(
    1.5,
    Number.parseFloat(first ? getComputedStyle(first).fontSize : "17") / 17
  );
  let frame = 0;
  const land = () => {
    cancelAnimationFrame(frame);
    air.remove();
  };
  const step = (now: number) => {
    if (!ctx) {
      return;
    }
    const t = now - began;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.fillStyle = ink;
    // Every pixel of a frame is one path, drawn once.
    ctx.beginPath();
    waiting = waiting.filter(({ bits, span, start }) => {
      // Once the last of its pixels is home, the word itself takes over.
      if (t > start + SPREAD + JOURNEY) {
        show(span, SHOW);
        return false;
      }
      for (const b of bits) {
        const p = clamp((t - start - b.wait) / JOURNEY);
        if (!p) {
          continue;
        }
        // Sine in and out: no moment at which a pixel seems to start or stop.
        const e = 0.5 - Math.cos(Math.PI * p) / 2;
        const size = 1 + (big - 1) * e;
        ctx.rect(
          b.x0 + (b.x1 - b.x0) * e,
          b.y0 + (b.y1 - b.y0) * e - Math.sin(Math.PI * e) * ARC - scrollY,
          size,
          size
        );
      }
      return true;
    });
    ctx.fill();
    if (waiting.length > 0) {
      frame = requestAnimationFrame(step);
    } else {
      land();
    }
  };
  frame = requestAnimationFrame(step);
  return () => {
    land();
    for (const { span } of waiting) {
      span.style.opacity = "";
    }
  };
}
