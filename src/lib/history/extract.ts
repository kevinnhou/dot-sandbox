// Extraction (VERSION_CONTROL.md §12): everything the fold needs from Git,
// read through a constant number of Git processes.
import type { Git, ObjectReader } from "./git";
import type { Parsed } from "./parse";
import { parse } from "./parse";
import { findHead, requireObject } from "./repository";
import { isBlob } from "./tree";
import type { ChainCommit } from "./walk";
import { walkChain } from "./walk";

export interface Extraction {
  /** The first-parent chain of HEAD, oldest first; empty if HEAD is unborn. */
  chain: ChainCommit[];
  /** `parse` of every `.mdx` blob that appears on the chain, by blob SHA. */
  texts: ReadonlyMap<string, Parsed>;
}

const TEXT = ".mdx";

export async function extract(git: Git): Promise<Extraction> {
  const head = await findHead(git);
  if (!head) {
    return { chain: [], texts: new Map() };
  }
  const objects = git.objects();
  try {
    const chain = await walkChain(objects, head);
    return { chain, texts: await readTexts(objects, chain) };
  } finally {
    await objects.close();
  }
}

/**
 * Every blob that appears as a `to` entry with a `.mdx` name, parsed once
 * (§12.3). By induction along the chain, every text blob in any commit's
 * tree is among them.
 */
async function readTexts(
  objects: ObjectReader,
  chain: ChainCommit[]
): Promise<Map<string, Parsed>> {
  const shas = new Set<string>();
  for (const { facts } of chain) {
    for (const { path, to } of facts.changes) {
      if (to && isBlob(to) && path.endsWith(TEXT)) {
        shas.add(to.sha);
      }
    }
  }
  const texts = new Map<string, Parsed>();
  await Promise.all(
    [...shas].map(async (sha) => {
      texts.set(sha, parse(await requireObject(objects, sha, "blob")));
    })
  );
  return texts;
}
