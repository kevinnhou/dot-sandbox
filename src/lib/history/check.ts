// Checking history (VERSION_CONTROL.md §6–9): every commit on the chain
// against every rule, with overrides applied, in one fold, then what HEAD
// holds besides its dots: the overrides file and what the site serves. The
// CLI, the hooks and the build all call this, and renderProblems turns its
// result into text for each of them.
import type { Extraction } from "./extract";
import type { Folded } from "./fold";
import { fold } from "./fold";
import type { Problem } from "./problems";
import { at } from "./problems";
import { CommitRules, messageOf } from "./rules";
import { routeProblems } from "./site";

export interface Checked extends Folded {
  /** Every problem, commit by commit along the chain, then HEAD's own. */
  problems: Problem[];
}

export function check(extraction: Extraction): Checked {
  const rules = new CommitRules(extraction.texts);
  const problems: Problem[] = [];
  const folded = fold(extraction, (step) => {
    const found = rules.check(step);
    const read = messageOf(step);
    if (read) {
      problems.push(...at(step.commit.sha, read.text, found));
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
  return { ...folded, problems };
}
