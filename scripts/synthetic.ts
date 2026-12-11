// A synthetic repository of the size [dot] is built for: thousands of dots
// and over ten thousand commits, every commit keeping every rule, written
// with one `git fast-import`. Timing extraction needs a history that large,
// and nobody writes one by hand (ROADMAP.md Phase 5, Step 5.3).
//
//   bun scripts/synthetic.ts <folder> [--dots 3650] [--commits 12000]
//                            [--folders 0] [--seed 1]
//
// The folder must not exist yet or must be empty. `--folders` spreads the
// dots over that many folders under `dots/`; 0 puts every dot directly in
// `dots/`, which makes the biggest tree. The same options give the same
// commits, on any machine.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { parseArgs } from "node:util";

export interface Options {
  commits: number;
  dots: number;
  folders: number;
  seed: number;
}

/** About the history the author expects after ten years of writing. */
export const DEFAULTS: Options = {
  commits: 12_000,
  dots: 3650,
  folders: 0,
  seed: 1,
};

export type Kind = "dot" | "other" | "revise" | "revisit";

export interface Summary {
  /** How many commits of each kind were made. */
  kinds: Record<Kind, number>;
  /** Writing commits that carry a `Checked:` or a `Defer:` line. */
  reviews: number;
}

/** A file written, or deleted when it has no content. */
export interface FileChange {
  content?: string;
  path: string;
}

export interface Commit {
  changes: FileChange[];
  kind: Kind;
  message: string;
  /** Seconds since the Unix epoch. */
  time: number;
}

/** One entry of `continues` or `assumes`. */
interface Edge {
  quotes: string[];
  target: string;
  type: "assumes" | "continues";
}

interface Dot {
  /** The version of its one asset, or 0 for a dot that is a plain file. */
  asset: number;
  born: string;
  edges: Edge[];
  folder: string;
  id: string;
  /** Births so far when it was born: it can point only at older dots. */
  index: number;
  kind: "note" | "question" | "thought";
  /** Paragraphs, each a run of sentences that a quote can match. */
  paragraphs: string[][];
  title: string;
  withdrawn: boolean;
}

const START = Date.UTC(2026, 0, 1) / 1000;
const INTERVAL = 30 * 60;
const DAY = 24 * 60 * 60;
const DEFER_WITHIN = 600;

/** How the commits that are not births divide: Phase 2's mix (§19). */
const KIND_WEIGHTS: [Kind, number][] = [
  ["revise", 5344],
  ["revisit", 1788],
  ["other", 1218],
];
/** What a revision does to a dot, and how often. */
const REWRITES: [
  "asset" | "insert" | "paragraph" | "remove" | "replace" | "title",
  number,
][] = [
  ["replace", 45],
  ["insert", 25],
  ["remove", 10],
  ["paragraph", 10],
  ["title", 5],
  ["asset", 5],
];
/** What a commit that is not writing does. */
const CHORES: ["move" | "site" | "tidy", number][] = [
  ["site", 80],
  ["move", 10],
  ["tidy", 10],
];

const BUNDLED = 0.08;
const TWO_DOTS = 0.1;
const REVIEWED = 0.5;
const DEFERRED = 0.3;
const ABANDONED = 0.02;
const EDGE_AT_BIRTH = 0.45;
const EDGE_LATER = 0.08;
const QUOTED = 0.5;
const ASSUMES = 0.5;
const MAX_EDGES = 2;
const SKEW = 1.5;
const TITLE_WORDS = 4;
const UINT32_BYTES = 4;
const UINT32_BITS = 32;
const PER_HASH = 8;
const FIRST_LETTER = /^./u;

const WORDS =
  `attention habit river morning slow patience practice memory ledger garden
quiet signal noise boundary craft ritual season window threshold weight rhythm
failure curiosity friction margin evening harvest anchor compass drift tension
balance repair listening distance appetite shelter bridge lantern thread orbit
doubt courage ordinary hunger inheritance pattern surface depth rest effort
small careful honest fragile steady common hidden narrow plain early late
often rarely mostly never always because although unless instead before after
returns hides grows fades holds breaks bends keeps asks answers waits follows
begins ends lasts changes teaches costs shows needs makes lets turns`.split(
    /\s+/u
  );
const TOPICS = "craft habits money time rest people places work".split(" ");
const KINDS: Dot["kind"][] = [
  "thought",
  "thought",
  "thought",
  "question",
  "note",
];
const REASONS = [
  "Rethought the second half.",
  "A clearer way to say it.",
  "Found a counterexample.",
  "Cut what no longer holds.",
  "Added what was missing.",
];
const FIRST_FILES: FileChange[] = [
  { content: "# A synthetic history\n", path: "README.md" },
  { content: "/.next/\n", path: ".gitignore" },
  {
    content: "export default function Page() {\n  return null;\n}\n",
    path: "src/app/page.tsx",
  },
  { content: "export const revision = 0;\n", path: "src/lib/util.ts" },
];

