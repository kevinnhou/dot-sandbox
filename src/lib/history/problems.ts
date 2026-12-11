// Rule failures (ARCHITECTURE.md §18.4): every one is a record
// of the rule, the commit, the dots involved and the likely fix, and one
// function turns them into text for the CLI, the hooks and the build alike.
import type { Unread } from "./parse";
import { MAX_DEPTH } from "./parse";

/**
 * Each rule a record can name, in the order a commit's problems are listed,
 * with the section of VERSION_CONTROL.md that states it, or the document and
 * section for a rule stated elsewhere. G3, "every commit is well-formed", is
 * broken through W1–W8, and H1, "the overrides file is valid", through
 * O1–O4, so their records name those.
 */
export const RULES = {
  G1: "§8.1",
  G2: "§8.1",
  W1: "§6",
  W2: "§6",
  W3: "§6",
  W4: "§6",
  W5: "§6",
  W6: "§6",
  W7: "§6",
  W8: "§6",
  G4: "§8.1",
  G5: "§8.1",
  G6: "§8.1",
  G7: "§8.1",
  E1: "§8.2",
  E2: "§8.2",
  D1: "§8.2",
  D2: "§8.2",
  R1: "§8.2",
  R2: "§8.2",
  R3: "§8.2",
  R4: "§8.2",
  V1: "§8.2",
  V2: "§8.2",
  K1: "§8.3",
  K2: "§8.3",
  K3: "§8.3",
  K4: "§8.3",
  O1: "§9.1",
  O2: "§9.1",
  O3: "§9.1",
  O4: "§9.1",
  H2: "§8.4",
  C1: "ARCHITECTURE.md §15.3",
  C2: "ARCHITECTURE.md §15.3",
  C3: "ARCHITECTURE.md §15.3",
} as const;

export type Rule = keyof typeof RULES;

/** A broken rule, before it is tied to a commit. */
export interface Violation {
  /** The likely fix, in a sentence. */
  readonly fix: string;
  /** The dots involved, by id. */
  readonly ids: readonly string[];
  /** What is wrong, in a sentence. */
  readonly problem: string;
  readonly rule: Rule;
}

/** A broken rule at a commit. */
export interface Problem extends Violation {
  /** The commit's full SHA. */
  readonly commit: string;
  /** The first line of the message the rules read. */
  readonly subject: string;
}

/**
 * Violations at a commit, as problems. `message` is the one the rules read:
 * the commit's own, or the one its override gives (§9.1).
 */
export function at(
  commit: string,
  message: string,
  violations: readonly Violation[]
): Problem[] {
  const [subject = ""] = message.split("\n", 1);
  return violations.map((violation) => ({ ...violation, commit, subject }));
}

const MODES: Record<string, { what: string; fix: string }> = {
  "100755": {
    fix: "Clear its executable bit with `chmod -x`. If Git already has it as executable, record that with `git update-index --chmod=-x`.",
    what: "is executable",
  },
  "120000": {
    fix: "Replace the link with the file it points to.",
    what: "is a symbolic link",
  },
  "160000": {
    fix: "Remove the submodule: dots/ holds only folders and ordinary files.",
    what: "is a submodule",
  },
};

