// Findings by definition (VERSION_CONTROL.md §11), applied literally to the
// snapshots of a chain that ls-tree has confirmed: nothing is carried from
// one commit to the next. For each edge at the tip, start, checks, baseline,
// rel, since and the deferral are found by looking at every commit their
// definitions mention, as the spec states them.
import { dayOf } from "@/lib/history/day";
import type { Edge } from "@/lib/history/edges";
import { readEdges } from "@/lib/history/edges";
import type { Extraction } from "@/lib/history/extract";
import type { Editorial } from "@/lib/history/message";
import { classify } from "@/lib/history/message";
import type { At, Finding } from "@/lib/history/reviews";
import { norm } from "@/lib/history/text";
import type { FoldedStep, Plain } from "./oracle";
import { byString } from "./oracle";

/**
 * The findings at `c_n`, reading each commit's message with the overrides
 * the tip holds when `overridden`, and with none otherwise.
 */
export function findingsByDefinition(
  extraction: Extraction,
  steps: readonly FoldedStep[],
  n: number,
  overridden: boolean
): Finding[] {
  const definitions = new Definitions(extraction, steps, overridden);
  const found: { finding: Finding; since: number }[] = [];
  for (const [dependent, dot] of steps[n]?.snapshot ?? []) {
    for (const edge of definitions.edgesOf(dot)) {
      const finding = definitions.finding(dependent, edge, n);
      if (finding) {
        found.push(finding);
      }
    }
  }
  return found
    .sort(
      (a, b) =>
        a.since - b.since ||
        byString(a.finding.dependent, b.finding.dependent) ||
        byString(a.finding.type, b.finding.type) ||
        byString(a.finding.target, b.finding.target)
    )
    .map(({ finding }) => finding);
}

/** §11's definitions, each looking at the commits it names. */
export class Definitions {
  private readonly extraction: Extraction;
  private readonly steps: readonly FoldedStep[];
  private readonly overridden: boolean;

  constructor(
    extraction: Extraction,
    steps: readonly FoldedStep[],
    overridden: boolean
  ) {
    this.extraction = extraction;
    this.steps = steps;
    this.overridden = overridden;
  }

  /** The finding for one edge at `c_n`, with the index of its `since`. */
  finding(dependent: string, edge: Edge, n: number) {
    const baseline = this.baseline(dependent, edge, n);
    const held = this.rel(edge, baseline);
    if (this.rel(edge, n) === held) {
      return;
    }
    // since(e): the first commit of the current run that differs.
    let since = n;
    while (this.rel(edge, since - 1) !== held) {
      since -= 1;
    }
    const from = this.dot(edge.target, baseline);
    const to = this.dot(edge.target, n);
    const finding: Finding = {
      baseline: this.at(baseline),
      deferredUntil: this.deferredUntil(dependent, edge, baseline, n),
      dependent,
      dependentWithdrawn: this.withdrawn(this.dot(dependent, n)),
      from: from.object,
      since: this.at(since),
      target: edge.target,
      to: to.object,
      type: edge.type,
      withdrawn: this.withdrawn(to) && !this.withdrawn(from),
    };
    return { finding, since };
  }

  /** baseline(e): the latest of start(e) and the commits in checks(e). */
  private baseline(dependent: string, edge: Edge, n: number): number {
    const start = this.start(dependent, edge, n);
    let baseline = start;
    for (let j = start + 1; j <= n; j += 1) {
      const message = this.editorial(j);
      if (
        message?.dots.includes(dependent) &&
        message.checked.includes(edge.target)
      ) {
        baseline = j;
      }
    }
    return baseline;
  }

  /** start(e): the first commit of its current unbroken presence. */
  private start(dependent: string, edge: Edge, n: number): number {
    const same = keyOf(edge);
    const present = (j: number) =>
      this.edgesOf(this.steps[j]?.snapshot.get(dependent)).some(
        (e) => keyOf(e) === same
      );
    let start = n;
    while (start > 0 && present(start - 1)) {
      start -= 1;
    }
    return start;
  }

  /** The latest deferral after the baseline, if its state is the tip's. */
  private deferredUntil(
    dependent: string,
    edge: Edge,
    baseline: number,
    n: number
  ): string | null {
    let until: string | null = null;
    for (let j = baseline + 1; j <= n; j += 1) {
      const message = this.editorial(j);
      const deferral = message?.deferred.find((d) => d.id === edge.target);
      if (message?.dots.includes(dependent) && deferral) {
        until = this.rel(edge, j) === this.rel(edge, n) ? deferral.until : null;
      }
    }
    return until;
  }

  /** rel(e, c_j) (§11.2), as a value equal exactly when the states are. */
  rel(edge: Edge, j: number): string {
    const target = this.dot(edge.target, j);
    const body = norm(this.read(target).body);
    const quotes = quotesOf(edge);
    return JSON.stringify(
      quotes.length === 0
        ? [
            body,
            Object.entries(target.assets).sort(([a], [b]) => byString(a, b)),
            this.withdrawn(target),
          ]
        : [quotes.filter((q) => body.includes(q)), this.withdrawn(target)]
    );
  }

  /** The commit, and whether it is editorial after overrides. */
  private at(j: number): At {
    const facts = this.extraction.chain[j]?.facts;
    return {
      at: facts?.committedAt ?? 0,
      day: facts ? dayOf(facts.committedAt, facts.committedOffset) : "",
      moment: this.editorial(j) !== undefined,
      sha: this.steps[j]?.sha ?? "",
    };
  }

  /** T(c) and its trailers, when c is editorial after overrides. */
  private editorial(j: number): Editorial | undefined {
    const commit = this.extraction.chain[j];
    if (!commit) {
      return;
    }
    const override = this.overridden
      ? this.extraction.overrides.byCommit.get(commit.sha)
      : undefined;
    let classified: ReturnType<typeof classify> | undefined;
    if (override) {
      classified =
        override.message === undefined ? undefined : classify(override.message);
    } else {
      classified = classify(commit.facts.message, commit.facts.messageIsUtf8);
    }
    return classified?.class === "editorial" ? classified : undefined;
  }

  edgesOf(dot: Plain | undefined): readonly Edge[] {
    const edges = dot && readEdges(this.read(dot).frontmatter);
    return edges?.ok ? edges.edges : [];
  }

  private dot(id: string, j: number): Plain {
    const dot = this.steps[j]?.snapshot.get(id);
    if (!dot) {
      throw new Error(`${id} is missing at commit ${j}`);
    }
    return dot;
  }

  private withdrawn(dot: Plain): boolean {
    return this.read(dot).frontmatter.status === "abandoned";
  }

  private read(dot: Plain) {
    const parsed = this.extraction.texts.get(dot.text)?.parsed;
    if (!parsed?.ok) {
      throw new Error(`${dot.path} does not parse`);
    }
    return parsed;
  }
}

/** The set an edge's quotes normalise to, in code-unit order. */
function quotesOf({ quotes }: Edge): string[] {
  return [...new Set(quotes.map(norm))].sort(byString);
}

/** §5's sameness of edges: type, target and the set quotes normalise to. */
export function keyOf(edge: Edge): string {
  return JSON.stringify([edge.type, edge.target, quotesOf(edge)]);
}
