import Link from "next/link";
import type { ReactNode } from "react";
import { shortDay } from "@/lib/site/days";
import type { Branch, Home, Node, Tile } from "@/lib/site/home";
import { pictureOf } from "@/lib/site/png";
import { Changes, MOMENTS } from "./change";
import { cx } from "./cx";
import { WordDiff } from "./diff";
import { FieldLights } from "./moving/field";
import { Lines } from "./moving/lines";
import { Pile } from "./pile";
import { RefLink } from "./ref";
import { SiteHeader } from "./site-header";

/** The side of a block on the front page. */
const SIDE = 106;

/** One block for each version of a dot, drawn with its cover. */
const layersOf = (tile: Tile) =>
  tile.versions.map((v) => ({
    abandoned: v.abandoned,
    cover: pictureOf(tile.id, v.text, SIDE, v.abandoned),
    sha: v.sha,
    tip: `${shortDay(v.day)} · ${v.headline}`,
  }));

/** What is said under a dot's name: what has changed under it, where else it is, or what else it continues. */
function captionOf(node: Node, root: boolean): string {
  const { finding } = node.tile;
  if (node.elsewhere) {
    return `drawn ${node.elsewhere}`;
  }
  if (finding) {
    return `${finding.type} ${finding.target.title ?? finding.target.id}, which ${finding.withdrawn ? "has been abandoned" : "has changed"}`;
  }
  if (node.also.length > 0) {
    return `${root ? "" : "also "}continues ${node.also.map((to) => to.title ?? to.id).join(" and ")}`;
  }
  return node.tile.abandoned ? "abandoned" : "";
}

/** A dot: its pile of versions, and under it its name and what is said of it. One tab stop. */
function Stack({ node, root }: { node: Node; root: boolean }) {
  const { tile } = node;
  return (
    <Link
      className="stack"
      data-abandoned={tile.abandoned || undefined}
      data-elsewhere={node.elsewhere ? "" : undefined}
      data-id={tile.id}
      data-moved={tile.finding ? "" : undefined}
      data-premise={tile.premise ? "" : undefined}
      href={`/${tile.id}`}
    >
      <span className="art">
        <Pile
          layers={layersOf(tile)}
          outline={node.elsewhere !== undefined}
          side={SIDE}
        />
      </span>
      <span className="name about">
        <span className="title">{tile.title}</span>
        <small>{captionOf(node, root)}</small>
      </span>
    </Link>
  );
}

