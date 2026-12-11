// Reading a dot's body as MDX (ARCHITECTURE.md §2.6, §15.3 C2 and C3): what it
// uses that the rules care about, found once from the text alone, so that the
// result can be kept by the text's object SHA like the readings are. What
// depends on the rest of the site, whether a link goes anywhere and whether a
// component is registered, is decided afterwards, from this.
//
// The tree is walked with a list, not recursion, as `parse` walks YAML: how
// deeply a body may nest should not depend on a runtime's call stack.
import { createProcessor } from "@mdx-js/mdx";

/** A position from the top of the dot's file, counting the first line as 1. */
export interface Place {
  column: number;
  line: number;
}

/** A way the body breaks the content rules whatever else is in the site. */
export interface Issue extends Place {
  says: string;
}

export interface Link extends Place {
  url: string;
}

/** A component the body uses. */
export interface Use extends Place {
  name: string;
}

export interface Analysis {
  issues: Issue[];
  links: Link[];
  uses: Use[];
}

/** The parts of the syntax trees (mdast and estree) these rules read. */
export interface Node {
  children?: Node[];
  type: string;
  [key: string]: unknown;
}

interface Point {
  column: number;
  line: number;
}

interface Positioned {
  position?: { start: Point };
}

interface Attribute extends Positioned {
  name?: string;
  type: "mdxJsxAttribute" | "mdxJsxExpressionAttribute";
  value?: string | { data?: { estree?: Estree }; type: string } | null;
}

interface Estree {
  body: { expression?: Node; type: string }[];
}

type Element = Node &
  Positioned & {
    attributes: Attribute[];
    name: string | null;
  };

const processor = createProcessor({});

/** Parses a body, or says where and why it is not MDX. */
export function parseBody(
  body: string,
  firstLine: number
): { tree: Node } | Issue {
  try {
    return { tree: processor.parse(body) as unknown as Node };
  } catch (error) {
    const { column, line } = whereIs(error);
    return {
      column,
      line: line + firstLine - 1,
      says: reasonOf(error, firstLine),
    };
  }
}

/** Every node, in the order of the text. */
export function* nodes(root: Node): Generator<Node> {
  const pending: Node[] = [root];
  for (let next = pending.pop(); next; next = pending.pop()) {
    yield next;
    for (const child of (next.children ?? []).toReversed()) {
      pending.push(child);
    }
  }
}

/** A link in the body: its address, and a way to replace it. */
export interface Reference extends Place {
  replace: (url: string) => void;
  url: string;
}

/**
 * The addresses in a node: a link, an image or a definition, and the `src` or
 * `href` of an element, however its text is written (`textOf`).
 */
export function referencesIn(node: Node, first: number): Reference[] {
  const found: Reference[] = [];
  const at = (positioned: Positioned): Place => placeOf(positioned, first);
  if (
    typeof node.url === "string" &&
    (node.type === "link" ||
      node.type === "image" ||
      node.type === "definition")
  ) {
    found.push({
      ...at(node as Positioned),
      replace: (url) => {
        node.url = url;
      },
      url: node.url,
    });
  }
  if (isElement(node)) {
    for (const attribute of node.attributes) {
      const url = addressOf(attribute);
      if (url !== undefined) {
        found.push({
          ...at(attribute.position ? attribute : node),
          replace: (replaced) => {
            attribute.value = replaced;
          },
          url,
        });
      }
    }
  }
  return found;
}

/**
 * What a body uses, and every way it breaks a content rule that does not
 * depend on the rest of the site: no imports or exports, no computation, no
 * HTML elements, and props that are plain data (§2.6).
 */
export function analyse(body: string, firstLine: number): Analysis {
  const analysis: Analysis = { issues: [], links: [], uses: [] };
  const parsed = parseBody(body, firstLine);
  if (!("tree" in parsed)) {
    analysis.issues.push(parsed);
    return analysis;
  }
  for (const node of nodes(parsed.tree)) {
    const at = placeOf(node as Positioned, firstLine);
    if (node.type === "mdxjsEsm") {
      analysis.issues.push({
        ...at,
        says: "it has an `import` or `export`; dot files have neither",
      });
    } else if (
      node.type === "mdxFlowExpression" ||
      node.type === "mdxTextExpression"
    ) {
      // Only a comment in braces has no computation in it.
      const { body: statements } = (
        node.data as { estree?: Estree } | undefined
      )?.estree ?? { body: [] };
      if (statements.length > 0) {
        analysis.issues.push({
          ...at,
          says: "it has an expression in braces, and dot files compute nothing; a component takes its data as props",
        });
      }
    } else if (isElement(node)) {
      elementIssues(node, firstLine, analysis);
    }
    for (const { replace: _, ...link } of referencesIn(node, firstLine)) {
      analysis.links.push(link);
    }
  }
  return analysis;
}

/** What one JSX element uses and breaks. */
function elementIssues(
  element: Element,
  firstLine: number,
  analysis: Analysis
): void {
  const { name } = element;
  // A fragment has no name.
  if (name !== null) {
    const at = placeOf(element, firstLine);
    // Nothing more is said of an element that cannot be there at all.
    if (HTML.test(name)) {
      analysis.issues.push({
        ...at,
        says: `\`<${name}>\` is an HTML element, and dot files have none`,
      });
      return;
    }
    analysis.uses.push({ ...at, name });
  }
  for (const attribute of element.attributes) {
    const at = placeOf(attribute.position ? attribute : element, firstLine);
    if (attribute.type === "mdxJsxExpressionAttribute") {
      analysis.issues.push({
        ...at,
        says: "it spreads props with `{...}`; props are written out as plain data",
      });
      continue;
    }
    const { name: prop = "", value } = attribute;
    const problem =
      typeof value === "object" && value !== null
        ? notPlain(firstExpression(value.data?.estree))
        : undefined;
    if (problem) {
      analysis.issues.push({
        ...at,
        says: `the prop \`${prop}\` is ${problem}, and props are plain data: text, numbers, true or false, null, and lists and objects of those`,
      });
    } else if (ADDRESSED.has(prop) && textOf(value) === undefined) {
      analysis.issues.push({
        ...at,
        says: `the prop \`${prop}\` is an address, and an address is written as text`,
      });
    }
  }
}

