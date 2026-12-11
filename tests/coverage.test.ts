// The spec is the test plan (ROADMAP.md, Principle 3). Every rule stated in
// VERSION_CONTROL.md, and every rule the code reports, has a test named after
// it that accepts and one that rejects; and every rule the code reports cites
// the section that states it. Rules are read from the documents, and tests
// from the test files with TypeScript's own parser. A name is not enough: a
// test that rejects must expect its rule's problem, and one that accepts must
// expect something.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { RULES } from "@/lib/history/problems";
import { PROJECT } from "./helpers/repo";

interface Definition {
  /** The title of the numbered part it is in, such as `Commit rules`. */
  part: string;
  /** The section that states it, such as `§8.2`. */
  section: string;
}

const HEADING = /^(?<level>#{2,3}) (?<number>\d+(?:\.\d+)?)\.? (?<title>.+)$/u;
const DEFINITION = /^(?:- )?\*\*(?<id>[A-Z]\d+)\.(?: [^*]+)?\*\*/u;

/** Every id a document defines in bold, such as `- **G1.**` or `**T1. Totality.**`. */
function definitions(file: string): Map<string, Definition> {
  const found = new Map<string, Definition>();
  let part = "";
  let section = "";
  for (const line of readFileSync(join(PROJECT, file), "utf8").split("\n")) {
    const heading = HEADING.exec(line)?.groups;
    if (heading) {
      section = `§${heading.number}`;
      if (heading.level === "##") {
        part = heading.title ?? "";
      }
    }
    const id = DEFINITION.exec(line)?.groups?.id;
    if (id) {
      expect(found.has(id)).toBe(false);
      found.set(id, { part, section });
    }
  }
  return found;
}

const SPEC = "VERSION_CONTROL.md";

/**
 * What VERSION_CONTROL.md states that is not a rule: what Git and the
 * repository's settings are assumed to do, the outcomes of a review and the
 * guarantees that follow.
 */
const NOT_RULES = new Set(["Assumptions", "Reviews", "Guarantees"]);

/**
 * The parts whose every id needs a test named after it that expects
 * something (ARCHITECTURE.md §18.4): each outcome of a review and each
 * guarantee.
 */
const NAMED = new Set(["Reviews", "Guarantees"]);

/**
 * Ids that appear in the documents' history of the design but name nothing
 * now: H3 was the overrides rule before H1 took it over.
 */
const RETIRED = new Set(["H3"]);

/** Anything shaped like a rule's id: one capital letter, then digits. */
const ID_LIKE = /\b[A-Z]\d+\b/gu;

interface FoundTest {
  /** The function it runs. */
  body?: ts.Node;
  /** Its full name, as `bun test` gives it: its describes, then its own. */
  name: string;
}

/** Every test in the test files. */
function findTests(): FoundTest[] {
  const found: FoundTest[] = [];
  const visit = (node: ts.Node, within: readonly string[]) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const [name, body] = node.arguments;
      const title =
        name && ts.isStringLiteralLike(name) ? name.text : undefined;
      const call = node.expression.text;
      if (title !== undefined && call === "describe" && body) {
        visit(body, [...within, title]);
        return;
      }
      if (title !== undefined && (call === "test" || call === "it")) {
        found.push({ body, name: [...within, title].join(" ") });
        return;
      }
    }
    // Only plain describe and test count: not test.skip, test.todo or each.
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      return;
    }
    ts.forEachChild(node, (child) => visit(child, within));
  };
  for (const file of readdirSync(join(PROJECT, "tests"), {
    recursive: true,
  })) {
    if (String(file).endsWith(".test.ts")) {
      const path = join(PROJECT, "tests", String(file));
      visit(
        ts.createSourceFile(
          path,
          readFileSync(path, "utf8"),
          ts.ScriptTarget.Latest
        ),
        []
      );
    }
  }
  return found;
}

/** Whether any node under `root` `matches`. */
function anyNode(
  root: ts.Node | undefined,
  matches: (node: ts.Node) => boolean
) {
  let seen = false;
  const visit = (node: ts.Node) => {
    seen ||= matches(node);
    if (!seen) {
      ts.forEachChild(node, visit);
    }
  };
  if (root) {
    visit(root);
  }
  return seen;
}

