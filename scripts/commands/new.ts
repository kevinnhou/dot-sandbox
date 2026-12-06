// `bun dot new` (ARCHITECTURE.md §18.2): makes a dot and commits it as
// `dot:`, so that the id, the title and the `Dot:` line, which a commit says
// three times, are written once (ROADMAP.md, friction log).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { commitChecked, renderRefusal } from "@/lib/authoring/commit";
import { findDraft } from "@/lib/authoring/drafts";
import { proposeId } from "@/lib/authoring/ids";
import type { NewDot } from "@/lib/authoring/scaffold";
import { dotText } from "@/lib/authoring/scaffold";
import { compose } from "@/lib/history/message";
import { parse } from "@/lib/history/parse";
import { SHORT_SHA } from "@/lib/history/problems";
import { isCalendarDate } from "@/lib/history/rules";
import { isId } from "@/lib/history/text";
import type { Context, Values } from "../cli";
import { defineCommand, misuse, OK, refusal, WRONG } from "../cli";

const options = {
  body: { type: "string" },
  born: { type: "string" },
  continues: { multiple: true, type: "string" },
  id: { type: "string" },
  note: { type: "boolean" },
  question: { type: "boolean" },
  reason: { type: "string" },
  source: { type: "string" },
  "source-url": { type: "string" },
} as const;

type Given = Values<typeof options>;

/** The options that decide what a new file says, which a written dot makes moot. */
const WRITES = [
  "body",
  "born",
  "continues",
  "note",
  "question",
  "source",
  "source-url",
] as const;

const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const LINE_BREAK = /[\r\n]/u;
const TITLE_HELP = 'Give the dot a title of one line: bun dot new "<title>"';

export default defineCommand({
  name: "new",
  options,
  summary: "Make a dot and commit it as `dot:`",
  usage: `Usage: bun dot new [<title>] [--question | --note --source <title>] [options]

Makes the file \`dots/<id>.mdx\` and commits it as \`dot: <title>\`, with its
\`Dot:\` line. The id is proposed from the title; ids are never reused. When
the commit would break a rule, nothing is committed and the file is kept.

A dot already written but not committed, a file or a bundle anywhere under
\`dots/\`, is committed as it is with \`new --id <id>\`, which takes the title
from its frontmatter. The options that write a file are then not allowed.

  <title>              The dot's title, one line.
  --id <id>            The id, in place of the one proposed from the title.
  --question           Make a question. The default is a thought.
  --note               Make a note, which needs --source.
  --source <title>     The note's source.
  --source-url <url>   The source's web address.
  --continues <id>     A dot this one develops; repeat for several.
  --born <date>        When the thought began, YYYY-MM-DD. Default: today.
  --body <text>        The text. Without it, your editor opens on the file
                       (\`$VISUAL\` or \`$EDITOR\`) when you are at a terminal.
  --reason <text>      Why, for the commit's message. Optional for a new dot.

Without a terminal, whatever it would ask must be given as an option.`,
  async run(context, { positionals, values }) {
    const { root } = context;
    if (!root) {
      throw refusal(
        "this repository has no working tree, and a dot is a file in one."
      );
    }
    if (positionals.length > 1) {
      throw misuse(
        `new takes one title, in quotes if it has spaces, but was given ${positionals.length}.`
      );
    }
    const { id, title } = await choose(context, positionals[0], values.id);
    if (!isId(id)) {
      throw misuse(
        `${id} is not an id: lowercase letters, digits and single hyphens, starting with a letter.`
      );
    }
    const { history } = await context.check();
    if (history.ever.has(id)) {
      throw refusal(
        `the id ${id} has been used already, by a dot that exists or once did, and ids are permanent. Choose another with --id <id>.`
      );
    }

    const draft = await findDraft(context.git, id);
    const given = WRITES.filter((name) => values[name] !== undefined);
    if (draft && given.length > 0) {
      throw misuse(
        `${draft.path} is already written, so ${given.map((name) => `--${name}`).join(", ")} would change nothing. Commit it as it is with: bun dot new --id ${id}`
      );
    }
    const path = draft?.path ?? (await write(context, root, id, title, values));

    const retry = `Fix it, then commit it with: bun dot new --id ${id}`;
    const parsed = parse(await readFile(join(root, path)));
    if (!parsed.ok) {
      throw refusal(
        `${path} cannot be read as a dot: ${parsed.problem}. ${retry}`
      );
    }
    const written = parsed.frontmatter.title;
    if (typeof written !== "string" || !isOneLine(written)) {
      throw refusal(`${path} needs a title of one line. ${retry}`);
    }

    const made = await commitChecked(context.git, context.caches, {
      message: compose({
        dots: [id],
        reason: values.reason,
        summary: written,
        type: "dot",
      }),
      stage: [draft?.stage ?? path],
    });
    if (!made.committed) {
      console.error(
        `${renderRefusal(made.verdict)}\n\nYour dot is kept at ${path}. Fix what is listed, then commit it with: bun dot new --id ${id}`
      );
      return WRONG;
    }
    console.log(
      `Committed ${path} as ${made.sha.slice(0, SHORT_SHA)}: dot: ${written}`
    );
    if (made.report !== "") {
      console.error(made.report.trimEnd());
    }
    return OK;
  },
});

