// Checking history (VERSION_CONTROL.md §6–8): every commit on the chain
// against every rule, in one fold. The CLI, the hooks and the build all call
// this, and renderProblems turns its result into text for each of them.
import type { Extraction } from "./extract";
import { fold } from "./fold";
import type { Problem } from "./problems";
import { CommitRules } from "./rules";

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
  return problems;
}
