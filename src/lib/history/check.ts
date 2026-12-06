// Checking history (VERSION_CONTROL.md §6–9): every commit on the chain
// against every rule, with overrides applied, in one fold, then what HEAD
// holds besides its dots: the overrides file and what the site serves. The
// CLI, the hooks and the build all call this, and renderProblems turns its
// result into text for each of them. The same fold keeps the review state,
// from which the findings follow when no rule is broken (§10, §11).
import type { Extraction } from "./extract";
import type { Dot, Folded } from "./fold";
import { fold } from "./fold";
import type { Editorial } from "./message";
import { classify } from "./message";
import type { Problem } from "./problems";
import { at } from "./problems";
import { Bodies } from "./reading";
import type { Finding } from "./reviews";
import { Reviews } from "./reviews";
import { CommitRules, messageOf } from "./rules";
import { routeProblems } from "./site";
import type { ChainCommit } from "./walk";
import { byCodeUnits } from "./wellformed";

/**
 * A writing commit, after overrides, as the fold saw it: what its moment is
 * made from (§10). Only the references are kept, so recording one costs
 * nothing that a check which needs no moments would notice.
 */
export interface Written {
  commit: ChainCommit;
  /** Each dot T(c) names, once, in order, with S(p)(x) and S(c)(x). */
  dots: readonly { after?: Dot; before?: Dot; id: string }[];
  message: Editorial;
}

/** A commit that changed dots without being writing, after overrides. */
export interface Unwritten {
  /** Δ(c), in code-unit order. */
  ids: string[];
  sha: string;
  /** The first line of its own message. */
  subject: string;
}

export interface Checked extends Folded {
  /**
   * The findings at the tip (§11.3), or undefined when there are problems:
   * nothing is derived from a chain the build rejects (§10).
   */
  findings?: Finding[];
  /** Every problem, commit by commit along the chain, then HEAD's own. */
  problems: Problem[];
  /** Every commit that changed dots without making a moment, in chain order. */
  unwritten: Unwritten[];
  /** Every writing commit, after overrides, in chain order. */
  written: Written[];
}

export function check(extraction: Extraction): Checked {
  const bodies = new Bodies(extraction.texts);
  const rules = new CommitRules(extraction.texts, bodies);
  const reviews = new Reviews(extraction.texts, bodies);
  const problems: Problem[] = [];
  const written: Written[] = [];
  const unwritten: Unwritten[] = [];
  const folded = fold(extraction, (step) => {
    const read = messageOf(step);
    const message = read && classify(read.text, read.isUtf8);
    if (read && message) {
      problems.push(
        ...at(step.commit.sha, read.text, rules.check(step, message))
      );
    }
    const editorial = message?.class === "editorial" ? message : undefined;
    reviews.step(step, editorial);
    if (editorial) {
      written.push({
        commit: step.commit,
        dots: [...new Set(editorial.dots)].map((id) => ({
          after: step.snapshot.get(id),
          before: step.before(id),
          id,
        })),
        message: editorial,
      });
    } else if (step.changed.size > 0) {
      const [subject = ""] = step.commit.facts.message.split("\n", 1);
      unwritten.push({
        ids: [...step.changed.keys()].sort(byCodeUnits),
        sha: step.commit.sha,
        subject,
      });
    }
  });
  // No override can name HEAD, so its message is its own (§9.1).
  const head = extraction.chain.at(-1);
  if (head) {
    problems.push(
      ...at(head.sha, head.facts.message, [
        ...extraction.overrides.problems,
        ...(extraction.site ? routeProblems(extraction.site) : []),
      ])
    );
  }
  return {
    ...folded,
    findings:
      problems.length === 0 ? reviews.findings(folded.snapshot) : undefined,
    problems,
    unwritten,
    written,
  };
}