/**
 * Rules broken through others (VERSION_CONTROL.md §8): a commit that breaks
 * G3 is reported through the W rules it breaks, and an overrides file that
 * breaks H1 through the O rules.
 */
const THROUGH: Record<string, string> = { G3: "W\\d", H1: "O\\d" };

/** Whether a test's body holds text that names `rule`, as its problems do. */
function namesRule(body: ts.Node | undefined, rule: string): boolean {
  const word = new RegExp(`\\b(?:${rule}|${THROUGH[rule] ?? rule})\\b`, "u");
  return anyNode(
    body,
    (node) =>
      (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) &&
      word.test(node.text)
  );
}

/** Whether a test's body calls `expect`. */
function expectsAnything(body: ts.Node | undefined): boolean {
  return anyNode(
    body,
    (node) =>
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "expect"
  );
}

describe("coverage", () => {
  const spec = definitions(SPEC);
  const architecture = definitions("ARCHITECTURE.md");

  /** Where a rule is stated, written as RULES writes it. */
  const statedAt = (rule: string): string => {
    const inSpec = spec.get(rule)?.section;
    const elsewhere = architecture.get(rule)?.section;
    if (inSpec) {
      return inSpec;
    }
    return elsewhere ? `ARCHITECTURE.md ${elsewhere}` : "nowhere";
  };

  test("every rule the code reports cites the section that states it", () => {
    const stated = Object.fromEntries(
      Object.keys(RULES).map((rule) => [rule, statedAt(rule)])
    );
    expect(stated).toEqual({ ...RULES });
  });

  test("every rule has a test that accepts and one that rejects", () => {
    const rules = new Set([
      ...[...spec]
        .filter(([, { part }]) => !NOT_RULES.has(part))
        .map(([id]) => id),
      ...Object.keys(RULES),
    ]);
    const tests = findTests();
    const tested = new Set(
      tests.map(({ name }) => name.split(" ").slice(0, 2).join(" "))
    );
    const missing = [...rules].flatMap((rule) =>
      ["accepts", "rejects"]
        .map((verb) => `${rule} ${verb}`)
        .filter((name) => !tested.has(name))
    );
    expect(missing).toEqual([]);
  });

  test("every review outcome and guarantee has a test named after it", () => {
    const named = new Set(findTests().map(({ name }) => name.split(" ")[0]));
    const missing = [...spec]
      .filter(([id, { part }]) => NAMED.has(part) && !named.has(id))
      .map(([id]) => id);
    expect(missing).toEqual([]);
  });

  test("every test named after a rule expects what its name says", () => {
    const rules = new Set([...spec.keys(), ...architecture.keys()]);
    const hollow = findTests().flatMap(({ body, name }) => {
      const [rule = "", verb] = name.split(" ");
      if (!rules.has(rule)) {
        return [];
      }
      const holds =
        verb === "rejects" ? namesRule(body, rule) : expectsAnything(body);
      return holds ? [] : [name];
    });
    expect(hollow).toEqual([]);
  });

  test("every id the documents mention is defined in one of them", () => {
    const defined = new Set([...spec.keys(), ...architecture.keys()]);
    const undefinedIds = ["ARCHITECTURE.md", SPEC, "ROADMAP.md"].flatMap(
      (file) =>
        [...new Set(readFileSync(join(PROJECT, file), "utf8").match(ID_LIKE))]
          .filter((id) => !(defined.has(id) || RETIRED.has(id)))
          .map((id) => `${file}: ${id}`)
    );
    expect(undefinedIds).toEqual([]);
  });

  test("reads every part of VERSION_CONTROL.md that defines anything", () => {
    const parts = new Set([...spec.values()].map(({ part }) => part));
    expect(parts).toEqual(
      new Set([
        "Assumptions",
        "Well-formedness",
        "Commit rules",
        "Overrides",
        "Reviews",
        "Guarantees",
      ])
    );
  });
});