const isOneLine = (title: string) =>
  title.trim() !== "" && !LINE_BREAK.test(title);

/**
 * The id, and the title if there is one to ask: given an id, the title may
 * wait for a file to take it from; otherwise it is asked for, and the id is
 * proposed from it, which the author may change.
 */
async function choose(
  context: Context,
  given: string | undefined,
  id: string | undefined
): Promise<{ id: string; title?: string }> {
  if (id !== undefined) {
    return { id, title: given };
  }
  const title = (given ?? (await context.ask?.("Title?")) ?? "").trim();
  if (title === "") {
    throw misuse(TITLE_HELP);
  }
  const proposal = proposeId(title);
  const chosen = context.ask ? await context.ask("Id?", proposal) : proposal;
  if (!chosen) {
    throw misuse(
      "The title gives no id to propose, so choose one with --id <id>."
    );
  }
  return { id: chosen, title };
}

/**
 * Writes the new dot's file, `dots/<id>.mdx`, and gives its path from the top
 * of the working tree. Without `--body` the author's editor opens on it.
 */
async function write(
  context: Context,
  root: string,
  id: string,
  given: string | undefined,
  values: Given
): Promise<string> {
  const title = (given ?? (await context.ask?.("Title?")) ?? "").trim();
  if (!isOneLine(title)) {
    throw misuse(TITLE_HELP);
  }
  const path = `dots/${id}.mdx`;
  const text = dotText({
    body: values.body ?? "",
    born: bornOn(values.born ?? context.today),
    continues: values.continues ?? [],
    kind: kindOf(values),
    source: await sourceOf(context, values),
    title,
  });
  await mkdir(join(root, "dots"), { recursive: true });
  try {
    await writeFile(join(root, path), text, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw refusal(`${path} is there already, but Git ignores it.`, error);
    }
    throw error;
  }
  if (values.body === undefined) {
    await context.edit?.(path);
  }
  return path;
}

function bornOn(date: string): string {
  if (!(DATE.test(date) && isCalendarDate(date))) {
    throw misuse(`${date} is not a date written YYYY-MM-DD.`);
  }
  return date;
}

function kindOf({ note, question }: Given): NewDot["kind"] {
  if (note && question) {
    throw misuse("A dot is a question or a note, not both.");
  }
  if (question) {
    return "question";
  }
  return note ? "note" : "thought";
}

/** A note's source, asked for if it was not given; no other kind has one. */
async function sourceOf(
  context: Context,
  values: Given
): Promise<NewDot["source"]> {
  const url = values["source-url"];
  if (url !== undefined && values.source === undefined) {
    throw misuse("--source-url needs --source.");
  }
  if (!values.note) {
    if (values.source !== undefined) {
      throw misuse("--source is for a note: add --note.");
    }
    return;
  }
  const title = (
    values.source ??
    (await context.ask?.("Source?")) ??
    ""
  ).trim();
  if (title === "") {
    throw misuse("A note needs its source: --source <title>.");
  }
  return { title, ...(url ? { url } : {}) };
}
