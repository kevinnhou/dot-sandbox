// `bun dot status` (ARCHITECTURE.md §8.6, §18.2): what needs attention, and
// why: the findings outstanding, grouped by the dot that changed, and the
// open questions. It only reads.

import { renderStatus, statusOf } from "@/lib/authoring/status";
import { renderVerdict } from "@/lib/check";
import { defineCommand, misuse, OK, WRONG } from "../cli";

export default defineCommand({
  name: "status",
  options: { all: { type: "boolean" } },
  summary: "List the findings outstanding and the open questions",
  usage: `Usage: bun dot status [--all]

Lists what needs attention: each dot that others rely on and that has changed
since they last looked, with the dots that rely on it, then the open
questions. Withdrawn targets come first and \`assumes\` before \`continues\`.
A finding you deferred to a later date is counted but hidden until then; one
whose date has come is listed as due.

  --all   Also list findings deferred to a later date, and those of dots that
          are abandoned, which are not counted.

Findings never change the exit code. If the history breaks a rule, they are
not worked out, and the rules broken are listed instead.`,
  async run(context, { positionals, values }) {
    if (positionals.length > 0) {
      throw misuse(
        `status takes no arguments, but was given ${positionals[0]}.`
      );
    }
    const verdict = await context.check();
    if (verdict.findings === undefined && verdict.problems.length > 0) {
      console.error(
        `[dot] The build would reject this history, so findings are not worked out.\n\n${renderVerdict(verdict)}`
      );
      return WRONG;
    }
    console.log(
      renderStatus(
        statusOf(
          verdict.extraction,
          verdict.history.snapshot,
          verdict.findings ?? [],
          context.today,
          values.all ?? false
        ),
        context.today
      )
    );
    return OK;
  },
});
