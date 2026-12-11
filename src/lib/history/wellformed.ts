// Well-formedness (VERSION_CONTROL.md §6), kept up to date one commit's
// changes at a time: each change re-checks only what it can affect, so the
// fold stays linear in commits plus changes (§12.5). Tests compare it on
// every commit with a check from scratch.
import type { Edge } from "./edges";
import type { Violation } from "./problems";
import { malformed, RULES } from "./problems";
import type { Reading } from "./reading";
import { foldCase, isId } from "./text";
import { isTree } from "./tree";
import type { Dot, TreeDelta, TreeDots } from "./tree-dots";
import { INDEX, nameOf, parentOf, TEXT } from "./tree-dots";

/** The one mode a file under `dots/` may have (W1). */
const REGULAR = "100644";

const NOTHING: readonly Violation[] = [];

export class WellFormedness {
  private readonly tree: TreeDots;
  private readonly texts?: ReadonlyMap<string, Reading>;
  /** The current violations, each under a key naming what it is about. */
  private readonly violations = new Map<string, Violation>();
  /** Entries whose names are counted in `names`. */
  private readonly named = new Set<string>();
  /** For each folder, the names of its entries by their folded case (W2). */
  private readonly names = new Map<string, Map<string, Set<string>>>();
  /** Each dot's edges, by path, when its text gives them. */
  private readonly edges = new Map<string, readonly Edge[]>();
  /** For each id, the paths of the dots with an edge to it. */
  private readonly incoming = new Map<string, Set<string>>();
  /** The `continues` edges between different ids, counted (W8). */
  private readonly continues = new Map<string, Map<string, number>>();
  /** A loop of `continues` edges in the current tree, if there is one. */
  private loop: string[] | undefined;

  /** Without blob readings, check the layout only. */
  constructor(tree: TreeDots, texts?: ReadonlyMap<string, Reading>) {
    this.tree = tree;
    this.texts = texts;
  }

  /** Re-checks what a commit's changes to the tree can affect. */
  update(delta: TreeDelta): void {
    for (const path of delta.paths) {
      this.checkEntry(path);
    }
    const added: [string, string][] = [];
    let removed = false;
    for (const [path, { after, before }] of delta.dots) {
      this.checkDot(path, after);
      if (before && this.unlinkEdges(before)) {
        removed = true;
      }
      if (after) {
        added.push(...this.linkEdges(after));
      }
    }
    for (const id of delta.ids) {
      this.checkId(id);
      this.checkEdgesTo(id);
    }
    this.checkLoops(added, removed);
  }

  /** Whether the current tree is well-formed. */
  get ok(): boolean {
    return this.violations.size === 0;
  }

  /** The current violations, in rule order. */
  current(): readonly Violation[] {
    return this.ok ? NOTHING : sortViolations([...this.violations.values()]);
  }

  private set(key: string, violation: Violation | undefined) {
    if (violation) {
      this.violations.set(key, violation);
    } else {
      this.violations.delete(key);
    }
  }

  /** W1, W2 and W3 for one entry. */
  private checkEntry(path: string) {
    const entry = this.tree.entry(path);
    this.countName(path, entry !== undefined);
    const name = nameOf(path);
    const regular = entry && (isTree(entry) || entry.mode === REGULAR);
    this.set(
      `W1 ${path}`,
      entry && !regular ? malformed.mode(path, entry.mode) : undefined
    );
    this.set(
      `W2 ${path}`,
      entry && name.startsWith("\0") ? malformed.encoding(path) : undefined
    );
    this.set(
      `W3 ${path}`,
      entry && !isTree(entry) ? this.placeFile(path, name) : undefined
    );
  }

  /**
   * W3 for a file: a dot file, or inside a bundle without being another
   * text or a file named `index`.
   */
  private placeFile(path: string, name: string): Violation | undefined {
    const bundles = this.tree.bundlesAbove(path);
    if (bundles.length === 0) {
      return name.endsWith(TEXT) ? undefined : malformed.stray(path);
    }
    // A bundle's own text is the only `.mdx` file it may hold.
    const own = name === INDEX ? parentOf(path) : undefined;
    const other = bundles.find((bundle) => bundle !== own);
    if (name.endsWith(TEXT) && other) {
      return malformed.secondText(path, other);
    }
    const [innermost = ""] = bundles;
    return name === "index" ? malformed.indexFile(path, innermost) : undefined;
  }

