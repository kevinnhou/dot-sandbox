import Link from "next/link";
import type { Entry, MomentPage, Month } from "@/lib/site/moment-pages";
import { Attention, Changes, MOMENTS } from "./change";
import { WordDiff } from "./diff";
import { RefLink } from "./ref";
import { SiteHeader } from "./site-header";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `2026-03` as "March 2026", from the text alone: no date is worked out. */
const monthName = (month: string) =>
  `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

function Dots({ dots }: { dots: Entry["dots"] }) {
  return dots.map((to, at) => (
    <span key={to.id}>
      {at > 0 && ", "}
      <RefLink to={to} />
    </span>
  ));
}

function Row({ moment }: { moment: Entry }) {
  return (
    <li className="border-rule grid gap-1 border-t py-5 sm:grid-cols-[11rem_1fr] sm:gap-x-6">
      <p className="label-caps text-mid">
        <Link className="hover:text-ink" href={`/-/moment/${moment.sha}`}>
          {moment.day}
        </Link>{" "}
        · {MOMENTS[moment.type]}
      </p>
      <div>
        {moment.reason ? (
          <p className="max-w-[38rem] whitespace-pre-line italic">
            {moment.reason}
          </p>
        ) : null}
        {moment.dots.length > 0 && (
          <p className="text-mid mt-2 text-[16px]">
            <Dots dots={moment.dots} />
          </p>
        )}
        <Attention moment={moment} />
      </div>
    </li>
  );
}

/** Every moment, newest first, a month at a time. */
export function TimelineView({ months }: { months: Month[] }) {
  return (
    <main className="page">
      <SiteHeader aside={<Link href="/">← all ideas</Link>} />
      <h1 className="mt-10 text-[38px] leading-[1.1] max-sm:text-[30px]">
        Timeline
      </h1>
      {months.length === 0 && (
        <p className="text-mid mt-8">Nothing has changed yet.</p>
      )}
      {months.map(({ month, moments }) => (
        <section aria-labelledby={`m-${month}`} className="below" key={month}>
          <h2 className="label-caps mb-3 font-normal" id={`m-${month}`}>
            {monthName(month)}
          </h2>
          <ol className="border-rule m-0 list-none border-b p-0">
            {moments.map((moment) => (
              <Row key={moment.sha} moment={moment} />
            ))}
          </ol>
        </section>
      ))}
    </main>
  );
}

/** One moment: its reason, and what it did to each dot it touched. */
export function MomentView({ moment }: { moment: MomentPage }) {
  return (
    <main className="page">
      <SiteHeader aside={<Link href="/">← all ideas</Link>} />
      <p className="label-caps text-mid mt-10">
        <Link className="hover:text-ink" href="/-/timeline">
          Timeline
        </Link>{" "}
        · {moment.day} · {MOMENTS[moment.type]}
      </p>
      <h1 className="mt-3 max-w-[38rem] text-[30px] leading-[1.2] italic max-sm:text-[24px]">
        {moment.reason ?? MOMENTS[moment.type]}
      </h1>
      <Attention moment={moment} />
      {moment.dots.length > 0 && (
        <section aria-labelledby="dots" className="below">
          <h2 className="label-caps mb-3 font-normal" id="dots">
            Dots
          </h2>
          <ul className="border-rule m-0 list-none border-b p-0">
            {moment.dots.map(({ change, ref }) => (
              <li className="border-rule border-t py-5" key={ref.id}>
                <p>
                  <RefLink to={ref} />
                  {change?.birth ? (
                    <span className="label-caps text-mid"> · New</span>
                  ) : null}
                </p>
                {change ? <Changes version={change} /> : null}
                {change?.diff ? (
                  <details className="mt-3">
                    <summary className="label text-mid cursor-pointer">
                      The words that changed
                    </summary>
                    <div className="mt-3 max-w-[38rem]">
                      <WordDiff diff={change.diff} />
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
