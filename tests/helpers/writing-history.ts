// Seeded random writing histories: dots born, revised, revisited, moved,
// abandoned and taken up again, edges and quotes added, changed, rewrapped
// and, for `assumes`, removed, targets changing and changing back, with `Checked:` and
// `Defer:` where the rules allow them and maintenance commits between. Every
// commit keeps every rule, so every prefix has findings (VERSION_CONTROL.md
// §11). A last commit overrides some writing commits, without a message or
// with other valid trailers (§9.1). The same seed gives the same history on
// any machine.
import { createHash } from "node:crypto";
import type { ImportedCommit } from "./import";
import { appendHistory, importHistory } from "./import";
import type { TestRepo } from "./repo";

const IDS = ["a", "b", "c", "d", "e", "f"];
const SENTENCES = [
  "Attention is scarce.",
  "Time is short.",
  "Habits compound.",
  "Rest matters.",
  "Money is a story.",
];
const FOLDERS = ["dots", "dots/notes"];
const ASSETS = ["sketch.svg", "photo.png"];
const DATES = ["2027-01-01", "2028-02-29"];

type EdgeType = "assumes" | "continues";

interface EdgeState {
  /** As written: a quote may be wrapped differently from the body. */
  quotes: string[];
  target: string;
  type: EdgeType;
}

interface DotState {
  /** Asset name → content; a dot with none is a file, otherwise a bundle. */
  assets: Map<string, string>;
  /** Sentences, joined by `join`. */
  body: string[];
  edges: EdgeState[];
  folder: string;
  join: " " | "\n";
  status: "abandoned" | "held";
  /** Changes the title alone: frontmatter that matters to no dependant. */
  title: number;
}

/** A commit made, with another valid set of trailers if it is a review. */
interface Made {
  alternative?: string;
  editorial: boolean;
  files: Record<string, string>;
  message: string;
}

/** Numbers in [0, 1), the same for the same seed on any machine. */
function generator(seed: number): () => number {
  let count = 0;
  return () => {
    count += 1;
    const digest = createHash("sha256")
      .update(`writing:${seed}:${count}`)
      .digest();
    return digest.readUInt32BE(0) / 2 ** 32;
  };
}

const norm = (text: string) => text.replace(/\s+/gu, " ").trim();

