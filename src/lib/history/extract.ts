// Extraction (VERSION_CONTROL.md §12): everything the fold needs from Git,
// read through a constant number of Git processes.
import type { Caches, Memo } from "./cache";
import type { Git, ObjectReader } from "./git";
import type { Overrides } from "./overrides";
import { NO_OVERRIDES, readOverrides, readOverridesFile } from "./overrides";
import type { Reading } from "./reading";
import { readText } from "./reading";
import { findTip, requireObject } from "./repository";
import type { Site } from "./site";
import { readSite } from "./site";
import { isBlob } from "./tree";
import type { ChainCommit } from "./walk";
import { walkChain } from "./walk";

export interface Extraction {
  /**
   * The first-parent chain of the tip, oldest first; empty if the tip is an
   * unborn HEAD. The tip is HEAD unless `extract` is given another commit.
   */
  chain: ChainCommit[];
  /** The overrides the tip holds (§9.1), checked against the chain. */
  overrides: Overrides;
  /** What the site serves at the tip (H2); absent if HEAD is unborn. */
  site?: Site;
  /** The reading of every `.mdx` blob that appears on the chain, by blob SHA. */
  texts: ReadonlyMap<string, Reading>;
}

const TEXT = ".mdx";

/**
 * Everything the fold needs about the chain that ends at the commit `tip`
 * names, or at HEAD. Like the build, pre-push reads a commit's chain with
 * the overrides that commit holds (§14.3). `caches` can spare reading
 * objects, never change what comes back (T7), and are written once the
 * extraction has succeeded.
 */
export async function extract(
  git: Git,
  tip?: string,
  caches?: Caches
): Promise<Extraction> {
  const head = await findTip(git, tip);
  if (!head) {
    return { chain: [], overrides: NO_OVERRIDES, texts: new Map() };
  }
  const objects = git.objects();
  const readTree = (sha: string) => requireObject(objects, sha, "tree");
  const readBlob = (sha: string) => requireObject(objects, sha, "blob");
  try {
    const chain = await walkChain(objects, head, caches?.facts);
    // Besides the dots, HEAD's tree gives the site and the overrides.
    const root = await readTree((chain.at(-1) as ChainCommit).facts.tree);
    const [texts, site, file] = await Promise.all([
      readTexts(objects, chain, caches?.blobs),
      readSite(readTree, root),
      readOverridesFile(readTree, readBlob, root),
    ]);
    const shas = new Set(chain.map((commit) => commit.sha));
    await caches?.save();
    return { chain, overrides: readOverrides(file, shas), site, texts };
  } finally {
    await objects.close();
  }
}

/**
 * Every blob that appears as a `to` entry with a `.mdx` name, read once
 * (§12.3), or taken from the cache. By induction along the chain, every text
 * blob in any commit's tree is among them.
 */
async function readTexts(
  objects: ObjectReader,
  chain: ChainCommit[],
  cache?: Memo<Reading>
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
      const known = cache?.get(sha);
      if (known) {
        texts.set(sha, known);
        return;
      }
      const reading = readText(await requireObject(objects, sha, "blob"));
      cache?.set(sha, reading);
      texts.set(sha, reading);
    })
  );
  return texts;
}
