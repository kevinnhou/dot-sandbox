// `bun dot review` (ARCHITECTURE.md §7.7, §18.2): goes through the findings,
// showing what each dot relied on and how it changed, and records what the
// author decides: it still holds, defer, or revise. Every decision is a
// commit that says so (VERSION_CONTROL.md §11.3, F1, F2 and F5).

import { describeFinding } from "@/lib/authoring/change";
import { sinceDay, statusOf } from "@/lib/authoring/status";
import type { Verdict } from "@/lib/check";
import { renderVerdict } from "@/lib/check";
import { list } from "@/lib/history/problems";
import type { Finding } from "@/lib/history/reviews";
import { textPath } from "@/lib/history/tree-dots";
import type { Ask, Context } from "../cli";
import { defineCommand, misuse, OK, refusal, WRONG } from "../cli";
import {
  checkedIds,
  commitWriting,
  deferralsOf,
  revisionPaths,
  WRITING_OPTIONS,
  WRITING_USAGE,
} from "../writing";

const PROMPT =
  "Does it still hold (h), defer the review (d), revise the dot (r), skip (s) or quit (q)?";

const KEPT =
  "Nothing was committed. Fix what is listed, then run `bun dot review` again.";

const keyOf = ({ baseline, dependent, target, type }: Finding) =>
  `${dependent}\0${type}\0${target}\0${baseline.sha}`;

export default defineCommand({
  name: "review",
  options: WRITING_OPTIONS,
  summary: "Go through findings: show the change, then record what you decide",
  usage: `Usage: bun dot review [<id>] [--checked <target>] [--defer <target>:<date>] …

Goes through the findings outstanding, grouped by the dot that changed, or
those of one dot that relies on others. For each it shows what the dot relied
on, as a word diff since you last looked, and then asks. At a terminal:

  h   still holds: commits \`revisit:\` with \`Checked:\` (F1)
  d   defer: commits \`revisit:\` with \`Defer:\` for a date you give (F5)
  r   revise: opens the dot in your editor, then commits \`revise:\` with
      \`Checked:\` (F2)
  s   skip it for now; q   stop

Every decision is a commit of its own, so stopping loses nothing. Without a
terminal, \`review\` only shows the changes. To record decisions without one,
name the dot and the targets: \`review <id> --checked <target>\` commits a
\`revisit:\` that checks it, as \`revisit\` does, but only for findings the
dot has.

${WRITING_USAGE}`,
  async run(context, { positionals, values }) {
    if (positionals.length > 1) {
      throw misuse(
        `review takes one dot at most, but was given ${positionals.length}.`
      );
    }
    const [id] = positionals;
    const verdict = await context.check();
    if (verdict.findings === undefined && verdict.problems.length > 0) {
      console.error(
        `[dot] The build would reject this history, so findings are not worked out.\n\n${renderVerdict(verdict)}`
      );
      return WRONG;
    }
    if (id !== undefined && !verdict.history.snapshot.has(id)) {
      throw refusal(`${id} is not a dot at HEAD.`);
    }
    if (values.checked !== undefined || values.defer !== undefined) {
      return await record(context, verdict, id, values);
    }
    if (outstanding(context, verdict, id).length === 0) {
      console.log("Nothing to review.");
      return OK;
    }
    if (context.ask) {
      return await walk(context, context.ask, id);
    }
    const shown = await Promise.all(
      outstanding(context, verdict, id).map((finding) =>
        describeFinding(
          context.git,
          finding,
          sinceDay(verdict.extraction, finding)
        )
      )
    );
    console.log(shown.join("\n\n"));
    return OK;
  },
});

/**
 * The findings to go through, in the order every surface lists them (§8.6):
 * those of one dot, if named, or all, grouped by the dot that changed. A
 * finding deferred to a later date waits, and one of an abandoned dot is not
 * counted, as `bun dot status` lists them.
 */
function outstanding(
  context: Context,
  { extraction, findings, history }: Verdict,
  id?: string
): Finding[] {
  return statusOf(
    extraction,
    history.snapshot,
    findings ?? [],
    context.today,
    false
  )
    .groups.flatMap((group) => group.findings)
    .filter((finding) => id === undefined || finding.dependent === id);
}

/**
 * Records the decisions the options give for one dot, in one `revisit:`. Each
 * must be about a finding the dot has, which `revisit` does not ask.
 */
