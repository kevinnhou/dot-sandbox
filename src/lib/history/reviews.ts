// Reviews (VERSION_CONTROL.md §11): for each edge instance, its baseline,
// what its dependant relies on and the run in which that differs from the
// baseline, kept up to date one commit at a time. The findings at the tip
// follow from them. Work grows with the changes to each target, never with
// the length of history (§12.5).
import { dayOf } from "./day";
import type { Edge, EdgeType } from "./edges";
import { edgeKey, normalisedQuotes } from "./edges";
import type { Step } from "./fold";
import type { Editorial } from "./message";
import type { Bodies, Reading } from "./reading";
import type { Dot } from "./tree-dots";
import { byCodeUnits } from "./wellformed";

/**
 * A commit, and whether it made a moment (§10). It holds its own time and day,
 * so that a page or a command that says when a finding began never looks the
 * commit up, and a maintenance commit, which has no moment, is as datable as
 * any.
 */
export interface At {
  /** Committer time, in Unix seconds, to order commits by. */
  at: number;
  /** The day the commit is on, `YYYY-MM-DD`: the committer's own (§5). */
  day: string;
  moment: boolean;
  sha: string;
}

export interface Finding {
  /** baseline(e): the edge's start or its latest check. */
  baseline: At;
  /** The date of a deferral on record, while the target is as it was deferred. */
  deferredUntil: string | null;
  /** B, the dot that relies on the target. */
  dependent: string;
  /** B is withdrawn at HEAD: its findings are kept, but left out of counts. */
  dependentWithdrawn: boolean;
  /** P's version at the baseline. */
  from: string;
  /** The first commit of the current run in which the target differs. */
  since: At;
  /** P, the dot relied on. */
  target: string;
  /** P's version at HEAD. */
  to: string;
  type: EdgeType;
  /** P is withdrawn at HEAD but was not at the baseline. */
  withdrawn: boolean;
}

/** A commit and its place on the chain. */
interface Point {
  at: At;
  index: number;
}

/** An edge instance (§11.1): a dependant's edge, as long as it lasts. */
interface Instance {
  baseline: Point;
  /** The latest deferral on record, with `rel` when it was made. */
  deferral?: { index: number; rel: string; until: string };
  dependent: string;
  /** P's version, and whether it was withdrawn, at the baseline. */
  from: { version: string; withdrawn: boolean };
  /** rel(e, baseline(e)). */
  held: string;
  /** rel(e, c) at the commit last seen. */
  now: string;
  /** Its quotes, normalised; empty for an edge without them. */
  quotes: readonly string[];
  /** Undefined exactly when `now` equals `held`. */
  since?: Point;
  target: string;
  type: EdgeType;
}

/** rel of an edge whose target is missing, which only a broken chain has. */
const MISSING = "";

export class Reviews {
  private readonly texts: ReadonlyMap<string, Reading>;
  private readonly bodies: Bodies;
  /** The instances present now, by dependant, each by its edge's key. */
  private readonly byDependent = new Map<string, Map<string, Instance>>();
  /** The same instances, by target. */
  private readonly byTarget = new Map<string, Set<Instance>>();
  /** rel for an edge without quotes, by the target's version. */
  private readonly whole = new Map<string, string>();
  private index = 0;

  constructor(texts: ReadonlyMap<string, Reading>, bodies: Bodies) {
    this.texts = texts;
    this.bodies = bodies;
  }

  /**
   * One commit, with its message when it is editorial after overrides. Only
   * the dots in Δ(c) can start or end an instance or change a target.
   */
  step(step: Step, message: Editorial | undefined): void {
    const point: Point = {
      at: {
        at: step.commit.facts.committedAt,
        day: dayOf(
          step.commit.facts.committedAt,
          step.commit.facts.committedOffset
        ),
        moment: message !== undefined,
        sha: step.commit.sha,
      },
      index: this.index,
    };
    this.index += 1;
    for (const id of step.changed.keys()) {
      for (const instance of this.byTarget.get(id) ?? []) {
        this.follow(instance, step.snapshot.get(id));
        if (instance.since === undefined && instance.now !== instance.held) {
          instance.since = point;
        }
      }
    }
    for (const [id, { after }] of step.changed) {
      this.reread(id, after, step, point);
    }
    if (message) {
      this.review(message, step, point);
    }
  }

  /** The findings at the tip, in the order of §11.3. */
  findings(snapshot: ReadonlyMap<string, Dot>): Finding[] {
    const found: { finding: Finding; since: number }[] = [];
    for (const instances of this.byDependent.values()) {
      for (const instance of instances.values()) {
        const finding = this.findingOf(instance, snapshot);
        if (finding && instance.since) {
          found.push({ finding, since: instance.since.index });
        }
      }
    }
    return found
      .sort(
        (a, b) =>
          a.since - b.since ||
          byCodeUnits(a.finding.dependent, b.finding.dependent) ||
          byCodeUnits(a.finding.type, b.finding.type) ||
          byCodeUnits(a.finding.target, b.finding.target)
      )
      .map(({ finding }) => finding);
  }