  /** W2: counts a name in or out of its folder, then compares its case. */
  private countName(path: string, present: boolean) {
    if (this.named.has(path) === present) {
      return;
    }
    const folder = parentOf(path);
    const name = nameOf(path);
    const folded = foldCase(name);
    const byFold = this.names.get(folder) ?? new Map<string, Set<string>>();
    const same = byFold.get(folded) ?? new Set<string>();
    if (present) {
      this.named.add(path);
      same.add(name);
    } else {
      this.named.delete(path);
      same.delete(name);
    }
    if (same.size === 0) {
      byFold.delete(folded);
    } else {
      byFold.set(folded, same);
    }
    if (byFold.size === 0) {
      this.names.delete(folder);
    } else {
      this.names.set(folder, byFold);
    }
    this.set(
      `W2 ${folder}\0${folded}`,
      same.size > 1
        ? malformed.letterCase(
            [...same].sort(byCodeUnits).map((n) => `${folder}/${n}`)
          )
        : undefined
    );
  }

  /** W3, W4 and W6 for the dot at a path. */
  private checkDot(path: string, dot: Dot | undefined) {
    this.set(
      `W3 ${path}/`,
      dot?.bundle && dot.assets.size === 0 ? malformed.noAsset(path) : undefined
    );
    this.set(
      `W4 ${path}`,
      dot && !isId(dot.id) ? malformed.id(path, dot.id) : undefined
    );
    if (this.texts) {
      this.set(`W6 ${path}`, dot ? this.checkText(dot) : undefined);
    }
  }

  /** W6: the dot's text parses and its edges are well-shaped. */
  private checkText(dot: Dot): Violation | undefined {
    const reading = this.texts?.get(dot.text);
    if (!reading) {
      // Only blobs are read: an `index.mdx` that is a folder or a submodule.
      const path = dot.bundle ? `${dot.path}/${INDEX}` : dot.path;
      return malformed.notAFile(path, dot.id);
    }
    if (!reading.parsed.ok) {
      return malformed.unreadable(dot.path, dot.id, reading.parsed.problem);
    }
    if (reading.edges && !reading.edges.ok) {
      return malformed.edgeShape(dot.path, dot.id, reading.edges.problem);
    }
  }

  private edgesOf(dot: Dot): readonly Edge[] {
    const edges = this.texts?.get(dot.text)?.edges;
    return edges?.ok ? edges.edges : [];
  }

  /** W5: an id belongs to one dot. */
  private checkId(id: string) {
    const paths = this.tree.pathsOf(id);
    this.set(
      `W5 ${id}`,
      paths.size > 1
        ? malformed.repeatedId(id, [...paths].sort(byCodeUnits))
        : undefined
    );
  }

  /** W7 for every edge to an id, once its dots have changed. */
  private checkEdgesTo(id: string) {
    for (const path of this.incoming.get(id) ?? []) {
      const dot = this.tree.dot(path);
      if (!dot) {
        continue;
      }
      for (const edge of this.edges.get(path) ?? []) {
        if (edge.target === id) {
          this.checkEdge(dot, edge);
        }
      }
    }
  }

  /** W7: an edge's target is another dot in the tree. */
  private checkEdge(dot: Dot, { target, type }: Edge) {
    let violation: Violation | undefined;
    if (target === dot.id) {
      violation = malformed.selfEdge(dot.id, type);
    } else if (!this.tree.has(target)) {
      violation = malformed.missingTarget(dot.id, type, target);
    }
    this.set(`W7 ${dot.path}\0${type}\0${target}`, violation);
  }

  /** Forgets a dot's edges; says whether a `continues` edge went. */
  private unlinkEdges(dot: Dot): boolean {
    let removed = false;
    for (const edge of this.edges.get(dot.path) ?? []) {
      this.set(`W7 ${dot.path}\0${edge.type}\0${edge.target}`, undefined);
      this.incoming.get(edge.target)?.delete(dot.path);
      if (this.incoming.get(edge.target)?.size === 0) {
        this.incoming.delete(edge.target);
      }
      if (edge.type === "continues" && edge.target !== dot.id) {
        const out = this.continues.get(dot.id);
        const count = (out?.get(edge.target) ?? 0) - 1;
        if (count > 0) {
          out?.set(edge.target, count);
        } else {
          out?.delete(edge.target);
          removed = true;
        }
        if (out?.size === 0) {
          this.continues.delete(dot.id);
        }
      }
    }
    this.edges.delete(dot.path);
    return removed;
  }