/**
 * A deterministic stream of numbers in [0, 1): the same for the same seed on
 * any machine. Each hash of the seed and a count gives eight of them.
 */
function randomFrom(seed: number): () => number {
  let block = 0;
  let pool: number[] = [];
  return () => {
    if (pool.length === 0) {
      const digest = createHash("sha256").update(`${seed}:${block}`).digest();
      block += 1;
      pool = Array.from(
        { length: PER_HASH },
        (_, i) => digest.readUInt32BE(i * UINT32_BYTES) / 2 ** UINT32_BITS
      );
    }
    return pool.pop() as number;
  };
}

const norm = (text: string) => text.replace(/\s+/gu, " ").trim();
const isoDate = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(0, 10);

/** A dot's file text. */
function textOf(dot: Dot): string {
  const lines = [
    "---",
    `kind: ${dot.kind}`,
    `title: ${JSON.stringify(dot.title)}`,
    `born: ${dot.born}`,
  ];
  if (dot.withdrawn) {
    lines.push("status: abandoned");
  }
  if (dot.kind === "note") {
    lines.push(`source:\n  title: ${JSON.stringify(dot.title)}`);
  }
  for (const type of ["continues", "assumes"] as const) {
    const edges = dot.edges.filter((e) => e.type === type);
    if (edges.length > 0) {
      lines.push(`${type}:`);
      for (const { quotes, target } of edges) {
        lines.push(
          quotes.length === 0
            ? `  - ${target}`
            : `  - id: ${target}\n    quote: ${JSON.stringify(quotes)}`
        );
      }
    }
  }
  const body = dot.paragraphs.map((run) => run.join(" ")).join("\n\n");
  return `${lines.join("\n")}\n---\n${body}\n`;
}

/** A dot's files by path: its text, and its asset if it has one. */
function filesOf(dot: Dot): Map<string, string> {
  const folder = dot.folder === "" ? "dots" : `dots/${dot.folder}`;
  const text = textOf(dot);
  if (dot.asset === 0) {
    return new Map([[`${folder}/${dot.id}.mdx`, text]]);
  }
  return new Map([
    [`${folder}/${dot.id}/index.mdx`, text],
    [
      `${folder}/${dot.id}/sketch.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg"><title>${dot.id} ${dot.asset}</title></svg>\n`,
    ],
  ]);
}

/** The changes that turn a dot's files, as they were, into its files now. */
function changesFrom(before: Map<string, string>, dot: Dot): FileChange[] {
  const after = filesOf(dot);
  const changes: FileChange[] = [];
  for (const path of before.keys()) {
    if (!after.has(path)) {
      changes.push({ path });
    }
  }
  for (const [path, content] of after) {
    if (before.get(path) !== content) {
      changes.push({ content, path });
    }
  }
  return changes;
}