/** What hangs from a dot's parent: the dot, or the group that starts at it. */
function TreeNode({ node, root = false }: { node: Node; root?: boolean }) {
  if (node.inside) {
    return (
      <li>
        <Group branch={node.inside} nested />
      </li>
    );
  }
  return (
    <li>
      <Stack node={node} root={root} />
      {node.children.length > 0 && (
        <ul data-column={node.column || undefined}>
          {node.children.map((child) => (
            <TreeNode key={child.id} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** A group: its name, if it has one, over a tree of what continues what. */
function Group({ branch, nested }: { branch: Branch; nested?: boolean }) {
  const Heading = nested ? "h3" : "h2";
  return (
    <section
      className={cx("inv", nested && "sub")}
      id={branch.name ? `q-${branch.root.id}` : undefined}
    >
      {branch.name ? <Heading className="ask">{branch.name}</Heading> : null}
      <div className="treewrap">
        <ul className="tree">
          <TreeNode node={branch.root} root />
        </ul>
      </div>
    </section>
  );
}

function Alone({ tiles }: { tiles: Tile[] }) {
  if (tiles.length === 0) {
    return null;
  }
  return (
    <section className="inv">
      <h2 className="ask none">On their own</h2>
      <div className="cluster">
        {tiles.map((tile) => (
          <Stack
            key={tile.id}
            node={{
              also: [],
              children: [],
              column: false,
              id: tile.id,
              ref: { id: tile.id, title: tile.title },
              tile,
            }}
            root
          />
        ))}
      </div>
    </section>
  );
}

function ViewChoice({
  checked,
  id,
  label,
}: {
  checked?: boolean;
  id: string;
  label: ReactNode;
}) {
  return (
    <span>
      <input
        className="peer sr-only"
        defaultChecked={checked}
        id={`view-${id}`}
        name="view"
        type="radio"
      />
      <label htmlFor={`view-${id}`}>{label}</label>
    </span>
  );
}

/**
 * The groups of dots (ARCHITECTURE.md §13.2). The switch is two radio buttons,
 * so it needs no script and is reached from the keyboard; it changes which
 * drawing shows and nothing else.
 */
function Groups({ home }: { home: Home }) {
  if (home.groups.length === 0 && home.single.length === 0) {
    return null;
  }
  return (
    <div className="views">
      <fieldset className="switch label">
        <legend className="sr-only">How the groups are drawn</legend>
        <ViewChoice checked id="stacks" label="stacks" />
        <ViewChoice id="timeline" label="timeline" />
      </fieldset>
      <p className="summary">
        {home.dots} {home.dots === 1 ? "idea" : "ideas"}
        {home.investigations > 0 &&
          ` · ${home.investigations} ${home.investigations === 1 ? "investigation" : "investigations"}`}
        {home.attention > 0 && (
          <>
            {" · "}
            <input className="peer sr-only" id="spot" type="checkbox" />
            <label className="spot" htmlFor="spot">
              {home.attention} to re-check
            </label>
          </>
        )}
      </p>
      <div className="view-stacks">
        <div className="field">
          <FieldLights kin={home.kin} />
          {home.groups.map((group) => (
            <Group branch={group} key={group.root.id} />
          ))}
          <Alone tiles={home.single} />
        </div>
      </div>
      <div className="view-timeline">
        <Lines lines={home.lines} />
      </div>
    </div>
  );
}

function Featured({ home }: { home: Home }) {
  const { featured } = home;
  if (!featured) {
    return null;
  }
  return (
    <section aria-labelledby="latest" className="below">
      <h2 className="label-caps" id="latest">
        The latest revision
      </h2>
      <p className="label-caps text-mid mt-3">
        {featured.day} · {MOMENTS[featured.type]}
      </p>
      {featured.reason ? (
        <p className="mt-2 max-w-[38rem] text-[22px] leading-[1.3] italic">
          {featured.reason}
        </p>
      ) : null}
      {featured.dots.map(({ change, ref }) => (
        <div className="mt-6 max-w-[38rem]" key={ref.id}>
          <p>
            <RefLink to={ref} />
          </p>
          {change ? <Changes version={change} /> : null}
          {change?.diff ? (
            <div className="mt-3">
              <WordDiff diff={change.diff} />
            </div>
          ) : null}
        </div>
      ))}
      <p className="label mt-4">
        <Link
          className="text-mid hover:text-ink"
          href={`/-/moment/${featured.sha}`}
        >
          The whole moment
        </Link>
      </p>
    </section>
  );
}

function Recent({ home }: { home: Home }) {
  if (home.recent.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="recent" className="below">
      <h2 className="label-caps" id="recent">
        Recent moments
      </h2>
      <ol className="border-rule m-0 mt-3 list-none border-b p-0">
        {home.recent.map((moment) => (
          <li
            className="border-rule grid gap-1 border-t py-4 sm:grid-cols-[11rem_1fr] sm:gap-x-6"
            key={moment.sha}
          >
            <p className="label-caps text-mid">
              <Link className="hover:text-ink" href={`/-/moment/${moment.sha}`}>
                {moment.day}
              </Link>{" "}
              · {MOMENTS[moment.type]}
            </p>
            <p className="text-[16px]">
              {moment.reason ? (
                <span className="italic">{moment.reason} </span>
              ) : null}
              <span className="text-mid">
                {moment.dots.map((to, at) => (
                  <span key={to.id}>
                    {at > 0 && ", "}
                    <RefLink to={to} />
                  </span>
                ))}
              </span>
            </p>
          </li>
        ))}
      </ol>
      <p className="label mt-4">
        <Link className="text-mid hover:text-ink" href="/-/timeline">
          Every moment
        </Link>
        <span className="text-mid"> · </span>
        <a className="text-mid hover:text-ink" href="/feed.xml">
          Feed
        </a>
      </p>
    </section>
  );
}

/** The homepage: the groups of dots, then the latest revision and the recent moments. */
export function HomeView({ home }: { home: Home }) {
  const empty =
    home.groups.length === 0 && home.single.length === 0 && !home.featured;
  return (
    <main className="page">
      <SiteHeader tagline="Things I think, and how they change." />
      {empty ? (
        <p className="text-mid mt-12 text-center">
          Nothing has been written yet.
        </p>
      ) : null}
      <Groups home={home} />
      <Featured home={home} />
      <Recent home={home} />
    </main>
  );
}