/** The violations of well-formedness (VERSION_CONTROL.md §6). */
export const malformed = {
  /** W1: an entry that is neither a folder nor an ordinary file. */
  mode(path: string, mode: string): Violation {
    const known = MODES[mode];
    return {
      fix:
        known?.fix ??
        "Store it as an ordinary file, which Git gives mode 100644.",
      ids: [],
      problem: `${code(path)} ${known?.what ?? `has mode ${mode}`}.`,
      rule: "W1",
    };
  },

  /** W2: a name that is not valid UTF-8. */
  encoding(path: string): Violation {
    return {
      fix: "Rename it in UTF-8.",
      ids: [],
      problem: `The name of ${code(path)} is not valid UTF-8.`,
      rule: "W2",
    };
  },

  /** W2: names in one folder that differ only in letter case. */
  letterCase(paths: readonly string[]): Violation {
    return {
      fix: "Rename or merge them: on a system that ignores case they are one file.",
      ids: [],
      problem: `${list(paths.map(show))} differ only in letter case.`,
      rule: "W2",
    };
  },

  /** W3: a file that is neither a dot file nor inside a bundle. */
  stray(path: string): Violation {
    return {
      fix: "Move it into the bundle that uses it, or out of dots/. A dot's text is named `<id>.mdx`.",
      ids: [],
      problem: `${code(path)} is neither a dot nor inside a bundle.`,
      rule: "W3",
    };
  },

  /** W3: a `.mdx` file inside a bundle that is not the bundle's own text. */
  secondText(path: string, bundle: string): Violation {
    return {
      fix: "Make it a dot of its own, outside the bundle.",
      ids: [idOf(bundle)],
      problem: `${code(path)} is a second text inside the bundle ${code(bundle)}.`,
      rule: "W3",
    };
  },

  /** W3: a file named `index` inside a bundle. */
  indexFile(path: string, bundle: string): Violation {
    return {
      fix: "Rename it: a file named `index` is also served at its folder's address.",
      ids: [idOf(bundle)],
      problem: `${code(path)} is named \`index\`.`,
      rule: "W3",
    };
  },

  /** W3: a bundle with no asset. */
  noAsset(bundle: string): Violation {
    const id = idOf(bundle);
    return {
      fix: `Make it a file, ${code(`${id}.mdx`)}, or add the asset it is for.`,
      ids: [id],
      problem: `The bundle ${code(bundle)} holds nothing but its index.mdx.`,
      rule: "W3",
    };
  },

  /** W4: a dot whose name is not an id. */
  id(path: string, id: string): Violation {
    return {
      fix: "Rename it with lowercase letters, digits and single hyphens, starting with a letter. `index` is never an id.",
      ids: [id],
      problem: `${code(path)} is named ${code(id)}, which is not an id.`,
      rule: "W4",
    };
  },

  /** W5: one id, more than one dot. */
  repeatedId(id: string, paths: readonly string[]): Violation {
    return {
      fix: "Rename all but one: an id belongs to one dot, whatever folder it is in.",
      ids: [id],
      problem: `${paths.length} dots have the id ${code(id)}: ${list(paths.map(show))}.`,
      rule: "W5",
    };
  },

  /** W6: a dot's text that cannot be read. */
  unreadable(path: string, id: string, problem: string): Violation {
    return {
      fix: "Fix the frontmatter: YAML between a first line `---` and the next line `---`.",
      ids: [id],
      problem: `${code(path)} cannot be read: ${problem}.`,
      rule: "W6",
    };
  },

  /** W6: a dot's text that is not a file. */
  notAFile(path: string, id: string): Violation {
    return {
      fix: "Make it an ordinary file.",
      ids: [id],
      problem: `The text of ${code(id)}, ${code(path)}, is not a file.`,
      rule: "W6",
    };
  },

  /** W6: edges that are not well-shaped. */
  edgeShape(path: string, id: string, problem: string): Violation {
    return {
      fix: "List each dot once, by id or as `{ id: <id>, quote: <text> }`.",
      ids: [id],
      problem: `In ${code(path)}, ${problem}.`,
      rule: "W6",
    };
  },

  /** W7: an edge to a dot that is not in the tree. */
  missingTarget(id: string, type: string, target: string): Violation {
    return {
      fix: "Correct the id, or remove the entry.",
      ids: [id, target],
      problem: `${code(id)} ${type} ${code(target)}, which is not a dot here.`,
      rule: "W7",
    };
  },

  /** W7: an edge from a dot to itself. */
  selfEdge(id: string, type: string): Violation {
    return {
      fix: "Remove the entry.",
      ids: [id],
      problem: `${code(id)} ${type} itself.`,
      rule: "W7",
    };
  },

  /** W8: `continues` edges that form a cycle. */
  cycle(ids: readonly string[]): Violation {
    return {
      fix: "Remove one of these edges: a dot cannot continue its own continuation.",
      ids,
      problem: `The \`continues\` edges form a loop: ${[...ids, ids[0]].map((id) => code(id ?? "")).join(" → ")}.`,
      rule: "W8",
    };
  },
};

