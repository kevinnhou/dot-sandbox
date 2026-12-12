import Link from "next/link";
import type { ReactNode } from "react";
import type { DotPage, Ref, Version } from "@/lib/site/dot-page";
import { OPENING } from "@/lib/site/pile";
import { pictureOf } from "@/lib/site/png";
import type { Stage as StageData } from "@/lib/site/stage";
import { wordsAfter } from "@/lib/site/versions";
import { Attention, Changes, MOMENTS } from "./change";
import { WordDiff } from "./diff";
import { Stage } from "./moving/stage";
import { RefLink } from "./ref";
import { SiteHeader } from "./site-header";

const KINDS = { note: "Note", question: "Question", thought: "Thought" };
function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="m-0 list-none p-0">
      {items.map((item, at) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list, drawn once
        <li className="py-0.5" key={at}>
          {item}
        </li>
      ))}
    </ul>
  );
}

function Related({ label, items }: { label: string; items: ReactNode[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="border-rule grid gap-2 border-t py-4 sm:grid-cols-[11rem_1fr]">
      <h3 className="label-caps text-mid font-normal">{label}</h3>
      <List items={items} />
    </div>
  );
}

const refs = (list: Ref[]) => list.map((to) => <RefLink key={to.id} to={to} />);

function Relations({ dot }: { dot: DotPage }) {
  const given = (list: DotPage["continues"]) =>
    list.map((relation) => (
      <span key={relation.id}>
        <RefLink to={relation} />
        {relation.quotes.map((quote) => (
          <q
            className="text-mid mt-1 block pl-4 text-[16px] italic"
            key={quote}
          >
            {quote}
          </q>
        ))}
      </span>
    ));
  const any =
    dot.continues.length +
    dot.assumes.length +
    dot.continuedBy.length +
    dot.assumedBy.length +
    dot.referencedBy.length;
  if (any === 0) {
    return null;
  }
  return (
    <section aria-labelledby="relations" className="below">
      <h2 className="label-caps mb-3 font-normal" id="relations">
        Relationships
      </h2>
      <Related items={given(dot.continues)} label="Continues" />
      <Related items={given(dot.assumes)} label="Assumes" />
      <Related items={refs(dot.continuedBy)} label="Continued by" />
      <Related items={refs(dot.assumedBy)} label="Assumed by" />
      <Related items={refs(dot.referencedBy)} label="Mentioned by" />
    </section>
  );
}

function Moment({ version }: { version: Version }) {
  const anchor = `v-${version.sha.slice(0, 7)}`;
  return (
    <li className="border-rule border-t py-5" id={anchor}>
      <p className="label-caps text-mid">
        <a className="hover:text-ink" href={`#${anchor}`}>
          {version.day}
        </a>{" "}
        · {MOMENTS[version.type]} ·{" "}
        <Link className="hover:text-ink" href={`/-/moment/${version.sha}`}>
          The whole moment
        </Link>
      </p>
      {version.reason ? (
        <p className="mt-2 max-w-[38rem] whitespace-pre-line italic">
          {version.reason}
        </p>
      ) : null}
      <Changes version={version} />
      <Attention moment={version} />
      {version.with.length > 0 && (
        <p className="text-mid mt-2 text-[16px]">
          Changed together with{" "}
          {version.with.map((to, at) => (
            <span key={to.id}>
              {at > 0 && ", "}
              <RefLink to={to} />
            </span>
          ))}
        </p>
      )}
      {version.diff ? (
        <details className="mt-3">
          <summary className="label text-mid cursor-pointer">
            The words that changed
          </summary>
          <div className="mt-3 max-w-[38rem]">
            <WordDiff diff={version.diff} />
          </div>
        </details>
      ) : null}
    </li>
  );
}

function History({ dot }: { dot: DotPage }) {
  return (
    <section aria-labelledby="history" className="below">
      <h2 className="label-caps mb-3 font-normal" id="history">
        History
      </h2>
      <ol className="border-rule m-0 list-none border-b p-0">
        {dot.history.map((version) => (
          <Moment key={version.sha} version={version} />
        ))}
      </ol>
    </section>
  );
}

/** What is said above the title: its kind and status, its investigations, what it continues and what continues it. */
function Above({ dot, id }: { dot: DotPage; id: string }) {
  const abandoned = dot.status === "abandoned";
  const stale = dot.indicators.filter(({ type }) => type === "continues");
  const kin = [
    dot.continues.length > 0 && (
      <span key="from">
        continues{" "}
        {dot.continues.map((to, at) => (
          <span key={to.id}>
            {at > 0 && ", "}
            <RefLink to={to} />
          </span>
        ))}
      </span>
    ),
    dot.continuedBy.length > 0 && (
      <span key="by">
        continued by{" "}
        {dot.continuedBy.map((to, at) => (
          <span key={to.id}>
            {at > 0 && ", "}
            <RefLink to={to} />
          </span>
        ))}
      </span>
    ),
    ...stale.map(({ target, withdrawn }) => (
      <b key={`stale-${target.id}`}>
        {target.title ?? target.id} has{" "}
        {withdrawn ? "been abandoned" : "changed"} since this idea continued it
      </b>
    )),
  ].filter(Boolean);
  return (
    <>
      <p className="label-caps kind">
        {KINDS[dot.kind]} ·{" "}
        {abandoned ? <strong>Abandoned</strong> : dot.status}
      </p>
      {(dot.starts || dot.investigations.length > 0) && (
        <p className="partof">
          {dot.starts ? (
            <Link href={`/#q-${id}`}>
              <span>asks</span> {dot.starts}
            </Link>
          ) : null}
          {dot.investigations.map(({ name, start }) => (
            <Link href={`/#q-${start.id}`} key={`${start.id}:${name}`}>
              <span>part of</span> {name}
            </Link>
          ))}
        </p>
      )}
      {kin.length > 0 && (
        <p className="kin">
          {kin.map((part, at) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list, drawn once
            <span key={at}>
              {at > 0 && " · "}
              {part}
            </span>
          ))}
        </p>
      )}
    </>
  );
}

