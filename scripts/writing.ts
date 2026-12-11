// What `revise`, `revisit` and `review` share (ARCHITECTURE.md §18.2): the
// options that say why and what was looked at again, the questions about the
// findings a dot has, and the commit that ends them all.
import {
  commitChecked,
  renderDifference,
  renderRefusal,
} from "@/lib/authoring/commit";
import { happenedTo, renderRuleCode } from "@/lib/check";
import type { Deferral, Draft } from "@/lib/history/message";
import { compose, DATE_FORM } from "@/lib/history/message";
import { malformed, SHORT_SHA } from "@/lib/history/problems";
import type { Finding } from "@/lib/history/reviews";
import { isId } from "@/lib/history/text";
import type { Dot } from "@/lib/history/tree-dots";
import { textPath } from "@/lib/history/tree-dots";
import { readWorkingTree } from "@/lib/working-tree";
import type { Context, Values } from "./cli";
import { misuse, OK, refusal, WRONG } from "./cli";

/** The options of a commit that says why and what it reviewed. */
export const WRITING_OPTIONS = {
  checked: { multiple: true, type: "string" },
  defer: { multiple: true, type: "string" },
  reason: { type: "string" },
  summary: { type: "string" },
} as const;

export type WritingValues = Values<typeof WRITING_OPTIONS>;

/** The text of `WRITING_OPTIONS` for a command's usage. */
export const WRITING_USAGE = `  --summary <text>     What changed, in a few words: the commit's subject.
  --reason <text>      Why. The paragraphs before the trailers.
  --checked <id>       The dot's reliance on <id> was reviewed against it as it
                       is now (\`Checked:\`); repeat for several. Without it, at
                       a terminal, each outstanding finding is asked about.
  --defer <id>:<date>  Review of the reliance on <id> waits until <date>,
                       YYYY-MM-DD (\`Defer:\`); repeat for several.`;

const LINE_BREAK = /[\r\n]/u;

export function oneLocation(id: string, dots: readonly Dot[]): Dot | undefined {
  if (dots.length > 1) {
    const { fix, problem } = malformed.repeatedId(
      id,
      dots.map((dot) => dot.path)
    );
    throw refusal(`${problem} ${fix}`);
  }
  return dots[0];
}

/** Stage the current location of each dot and any indexed files it left. */
export async function revisionPaths(
  { git, root }: Context,
  dots: readonly Dot[]
): Promise<string[]> {
  if (!root) {
    throw refusal("this repository has no working tree to change.");
  }
  const { candidates, tracked } = await readWorkingTree(root, git);
  const stage = new Set<string>();
  for (const before of dots) {
    const after = oneLocation(before.id, candidates(before.id));
    if (after) {
      stage.add(after.path);
    }
    if (after?.path !== before.path) {
      const old = [
        textPath(before),
        ...[...before.assets.keys()].map((asset) => `${before.path}/${asset}`),
      ];
      for (const path of old) {
        if (tracked.has(path)) {
          stage.add(path);
        }
      }
    }
  }
  return [...stage];
}

/** Each option value names exactly one target. */
export function checkedIds(given: readonly string[] = []): string[] {
  const invalid = given.find((id) => !isId(id));
  if (invalid !== undefined) {
    throw misuse(
      `--checked takes one dot id per option, got ${JSON.stringify(invalid)}. Repeat --checked for each target.`
    );
  }
  return [...given];
}

/** The deferrals `--defer <id>:<date>` gives; K4 checks calendar dates. */
export function deferralsOf(given: readonly string[] = []): Deferral[] {
  return given.map((value) => {
    const [id = "", until = "", ...rest] = value.split(":");
    if (!(isId(id) && DATE_FORM.test(until)) || rest.length > 0) {
      throw misuse(
        `${JSON.stringify(value)} is not a deferral: write --defer <id>:<date>, such as --defer on-latency:2027-01-15.`
      );
    }
    return { id, until };
  });
}

/** The commit's subject text: given, or asked for. */
export async function summaryOf(
  context: Context,
  { summary }: WritingValues,
  command: string
): Promise<string> {
  const said = summary ?? (await context.ask?.("Summary?")) ?? "";
  if (said.trim() === "") {
    throw misuse(
      `Say what changed in a few words: bun dot ${command} <id> --summary "<text>"`
    );
  }
  return said;
}

/**
 * The dots whose reliance was reviewed. `--checked` answers for the author;
 * without it, a person at a terminal is asked about each outstanding finding
 * of these dots, and anyone else reviews nothing. Findings whose dependant is
 * withdrawn are not outstanding (VERSION_CONTROL.md §11.3).
 */
export async function checkedOf(
  context: Context,
  given: readonly string[] | undefined,
  ids: readonly string[],
  findings: readonly Finding[] = []
): Promise<string[]> {
  if (given !== undefined || !context.ask) {
    return checkedIds(given);
  }
  const checked = new Set<string>();
  for (const { dependent, target, type, withdrawn } of findings) {
    if (!ids.includes(dependent) || checked.has(target)) {
      continue;
    }
    // biome-ignore lint/performance/noAwaitInLoops: one question at a time
    const answer = await context.ask(
      `${dependent} ${type} ${target}, which ${happenedTo(withdrawn, { lookedBy: dependent })}. Does that still hold? (y/n)`,
      "n"
    );
    if (answer.toLowerCase().startsWith("y")) {
      checked.add(target);
    }
  }
  return [...checked];
}

/**
 * Stages, checks and commits a writing commit, and says what happened. A
 * refusal commits nothing and gives `kept`, which says what was left for the
 * author to fix. `where` says where the writing is, for what a person would
 * look for.
 */
export async function commitWriting(
  context: Context,
  {
    draft,
    kept,
    stage,
    where,
  }: { draft: Draft; kept: string; stage?: string[]; where?: string }
): Promise<number> {
  if (LINE_BREAK.test(draft.summary) || draft.summary.trim() === "") {
    throw misuse(
      "Give a non-empty summary on one line. Use --reason for paragraphs."
    );
  }
  const made = await commitChecked(context.git, context.caches, {
    message: compose(draft),
    stage,
  });
  if (!made.committed) {
    console.error(`${renderRefusal(made.verdict)}\n\n${kept}`);
    return WRONG;
  }
  console.log(
    `Committed ${made.sha.slice(0, SHORT_SHA)}: ${draft.type}: ${draft.summary.trim()}${where ? ` (${where})` : ""}`
  );
  if (made.report !== "") {
    console.error(made.report.trimEnd());
  }
  const rules = renderRuleCode(made.verdict);
  if (rules !== "") {
    console.error(`\n${rules}`);
  }
  if (made.differs.length > 0) {
    console.error(`\n${renderDifference(made)}`);
    return made.verdict.problems.length > 0 ? WRONG : OK;
  }
  return OK;
}
