// The commit rules (VERSION_CONTROL.md §8.1–8.3), applied to one commit as
// the fold sees it.
import type { Edge } from "./edges";
import { edgeKey } from "./edges";
import type { Step } from "./fold";
import type { Classification, Editorial } from "./message";
import type { Violation } from "./problems";
import { broken } from "./problems";
import type { Bodies, Reading } from "./reading";
import { norm } from "./text";
import type { Dot } from "./tree-dots";
import { byCodeUnits, sortViolations } from "./wellformed";

export class CommitRules {
  private readonly texts: ReadonlyMap<string, Reading>;
  private readonly bodies: Bodies;

  constructor(texts: ReadonlyMap<string, Reading>, bodies: Bodies) {
    this.texts = texts;
    this.bodies = bodies;
  }

  /**
   * Every rule the commit breaks, in rule order, given the class of the
   * message the rules read (§9.1).
   */
  check(step: Step, message: Classification): Violation[] {
    const { facts } = step.commit;
    const found: Violation[] = [];
    if (facts.parents.length > 1) {
      found.push(broken.merge());
    }
    if (message.class === "rejected") {
      found.push(broken.rejected(message.why));
    }
    found.push(...step.malformed);
    found.push(
      ...this.everyCommit(
        step,
        message.class === "editorial" && message.type === "dot"
      )
    );
    if (message.class === "editorial") {
      found.push(...this.editorial(step, message));
    }
    return sortViolations(found);
  }

  /** G4–G7, for every commit. */
  private everyCommit(step: Step, isDot: boolean): Violation[] {
    const found: Violation[] = [];
    const born: string[] = [];
    for (const [id, { after, before }] of step.changed) {
      if (before && !after) {
        found.push(broken.gone(id, before.path));
      }
      if (!before && after) {
        born.push(id);
      }
      if (after) {
        found.push(...this.newQuotes(step, id, after, before));
      }
      if (before && after) {
        found.push(...this.dropped(step, id, before, after));
      }
    }
    if (born.length > 0 && !isDot) {
      found.push(broken.born(born.sort(byCodeUnits)));
    }
    return found;
  }

  /** G6: every quote on an edge that is new at this commit is in its target. */
  private newQuotes(
    step: Step,
    id: string,
    after: Dot,
    before: Dot | undefined
  ): Violation[] {
    const old = new Set((before ? this.edgesOf(before) : []).map(edgeKey));
    const found: Violation[] = [];
    for (const edge of this.edgesOf(after)) {
      if (!old.has(edgeKey(edge))) {
        for (const quote of this.unquoted(step, edge)) {
          found.push(broken.quote("G6", id, edge.target, quote));
        }
      }
    }
    return found;
  }

  /** G7: a `continues` entry stays while the dot it names does. */
  private dropped(
    step: Step,
    id: string,
    before: Dot,
    after: Dot
  ): Violation[] {
    // Edges that cannot be read say nothing; W6 reports them.
    if (!this.texts.get(after.text)?.edges?.ok) {
      return [];
    }
    const continued = (dot: Dot) =>
      this.edgesOf(dot)
        .filter(({ type }) => type === "continues")
        .map(({ target }) => target);
    const kept = new Set(continued(after));
    return continued(before)
      .filter((target) => !kept.has(target) && step.snapshot.has(target))
      .map((target) => broken.dropped(id, target));
  }

  /** E1–E2, the rules of the commit's kind, and K1–K4. */
  private editorial(step: Step, message: Editorial): Violation[] {
    const found: Violation[] = [];
    for (const id of repeated(message.dots)) {
      found.push(broken.namedTwice(id));
    }
    if (step.commit.facts.otherChanged) {
      found.push(broken.otherFiles());
    }
    const named = [...new Set(message.dots)];
    if (message.type === "dot") {
      found.push(...dotRules(step, named));
    } else if (message.type === "revise") {
      found.push(...this.reviseRules(step, named, message.reason));
    } else {
      found.push(...revisitRules(step, named));
    }
    found.push(...this.review(step, message, named));
    return found;
  }

  /** R1–R4. */
  private reviseRules(
    step: Step,
    named: string[],
    reason: string
  ): Violation[] {
    const found: Violation[] = [];
    for (const id of named) {
      const before = step.before(id);
      const after = step.snapshot.get(id);
      if (!before) {
        found.push(broken.absent("R1", id));
      } else if (after && this.sameContent(before, after)) {
        found.push(broken.sameContent(id, sameHow(before, after)));
      }
    }
    found.push(...namesChanges("R3", step, named));
    if (reason === "") {
      found.push(broken.noReason());
    }
    return found;
  }

  /** K1–K4: `Checked` and `Defer` trailers. */
  private review(step: Step, message: Editorial, named: string[]): Violation[] {
    const { checked, deferred } = message;
    if (checked.length === 0 && deferred.length === 0) {
      return [];
    }
    if (message.type === "dot") {
      return [broken.reviewInDot()];
    }
    // The edges from the named dots at this commit, by target.
    const relied = new Map<string, { edge: Edge; id: string }[]>();
    for (const id of named) {
      const dot = step.snapshot.get(id);
      for (const edge of dot ? this.edgesOf(dot) : []) {
        relied.set(edge.target, [
          ...(relied.get(edge.target) ?? []),
          { edge, id },
        ]);
      }
    }
    return [
      ...this.checkedRules(step, checked, relied),
      ...deferRules(message, relied),
    ];
  }