/**
 * A lowercase name with no `.` or `:` is an HTML element; a component is
 * written with a capital or as `Parts.Member`.
 */
const HTML = /^[a-z][^.:]*$/u;

const isElement = (node: Node): node is Element =>
  node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement";

const ADDRESSED = new Set(["href", "src"]);

/** The address an attribute holds, if it is one. */
function addressOf({ name, type, value }: Attribute): string | undefined {
  return type === "mdxJsxAttribute" && ADDRESSED.has(name ?? "")
    ? textOf(value)
    : undefined;
}

/**
 * The text a prop holds, if it holds text: written in quotes, or in braces as
 * a string or as a template with nothing computed in it.
 */
function textOf(value: Attribute["value"]): string | undefined {
  if (typeof value === "string") {
    return value;
  }
  const node = firstExpression(value?.data?.estree);
  if (node?.type === "Literal") {
    return typeof node.value === "string" ? node.value : undefined;
  }
  if (
    node?.type === "TemplateLiteral" &&
    (node.expressions as Node[]).length === 0
  ) {
    // With nothing computed in it, a template is one part.
    const [part] = node.quasis as { value: { cooked: string } }[];
    return part?.value.cooked;
  }
}

const firstExpression = (estree?: Estree): Node | undefined =>
  estree?.body[0]?.expression;

/**
 * What a prop's value is, if it is not plain data (ARCHITECTURE.md §2.6):
 * text, a number, true, false or null, or a list or object of those.
 */
function notPlain(node: Node | undefined): string | undefined {
  if (!node) {
    return "empty";
  }
  switch (node.type) {
    case "Literal":
      if (node.regex) {
        return "a pattern";
      }
      return node.bigint ? "a bigint" : undefined;
    case "TemplateLiteral":
      return (node.expressions as Node[]).length === 0
        ? undefined
        : "a template with computation in it";
    case "UnaryExpression": {
      const sign = node.operator === "-" || node.operator === "+";
      const argument = node.argument as Node;
      return sign &&
        argument.type === "Literal" &&
        typeof argument.value === "number"
        ? undefined
        : "computation";
    }
    case "ArrayExpression":
      return (node.elements as (Node | null)[])
        .map((item) => (item ? notPlain(item) : "a gap in a list"))
        .find((problem) => problem !== undefined);
    case "ObjectExpression":
      return (node.properties as Node[])
        .map(propertyProblem)
        .find((problem) => problem !== undefined);
    default:
      return NOT_DATA[node.type] ?? "computation";
  }
}

function propertyProblem(property: Node): string | undefined {
  if (property.type !== "Property") {
    return "a spread";
  }
  const key = property.key as Node;
  const plainKey =
    !(property.computed || property.method || property.shorthand) &&
    property.kind === "init" &&
    (key.type === "Identifier" ||
      (key.type === "Literal" &&
        (typeof key.value === "string" || typeof key.value === "number")));
  return plainKey
    ? notPlain(property.value as Node)
    : "a computed key or a shorthand";
}

/** Plain words for what a prop is when it is not data. */
const NOT_DATA: Record<string, string> = {
  ArrowFunctionExpression: "a function",
  CallExpression: "a function call",
  FunctionExpression: "a function",
  Identifier: "a variable",
  JSXElement: "markup",
  JSXFragment: "markup",
  MemberExpression: "a variable's property",
  NewExpression: "a function call",
  SpreadElement: "a spread",
};

function placeOf(positioned: Positioned, firstLine: number): Place {
  const start = positioned.position?.start;
  return {
    column: start?.column ?? 1,
    line: (start?.line ?? 1) + firstLine - 1,
  };
}

interface Located {
  column?: number | null;
  line?: number | null;
  place?: { start?: Point } | Point | null;
  reason?: string;
}

/** Where a parse error is, from the top of the body. */
function whereIs(error: unknown): Point {
  const { column, line, place } = error as Located;
  const point =
    place && "start" in place ? place.start : (place as Point | null);
  return {
    column: point?.column ?? column ?? 1,
    line: point?.line ?? line ?? 1,
  };
}

/** The ranges a parser's reason names, such as `(3:12-3:17)`, which count from the body's top. */
const RANGE =
  /\((?<from>\d+):(?<fromColumn>\d+)(?:-(?<to>\d+):(?<toColumn>\d+))?\)/gu;

/** The parser's reason, with the ranges it names counted from the top of the file. */
function reasonOf(error: unknown, firstLine: number): string {
  const { reason } = error as Located;
  const said = (reason ?? (error as Error).message).replace(
    RANGE,
    (_, from, fromColumn, to, toColumn) =>
      `(${Number(from) + firstLine - 1}:${fromColumn}${
        to === undefined ? "" : `-${Number(to) + firstLine - 1}:${toColumn}`
      })`
  );
  return `it is not valid MDX: ${said.charAt(0).toLowerCase()}${said.slice(1)}`;
}