async function record(
  context: Context,
  { findings = [] }: Verdict,
  id: string | undefined,
  values: {
    checked?: string[];
    defer?: string[];
    reason?: string;
    summary?: string;
  }
): Promise<number> {
  if (id === undefined) {
    throw misuse(
      "Name the dot whose reliance you reviewed: bun dot review <id> --checked <target>"
    );
  }
  const checked = checkedIds(values.checked);
  const deferred = deferralsOf(values.defer);
  const have = findings
    .filter((finding) => finding.dependent === id)
    .map((finding) => finding.target);
  const missing = [...checked, ...deferred.map((d) => d.id)].filter(
    (target) => !have.includes(target)
  );
  if (missing.length > 0) {
    throw refusal(
      `${id} has no finding about ${list(missing)}. ${have.length > 0 ? `It has one about ${list(have)}.` : "It has none."}`
    );
  }
  const parts = [
    ...(checked.length > 0
      ? [`still holds against ${checked.join(", ")}`]
      : []),
    ...(deferred.length > 0
      ? [`review of ${deferred.map((d) => d.id).join(", ")} postponed`]
      : []),
  ];
  return await commitWriting(context, {
    draft: {
      checked,
      deferred,
      dots: [id],
      reason: values.reason,
      summary: values.summary ?? parts.join("; "),
      type: "revisit",
    },
    kept: KEPT,
  });
}

/**
 * Asks about the findings one at a time. The findings are worked out again
 * after every commit, because revising a dot can answer or begin others, and
 * each finding is put to the author once.
 */
async function walk(
  context: Context,
  ask: Ask,
  id: string | undefined
): Promise<number> {
  const seen = new Set<string>();
  while (true) {
    // biome-ignore lint/performance/noAwaitInLoops: each answer decides what comes next
    const verdict = await context.check();
    const next = outstanding(context, verdict, id).find(
      (finding) => !seen.has(keyOf(finding))
    );
    if (!next) {
      console.log("\nThat is all for now.");
      return OK;
    }
    seen.add(keyOf(next));
    console.log(
      `\n${await describeFinding(context.git, next, sinceDay(verdict.extraction, next))}`
    );
    const { code, stop } = await decide(context, ask, verdict, next);
    if (stop) {
      return code;
    }
  }
}

/** What the author decides about one finding, and the commit it makes. */
async function decide(
  context: Context,
  ask: Ask,
  verdict: Verdict,
  { dependent, target }: Finding
): Promise<{ code: number; stop: boolean }> {
  const answer = (await ask(PROMPT, "s")).trim().toLowerCase().charAt(0);
  const committed = async (
    draft: Parameters<typeof commitWriting>[1]["draft"]
  ) => {
    const code = await commitWriting(context, { draft, kept: KEPT });
    return { code, stop: code !== OK };
  };
  switch (answer) {
    case "q":
      return { code: OK, stop: true };
    case "h":
      return await committed({
        checked: [target],
        dots: [dependent],
        reason: await ask("Why does it still hold? (Enter to skip)"),
        summary: `still holds against ${target}`,
        type: "revisit",
      });
    case "d": {
      const until = await ask("Defer until which date (YYYY-MM-DD)?");
      if (until === "") {
        console.log("No date, so it is skipped.");
        return { code: OK, stop: false };
      }
      return await committed({
        deferred: deferralsOf([`${target}:${until}`]),
        dots: [dependent],
        reason: await ask("Why? (Enter to skip)"),
        summary: `review of ${target} postponed`,
        type: "revisit",
      });
    }
    case "r":
      return await revise(context, ask, verdict, dependent, target);
    default:
      return { code: OK, stop: false };
  }
}

/** Opens the dot for the author to change, then commits the change as a response. */
async function revise(
  context: Context,
  ask: Ask,
  { history }: Verdict,
  dependent: string,
  target: string
): Promise<{ code: number; stop: boolean }> {
  const dot = history.snapshot.get(dependent);
  if (!(dot && context.edit)) {
    console.log(
      `No editor is set (VISUAL or EDITOR). Edit ${dot?.path ?? dependent} yourself, then run: bun dot revise ${dependent} --checked ${target}`
    );
    return { code: OK, stop: false };
  }
  await context.edit(textPath(dot));
  const summary = await ask("Summary of the change?");
  const reason = await ask("Why?");
  const code = await commitWriting(context, {
    draft: {
      checked: [target],
      dots: [dependent],
      reason,
      summary,
      type: "revise",
    },
    kept: `${KEPT} Your changes are still in your working tree.`,
    stage: await revisionPaths(context, [dot]),
  });
  return { code, stop: code !== OK };
}
