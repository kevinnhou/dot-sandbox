// Everything history needs from one dot text blob, computed once per blob
// (VERSION_CONTROL.md §12.3). It depends only on the blob's bytes, so
// changing it changes how history is read: append a reading in version.ts.
import { createHash } from "node:crypto";
import type { Edges } from "./edges";
import { readEdges } from "./edges";
import type { Parsed } from "./parse";
import { parse } from "./parse";
import { norm } from "./text";

export interface Reading {
  /**
   * A digest of `norm` of the body alone: what a dependant whose edge has no
   * quotes compares (§11.2). Absent if the text does not parse.
   */
  body?: string;
  /**
   * A digest of `norm` of the whole text, frontmatter included: two texts
   * have the same content exactly when their digests are equal (§5).
   */
  content: string;
  /** Its edges, or why they are not well-shaped; absent if it does not parse. */
  edges?: Edges;
  parsed: Parsed;
  /** Its `status` is `"abandoned"` (§5). */
  withdrawn: boolean;
}

// Not valid UTF-8 means parse rejects the text (W6), so its content only has
// to be compared for the rules that still run beside that failure.
const lossy = new TextDecoder("utf-8", { ignoreBOM: true });

const digest = (text: string) =>
  createHash("sha1").update(norm(text)).digest("hex");

export function readText(bytes: Uint8Array): Reading {
  const parsed = parse(bytes);
  const content = digest(lossy.decode(bytes));
  return parsed.ok
    ? {
        body: digest(parsed.body),
        content,
        edges: readEdges(parsed.frontmatter),
        parsed,
        withdrawn: parsed.frontmatter.status === "abandoned",
      }
    : { content, parsed, withdrawn: false };
}

/**
 * `norm` of each body that a quote is looked for in, by text SHA, computed
 * once and kept. Only the targets of quoted edges are ever asked for.
 */
export class Bodies {
  private readonly texts: ReadonlyMap<string, Reading>;
  private readonly normalised = new Map<string, string | undefined>();

  constructor(texts: ReadonlyMap<string, Reading>) {
    this.texts = texts;
  }

  /** Undefined for a text that does not parse. */
  get(text: string): string | undefined {
    if (!this.normalised.has(text)) {
      const parsed = this.texts.get(text)?.parsed;
      this.normalised.set(text, parsed?.ok ? norm(parsed.body) : undefined);
    }
    return this.normalised.get(text);
  }
}