/** The rules every commit, and every writing commit, must keep (§8.1–8.3). */
export const broken = {
  /** G1: a merge commit. */
  merge(): Violation {
    return {
      fix: "Rebase onto main instead of merging, so that history stays one line.",
      ids: [],
      problem: "This is a merge commit.",
      rule: "G1",
    };
  },

  /** G2: a message that looks like writing but does not follow §7. */
  rejected(why: readonly string[]): Violation {
    return {
      fix: "Reword the message as `dot:`, `revise:` or `revisit:` with `Dot:` trailers, or, for maintenance, start it with a code type such as `chore:` and leave out `Dot:`, `Checked:` and `Defer:` lines.",
      ids: [],
      problem: `The message looks like a writing commit but is not one: ${why.join("; ")}.`,
      rule: "G2",
    };
  },

  /** G4: a dot that disappears. */
  gone(id: string, path: string): Violation {
    return {
      fix: "Put it back under the same name. Dots are never deleted or renamed: retire one with `status: abandoned` in a `revise:`.",
      ids: [id],
      problem: `The dot ${code(id)}, at ${code(path)}, is gone.`,
      rule: "G4",
    };
  },

  /** G5: dots that appear outside their `dot` commit. */
  born(ids: readonly string[]): Violation {
    return {
      fix: "Add each new dot in a commit of its own: `dot: <title>`, then `Dot: <id>`.",
      ids,
      problem: `${list(ids)} ${ids.length === 1 ? "appears" : "appear"} outside a \`dot:\` commit.`,
      rule: "G5",
    };
  },

  /** G6 and K3: a quote that is not in the text it quotes. */
  quote(
    rule: "G6" | "K3",
    id: string,
    target: string,
    quote: string
  ): Violation {
    return {
      fix:
        rule === "G6"
          ? `Copy the passage as ${code(target)}'s source has it, Markdown included. Spaces and line breaks may differ.`
          : `Revise ${code(id)} to quote ${code(target)} as it is now, rather than checking it.`,
      ids: [id, target],
      problem: `${code(id)} quotes ${code(target)}, but its text does not contain “${quote}”.`,
      rule,
    };
  },

  /** G7: a `continues` entry that has gone. */
  dropped(id: string, target: string): Violation {
    return {
      fix: "Put it back. `continues` says what a dot grew out of, so it stays; `assumes` says what it relies on now, and can go. A wrong link that is not pushed yet is amended out of the commit that added it.",
      ids: [id, target],
      problem: `${code(id)} no longer continues ${code(target)}, though both are still dots.`,
      rule: "G7",
    };
  },

  /** E1: a dot named twice. */
  namedTwice(id: string): Violation {
    return {
      fix: "Name each dot once.",
      ids: [id],
      problem: `\`Dot: ${id}\` appears more than once.`,
      rule: "E1",
    };
  },

  /** E2: a writing commit that changes files outside `dots/`. */
  otherFiles(): Violation {
    return {
      fix: "Commit the changes outside dots/ separately, before this one.",
      ids: [],
      problem: "A writing commit also changes files outside dots/.",
      rule: "E2",
    };
  },

  /** D1: a `dot` commit for an id that already existed. */
  notNew(id: string): Violation {
    return {
      fix: `Give the new dot an id never used before; to change ${code(id)}, use \`revise:\`.`,
      ids: [id],
      problem: `${code(id)} existed before this commit.`,
      rule: "D1",
    };
  },

  /** D1, R1 and V2: a named dot that is not where the rule needs it. */
  absent(rule: "D1" | "R1" | "V2", id: string): Violation {
    const fixes = {
      D1: "Add its file, or correct the id.",
      R1: "A new dot is added with `dot:`, not `revise:`.",
      V2: "Correct the id.",
    };
    return {
      fix: fixes[rule],
      ids: [id],
      problem: `${code(id)} is not a dot ${rule === "R1" ? "before this commit" : "in this commit"}.`,
      rule,
    };
  },

  /** D2 and R3: dots changed but not named. */
  unnamed(rule: "D2" | "R3", ids: readonly string[]): Violation {
    return {
      fix: "Name every dot the commit changes with a `Dot:` trailer, or move the other changes to a commit of their own.",
      ids,
      problem: `This commit changes ${list(ids)} without naming ${ids.length === 1 ? "it" : "them"}.`,
      rule,
    };
  },

  /** D2 and R3: dots named but not changed. */
  unchanged(rule: "D2" | "R3", ids: readonly string[]): Violation {
    return {
      fix: "Name only the dots the commit changes; to record looking at a dot again, use `revisit:`.",
      ids,
      problem: `This commit names ${list(ids)} but does not change ${ids.length === 1 ? "it" : "them"}.`,
      rule,
    };
  },

  /** R2: a revise whose dot's content stays the same. */
  sameContent(id: string, how: "moved" | "spacing" | "untouched"): Violation {
    const said = {
      moved: `${code(id)}'s content is unchanged; it only moved.`,
      spacing: `${code(id)}'s content is unchanged: only whitespace or line endings differ.`,
      untouched: `${code(id)} is unchanged.`,
    };
    const maintenance =
      "For a maintenance commit, use a code type such as `chore:` and remove its `Dot:`, `Checked:` and `Defer:` lines.";
    return {
      fix:
        how === "moved"
          ? `A move alone is maintenance. ${maintenance}`
          : `Change what it says, or record this as maintenance. ${maintenance}`,
      ids: [id],
      problem: said[how],
      rule: "R2",
    };
  },

  /** R4: a revise without a reason. */
  noReason(): Violation {
    return {
      fix: "Say why, in a paragraph between the subject and the trailers.",
      ids: [],
      problem: "This revise gives no reason.",
      rule: "R4",
    };
  },

  /** V1: a revisit that changes the tree. */
  revisitChanges(): Violation {
    return {
      fix: "A revisit changes nothing: commit it with `--allow-empty`, and put changes in a `revise:`.",
      ids: [],
      problem: "This revisit changes files.",
      rule: "V1",
    };
  },

  /** K1: review trailers in a `dot` commit. */
  reviewInDot(): Violation {
    return {
      fix: "Move `Checked:` and `Defer:` to a `revise:` or `revisit:` of the dot that relies on the other.",
      ids: [],
      problem: "A `dot:` commit has `Checked:` or `Defer:` trailers.",
      rule: "K1",
    };
  },

  /** K2: a target checked twice. */
  checkedTwice(target: string): Violation {
    return {
      fix: "Name it once.",
      ids: [target],
      problem: `\`Checked: ${target}\` appears more than once.`,
      rule: "K2",
    };
  },

  /** K2 and K4: a review of a target no named dot relies on. */
  notRelied(rule: "K2" | "K4", target: string): Violation {
    const key = rule === "K2" ? "Checked" : "Defer";
    return {
      fix: `\`${key}:\` names a dot that a dot named in this commit continues or assumes. Correct the id, or name the dot that relies on ${code(target)}.`,
      ids: [target],
      problem: `No dot this commit names continues or assumes ${code(target)}.`,
      rule,
    };
  },

  /** K4: a deferral that is not a real date, or names a target twice. */
  deferral(
    target: string,
    problem: "date" | "checked" | "twice",
    until: string
  ): Violation {
    const problems = {
      checked: [
        `${code(target)} is both checked and deferred.`,
        "Keep one of them.",
      ],
      date: [
        `\`Defer: ${target} ${until}\` is not a real date.`,
        "Give a date that exists.",
      ],
      twice: [`${code(target)} is deferred more than once.`, "Defer it once."],
    };
    const [said = "", fix = ""] = problems[problem];
    return { fix, ids: [target], problem: said, rule: "K4" };
  },
};