/** A dot's text, its edges written as §5 allows. */
function textOf(id: string, dot: DotState): string {
  const lines = ["---", `title: ${id.toUpperCase()} ${dot.title}`];
  if (dot.status === "abandoned") {
    lines.push("status: abandoned");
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
  lines.push("---", dot.body.join(dot.join), "");
  return lines.join("\n");
}

/** A dot's files, by path. */
function filesOf(id: string, dot: DotState): Record<string, string> {
  if (dot.assets.size === 0) {
    return { [`${dot.folder}/${id}.mdx`]: textOf(id, dot) };
  }
  const folder = `${dot.folder}/${id}`;
  return {
    [`${folder}/index.mdx`]: textOf(id, dot),
    ...Object.fromEntries(
      [...dot.assets].map(([name, content]) => [`${folder}/${name}`, content])
    ),
  };
}

/** What `norm(content)` compares (§5): text and assets. */
const contentOf = (id: string, dot: DotState) =>
  JSON.stringify([
    norm(textOf(id, dot)),
    [...dot.assets].sort(([a], [b]) => (a < b ? -1 : 1)),
  ]);

const copy = (dot: DotState): DotState => ({
  ...dot,
  assets: new Map(dot.assets),
  body: [...dot.body],
  edges: dot.edges.map((e) => ({ ...e, quotes: [...e.quotes] })),
});

export function writingHistory(seed: number, commits: number): TestRepo {
  const next = generator(seed);
  const pick = <T>(items: readonly T[]): T | undefined =>
    items[Math.floor(next() * items.length)];
  const chance = (p: number) => next() < p;

  const dots = new Map<string, DotState>();
  let readme = "Start\n";
  const made: Made[] = [];

  const tree = () => {
    const files: Record<string, string> = { "README.md": readme };
    for (const [id, dot] of dots) {
      Object.assign(files, filesOf(id, dot));
    }
    return files;
  };
  const commit = (text: string, editorial: boolean, alternative?: string) =>
    made.push({ alternative, editorial, files: tree(), message: text });

  const sentences = () =>
    Array.from(
      { length: 1 + Math.floor(next() * 3) },
      () => pick(SENTENCES) ?? ""
    );

  /** A quote of the target's body, wrapped its own way now and then. */
  const quoteOf = (target: string) => {
    const sentence = pick(dots.get(target)?.body ?? []) ?? "";
    return chance(0.3) ? sentence.replace(" ", "\n  ") : sentence;
  };

  /** Whether `from` reaches `to` along `continues` edges (W8). */
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    const queue = [from];
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      if (id === to) {
        return true;
      }
      if (!seen.has(id)) {
        seen.add(id);
        for (const e of dots.get(id)?.edges ?? []) {
          if (e.type === "continues") {
            queue.push(e.target);
          }
        }
      }
    }
    return false;
  };

  /** A new edge from `id` that W6–W8 and G6 allow, if there is one. */
  const newEdge = (id: string): EdgeState | undefined => {
    const dot = dots.get(id);
    const type: EdgeType = chance(0.5) ? "assumes" : "continues";
    const target = pick(
      [...dots.keys()].filter(
        (t) =>
          t !== id &&
          !dot?.edges.some((e) => e.type === type && e.target === t) &&
          !(type === "continues" && reaches(t, id))
      )
    );
    if (!target) {
      return;
    }
    const quotes = chance(0.5) ? [quoteOf(target)] : [];
    if (quotes.length > 0 && chance(0.3)) {
      quotes.push(quoteOf(target));
    }
    return { quotes, target, type };
  };

  /**
   * `Checked` and `Defer` for the dots a commit names (K2–K4): each target is
   * relied on, a checked one's quotes all match, and none is both.
   */
  const trailers = (named: readonly string[]) => {
    const relied = new Map<string, EdgeState[]>();
    for (const id of named) {
      for (const edge of dots.get(id)?.edges ?? []) {
        relied.set(edge.target, [...(relied.get(edge.target) ?? []), edge]);
      }
    }
    const checkable = [...relied].filter(([target, edges]) => {
      const body = norm(dots.get(target)?.body.join(" ") ?? "");
      return edges.every((e) => e.quotes.every((q) => body.includes(norm(q))));
    });
    const checked = chance(0.6) ? pick(checkable)?.[0] : undefined;
    const deferred = chance(0.35)
      ? pick([...relied.keys()].filter((t) => t !== checked))
      : undefined;
    return [
      ...(checked ? [`Checked: ${checked}\n`] : []),
      ...(deferred ? [`Defer: ${deferred} ${pick(DATES)}\n`] : []),
    ].join("");
  };

  const message = (
    kind: string,
    named: readonly string[],
    trailer: string,
    reason = ""
  ) =>
    `${kind}: ${named.join(" and ")}\n\n${reason === "" ? "" : `${reason}\n\n`}${named.map((id) => `Dot: ${id}\n`).join("")}${trailer}`;

  /**
   * A revise of the dots `change` alters, made only if it changes the
   * content of every one of them (R2).
   */
  const revise = (
    named: string[],
    change: (dot: DotState, id: string) => void
  ) => {
    const revised = new Map<string, DotState>();
    for (const id of named) {
      const dot = dots.get(id);
      if (!dot) {
        return;
      }
      const after = copy(dot);
      change(after, id);
      if (contentOf(id, after) === contentOf(id, dot)) {
        return;
      }
      revised.set(id, after);
    }
    for (const [id, dot] of revised) {
      dots.set(id, dot);
    }
    commit(
      message("revise", named, trailers(named), "Rethought."),
      true,
      message("revise", named, trailers(named), "Rethought.")
    );
  };

  const born = () => [...dots.keys()];
  const changeBody = (dot: DotState) => {
    const at = Math.floor(next() * dot.body.length);
    if (chance(0.3) && dot.body.length > 1) {
      dot.body.splice(at, 1);
    } else if (chance(0.5)) {
      dot.body.splice(at, 0, pick(SENTENCES) ?? "");
    } else {
      dot.body[at] = pick(SENTENCES) ?? "";
    }
  };

  /** What a maintenance commit does to a dot, or to the readme beside it. */
  const maintenance = [
    (dot: DotState) => {
      dot.join = dot.join === " " ? "\n" : " ";
    },
    (dot: DotState) => {
      dot.folder = dot.folder === "dots" ? "dots/notes" : "dots";
    },
    (dot: DotState) => {
      for (const edge of dot.edges) {
        edge.quotes = edge.quotes.map((q) =>
          q.includes("\n") ? norm(q) : q.replace(" ", "\n  ")
        );
      }
    },
    changeBody,
    () => {
      readme = `${next()}\n`;
    },
  ];

  const operations = [
    // A birth, sometimes of two dots, relying on dots already there.
    () => {
      const fresh = IDS.filter((id) => !dots.has(id));
      const named = fresh.slice(0, chance(0.2) ? 2 : 1);
      if (named.length === 0) {
        return;
      }
      for (const id of named) {
        const dot: DotState = {
          assets: chance(0.3) ? new Map([["sketch.svg", "1"]]) : new Map(),
          body: sentences(),
          edges: [],
          folder: pick(FOLDERS) ?? "dots",
          join: " ",
          status: "held",
          title: 0,
        };
        dots.set(id, dot);
        for (let n = Math.floor(next() * 3); n > 0; n -= 1) {
          const edge = newEdge(id);
          if (edge && !named.includes(edge.target)) {
            dot.edges.push(edge);
          }
        }
      }
      commit(
        message("dot", named, "", chance(0.5) ? "First thoughts." : ""),
        true
      );
    },
    // A target's body changes, sometimes back to an earlier state.
    () => {
      const id = pick(born());
      if (id) {
        revise([id], changeBody);
      }
    },
    () => {
      const [first, second] = [pick(born()), pick(born())];
      if (first && second && first !== second) {
        revise([first, second], changeBody);
      }
    },
    // A dependant's edges change: one added, requoted or, if it is an
    // `assumes`, removed (G7).
    () => {
      const id = pick(born());
      if (!id) {
        return;
      }
      revise([id], (dot) => {
        const edge = pick(dot.edges);
        const roll = next();
        if (!edge || roll < 0.4) {
          const added = newEdge(id);
          if (added) {
            dot.edges.push(added);
          }
        } else if (roll < 0.65 && edge.type === "assumes") {
          dot.edges = dot.edges.filter((e) => e !== edge);
        } else {
          edge.quotes = chance(0.3) ? [] : [quoteOf(edge.target)];
        }
      });
    },
    // Abandoned, or taken up again.
    () => {
      const id = pick(born());
      if (id) {
        revise([id], (dot) => {
          dot.status = dot.status === "held" ? "abandoned" : "held";
        });
      }
    },
    // Assets: one changed, added or removed, a file becoming a bundle and
    // a bundle a file.
    () => {
      const id = pick(born());
      if (id) {
        revise([id], (dot) => {
          const name = pick(ASSETS) ?? "sketch.svg";
          if (dot.assets.has(name) && chance(0.5)) {
            dot.assets.delete(name);
          } else {
            dot.assets.set(name, String(next()));
          }
        });
      }
    },
    // Frontmatter alone, sometimes with a move.
    () => {
      const id = pick(born());
      if (id) {
        revise([id], (dot) => {
          dot.title += 1;
          if (chance(0.3)) {
            dot.folder = pick(FOLDERS) ?? "dots";
          }
        });
      }
    },
    // A revisit, with or without trailers.
    () => {
      const id = pick(born());
      if (id) {
        commit(
          message("revisit", [id], trailers([id])),
          true,
          message("revisit", [id], trailers([id]))
        );
      }
    },
    // Maintenance: spacing, a move, a rewrapped quote, an edit or the readme.
    () => {
      const id = pick(born());
      const dot = id ? dots.get(id) : undefined;
      if (!(id && dot)) {
        return;
      }
      const changed = copy(dot);
      pick(maintenance)?.(changed);
      dots.set(id, changed);
      commit("chore: tidy\n", false);
    },
  ];

  commit("chore: start\n", false);
  while (made.length <= commits) {
    pick(operations)?.();
  }
  const repo = importHistory(
    made.map(({ files, message: text }) => ({ files, message: text }))
  );
  // Overrides name commits by SHA, so they come once the commits exist.
  const shas = repo.git(["rev-list", "--reverse", "main"]).trim().split("\n");
  const overrides = made.flatMap(({ alternative, editorial }, i) => {
    const sha = shas[i] ?? "";
    if (!editorial || chance(2 / 3)) {
      return [];
    }
    return alternative && chance(0.5)
      ? [{ commit: sha, message: alternative, note: "Other trailers." }]
      : [{ commit: sha, note: "Exempt." }];
  });
  const last: ImportedCommit = {
    files: {
      ...made.at(-1)?.files,
      "vcs/overrides.json": JSON.stringify(overrides),
    },
    message: "chore: override some writing commits\n",
  };
  appendHistory(repo, [last]);
  return repo;
}