  private findingOf(
    instance: Instance,
    snapshot: ReadonlyMap<string, Dot>
  ): Finding | undefined {
    const { baseline, deferral, from, since } = instance;
    const target = snapshot.get(instance.target);
    const dependent = snapshot.get(instance.dependent);
    if (!(since && target && dependent)) {
      return;
    }
    const withdrawn = this.withdrawn(target);
    return {
      baseline: baseline.at,
      deferredUntil:
        deferral &&
        deferral.index > baseline.index &&
        deferral.rel === instance.now
          ? deferral.until
          : null,
      dependent: instance.dependent,
      dependentWithdrawn: this.withdrawn(dependent),
      from: from.version,
      since: since.at,
      target: instance.target,
      to: target.object,
      type: instance.type,
      withdrawn: withdrawn && !from.withdrawn,
    };
  }

  /** A dependant's dot changed: its instances that end, and those that start. */
  private reread(
    id: string,
    dot: Dot | undefined,
    step: Step,
    point: Point
  ): void {
    const before = this.byDependent.get(id) ?? new Map<string, Instance>();
    const now = new Map<string, Instance>();
    for (const edge of dot ? this.edgesOf(dot) : []) {
      const key = edgeKey(edge);
      now.set(key, before.get(key) ?? this.start(id, edge, step, point));
    }
    for (const [key, instance] of before) {
      if (!now.has(key)) {
        this.byTarget.get(instance.target)?.delete(instance);
      }
    }
    if (now.size > 0) {
      this.byDependent.set(id, now);
    } else {
      this.byDependent.delete(id);
    }
  }

  /** A new instance, whose start is its baseline. */
  private start(
    dependent: string,
    edge: Edge,
    step: Step,
    point: Point
  ): Instance {
    const instance: Instance = {
      baseline: point,
      dependent,
      from: { version: "", withdrawn: false },
      held: MISSING,
      now: MISSING,
      quotes: normalisedQuotes(edge),
      target: edge.target,
      type: edge.type,
    };
    this.follow(instance, step.snapshot.get(edge.target));
    this.hold(instance, step, point);
    const targeted = this.byTarget.get(edge.target) ?? new Set<Instance>();
    targeted.add(instance);
    this.byTarget.set(edge.target, targeted);
    return instance;
  }

  /** `Checked` and `Defer` for the edges of the dots the commit names. */
  private review(message: Editorial, step: Step, point: Point): void {
    for (const dependent of new Set(message.dots)) {
      for (const instance of this.byDependent.get(dependent)?.values() ?? []) {
        if (message.checked.includes(instance.target)) {
          this.hold(instance, step, point);
        }
        const deferral = message.deferred.find(
          ({ id }) => id === instance.target
        );
        if (deferral) {
          instance.deferral = {
            index: point.index,
            rel: instance.now,
            until: deferral.until,
          };
        }
      }
    }
  }

  /** Makes this commit the baseline: what the dependant relies on now. */
  private hold(instance: Instance, step: Step, point: Point): void {
    const target = step.snapshot.get(instance.target);
    instance.baseline = point;
    instance.held = instance.now;
    instance.from = {
      version: target?.object ?? "",
      withdrawn: target ? this.withdrawn(target) : false,
    };
    instance.since = undefined;
  }

  /** Brings rel(e, c) up to date with the target at this commit. */
  private follow(instance: Instance, target: Dot | undefined): void {
    const rel = this.rel(instance, target);
    if (rel !== instance.now) {
      instance.now = rel;
      if (rel === instance.held) {
        instance.since = undefined;
      }
    }
  }

  /**
   * rel(e, c) as a value that is equal exactly when the relevant states are
   * (§11.2): for an edge without quotes, the target's body, assets and
   * withdrawal; for one with quotes, which of them occur in its body, and
   * its withdrawal.
   */
  private rel(instance: Instance, target: Dot | undefined): string {
    if (!target) {
      return MISSING;
    }
    const withdrawn = this.withdrawn(target);
    if (instance.quotes.length > 0) {
      const body = this.bodies.get(target.text) ?? "";
      const found = instance.quotes.filter((quote) => body.includes(quote));
      return JSON.stringify([found, withdrawn]);
    }
    let rel = this.whole.get(target.object);
    if (rel === undefined) {
      rel = JSON.stringify([
        this.texts.get(target.text)?.body ?? "",
        [...target.assets].sort(([a], [b]) => byCodeUnits(a, b)),
        withdrawn,
      ]);
      this.whole.set(target.object, rel);
    }
    return rel;
  }

  private withdrawn(dot: Dot): boolean {
    return this.texts.get(dot.text)?.withdrawn ?? false;
  }

  private edgesOf(dot: Dot): readonly Edge[] {
    const edges = this.texts.get(dot.text)?.edges;
    return edges?.ok ? edges.edges : [];
  }
}