/** The rules for what the site serves at HEAD (§8.4). */
export const unsafe = {
  /** H2: a site address whose first segment could be an id. */
  route(path: string, name: string): Violation {
    const fix = path.startsWith("public/")
      ? "Move it into `public/-/`, or give it a name with a `.`."
      : "Move it under `src/app/-/`; a site-wide image can be a static file such as `icon.svg`.";
    return {
      fix,
      ids: [name],
      problem: `${code(path)} serves \`/${name}\`, an address a dot could have.`,
      rule: "H2",
    };
  },

  /** H2: somewhere addresses could come from that the check cannot read. */
  unread({
    path,
    why,
  }: {
    path: string;
    why: "elsewhere" | "link";
  }): Violation {
    return why === "link"
      ? {
          fix: "Make it an ordinary file or folder, so the route check can read what it serves.",
          ids: [],
          problem: `${code(path)} is a link or a submodule, so what it serves cannot be checked.`,
          rule: "H2",
        }
      : {
          fix: "Keep pages and routes in `src/app/` and files in `public/`, where the route check reads them.",
          ids: [],
          problem: `${code(path)} can give the site addresses, and the route check does not read it.`,
          rule: "H2",
        };
  },

  /** H2: a dynamic folder at the top of the site, other than the dot route. */
  dynamicRoute(path: string): Violation {
    return {
      fix: "Name the dot route `[id]`, and put any other dynamic page under `src/app/-/`, where it cannot serve a dot's address.",
      ids: [],
      problem: `${code(path)} is a dynamic route that serves every address, a dot's included.`,
      rule: "H2",
    };
  },

  /** H2: something in the dot route that serves an address among the assets. */
  dotRoute(path: string): Violation {
    return {
      fix: "Keep only the page and `[...path]/` in the dot route; serve anything else under `/-/`.",
      ids: [],
      problem: `${code(path)} serves an address among every dot's assets.`,
      rule: "H2",
    };
  },
};

