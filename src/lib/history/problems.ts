// Rule failures (ROADMAP.md, engineering ground rules): every one is a record
// of the rule, the commit, the dots involved and the likely fix, and one
// function turns them into text for the CLI, the hooks and the build alike.

/** Each rule, with the section of VERSION_CONTROL.md that states it. */
export const RULES = {
  W1: "§6",
  W2: "§6",
  W3: "§6",
  W4: "§6",
  W5: "§6",
  W6: "§6",
  W7: "§6",
  W8: "§6",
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
  /** The first line of the commit's message. */
  readonly subject: string;
}

const MODES: Record<string, { what: string; fix: string }> = {
  "100755": {
    fix: "Clear its executable bit with `git update-index --chmod=-x`.",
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
      problem: `${code(show(path))} ${known?.what ?? `has mode ${mode}`}.`,
      rule: "W1",
    };
  },

  /** W2: a name that is not valid UTF-8. */
  encoding(path: string): Violation {
    return {
      fix: "Rename it in UTF-8.",
      ids: [],
      problem: `The name of ${code(show(path))} is not valid UTF-8.`,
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
      problem: `${code(show(path))} is neither a dot nor inside a bundle.`,
      rule: "W3",
    };
  },

  /** W3: a `.mdx` file inside a bundle that is not the bundle's own text. */
  secondText(path: string, bundle: string): Violation {
    return {
      fix: "Make it a dot of its own, outside the bundle.",
      ids: [idOf(bundle)],
      problem: `${code(show(path))} is a second text inside the bundle ${code(show(bundle))}.`,
      rule: "W3",
    };
  },

  /** W3: a file named `index` inside a bundle. */
  indexFile(path: string, bundle: string): Violation {
    return {
      fix: "Rename it: a file named `index` is also served at its folder's address.",
      ids: [idOf(bundle)],
      problem: `${code(show(path))} is named \`index\`.`,
      rule: "W3",
    };
  },

  /** W3: a bundle with no asset. */
  noAsset(bundle: string): Violation {
    const id = idOf(bundle);
    return {
      fix: `Make it a file, ${code(`${id}.mdx`)}, or add the asset it is for.`,
      ids: [id],
      problem: `The bundle ${code(show(bundle))} holds nothing but its index.mdx.`,
      rule: "W3",
    };
  },

  /** W4: a dot whose name is not an id. */
  id(path: string, id: string): Violation {
    return {
      fix: "Rename it with lowercase letters, digits and single hyphens, starting with a letter. `index` is never an id.",
      ids: [id],
      problem: `${code(show(path))} is named ${code(show(id))}, which is not an id.`,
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
      problem: `${code(show(path))} cannot be read: ${problem}.`,
      rule: "W6",
    };
  },

  /** W6: a dot's text that is not a file. */
  notAFile(path: string, id: string): Violation {
    return {
      fix: "Make it an ordinary file.",
      ids: [id],
      problem: `The text of ${code(show(id))}, ${code(show(path))}, is not a file.`,
      rule: "W6",
    };
  },

  /** W6: edges that are not well-shaped. */
  edgeShape(path: string, id: string, problem: string): Violation {
    return {
      fix: "List each dot once, by id or as `{ id: <id>, quote: <text> }`.",
      ids: [id],
      problem: `In ${code(show(path))}, ${problem}.`,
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

/** The problems as text, grouped by commit in the order given. */
export function renderProblems(problems: readonly Problem[]): string {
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
      lines.push(`  ${rule}  ${problem}`, `      Fix: ${fix}`);
    }
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

const SHORT_SHA = 7;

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

function code(text: string): string {
  return `\`${text}\``;
}

function list(items: readonly string[]): string {
  const shown = items.map(code);
  if (shown.length <= 2) {
    return shown.join(" and ");
  }
  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}