function Under({ dot }: { dot: DotPage }) {
  if (!dot.source) {
    return null;
  }
  return (
    <p className="source">
      From{" "}
      {dot.source.url ? (
        <a href={dot.source.url}>{dot.source.title}</a>
      ) : (
        dot.source.title
      )}
    </p>
  );
}

/** What else a moment did, drawn under its reason on the stage. */
function Extras({ version }: { version: Version }) {
  return (
    <div className="extras">
      <Changes version={version} />
      <Attention moment={version} />
      {version.with.length > 0 && (
        <p>
          Changed together with{" "}
          {version.with.map((to, at) => (
            <span key={to.id}>
              {at > 0 && ", "}
              <RefLink to={to} />
            </span>
          ))}
        </p>
      )}
      <p className="label">
        <Link href={`/-/moment/${version.sha}`}>The whole moment</Link>
      </p>
    </div>
  );
}

/**
 * A dot's page: its versions as a pile with the writing beside it, the dots
 * around it, and under them the whole record in plain lists.
 */
export function DotView({
  children,
  dot,
  id,
  stage,
}: {
  children: ReactNode;
  dot: DotPage;
  id: string;
  stage: StageData;
}) {
  const byMoment = new Map(dot.history.map((v) => [v.sha, v]));
  return (
    <main className="page wide">
      <SiteHeader aside={<Link href="/">← all ideas</Link>} />
      <Stage
        above={<Above dot={dot} id={id} />}
        born={dot.born}
        covers={stage.versions.map((v) =>
          pictureOf(id, wordsAfter(v.parts), OPENING, v.abandoned)
        )}
        extras={stage.versions.map((v) => {
          const version = byMoment.get(v.sha);
          return version ? <Extras key={v.sha} version={version} /> : null;
        })}
        id={id}
        links={stage.links.map(({ text, ...link }) => ({
          ...link,
          cover: pictureOf(link.id, text, 34, link.abandoned),
        }))}
        title={dot.title}
        under={<Under dot={dot} />}
        versions={stage.versions}
      >
        {children}
      </Stage>
      <Relations dot={dot} />
      <History dot={dot} />
    </main>
  );
}
