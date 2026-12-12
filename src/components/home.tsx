import Link from "next/link";
import type { ReactNode } from "react";
import type { Branch, Home, Node, Tile } from "@/lib/site/home";
import { Changes, MOMENTS } from "./change";
import { WordDiff } from "./diff";
import { RefLink } from "./ref";

const PAGE = "mx-auto w-full max-w-[1120px] px-[var(--gutter)] py-14";

const KINDS = { note: "Note", question: "Question", thought: "Thought" };

/** A dot drawn in full. */
function TileCard({ tile }: { tile: Tile }) {
  return (
    <Link
      className="tile"
      data-abandoned={tile.abandoned}
      data-versions={Math.min(tile.versions, 3)}
      href={`/${tile.id}`}
    >
      <span className="label-caps text-mid block">
        {KINDS[tile.kind]} · {tile.abandoned ? "Abandoned" : tile.status}
      </span>
      <span className="mt-1 block leading-[1.25]">{tile.title}</span>
      <span className="label text-faint mt-2 block">
        {tile.versions} {tile.versions === 1 ? "version" : "versions"} ·{" "}
        {tile.last}
      </span>
      {tile.finding ? (
        <span className="label text-ink mt-1 block whitespace-nowrap underline underline-offset-4">
          Re-check
        </span>
      ) : null}
    </Link>
  );
}

function BranchView({
  branch,
  centred,
}: {
  branch: Branch;
  centred?: boolean;
}) {
  return (
    <div className="mb-4">
      {branch.name ? (
        <h3
          className={`label-caps mb-3 font-normal ${centred ? "mx-auto max-w-[18rem] text-center" : ""}`}
        >
          {branch.name}
        </h3>
      ) : null}
      {branch.name && centred ? (
        <span
          aria-hidden="true"
          className="bg-line mx-auto mb-0 block h-6 w-px"
        />
      ) : null}
      <div className="overflow-x-auto pb-2">
        <ul className="tree">
          <NodeView node={branch.root} />
        </ul>
      </div>
    </div>
  );
}

