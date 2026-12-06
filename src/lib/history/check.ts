// Checking history (VERSION_CONTROL.md §6–9): every commit on the chain
// against every rule, with overrides applied, in one fold, then what HEAD
// holds besides its dots: the overrides file and what the site serves. The
// CLI, the hooks and the build all call this, and renderProblems turns its
// result into text for each of them.
import type { Extraction } from "./extract";
import type { Dot, Folded } from "./fold";
import { fold } from "./fold";
import type { Editorial } from "./message";
import { classify } from "./message";
import type { Problem } from "./problems";
import { at } from "./problems";
import { CommitRules, messageOf } from "./rules";
import { routeProblems } from "./site";
import type { ChainCommit } from "./walk";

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

export interface Checked extends Folded {
  /** Every problem, commit by commit along the chain, then HEAD's own. */
  problems: Problem[];
  /** Every writing commit, after overrides, in chain order. */
  written: Written[];
}

export function check(extraction: Extraction): Checked {
  const rules = new CommitRules(extraction.texts);
  const problems: Problem[] = [];
  const written: Written[] = [];
  const folded = fold(extraction, (step) => {
    const read = messageOf(step);
    if (!read) {
      return;
    }
    const message = classify(read.text, read.isUtf8);
    problems.push(
      ...at(step.commit.sha, read.text, rules.check(step, message))
    );
    if (message.class === "editorial") {
      written.push({
        commit: step.commit,
        dots: [...new Set(message.dots)].map((id) => ({
          after: step.snapshot.get(id),
          before: step.before(id),
          id,
        })),
        message,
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
  return { ...folded, problems, written };
}
