// Checking history (VERSION_CONTROL.md §6–8): every commit on the chain
// against every rule, in one fold, then what HEAD serves. The CLI, the hooks
// and the build all call this, and renderProblems turns its result into text
// for each of them.
import type { Extraction } from "./extract";
import { fold } from "./fold";
import type { Problem } from "./problems";
import { CommitRules } from "./rules";
import { routeProblems } from "./site";

export function check(extraction: Extraction): Problem[] {
  const rules = new CommitRules(extraction.texts);
  const problems: Problem[] = [];
  fold(extraction, (step) => {
    const { facts, sha } = step.commit;
    const [subject = ""] = facts.message.split("\n", 1);
    for (const violation of rules.check(step)) {
      problems.push({ ...violation, commit: sha, subject });
    }
  });
  const head = extraction.chain.at(-1);
  if (head && extraction.site) {
    const [subject = ""] = head.facts.message.split("\n", 1);
    for (const violation of routeProblems(extraction.site)) {
      problems.push({ ...violation, commit: head.sha, subject });
    }
  }
  return problems;
}
