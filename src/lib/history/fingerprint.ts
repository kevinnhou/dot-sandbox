// The readers' fingerprint (VERSION_CONTROL.md §13): a digest of what parse,
// normalisation, edge extraction and fact extraction return on fixed inputs
// that use every field of what the caches hold. It no longer stamps a cache
// file, which identity.ts does by digesting the readers' source. A test
// compares it with the newest reading in version.ts, so that a change to what
// a reader returns is recorded with a new reading.
import { createHash } from "node:crypto";
import { decodeCommit } from "./commit";
import type { Facts } from "./facts";
import { computeFacts, EMPTY_TREE } from "./facts";
import type { Reading } from "./reading";
import { readText } from "./reading";

const encoder = new TextEncoder();

/** Texts that cover what `readText` reads: each field, each way to fail. */
const TEXTS: (string | Uint8Array)[] = [
  "---\nkind: thought\ntitle: One\nborn: 2026-01-01\n---\nBody one.\n",
  "---\r\nkind: thought\r\ntitle: One\r\n---\r\nBody one.\r\n",
  // Edges of every shape, a quote wrapped and spaced, and a withdrawn dot.
  `---
title: Two
status: abandoned
continues:
  - a
  - id: b
    quote: Whole   sentence.
assumes:
  - id: c
    quote: ["First  quote", Second quote]
---
A body with odd　spaces and﻿more.
`,
  // Every kind of value, a key that is also an object's own name, and a date.
  `---
__proto__: 1
list: [1, 2.50, 1e2, true, null, "x"]
nested: { a: { b: [] } }
born: 2026-12-06
text: "café \\ud83d\\ude00"
---
`,
  "---\ntitle: Empty\n---\n",
  // Refused, since YAML would leave text out: a comment and an anchor.
  "---\ntitle: Issue #3\n---\n",
  "---\ntitle: &Co and the rest\n---\n",
  "No frontmatter\n",
  "---\ntitle: Open\n",
  "﻿---\ntitle: Mark\n---\n",
  "---\ntitle: One\ntitle: Two\n---\n",
  "---\ntitle: !!str 12\n---\n",
  "---\nx: &a 1\ny: *a\n---\n",
  `---\nx: ${"[k: ".repeat(16)}1${"]".repeat(16)}\n---\n`,
  "---\nx: 0.1e-400\n---\n",
  "---\ncontinues: 3\n---\n",
  "---\nassumes:\n  - id: Not an id\n---\n",
  "---\ncontinues: [a, a]\n---\n",
  Uint8Array.of(0x2d, 0x2d, 0x2d, 0x0a, 0xff, 0x0a, 0x2d, 0x2d, 0x2d, 0x0a),
];

/** A fake object name, from a number. */
const sha = (n: number) => n.toString(16).padStart(40, "0");

/** A tree object: entries as `[mode, name, sha]`, in Git's order. */
function tree(entries: [string, string | Uint8Array, string][]): Uint8Array {
  return Buffer.concat(
    entries.flatMap(([mode, name, object]) => [
      Buffer.from(`${mode} `),
      Buffer.from(name),
      Buffer.from("\0"),
      Buffer.from(object, "hex"),
    ])
  );
}

const FILE = "100644";
const FOLDER = "40000";
const BAD_NAME = Uint8Array.of(0xff, 0x2e, 0x6d, 0x64, 0x78);

/**
 * Trees and commits that cover what `computeFacts` finds: a root commit, a
 * change under `dots/` and outside it, folders and files swapping a name, a
 * name that is not UTF-8, a commit with its parent's tree, a message that is
 * not UTF-8 and `dots` becoming a file.
 */
