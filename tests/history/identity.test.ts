// What the readers are, for the caches (VERSION_CONTROL.md §13): a digest of
// their source and of the packages' installed versions, so that no edit to a
// reader can go unseen. Before it, the stamp was a digest of what the readers
// returned on fixed inputs, and 12 of 17 edits that change a verdict left it
// as it was (REVIEW.md RV-03), so a cache the old reader filled was loaded by
// the edited one.
import { describe, expect, test } from "bun:test";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bodyIdentity } from "@/lib/content/identity";
import { Cache } from "@/lib/history/cache";
import {
  HISTORY_SOURCE,
  identityOf,
  readersIdentity,
} from "@/lib/history/identity";
import { PROJECT } from "../helpers/repo";

const DIGEST = /^[0-9a-f]{40}$/u;

/** A copy of the history engine's source, with the packages it reads with. */
function copyOfEngine() {
  const root = mkdtempSync(join(tmpdir(), "dot-identity-"));
  const folder = join(root, "src", "lib", "history");
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(HISTORY_SOURCE)) {
    if (name.endsWith(".ts")) {
      cpSync(join(HISTORY_SOURCE, name), join(folder, name));
    }
  }
  for (const name of ["yaml", "diff"]) {
    const from = join(PROJECT, "node_modules", name, "package.json");
    mkdirSync(join(root, "node_modules", name), { recursive: true });
    cpSync(from, join(root, "node_modules", name, "package.json"));
  }
  return {
    folder,
    identity: () => identityOf([folder], ["yaml", "diff"]),
    root,
    [Symbol.dispose]: () => rmSync(root, { force: true, recursive: true }),
  };
}

/** Edits that a refactor or a slip could make, each changing what a reader returns. */
const EDITS: [file: string, from: string, to: string, what: string][] = [
  ["parse.ts", "MAX_DEPTH = 32", "MAX_DEPTH = 33", "the depth limit"],
  ["text.ts", "\\u00a0", "", "U+00A0 is not whitespace"],
  ["text.ts", "\\u205f", "", "U+205F is not whitespace"],
  ["parse.ts", "Number.isSafeInteger(value)", "true", "the safe-integer check"],
  [
    "reading.ts",
    'frontmatter.status === "abandoned"',
    'frontmatter.status === "Abandoned"',
    "which status withdraws a dot",
  ],
  [
    "commit.ts",
    "parents.push(value)",
    "parents.splice(0, 1, value)",
    "parents",
  ],
];

describe("the readers' identity", () => {
  test("is a digest of the history engine's source and the packages it reads with", () => {
    expect(readersIdentity()).toMatch(DIGEST);
    expect(bodyIdentity()).toMatch(DIGEST);
    expect(bodyIdentity()).not.toBe(readersIdentity());
  });

  test("is the same wherever the source is, and every time", () => {
    using copy = copyOfEngine();
    expect(copy.identity()).toBe(readersIdentity());
    expect(copy.identity()).toBe(copy.identity());
  });

  for (const [file, from, to, what] of EDITS) {
    test(`changes when a reader is edited: ${what}`, () => {
      using copy = copyOfEngine();
      const before = copy.identity();
      const path = join(copy.folder, file);
      const text = readFileSync(path, "utf8");
      expect(text).toContain(from);
      writeFileSync(path, text.replace(from, to));
      expect(copy.identity()).not.toBe(before);
    });
  }

  test("changes when anything else in the folder changes: a comment, a new file, a new name", () => {
    using copy = copyOfEngine();
    const before = copy.identity();
    const path = join(copy.folder, "text.ts");
    const text = readFileSync(path, "utf8");
    writeFileSync(path, `// a comment\n${text}`);
    const commented = copy.identity();
    expect(commented).not.toBe(before);
    writeFileSync(join(copy.folder, "extra.ts"), "export {};\n");
    const added = copy.identity();
    expect(added).not.toBe(commented);
    // The same bytes under another name are another reader.
    cpSync(join(copy.folder, "extra.ts"), join(copy.folder, "renamed.ts"));
    rmSync(join(copy.folder, "extra.ts"));
    expect(copy.identity()).not.toBe(added);
  });

  test("changes when a package is installed at another version, and is not known without it", () => {
    using copy = copyOfEngine();
    const before = copy.identity();
    const file = join(copy.root, "node_modules", "yaml", "package.json");
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, JSON.stringify({ ...manifest, version: "0.0.1" }));
    expect(copy.identity()).not.toBe(before);
    expect(
      identityOf([copy.folder], ["yaml", "no-such-package"])
    ).toBeUndefined();
  });

  test("changes when a package that a reader's package depends on changes", () => {
    using copy = copyOfEngine();
    const manifest = (path: string, content: object) => {
      const folder = join(copy.root, "node_modules", path);
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, "package.json"), JSON.stringify(content));
    };
    // `a` depends on `b`, which holds a `c` of its own, and may be given `d`.
    manifest("a", {
      dependencies: { b: "1" },
      peerDependencies: { d: "1" },
      version: "1.0.0",
    });
    manifest("b", { dependencies: { c: "1" }, version: "1.0.0" });
    manifest("b/node_modules/c", { version: "1.0.0" });
    const identity = () => identityOf([copy.folder], ["a"]);
    const before = identity();
    expect(before).toMatch(DIGEST);
    manifest("b/node_modules/c", { version: "1.0.1" });
    const deeper = identity();
    expect(deeper).not.toBe(before);
    // A package it may be given counts once it is there.
    manifest("d", { version: "1.0.0" });
    expect(identity()).not.toBe(deeper);
    // One it needs and lacks leaves no identity.
    rmSync(join(copy.root, "node_modules", "b", "node_modules"), {
      recursive: true,
    });
    expect(identity()).toBeUndefined();
  });

  test("is not known where there is no source, as in a bundle for another runtime", () => {
    const empty = mkdtempSync(join(tmpdir(), "dot-bundle-"));
    try {
      writeFileSync(join(empty, "dot.mjs"), "export {};\n");
      expect(identityOf([empty], [])).toBeUndefined();
      expect(identityOf([join(empty, "missing")], [])).toBeUndefined();
    } finally {
      rmSync(empty, { force: true, recursive: true });
    }
  });

  test("leaves a cache that starts empty and writes nothing when it is not known", async () => {
    const cache = Cache.none<number>();
    expect(cache.size).toBe(0);
    cache.set("a", 1);
    // There is no file to write: this must neither throw nor make one.
    await cache.save();
    expect(Cache.none<number>().get("a")).toBeUndefined();
  });
});
