// Compiling a dot's body (ARCHITECTURE.md §14.1) with `@mdx-js/mdx`, after
// `parse` has split off the frontmatter. The body is already known to keep the
// content rules (C2, C3), so compiling does one thing the rules only check:
// it turns each relative address in a bundle into the one the build serves the
// file at, `/<id>/<path>`, because a browser would resolve `sketch.svg` on the
// page `/two-paths` to `/sketch.svg`.
import { evaluate } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";
import type { Node } from "./body";
import { nodes, referencesIn } from "./body";
import type { Dots, Own } from "./links";
import { resolve } from "./links";

/** A body, ready to render with `components` for what it names. */
export type Compiled = Awaited<ReturnType<typeof evaluate>>["default"];

interface Where {
  bodyLine: number;
  dots: Dots;
  own: Own;
}

/**
 * The remark plugin: relative addresses become absolute. An address that
 * names nothing is an error, as C2 says, so a body that was not checked
 * cannot quietly link nowhere.
 */
function absolute({ bodyLine, dots, own }: Where) {
  return (tree: Node) => {
    for (const node of nodes(tree)) {
      for (const reference of referencesIn(node, bodyLine)) {
        const resolved = resolve(reference.url, own, dots);
        if ("problem" in resolved) {
          throw new Error(
            `line ${reference.line}, column ${reference.column}: ${resolved.problem}`
          );
        }
        reference.replace(resolved.address);
      }
    }
  };
}

/** Compiles and evaluates a body, which is why it runs where pages are built. */
export async function compile(body: string, where: Where): Promise<Compiled> {
  const { default: content } = await evaluate(body, {
    ...runtime,
    development: false,
    remarkPlugins: [[absolute, where]],
  });
  return content;
}