function history() {
  const trees = new Map<string, Uint8Array>();
  const add = (n: number, entries: [string, string | Uint8Array, string][]) => {
    trees.set(sha(n), tree(entries));
    return sha(n);
  };
  const bundle = add(10, [
    [FILE, "index.mdx", sha(1)],
    [FILE, "sketch.svg", sha(2)],
  ]);
  const dots = add(11, [
    [FILE, "a.mdx", sha(3)],
    [FOLDER, "b", bundle],
    [FILE, "x", sha(4)],
    [FILE, BAD_NAME, sha(5)],
  ]);
  const src = add(12, [[FILE, "x.ts", sha(6)]]);
  const first = add(13, [
    [FILE, "README.md", sha(7)],
    [FOLDER, "dots", dots],
    [FOLDER, "src", src],
  ]);

  const moved = add(20, [[FILE, "index.mdx", sha(8)]]);
  const folder = add(21, [[FILE, "index.mdx", sha(9)]]);
  const dots2 = add(22, [
    [FILE, "a.mdx", sha(14)],
    [FOLDER, "b", moved],
    [FILE, "new.mdx", sha(15)],
    [FOLDER, "x", folder],
  ]);
  const second = add(23, [
    [FILE, "README.md", sha(16)],
    [FOLDER, "dots", dots2],
    [FOLDER, "src", src],
  ]);

  const src2 = add(30, [[FILE, "x.ts", sha(17)]]);
  const fourth = add(31, [
    [FILE, "README.md", sha(16)],
    [FOLDER, "dots", dots2],
    [FOLDER, "src", src2],
  ]);
  const fifth = add(32, [
    [FILE, "README.md", sha(16)],
    [FILE, "dots", sha(18)],
    [FOLDER, "src", src2],
  ]);

  const commit = (
    root: string,
    parent: string | undefined,
    time: string,
    message: string | Uint8Array
  ) =>
    Buffer.concat([
      Buffer.from(
        `tree ${root}\n${parent ? `parent ${parent}\n` : ""}author A <a@example.com> 1767225600 +0000\ncommitter A <a@example.com> ${time}\n\n`
      ),
      Buffer.from(message),
    ]);
  const commits = [
    commit(first, undefined, "1767225600 +0000", "dot: A\n\nDot: a\n"),
    commit(
      second,
      sha(100),
      "1767225660 +0000",
      "\n\nrevise: A  \r\n\t\nBecause. \n\nDot: a\n\n\n"
    ),
    commit(second, sha(101), "1767225720 +1100", "revisit: A\n\nDot: a\n"),
    commit(
      fourth,
      sha(102),
      "1767225780 +0000",
      Buffer.concat([Buffer.from("chore: caf"), Uint8Array.of(0xe9, 0x0a)])
    ),
    commit(fifth, sha(103), "1767225840 +0000", "chore: dots\n"),
  ];
  return { commits, trees };
}

/**
 * What the readers return on the fixed inputs, which cover every field of the
 * values the caches hold: every `Reading` and every commit's `Facts`.
 */
export async function readerOutputs(): Promise<{
  facts: Facts[];
  readings: Reading[];
}> {
  const { commits, trees } = history();
  const readTree = (name: string) => {
    const found = trees.get(name);
    if (!found) {
      throw new Error(`The fixed trees have no ${name}.`);
    }
    return Promise.resolve(found);
  };
  const facts: Facts[] = [];
  let parentTree = EMPTY_TREE;
  for (const [i, bytes] of commits.entries()) {
    const commit = decodeCommit(sha(100 + i), bytes);
    // biome-ignore lint/performance/noAwaitInLoops: each commit's parent tree is the one before
    facts.push(await computeFacts(readTree, commit, parentTree));
    parentTree = commit.tree;
  }
  return {
    facts,
    readings: TEXTS.map((text) =>
      readText(typeof text === "string" ? encoder.encode(text) : text)
    ),
  };
}

let known: Promise<string> | undefined;

/** A digest of `readerOutputs`, computed once. */
export function readersFingerprint(): Promise<string> {
  known ??= readerOutputs().then((outputs) =>
    createHash("sha1").update(JSON.stringify(outputs)).digest("hex")
  );
  return known;
}
