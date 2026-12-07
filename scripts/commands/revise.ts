// `bun dot revise` (ARCHITECTURE.md §18.2): commits a development of what is
// already written, with the reason, which a revision must give (R4).
import { defineCommand, misuse, refusal } from "../cli";
import {
  checkedOf,
  commitWriting,
  deferralsOf,
  revisionPaths,
  summaryOf,
  WRITING_OPTIONS,
  WRITING_USAGE,
} from "../writing";

export default defineCommand({
  name: "revise",
  options: WRITING_OPTIONS,
  summary: "Commit a change to a dot as `revise:`, with the reason",
  usage: `Usage: bun dot revise <id>… --summary <text> --reason <text> [options]

Commits what you changed in the named dots as \`revise: <summary>\`, with its
\`Dot:\` lines. It stages those dots as they are in your working tree, a
bundle's assets included, and nothing else: anything else already staged
stops the commit. When the commit would break a rule, nothing is committed
and your changes stay as they were.

${WRITING_USAGE}

Without a terminal, whatever it would ask must be given as an option.`,
  async run(context, { positionals, values }) {
    if (!context.root) {
      throw refusal("this repository has no working tree to change.");
    }
    if (positionals.length === 0) {
      throw misuse("Name the dot you revised: bun dot revise <id>");
    }
    const { findings, history } = await context.check();
    const dots = positionals.map((id) => {
      const dot = history.snapshot.get(id);
      if (!dot) {
        throw refusal(
          `${id} is not a dot at HEAD, so there is nothing to revise. A dot that is not committed yet is made with: bun dot new --id ${id}`
        );
      }
      return dot;
    });
    const summary = await summaryOf(context, values, "revise");
    const reason = values.reason ?? (await context.ask?.("Why?")) ?? "";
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
        reason,
        summary,
        type: "revise",
      },
      kept: "Your changes are still in your working tree. Fix what is listed, then run the command again.",
      stage: await revisionPaths(context, dots),
    });
  },
});