const OVERRIDES = "`vcs/overrides.json`";

/** What can stand where the overrides file should be, other than a file. */
const NOT_A_FILE: Record<string, string> = {
  "40000": "a folder",
  "120000": "a symbolic link",
  "160000": "a submodule",
};

/** How the overrides file as a whole breaks O1. */
const UNREADABLE = {
  json: "is not valid JSON",
  list: "is not a list of entries",
  utf8: "is not valid UTF-8",
};

/** How an entry in the overrides file breaks O1. */
type EntryForm =
  | "object"
  | { missing: string }
  | { notText: string }
  | { unknown: string };

const FORM_FIX =
  'Write it as a JSON list of entries such as `{ "commit": "<full SHA>", "note": "<why>" }`, each value text, with an optional `"message"` to read instead of the commit\'s own.';

/** The overrides file (§9.1), read from the commit being checked. */
export const invalid = {
  /** O1: something other than a file where the file goes. */
  notAFile(mode: string): Violation {
    return {
      fix: "Make it an ordinary file, or remove it if there are no overrides.",
      ids: [],
      problem: `${OVERRIDES} is ${NOT_A_FILE[mode] ?? `stored with mode ${mode}`}, not a file.`,
      rule: "O1",
    };
  },

  /** O1: a file that is not a JSON list, or that repeats a key. */
  unreadable(
    why: keyof typeof UNREADABLE | { deep: number } | { repeated: number }
  ): Violation {
    let problem: string;
    if (typeof why === "string") {
      problem = UNREADABLE[why];
    } else if ("deep" in why) {
      problem = `nests lists and objects more than ${MAX_DEPTH} deep on line ${why.deep}`;
    } else {
      problem = `repeats a key on line ${why.repeated}, so one of the two values would be lost`;
    }
    return {
      fix: FORM_FIX,
      ids: [],
      problem: `${OVERRIDES} ${problem}.`,
      rule: "O1",
    };
  },

  /** O1: an entry of the wrong form. */
  entry(n: number, form: EntryForm): Violation {
    let problem: string;
    if (form === "object") {
      problem = "is not an object";
    } else if ("missing" in form) {
      problem = `has no ${code(form.missing)}`;
    } else if ("notText" in form) {
      problem = `has a ${code(form.notText)} that is not text`;
    } else {
      problem = `has the key ${code(form.unknown)}; an entry has only \`commit\`, \`note\` and \`message\``;
    }
    return {
      fix: FORM_FIX,
      ids: [],
      problem: `Entry ${n} in ${OVERRIDES} ${problem}.`,
      rule: "O1",
    };
  },

  /** O2: an entry that names no commit in this history. */
  commit(n: number, commit: string, isSha: boolean): Violation {
    return {
      fix: isSha
        ? "Correct it, or remove the entry if its commit is not on this branch."
        : "Give the commit's full SHA, as `git log --format=%H` prints it.",
      ids: [],
      problem: isSha
        ? `Entry ${n} in ${OVERRIDES} names ${code(commit)}, which is not a commit in this history.`
        : `Entry ${n} in ${OVERRIDES} names ${code(commit)}, which is not a full commit SHA: 40 lowercase hexadecimal characters.`,
      rule: "O2",
    };
  },

  /** O3: two entries for one commit. */
  twice(first: number, second: number, commit: string): Violation {
    return {
      fix: "Keep one entry for each commit.",
      ids: [],
      problem: `Entries ${first} and ${second} in ${OVERRIDES} both name ${code(commit)}.`,
      rule: "O3",
    };
  },

  /** O4: an override that does not say why. */
  noNote(n: number): Violation {
    return {
      fix: "Say in `note` why the commit is overridden.",
      ids: [],
      problem: `Entry ${n} in ${OVERRIDES} has an empty note.`,
      rule: "O4",
    };
  },
};

