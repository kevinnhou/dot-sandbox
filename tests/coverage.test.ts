// The spec is the test plan (ROADMAP.md, Principle 3). Every rule stated in
// VERSION_CONTROL.md, and every rule the code reports, has a test named after
// it that accepts and one that rejects; and every rule the code reports cites
// the section that states it. Rules are read from the documents, and test
// names from the test files with TypeScript's own parser.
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
 * repository's settings are assumed to do, and the guarantees that follow,
 * which Phase 5 brings under this test.
 */
const NOT_RULES = new Set(["Assumptions", "Guarantees"]);

/** Every test's full name, as `bun test` gives it: its describes, then its own. */
function testNames(): string[] {
  const names: string[] = [];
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
        names.push([...within, title].join(" "));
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
  return names;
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
    const tested = new Set(
      testNames().map((name) => name.split(" ").slice(0, 2).join(" "))
    );
    const missing = [...rules].flatMap((rule) =>
      ["accepts", "rejects"]
        .map((verb) => `${rule} ${verb}`)
        .filter((name) => !tested.has(name))
    );
    expect(missing).toEqual([]);
  });

  test("reads every part of VERSION_CONTROL.md that defines anything", () => {
    const parts = new Set([...spec.values()].map(({ part }) => part));
    expect(parts).toEqual(
      new Set([
        "Assumptions",
        "Well-formedness",
        "Commit rules",
        "Overrides",
        "Guarantees",
      ])
    );
  });
});
