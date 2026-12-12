import type { ReactNode } from "react";
import type { Json } from "@/lib/history/parse";
import type { DotPage, Ref, Version } from "@/lib/site/dot-page";
import { WordDiff } from "./diff";
import { RefLink } from "./ref";

const KINDS = { note: "Note", question: "Question", thought: "Thought" };
const ASSETS = { add: "added", del: "removed", mod: "changed" };
const MOMENTS = { dot: "New", revise: "Revised", revisit: "Revisited" };

/** A value of a field as a line shows it. */
function show(value: Json | undefined): string {
  if (value === undefined) {
    return "none";
  }
  return typeof value === "string" ? `“${value}”` : JSON.stringify(value);
}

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

function Facts({ dot }: { dot: DotPage }) {
  const facts = [
    `Born ${dot.born}`,
    ...(dot.revisited ? [`Last revisited ${dot.revisited}`] : []),
    ...(dot.confidence === undefined ? [] : [`Confidence ${dot.confidence}%`]),
  ];
  return (
    <p className="label text-faint mt-5">
      {facts.map((fact, at) => (
        <span key={fact}>
          {at > 0 && " · "}
          {fact}
        </span>
      ))}
    </p>
  );
}

function Header({ dot }: { dot: DotPage }) {
  const abandoned = dot.status === "abandoned";
  return (
    <header className="pb-8">
      <p className="label-caps text-mid">
        {KINDS[dot.kind]} ·{" "}
        {abandoned ? (
          <strong className="border-ink text-ink border px-1.5 py-0.5 font-medium">
            Abandoned
          </strong>
        ) : (
          dot.status
        )}
      </p>
      <h1 className="mt-3 text-[38px] leading-[1.1] max-sm:text-[30px]">
        {dot.title}
      </h1>
      <Facts dot={dot} />
      {dot.source ? (
        <p className="text-mid mt-3 text-[16px]">
          From{" "}
          {dot.source.url ? (
            <a
              className="decoration-line hover:decoration-ink underline underline-offset-4"
              href={dot.source.url}
            >
              {dot.source.title}
            </a>
          ) : (
            dot.source.title
          )}
        </p>
      ) : null}
      {dot.starts ? (
        <p className="text-mid mt-4 text-[16px]">
          Starts the investigation “{dot.starts}”
        </p>
      ) : null}
      {dot.investigations.map(({ name, start }) => (
        <p className="text-mid mt-1 text-[16px]" key={`${start.id}:${name}`}>
          In the investigation “{name}”, which starts at <RefLink to={start} />
        </p>
      ))}
    </header>
  );
}

/** A quiet note for each thing this dot relies on that has changed since (§8.6). */
function Indicators({ dot }: { dot: DotPage }) {
  if (dot.indicators.length === 0) {
    return null;
  }
  return (
    <aside
      aria-label="What this relies on has changed"
      className="border-line mb-8 border-l pl-4"
    >
      {dot.indicators.map(({ day, target, type, withdrawn }) => (
        <p className="label text-mid py-0.5" key={`${type}:${target.id}`}>
          {type === "continues" ? "Continues" : "Assumes"}{" "}
          <RefLink to={target} />,{" "}
          {withdrawn
            ? "which has been abandoned"
            : `which has changed since ${day}`}
        </p>
      ))}
    </aside>
  );
}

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
    <section aria-labelledby="relations" className="mt-14">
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

function Changes({ version }: { version: Version }) {
  const lines = [
    ...version.fields.map(
      ({ from, name, to }) => `${name}: ${show(from)} → ${show(to)}`
    ),
    ...version.assets.map(({ op, path }) => `${ASSETS[op]} ${path}`),
    ...(version.moved ? [`moved to ${version.moved.to}`] : []),
  ];
  if (lines.length === 0 || version.birth) {
    return null;
  }
  return (
    <ul className="label text-mid m-0 mt-2 list-none p-0">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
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
        · {MOMENTS[version.type]}
      </p>
      {version.reason ? (
        <p className="mt-2 max-w-[38rem] whitespace-pre-line italic">
          {version.reason}
        </p>
      ) : null}
      <Changes version={version} />
      {version.checked.length > 0 && (
        <p className="text-mid mt-2 text-[16px]">
          Looked again at{" "}
          {version.checked.map((to, at) => (
            <span key={to.id}>
              {at > 0 && ", "}
              <RefLink to={to} />
            </span>
          ))}
        </p>
      )}
      {version.deferred.map(({ ref, until }) => (
        <p className="text-mid mt-2 text-[16px]" key={ref.id}>
          Put off looking again at <RefLink to={ref} /> until {until}
        </p>
      ))}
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
    <section aria-labelledby="history" className="mt-14">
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

/** A dot's page: the writing, then what surrounds it and how it came to be. */
export function DotView({
  children,
  dot,
}: {
  children: ReactNode;
  dot: DotPage;
}) {
  return (
    <main className="mx-auto w-full max-w-[1120px] px-[var(--gutter)] py-14">
      <article>
        <Header dot={dot} />
        <Indicators dot={dot} />
        <div className="writing max-w-[38rem]">{children}</div>
      </article>
      <Relations dot={dot} />
      <History dot={dot} />
    </main>
  );
}