/** What hangs from a dot's parent: the dot, or the group that starts at it. */
function NodeView({ node }: { node: Node }) {
  if (node.inside) {
    return (
      <li>
        <BranchView branch={node.inside} centred />
      </li>
    );
  }
  return (
    <li>
      {node.tile ? (
        <TileCard tile={node.tile} />
      ) : (
        <Link className="ghost" href={`/${node.id}`}>
          <span className="label-caps block">Also here</span>
          {node.ref.title}
        </Link>
      )}
      {node.also.length > 0 && (
        <p className="label text-mid mt-2 max-w-[13.5rem]">
          also continues{" "}
          {node.also.map((to, at) => (
            <span key={to.id}>
              {at > 0 && ", "}
              <RefLink to={to} />
            </span>
          ))}
        </p>
      )}
      {node.children.length > 0 && (
        <ul data-column={node.column || undefined}>
          {node.children.map((child) => (
            <NodeView key={child.id} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

interface RowOf {
  depth: number;
  name?: string;
  node?: Node;
}

/** A branch as rows, depth first: a group inside it follows, under its name. */
function rows(branch: Branch, depth = 0): RowOf[] {
  const out: RowOf[] = [];
  const walk = (node: Node, level: number) => {
    if (node.inside) {
      out.push({ depth: level + 1, name: node.inside.name });
      out.push(...rows(node.inside, level + 1));
      return;
    }
    out.push({ depth: level, node });
    for (const child of node.children) {
      walk(child, level);
    }
  };
  walk(branch.root, depth);
  return out;
}

function Row({ node }: { node: Node }) {
  const { tile } = node;
  if (!tile) {
    return (
      <p className="text-soft py-2 text-[16px]">
        {node.ref.title}{" "}
        <span className="label-caps">· shown in another line</span>
      </p>
    );
  }
  return (
    <details className="border-rule border-t py-2">
      <summary className="grid cursor-pointer grid-cols-[minmax(0,12rem)_1fr] items-center gap-4 max-sm:grid-cols-1">
        <span className="text-[16px] leading-[1.25]">
          {tile.title}
          {tile.finding ? (
            <span className="label ml-2 whitespace-nowrap underline underline-offset-4">
              Re-check
            </span>
          ) : null}
        </span>
        <span aria-hidden="true" className="relative block h-5">
          <span
            className="bg-ink absolute top-1/2 block h-px"
            style={{
              left: `${tile.life.from}%`,
              width: `${Math.max(tile.life.to - tile.life.from, 0.3)}%`,
            }}
          />
          {tile.life.ticks.map((at, i) => (
            <span
              className="bg-ink absolute top-1 block h-3 w-px"
              key={`${tile.moments[i]?.sha}`}
              style={{ left: `${at}%` }}
            />
          ))}
        </span>
      </summary>
      <ol className="m-0 mt-3 list-none pl-0">
        {tile.moments.map(({ day, reason, sha }) => (
          <li className="py-1 text-[16px]" key={sha}>
            <Link
              className="label text-mid hover:text-ink"
              href={`/-/moment/${sha}`}
            >
              {day}
            </Link>{" "}
            <span className="italic">{reason}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[16px]">
        <Link
          className="decoration-line underline underline-offset-4"
          href={`/${tile.id}`}
        >
          Read it
        </Link>
      </p>
    </details>
  );
}

function Timeline({ home }: { home: Home }) {
  return (
    <div>
      {home.groups.map((group) => (
        <section className="mb-10" key={group.root.id}>
          {group.name ? (
            <h3 className="label-caps mb-3 font-normal">{group.name}</h3>
          ) : null}
          {rows(group).map(({ depth, name, node }) => (
            <div
              key={node?.id ?? `name:${name}`}
              style={{ paddingLeft: `${depth * 24}px` }}
            >
              {node ? (
                <Row node={node} />
              ) : (
                <h4 className="label-caps mt-6 mb-2 font-normal">{name}</h4>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

function Featured({ home }: { home: Home }) {
  const { featured } = home;
  if (!featured) {
    return null;
  }
  return (
    <section aria-labelledby="latest" className="mt-12">
      <h2 className="label-caps mb-3 font-normal" id="latest">
        The latest revision
      </h2>
      <p className="label-caps text-mid">
        {featured.day} · {MOMENTS[featured.type]}
      </p>
      {featured.reason ? (
        <p className="mt-2 max-w-[38rem] text-[26px] leading-[1.25] italic">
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
  return (
    <section aria-labelledby="recent" className="mt-16">
      <h2 className="label-caps mb-3 font-normal" id="recent">
        Recent moments
      </h2>
      <ol className="border-rule m-0 list-none border-b p-0">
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
      </p>
    </section>
  );
}

function Groups({ home }: { home: Home }) {
  const none = home.groups.length === 0 && home.single.length === 0;
  if (none) {
    return null;
  }
  return (
    <section aria-labelledby="groups" className="views mt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="label-caps font-normal" id="groups">
          Lines of thought
        </h2>
        <fieldset className="label m-0 flex gap-5 border-0 p-0">
          <legend className="sr-only">How the groups are drawn</legend>
          <ViewChoice checked id="stacks" label="Stacks" />
          <ViewChoice id="timeline" label="Timeline" />
        </fieldset>
      </div>
      {home.attention > 0 && (
        <p className="label text-mid mt-3">
          {home.attention} {home.attention === 1 ? "dot has" : "dots have"} a
          change to re-check in what {home.attention === 1 ? "it" : "they"} rely
          on.
        </p>
      )}
      <div className="view-stacks mt-8">
        {home.groups.map((group) => (
          <BranchView branch={group} key={group.root.id} />
        ))}
      </div>
      <div className="view-timeline mt-8">
        <Timeline home={home} />
      </div>
      {home.single.length > 0 && (
        <div className="mt-10">
          <h3 className="label-caps mb-4 font-normal">On their own</h3>
          <div className="flex flex-wrap gap-x-6 gap-y-5">
            {home.single.map((tile) => (
              <TileCard key={tile.id} tile={tile} />
            ))}
          </div>
        </div>
      )}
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
      <label
        className="text-mid peer-checked:text-ink cursor-pointer underline-offset-4 peer-checked:underline"
        htmlFor={`view-${id}`}
      >
        {label}
      </label>
    </span>
  );
}

/** The homepage: the latest revision, the groups of dots, the recent moments. */
export function HomeView({ home }: { home: Home }) {
  const empty =
    home.groups.length === 0 && home.single.length === 0 && !home.featured;
  return (
    <main className={PAGE}>
      <header>
        <h1 className="text-[38px] leading-[1.1] max-sm:text-[30px]">[dot]</h1>
        <p className="label text-mid mt-4">
          <Link className="hover:text-ink" href="/-/timeline">
            Timeline
          </Link>{" "}
          ·{" "}
          <a className="hover:text-ink" href="/feed.xml">
            Feed
          </a>
        </p>
      </header>
      {empty ? (
        <p className="text-mid mt-12">Nothing has been written yet.</p>
      ) : null}
      <Featured home={home} />
      <Groups home={home} />
      {home.recent.length > 0 && <Recent home={home} />}
    </main>
  );
}