/** Every commit of the history, oldest first, and what they were. */
export function synthesise(options: Options): {
  commits: Commit[];
  summary: Summary;
} {
  const { commits: total, dots: births, folders, seed } = options;
  if (total < births + 1) {
    throw new Error("There must be at least one more commit than dots.");
  }
  const next = randomFrom(seed);
  const chance = (p: number) => next() < p;
  const below = (n: number) => Math.floor(next() * n);
  const pick = <T>(items: readonly T[]): T => items[below(items.length)] as T;
  const weighted = <T>(table: readonly [T, number][]): T => {
    let roll = next() * table.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [item, weight] of table) {
      roll -= weight;
      if (roll < 0) {
        return item;
      }
    }
    return (table.at(-1) as [T, number])[0];
  };
  const summary: Summary = {
    kinds: { dot: 0, other: 0, revise: 0, revisit: 0 },
    reviews: 0,
  };

  const order: Dot[] = [];
  const dots = new Map<string, Dot>();
  const sentence = () => {
    const words = Array.from({ length: 6 + below(7) }, () => pick(WORDS));
    return `${words.join(" ")}.`.replace(FIRST_LETTER, (c) => c.toUpperCase());
  };
  const paragraph = () => Array.from({ length: 2 + below(4) }, sentence);
  const title = () => sentence().split(" ").slice(0, TITLE_WORDS).join(" ");
  const folder = () => (folders > 0 ? `${pick(TOPICS)}-${below(folders)}` : "");
  /** Any dot, the older more often: those are revised most. */
  const anyDot = () => order[Math.floor(order.length * next() ** SKEW)] as Dot;

  /** A new edge from `dot` to an older dot, if it can have one. */
  const newEdge = (dot: Dot): Edge | undefined => {
    const target = dot.index > 0 ? order[below(dot.index)] : undefined;
    const type = chance(ASSUMES) ? "assumes" : "continues";
    if (
      !target ||
      dot.edges.some((e) => e.type === type && e.target === target.id)
    ) {
      return;
    }
    const quotes = chance(QUOTED) ? [pick(pick(target.paragraphs))] : [];
    return { quotes, target: target.id, type };
  };

  /** `Checked:` and `Defer:` for the dots a commit names (K2–K4). */
  const trailers = (named: readonly Dot[]) => {
    const relied = new Map<string, Edge[]>();
    for (const dot of named) {
      for (const edge of dot.edges) {
        relied.set(edge.target, [...(relied.get(edge.target) ?? []), edge]);
      }
    }
    if (relied.size === 0 || !chance(REVIEWED)) {
      return "";
    }
    summary.reviews += 1;
    const [target, edges] = pick([...relied]);
    const body = norm(
      (dots.get(target)?.paragraphs ?? []).map((run) => run.join(" ")).join(" ")
    );
    const matching = edges.every((e) =>
      e.quotes.every((quote) => body.includes(norm(quote)))
    );
    if (matching && !chance(DEFERRED)) {
      return `Checked: ${target}\n`;
    }
    return `Defer: ${target} ${isoDate(START + below(DEFER_WITHIN) * DAY)}\n`;
  };

  const message = (kind: Kind, named: readonly Dot[], reason: string) => {
    const subject = named.map((dot) => dot.title).join(" and ");
    const ids = named.map((dot) => `Dot: ${dot.id}\n`).join("");
    // Only a revise or a revisit may review (K1).
    const reviews = kind === "dot" ? "" : trailers(named);
    return `${kind}: ${subject}\n\n${reason === "" ? "" : `${reason}\n\n`}${ids}${reviews}`;
  };

  /** Changes what a dot says so that its content differs (R2). */
  const rewrite = (dot: Dot) => {
    const same = () => `${textOf(dot)}${dot.asset}`;
    const before = same();
    while (same() === before) {
      const run = pick(dot.paragraphs);
      switch (weighted(REWRITES)) {
        case "replace":
          run[below(run.length)] = sentence();
          break;
        case "insert":
          run.splice(below(run.length + 1), 0, sentence());
          break;
        case "remove":
          if (run.length > 1) {
            run.splice(below(run.length), 1);
          }
          break;
        case "paragraph":
          dot.paragraphs.push(paragraph());
          break;
        case "title":
          dot.title = title();
          break;
        default:
          if (dot.asset > 0) {
            dot.asset += 1;
          }
      }
    }
  };

  const birth = (time: number): Commit => {
    const dot: Dot = {
      asset: chance(BUNDLED) ? 1 : 0,
      born: isoDate(time),
      edges: [],
      folder: folder(),
      id: `${pick(WORDS)}-${pick(WORDS)}-${order.length.toString(36)}`,
      index: order.length,
      kind: pick(KINDS),
      paragraphs: Array.from({ length: 1 + below(3) }, paragraph),
      title: title(),
      withdrawn: false,
    };
    for (let n = below(MAX_EDGES + 1); n > 0; n -= 1) {
      const edge = chance(EDGE_AT_BIRTH) ? newEdge(dot) : undefined;
      if (edge) {
        dot.edges.push(edge);
      }
    }
    order.push(dot);
    dots.set(dot.id, dot);
    return {
      changes: changesFrom(new Map(), dot),
      kind: "dot",
      message: message("dot", [dot], ""),
      time,
    };
  };

  const revise = (time: number): Commit => {
    const named = [anyDot()];
    const other = chance(TWO_DOTS) ? anyDot() : undefined;
    if (other && other !== named[0]) {
      named.push(other);
    }
    const before = named.map(filesOf);
    for (const dot of named) {
      rewrite(dot);
      dot.withdrawn ||= chance(ABANDONED);
    }
    // Quotes are found in bodies as they stand once the commit is made (G6),
    // so edges are added after every dot has been rewritten.
    for (const dot of named) {
      const edge = chance(EDGE_LATER) ? newEdge(dot) : undefined;
      if (edge) {
        dot.edges.push(edge);
      }
    }
    return {
      changes: named.flatMap((dot, i) =>
        changesFrom(before[i] as Map<string, string>, dot)
      ),
      kind: "revise",
      message: message("revise", named, pick(REASONS)),
      time,
    };
  };

  /** A revisit of a dot, one that relies on another by preference. */
  const revisit = (time: number): Commit => {
    const tries = [anyDot(), anyDot(), anyDot()];
    const dot = tries.find((d) => d.edges.length > 0) ?? (tries[0] as Dot);
    return {
      changes: [],
      kind: "revisit",
      message: message("revisit", [dot], ""),
      time,
    };
  };

  /** Site code, or a tidy that is not writing: a move or a blank line. */
  const chore = (time: number): Commit => {
    const what = order.length === 0 ? "site" : weighted(CHORES);
    if (what === "move" && folders > 0) {
      const dot = anyDot();
      const before = filesOf(dot);
      dot.folder = folder();
      return {
        changes: changesFrom(before, dot),
        kind: "other",
        message: "chore: move a dot\n",
        time,
      };
    }
    if (what === "tidy") {
      // A blank line more is spacing alone, so the same content (§5).
      const dot = anyDot();
      const before = filesOf(dot);
      dot.paragraphs.push([]);
      const changes = changesFrom(before, dot);
      dot.paragraphs.pop();
      return { changes, kind: "other", message: "chore: tidy a dot\n", time };
    }
    return {
      changes: [
        {
          content: `export const revision = ${below(1e9)};\n`,
          path: "src/lib/util.ts",
        },
      ],
      kind: "other",
      message: "chore: change the site\n",
      time,
    };
  };

  const made: Commit[] = [
    {
      changes: FIRST_FILES,
      kind: "other",
      message: "chore: start\n",
      time: START,
    },
  ];
  let born = 0;
  while (made.length < total) {
    const time = START + made.length * INTERVAL;
    const left = total - made.length;
    // Each remaining step is a birth with the chance that spreads the dots
    // that are left evenly over them; the last ones are certain.
    const due = born < births && chance((births - born) / left);
    const start = order.length === 0 && born < births;
    let commit: Commit;
    if (due || start) {
      commit = birth(time);
      born += 1;
    } else {
      const kind = order.length === 0 ? "other" : weighted(KIND_WEIGHTS);
      if (kind === "revise") {
        commit = revise(time);
      } else if (kind === "revisit") {
        commit = revisit(time);
      } else {
        commit = chore(time);
      }
    }
    made.push(commit);
  }
  for (const { kind } of made) {
    summary.kinds[kind] += 1;
  }
  return { commits: made, summary };
}