/** The content rules checked at HEAD (ARCHITECTURE.md §15.3). */
export const content = {
  /** C1: frontmatter the schema rejects, each issue in plain words. */
  frontmatter(path: string, id: string, issues: readonly string[]): Violation {
    return {
      fix: "Correct the frontmatter. ARCHITECTURE.md §2.2 lists the fields each kind of dot has.",
      ids: [id],
      problem: `In ${code(path)}, ${issues.join("; ")}.`,
      rule: "C1",
    };
  },

  /** C1: frontmatter holding what YAML leaves out of what it reads. */
  unread(file: string, id: string, { line, mark }: Unread): Violation {
    const how =
      mark === "#"
        ? "a `#` that YAML takes as a comment, so what follows it is not read"
        : "an `&` that YAML takes as an anchor, so the word it starts is not read";
    return {
      fix: 'Put the whole value in quotes, as in `title: "Issue #3"`. Nothing keeps a comment or an anchor, so frontmatter takes neither.',
      ids: [id],
      problem: `In ${code(file)}, line ${line} has ${how}.`,
      rule: "C1",
    };
  },

  /** C2: an address in a body that names nothing, `problem` saying which and why. */
  link(
    path: string,
    id: string,
    place: { column: number; line: number },
    problem: string
  ): Violation {
    return {
      fix: "Link to a dot as `/<id>` and to a file in its bundle as `/<id>/<file>`; `bun dot find <word>` prints links ready to paste. A relative address names a file beside the dot's own text.",
      ids: [id],
      problem: `In ${code(path)} at ${position(place)}, ${problem}.`,
      rule: "C2",
    };
  },

  /** C3: a body that is not MDX, or breaks the content rules; `says` says how. */
  body(
    path: string,
    id: string,
    place: { column: number; line: number },
    says: string
  ): Violation {
    return {
      fix: "Write Markdown and the components the site has, with plain-data props and no imports, exports or computation (ARCHITECTURE.md §2.6).",
      ids: [id],
      problem: `In ${code(path)} at ${position(place)}, ${says}.`,
      rule: "C3",
    };
  },

  /** C3: a component that the site does not have. */
  component(
    path: string,
    id: string,
    place: { column: number; line: number },
    name: string
  ): Violation {
    return {
      fix: "Add the component to `src/mdx/` and commit it before the dot that uses it, or write Markdown, which needs nothing.",
      ids: [id],
      problem: `In ${code(path)} at ${position(place)}, ${code(`<${name}>`)} is not a component the site has.`,
      rule: "C3",
    };
  },
};

/** A place in a file, for people. */
const position = ({ column, line }: { column: number; line: number }) =>
  `line ${line}, column ${column}`;

/**
 * Where a report's commits stand, which decides how a commit that is already
 * pushed is corrected (§9). Without it a report says only what to fix.
 */
export interface Standing {
  /** The tip of the chain checked: no override can name it (§9.1). */
  readonly tip?: string;
  /** A commit that was checked but not made, so it cannot be pushed. */
  readonly unmade?: string;
}