  /** K2–K3: each checked target is relied on, and its quotes still match. */
  private checkedRules(
    step: Step,
    checked: readonly string[],
    relied: ReadonlyMap<string, readonly { edge: Edge; id: string }[]>
  ): Violation[] {
    const found = repeated(checked).map((target) =>
      broken.checkedTwice(target)
    );
    for (const target of new Set(checked)) {
      const from = relied.get(target) ?? [];
      if (from.length === 0) {
        found.push(broken.notRelied("K2", target));
      }
      for (const { edge, id } of from) {
        for (const quote of this.unquoted(step, edge)) {
          found.push(broken.quote("K3", id, target, quote));
        }
      }
    }
    return found;
  }

  private edgesOf(dot: Dot): readonly Edge[] {
    const edges = this.texts.get(dot.text)?.edges;
    return edges?.ok ? edges.edges : [];
  }

  /**
   * The quotes on an edge whose normalised text is not in the normalised
   * body of the target at this commit. A target that is missing or does not
   * parse is W7's or W6's to report.
   */
  private unquoted(step: Step, { quotes, target }: Edge): string[] {
    const dot = step.snapshot.get(target);
    const body = dot && this.bodies.get(dot.text);
    return body === undefined
      ? []
      : quotes.filter((q) => !body.includes(norm(q)));
  }

  /** Content (§5): `norm` of the whole text, and the assets. */
  private sameContent(a: Dot, b: Dot): boolean {
    const content = (dot: Dot) => this.texts.get(dot.text)?.content ?? dot.text;
    if (content(a) !== content(b) || a.assets.size !== b.assets.size) {
      return false;
    }
    for (const [path, sha] of a.assets) {
      if (b.assets.get(path) !== sha) {
        return false;
      }
    }
    return true;
  }
}

/**
 * The message the rules read (§9.1): the one the commit's override gives, or
 * its own. Undefined when an override without a message exempts the commit
 * from every rule.
 */
export function messageOf({
  commit,
  override,
}: Step): { isUtf8: boolean; text: string } | undefined {
  if (!override) {
    return { isUtf8: commit.facts.messageIsUtf8, text: commit.facts.message };
  }
  return override.message === undefined
    ? undefined
    : { isUtf8: true, text: override.message };
}

/** D1–D2. */
function dotRules(step: Step, named: string[]): Violation[] {
  const found: Violation[] = [];
  for (const id of named) {
    if (step.earlier(id)) {
      found.push(broken.notNew(id));
    }
    if (!step.snapshot.has(id)) {
      found.push(broken.absent("D1", id));
    }
  }
  return [...found, ...namesChanges("D2", step, named)];
}

/** V1–V2. */
function revisitRules(step: Step, named: string[]): Violation[] {
  const found: Violation[] = [];
  if (!step.commit.facts.sameTree) {
    found.push(broken.revisitChanges());
  }
  for (const id of named) {
    if (!step.snapshot.has(id)) {
      found.push(broken.absent("V2", id));
    }
  }
  return found;
}

/** K4: each deferral is a real date, of a relied-on target, once. */
function deferRules(
  { checked, deferred }: Editorial,
  relied: ReadonlyMap<string, unknown>
): Violation[] {
  const found: Violation[] = [];
  for (const { id: target, until } of deferred) {
    if (!isCalendarDate(until)) {
      found.push(broken.deferral(target, "date", until));
    }
    if (checked.includes(target)) {
      found.push(broken.deferral(target, "checked", until));
    }
    if (!relied.has(target)) {
      found.push(broken.notRelied("K4", target));
    }
  }
  for (const target of repeated(deferred.map((d) => d.id))) {
    found.push(broken.deferral(target, "twice", ""));
  }
  return dedupe(found);
}

/** How a dot whose content is the same is still not the same dot (R2). */
function sameHow(before: Dot, after: Dot): "moved" | "spacing" | "untouched" {
  if (before.path !== after.path) {
    return "moved";
  }
  return before.object === after.object ? "untouched" : "spacing";
}

/** D2 and R3: Δ(c) = set(T(c)). */
function namesChanges(
  rule: "D2" | "R3",
  step: Step,
  named: string[]
): Violation[] {
  const found: Violation[] = [];
  const unnamed = [...step.changed.keys()].filter((id) => !named.includes(id));
  const unchanged = named.filter((id) => !step.changed.has(id));
  if (unnamed.length > 0) {
    found.push(broken.unnamed(rule, unnamed.sort(byCodeUnits)));
  }
  if (unchanged.length > 0) {
    found.push(broken.unchanged(rule, unchanged.sort(byCodeUnits)));
  }
  return found;
}

/** The values that appear more than once, each once, in order. */
function repeated(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      twice.add(value);
    }
    seen.add(value);
  }
  return [...twice];
}

/** The same record twice, as from two deferrals of one dot, is one. */
function dedupe(violations: Violation[]): Violation[] {
  const seen = new Set<string>();
  return violations.filter((v) => {
    const key = `${v.rule}\0${v.problem}`;
    const fresh = !seen.has(key);
    seen.add(key);
    return fresh;
  });
}

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** A `YYYY-MM-DD` date that exists in the Gregorian calendar (K4). */
export function isCalendarDate(date: string): boolean {
  const [year = 0, month = 0, day = 0] = date.split("-").map(Number);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = month === 2 && leap ? 29 : DAYS[month - 1];
  return days !== undefined && day >= 1 && day <= days;
}