/** The commits as the input of `git fast-import`. */
export function streamOf(commits: readonly Commit[]): string {
  const parts: string[] = [];
  const data = (content: string) =>
    `data ${Buffer.byteLength(content)}\n${content}\n`;
  for (const { changes, message, time } of commits) {
    parts.push(
      "commit refs/heads/main\n",
      `committer Synthetic <synthetic@example.com> ${time} +0000\n`,
      data(message)
    );
    for (const { content, path } of changes) {
      parts.push(
        content === undefined
          ? `D ${path}\n`
          : `M 100644 inline ${path}\n${data(content)}`
      );
    }
  }
  return parts.join("");
}

/** Git ignoring the caller's settings: the repository is made for its objects. */
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
};

/**
 * Writes the history into `folder` as a repository on `main`, with its
 * working tree checked out, and says what it holds.
 */
export async function writeSynthetic(
  folder: string,
  options: Options
): Promise<Summary> {
  if (existsSync(folder) && readdirSync(folder).length > 0) {
    throw new Error(`${folder} is not empty.`);
  }
  const { commits, summary } = synthesise(options);
  mkdirSync(folder, { recursive: true });
  const git = (args: string[]) => {
    const result = spawnSync("git", args, { cwd: folder, env });
    if (result.status !== 0) {
      throw new Error(`git ${args.join(" ")}: ${result.stderr.toString()}`);
    }
  };
  git(["init", "--quiet", "--initial-branch=main"]);
  await new Promise<void>((resolve, reject) => {
    const child = spawn("git", ["fast-import", "--quiet"], {
      cwd: folder,
      env,
      stdio: ["pipe", "inherit", "inherit"],
    });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`git fast-import failed (exit code ${code})`))
    );
    child.stdin.end(streamOf(commits));
  });
  git(["reset", "--quiet", "--hard", "main"]);
  return summary;
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      commits: { type: "string" },
      dots: { type: "string" },
      folders: { type: "string" },
      seed: { type: "string" },
    },
  });
  const [folder] = positionals;
  if (!folder || positionals.length > 1) {
    console.error(
      "Usage: bun scripts/synthetic.ts <folder> [--dots n] [--commits n] [--folders n] [--seed n]"
    );
    process.exit(2);
  }
  const number = (name: keyof Options) => {
    const given = values[name];
    return given === undefined ? DEFAULTS[name] : Number(given);
  };
  const start = performance.now();
  const { kinds, reviews } = await writeSynthetic(folder, {
    commits: number("commits"),
    dots: number("dots"),
    folders: number("folders"),
    seed: number("seed"),
  });
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  console.log(
    `${folder}: ${kinds.dot} dot, ${kinds.revise} revise and ${kinds.revisit} revisit commits and ${kinds.other} others; ${reviews} with Checked or Defer; ${seconds} s`
  );
}
