// Extraction (VERSION_CONTROL.md §12): everything the fold needs from Git,
// read through a constant number of Git processes.
import { decodeCommit } from "./commit";
import type { Git, ObjectReader } from "./git";
import type { Overrides } from "./overrides";
import { NO_OVERRIDES, readOverrides, readOverridesFile } from "./overrides";
import type { Reading } from "./reading";
import { readText } from "./reading";
import { findHead, requireObject } from "./repository";
import type { Site } from "./site";
import { readSite } from "./site";
import { isBlob } from "./tree";
import type { ChainCommit } from "./walk";
import { walkChain } from "./walk";

export interface Extraction {
  /** The first-parent chain of HEAD, oldest first; empty if HEAD is unborn. */
  chain: ChainCommit[];
  /** The overrides HEAD holds (§9.1), checked against the chain. */
  overrides: Overrides;
  /** What the site serves at HEAD (H2); absent if HEAD is unborn. */
  site?: Site;
  /** The reading of every `.mdx` blob that appears on the chain, by blob SHA. */
  texts: ReadonlyMap<string, Reading>;
}

const TEXT = ".mdx";

export async function extract(git: Git): Promise<Extraction> {
  const head = await findHead(git);
  if (!head) {
    return { chain: [], overrides: NO_OVERRIDES, texts: new Map() };
  }
  const objects = git.objects();
  const readTree = (sha: string) => requireObject(objects, sha, "tree");
  const readBlob = (sha: string) => requireObject(objects, sha, "blob");
  try {
    const chain = await walkChain(objects, head);
    // Besides the dots, HEAD's tree gives the site and the overrides.
    const { tree } = decodeCommit(
      head,
      await requireObject(objects, head, "commit")
    );
    const root = await readTree(tree);
    const [texts, site, file] = await Promise.all([
      readTexts(objects, chain),
      readSite(readTree, root),
      readOverridesFile(readTree, readBlob, root),
    ]);
    const shas = new Set(chain.map((commit) => commit.sha));
    return { chain, overrides: readOverrides(file, shas), site, texts };
  } finally {
    await objects.close();
  }
}

/**
 * Every blob that appears as a `to` entry with a `.mdx` name, read once
 * (§12.3). By induction along the chain, every text blob in any commit's
 * tree is among them.
 */
async function readTexts(
  objects: ObjectReader,
  chain: ChainCommit[]
): Promise<Map<string, Reading>> {
  const shas = new Set<string>();
  for (const { facts } of chain) {
    for (const { path, to } of facts.changes) {
      if (to && isBlob(to) && path.endsWith(TEXT)) {
        shas.add(to.sha);
      }
    }
  }
  const texts = new Map<string, Reading>();
  await Promise.all(
    [...shas].map(async (sha) => {
      texts.set(sha, readText(await requireObject(objects, sha, "blob")));
    })
  );
  return texts;
}