/**
 * The rules that fault what a commit changed rather than what it says, so
 * that no message can answer them: an override for the commit exempts it
 * instead (VERSION_CONTROL.md §9.1).
 */
const OF_THE_TREE: ReadonlySet<Rule> = new Set([
  "G1",
  "G4",
  "G6",
  "G7",
  "W1",
  "W2",
  "W3",
  "W4",
  "W5",
  "W6",
  "W7",
  "W8",
]);

/**
 * The rules read from HEAD alone: the overrides file, what the site serves and
 * the dots' content. They are reported on the tip, and a later commit changes
 * what they read.
 */
const OF_HEAD: ReadonlySet<Rule> = new Set([
  "C1",
  "C2",
  "C3",
  "H2",
  "O1",
  "O2",
  "O3",
  "O4",
]);

/**
 * How a commit that is already pushed is corrected: never by rewriting it. A
 * problem with what HEAD holds needs a later commit and no override, which
 * would only take the commit's moment away. Otherwise an earlier commit is
 * overridden. If the report cannot prove the tree alone blocks correction,
 * explain both options and check the whole chain after the author chooses.
 * The tip can only be corrected by a later commit.
 */
function ifPushed(group: readonly Problem[], tip: string | undefined): string {
  if (group.every(({ rule }) => OF_HEAD.has(rule))) {
    return "If it is already pushed: fix it in a new commit.";
  }
  if (group[0]?.commit === tip) {
    return "If it is already pushed: fix it in a new commit, which can carry an override for this one (VERSION_CONTROL.md §9).";
  }
  if (group.some(({ rule }) => OF_THE_TREE.has(rule))) {
    return "If it is already pushed: add an override for it, without a `message`, which exempts it from the rules (VERSION_CONTROL.md §9).";
  }
  return "If it is already pushed: add an override with a corrected `message` if the same changes can pass with a different message. If no message can make those changes pass, use a note-only override, which exempts the commit and records no moment. Run `bun dot check` after committing the override (VERSION_CONTROL.md §9).";
}

/** The problems as text, grouped by commit in the order given. */
export function renderProblems(
  problems: readonly Problem[],
  standing?: Standing
): string {
  const byCommit = new Map<string, Problem[]>();
  for (const problem of problems) {
    const group = byCommit.get(problem.commit) ?? [];
    group.push(problem);
    byCommit.set(problem.commit, group);
  }
  const blocks: string[] = [];
  for (const [commit, group] of byCommit) {
    const lines = [`${commit.slice(0, SHORT_SHA)} ${group[0]?.subject ?? ""}`];
    for (const { fix, problem, rule } of group) {
      lines.push(`  ${rule} (${RULES[rule]})  ${problem}`, `      Fix: ${fix}`);
    }
    if (standing && commit !== standing.unmade) {
      lines.push(`      ${ifPushed(group, standing.tip)}`);
    }
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

export const SHORT_SHA = 7;

/** A dot's id from its path: a bundle's folder name or a file's name less `.mdx`. */
function idOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return name.endsWith(".mdx") ? name.slice(0, -".mdx".length) : name;
}

/**
 * A path or name for people: a name that is not valid UTF-8, kept as NUL
 * and its bytes read as Latin-1 (VERSION_CONTROL.md §12.3), shows each of
 * those bytes as `\xNN`.
 */
function show(text: string): string {
  return text
    .split("/")
    .map((name) =>
      name.startsWith("\0")
        ? [...name.slice(1)]
            .map((char) => {
              const byte = char.charCodeAt(0);
              return byte < 0x80
                ? char
                : `\\x${byte.toString(16).padStart(2, "0")}`;
            })
            .join("")
        : name
    )
    .join("/");
}

/**
 * Text set as code, as every record shows ids, paths and fields: through
 * `show`, so that no message can carry a raw NUL to the terminal.
 */
export function code(text: string): string {
  return `\`${show(text)}\``;
}

/** Items set as code, joined with commas and a final "and" or "or". */
export function list(items: readonly string[], last = "and"): string {
  const shown = items.map(code);
  if (shown.length <= 2) {
    return shown.join(` ${last} `);
  }
  return `${shown.slice(0, -1).join(", ")} ${last} ${shown.at(-1)}`;
}
