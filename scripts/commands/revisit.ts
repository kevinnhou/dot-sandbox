// `bun dot revisit` (ARCHITECTURE.md §18.2): records that dots were looked at
// again, in a commit that changes nothing (V1). With `Checked:` or `Defer:`
// it is a review of what the dots rely on (§6.3).
import { defineCommand, misuse, refusal } from "../cli";
import {
  checkedOf,
  commitWriting,
  deferralsOf,
  summaryOf,
  WRITING_OPTIONS,
  WRITING_USAGE,
} from "../writing";

export default defineCommand({
  name: "revisit",
  options: WRITING_OPTIONS,
  summary: "Record that dots were looked at again, as `revisit:`",
  usage: `Usage: bun dot revisit <id>… --summary <text> [options]

Commits an empty \`revisit: <summary>\` for the named dots, with its \`Dot:\`
lines. With --checked or --defer it is how a dot's reliance on another is
reviewed. It changes nothing, so anything staged stops the commit.

${WRITING_USAGE}

Without a terminal, whatever it would ask must be given as an option.`,
  async run(context, { positionals, values }) {
    if (positionals.length === 0) {
      throw misuse("Name the dot you looked at again: bun dot revisit <id>");
    }
    const { findings, history } = await context.check();
    for (const id of positionals) {
      if (!history.snapshot.has(id)) {
        throw refusal(
          `${id} is not a dot at HEAD, so there is nothing to revisit.`
        );
      }
    }
    const summary = await summaryOf(context, values, "revisit");
    const checked = await checkedOf(
      context,
      values.checked,
      positionals,
      findings
    );
    return await commitWriting(context, {
      draft: {
        checked,
        deferred: deferralsOf(values.defer),
        dots: positionals,
        reason: values.reason,
        summary,
        type: "revisit",
      },
      kept: "Nothing was staged or changed. Fix what is listed, then run the command again.",
    });
  },
});
