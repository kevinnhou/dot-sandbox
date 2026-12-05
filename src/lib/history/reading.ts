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
   * A digest of `norm` of the whole text, frontmatter included: two texts
   * have the same content exactly when their digests are equal (§5).
   */
  content: string;
  /** Its edges, or why they are not well-shaped; absent if it does not parse. */
  edges?: Edges;
  parsed: Parsed;
}

// Not valid UTF-8 means parse rejects the text (W6), so its content only has
// to be compared for the rules that still run beside that failure.
const lossy = new TextDecoder("utf-8", { ignoreBOM: true });

export function readText(bytes: Uint8Array): Reading {
  const parsed = parse(bytes);
  const content = createHash("sha1")
    .update(norm(lossy.decode(bytes)))
    .digest("hex");
  return parsed.ok
    ? { content, edges: readEdges(parsed.frontmatter), parsed }
    : { content, parsed };
}