  /** Records a dot's edges; gives the `continues` edges that are new. */
  private linkEdges(dot: Dot): [string, string][] {
    const added: [string, string][] = [];
    const edges = this.edgesOf(dot);
    if (edges.length > 0) {
      this.edges.set(dot.path, edges);
    }
    for (const edge of edges) {
      const from = this.incoming.get(edge.target) ?? new Set<string>();
      from.add(dot.path);
      this.incoming.set(edge.target, from);
      this.checkEdge(dot, edge);
      // An edge to itself is W7's; W8 is about loops between dots.
      if (edge.type === "continues" && edge.target !== dot.id) {
        const out = this.continues.get(dot.id) ?? new Map<string, number>();
        const count = (out.get(edge.target) ?? 0) + 1;
        out.set(edge.target, count);
        this.continues.set(dot.id, out);
        if (count === 1) {
          added.push([dot.id, edge.target]);
        }
      }
    }
    return added;
  }

  /**
   * W8. Removing edges cannot make a loop, and a new edge makes one only if
   * its source can be reached from its target. Only when a loop already
   * exists and an edge goes is the whole graph searched again.
   */
  private checkLoops(added: [string, string][], removed: boolean) {
    if (this.loop) {
      if (removed) {
        this.loop = findLoop(this.continues);
      }
    } else {
      for (const [from, to] of added) {
        const path = findPath(this.continues, to, from);
        if (path) {
          this.loop = canonical([from, ...path.slice(0, -1)]);
          break;
        }
      }
    }
    this.set("W8", this.loop ? malformed.cycle(this.loop) : undefined);
  }
}

type Graph = ReadonlyMap<string, ReadonlyMap<string, number>>;

/** A path of edges from `start` to `goal`, both included, if there is one. */
function findPath(
  graph: Graph,
  start: string,
  goal: string
): string[] | undefined {
  const previous = new Map<string, string>([[start, start]]);
  const queue = [start];
  // The loop also visits what is queued as it runs.
  for (const node of queue) {
    if (node === goal) {
      const path = [goal];
      for (let at = goal; at !== start; ) {
        at = previous.get(at) as string;
        path.push(at);
      }
      return path.reverse();
    }
    for (const next of [...(graph.get(node)?.keys() ?? [])].sort(byCodeUnits)) {
      if (!previous.has(next)) {
        previous.set(next, node);
        queue.push(next);
      }
    }
  }
}

/** Some loop in the graph, or undefined if it has none. */
function findLoop(graph: Graph): string[] | undefined {
  const done = new Set<string>();
  for (const start of [...graph.keys()].sort(byCodeUnits)) {
    if (done.has(start)) {
      continue;
    }
    // An explicit stack, so a long chain of `continues` cannot overflow.
    const stack: { next: string[]; node: string }[] = [];
    const onStack = new Set<string>();
    const enter = (node: string) => {
      onStack.add(node);
      stack.push({
        next: [...(graph.get(node)?.keys() ?? [])].sort(byCodeUnits).reverse(),
        node,
      });
    };
    enter(start);
    while (stack.length > 0) {
      const top = stack.at(-1) as { next: string[]; node: string };
      const next = top.next.pop();
      if (next === undefined) {
        stack.pop();
        onStack.delete(top.node);
        done.add(top.node);
      } else if (onStack.has(next)) {
        const nodes = stack.map((frame) => frame.node);
        return canonical(nodes.slice(nodes.indexOf(next)));
      } else if (!done.has(next)) {
        enter(next);
      }
    }
  }
}

/**
 * A loop starting from its first id in code-unit order, so it reads the
 * same however it was found.
 */
function canonical(loop: string[]): string[] {
  let first = 0;
  for (let i = 1; i < loop.length; i += 1) {
    if ((loop[i] as string) < (loop[first] as string)) {
      first = i;
    }
  }
  return [...loop.slice(first), ...loop.slice(0, first)];
}

/** Violations in rule order, then by what they say. */
export function sortViolations(violations: Violation[]): Violation[] {
  const order = Object.keys(RULES);
  return violations.sort(
    (a, b) =>
      order.indexOf(a.rule) - order.indexOf(b.rule) ||
      byCodeUnits(a.problem, b.problem)
  );
}

export function byCodeUnits(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}
