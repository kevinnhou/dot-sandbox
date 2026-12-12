// What needs attention, for `bun dot status` (ARCHITECTURE.md §8.6): the
// findings outstanding, grouped by the dot that changed, and the open
// questions. It is a view of what the build already derives, so it adds no
// state of its own and has the same answer wherever it is asked.
import { bySurface, happenedTo } from "@/lib/check";
import { dayOf } from "@/lib/history/day";
import type { Extraction } from "@/lib/history/extract";
import type { Dot } from "@/lib/history/fold";
import { code } from "@/lib/history/problems";
import type { Finding } from "@/lib/history/reviews";
import { byCodeUnits } from "@/lib/history/wellformed";

/** The findings that rely on one dot, which has changed or been abandoned. */
export interface Group {
  /** In the order every surface lists findings (ARCHITECTURE.md §8.6). */
  findings: readonly Finding[];
  /** The day, the committer's own (VERSION_CONTROL.md §5), of the earliest commit it differed in. */
  since: string;
  /** The dot relied on, P. */
  target: string;
  /** Whether it was abandoned, rather than changed. */
  withdrawn: boolean;
}

export interface Status {
  /** What `findings` leaves out because it is not due, or abandoned. */
  counts: { deferred: number; outstanding: number };
  groups: readonly Group[];
  questions: readonly { id: string; title: string }[];
}

/**
 * The queue at HEAD. A finding with a deferral whose date is still to come is
 * hidden, and so is one whose dependant is abandoned, unless `all`; the
 * counts leave out the abandoned ones either way, as the reports after a
 * commit do (VERSION_CONTROL.md §14.2).
 */
export function statusOf(
  { chain, texts }: Extraction,
  snapshot: ReadonlyMap<string, Dot>,
  findings: readonly Finding[],
  today: string,
  all: boolean
): Status {
  const commits = new Map(
    chain.map(({ facts, sha }) => [
      sha,
      {
        at: facts.committedAt,
        day: dayOf(facts.committedAt, facts.committedOffset),
      },
    ])
  );
  const counted = findings.filter((f) => !f.dependentWithdrawn);
  const later = (f: Finding) =>
    f.deferredUntil !== null && today < f.deferredUntil;
  const shown = findings.filter(
    (f) => all || !(later(f) || f.dependentWithdrawn)
  );
  const groups = new Map<string, Finding[]>();
  for (const finding of [...shown].sort(bySurface)) {
    groups.set(finding.target, [
      ...(groups.get(finding.target) ?? []),
      finding,
    ]);
  }
  const questions = [...snapshot]
    .flatMap(([id, dot]) => {
      const parsed = texts.get(dot.text)?.parsed;
      if (!parsed?.ok) {
        return [];
      }
      const { kind, status, title } = parsed.frontmatter;
      const open = kind === "question" && (status ?? "open") === "open";
      return open
        ? [{ id, title: typeof title === "string" ? title : id }]
        : [];
    })
    .sort((a, b) => byCodeUnits(a.id, b.id));
  return {
    counts: {
      deferred: counted.filter(later).length,
      outstanding: counted.length,
    },
    groups: [...groups].map(([target, list]) => ({
      findings: list,
      since: earliest(list.map((f) => commits.get(f.since.sha))),
      target,
      withdrawn: list.some((f) => f.withdrawn),
    })),
    questions,
  };
}

/** The day of the earliest of these commits, by committer time. */
function earliest(
  list: readonly ({ at: number; day: string } | undefined)[]
): string {
  const known = list.filter((c) => c !== undefined);
  return known.length === 0
    ? "an earlier commit"
    : known.reduce((a, b) => (b.at < a.at ? b : a)).day;
}

/** The day, the committer's own, of the commit a finding's change began in. */
export function sinceDay(
  { chain }: Extraction,
  { since: at }: Finding
): string {
  const facts = chain.find(({ sha }) => sha === at.sha)?.facts;
  return facts === undefined
    ? "an earlier commit"
    : dayOf(facts.committedAt, facts.committedOffset);
}

/** The status for a person, in plain words. */
export function renderStatus(
  { counts, groups, questions }: Status,
  today: string
): string {
  const blocks: string[] = [
    counts.outstanding === 0
      ? "No findings outstanding."
      : `${count(counts.outstanding, "finding")} outstanding${counts.deferred > 0 ? `, ${counts.deferred} of them deferred to a later date` : ""}.`,
  ];
  for (const { findings, since, target, withdrawn } of groups) {
    blocks.push(
      [
        `${code(target)} ${happenedTo(withdrawn, { day: since })}. These rely on it:`,
        ...findings.map(
          (f) => `  ${code(f.dependent)} ${f.type} it${note(f, today)}`
        ),
      ].join("\n")
    );
  }
  if (questions.length > 0) {
    blocks.push(
      [
        `${count(questions.length, "open question")}:`,
        ...questions.map(({ id, title }) => `  ${code(id)}  ${title}`),
      ].join("\n")
    );
  }
  return blocks.join("\n\n");
}

/** What is special about a finding: not counted, deferred, or due again. */
function note(
  { dependentWithdrawn, deferredUntil }: Finding,
  today: string
): string {
  if (dependentWithdrawn) {
    return ", but is abandoned, so it is not counted";
  }
  if (deferredUntil === null) {
    return "";
  }
  return today < deferredUntil
    ? `, deferred to ${deferredUntil}`
    : `, which you deferred to ${deferredUntil}, so it is due`;
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
