import type { ReactNode } from "react";
import { boxOf, H, halfOf, outlineOf, slabOf, stepOf } from "@/lib/site/pile";
import { cx } from "./cx";

/** The hatching of a block's right side: one pattern for the whole page. */
export function HatchDefs() {
  return (
    <svg
      aria-hidden="true"
      height="0"
      style={{ position: "absolute" }}
      width="0"
    >
      <defs>
        <pattern
          height="3"
          id="hatch"
          patternTransform="rotate(35)"
          patternUnits="userSpaceOnUse"
          width="3"
        >
          <rect height="3" style={{ fill: "var(--ground)" }} width="3" />
          <path className="hatch-line" d="M0 0V3" />
        </pattern>
      </defs>
    </svg>
  );
}

/** The three faces of a block at height `z`, and the picture printed on its top. */
export function Block({
  cover,
  side,
  z,
}: {
  /** The picture as an address; none draws the block as an outline. */
  cover?: string;
  side: number;
  z: number;
}) {
  const { face, left, right } = slabOf(side, z);
  const w = halfOf(side);
  return (
    <>
      <polygon className="left" points={left} />
      <polygon className="right" points={right} />
      <polygon className="face" points={face} />
      {cover ? (
        <image
          height={Math.ceil(side)}
          href={cover}
          width={Math.ceil(2 * w)}
          x={-w}
          y={-(z + H)}
        />
      ) : null}
    </>
  );
}

/** One version of a pile on the front page. */
export interface Layer {
  abandoned: boolean;
  cover?: string;
  /** The moment it is. */
  sha: string;
  /** What pointing at it says. */
  tip: string;
}

/**
 * A pile of blocks, one for each version, the newest on top. Each block is a
 * `.layer` that the page's script lights and reads; the still shape over it
 * takes the pointer, so the block can move under it.
 */
export function Pile({
  layers,
  outline,
  side,
}: {
  layers: Layer[];
  /** Drawn as outlines only: the dot is drawn in full elsewhere. */
  outline?: boolean;
  side: number;
}): ReactNode {
  const n = layers.length;
  const step = stepOf(n);
  const box = boxOf(n, side);
  const dead = layers.at(-1)?.abandoned;
  return (
    <svg
      aria-hidden="true"
      className={cx("pile", dead && "dead")}
      height={box.height.toFixed(1)}
      viewBox={`${box.x.toFixed(1)} ${box.top.toFixed(1)} ${box.width.toFixed(1)} ${box.height.toFixed(1)}`}
      width={box.width.toFixed(1)}
    >
      {layers.map(({ abandoned, cover, sha, tip }, i) => (
        <g
          className={cx("layer", abandoned && "dead")}
          data-i={i}
          data-sha={sha}
          data-tip={tip}
          key={sha}
        >
          <g className="block">
            <Block
              cover={outline ? undefined : cover}
              side={side}
              z={i * step}
            />
          </g>
          <path className="hit" d={outlineOf(side, i * step)} />
        </g>
      ))}
    </svg>
  );
}

/** A dot as one block with its latest cover, or, with none, as an outline. */
export function Part({
  cover,
  dead,
  side = 34,
}: {
  cover?: string;
  dead?: boolean;
  side?: number;
}) {
  const box = boxOf(1, side);
  return (
    <svg
      aria-hidden="true"
      className={cx("pile", dead && "dead")}
      height={box.height.toFixed(1)}
      viewBox={`${box.x.toFixed(1)} ${box.top.toFixed(1)} ${box.width.toFixed(1)} ${box.height.toFixed(1)}`}
      width={box.width.toFixed(1)}
    >
      <g className={cover ? undefined : "ghost"}>
        <Block cover={cover} side={side} z={0} />
      </g>
    </svg>
  );
}
