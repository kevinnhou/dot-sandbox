// The walk (VERSION_CONTROL.md §12.2): the first-parent chain of HEAD, oldest
// first, with each commit's facts.
import type { Memo } from "./cache";
import type { Commit } from "./commit";
import { decodeCommit } from "./commit";
import type { Facts } from "./facts";
import { computeFacts, EMPTY_TREE } from "./facts";
import type { ObjectReader } from "./git";
import { requireObject } from "./repository";

export interface ChainCommit {
  facts: Facts;
  sha: string;
}

/** A commit on the chain: its facts if the cache had them, else its object. */
type Link = { facts: Facts; sha: string } | { commit: Commit; sha: string };

/**
 * The chain `c_0 … c_n` that ends at `head`. A commit whose facts `cache`
 * holds gives its parents and tree from there, with no read of its object or
 * its trees; any other is read and its facts computed, and added to `cache`.
 * Then every commit on the chain is asked for, whatever the cache holds, so a
 * commit the repository lacks fails the walk (T2).
 */
export async function walkChain(
  objects: ObjectReader,
  head: string,
  cache?: Memo<Facts>
): Promise<ChainCommit[]> {
  const links: Link[] = [];
  // Each commit names the next one to read, so these reads are sequential.
  for (let sha: string | undefined = head; sha; ) {
    const facts: Facts | undefined = cache?.get(sha);
    if (facts) {
      links.push({ facts, sha });
      [sha] = facts.parents;
    } else {
      // biome-ignore lint/performance/noAwaitInLoops: each read needs the one before it
      const data = await requireObject(objects, sha, "commit");
      const commit = decodeCommit(sha, data);
      links.push({ commit, sha });
      [sha] = commit.parents;
    }
  }
  links.reverse();
  // Those read just now are present; the rest are asked for together.
  await Promise.all(
    links.flatMap((link) =>
      "facts" in link ? [requireObject(objects, link.sha, "commit")] : []
    )
  );

  // A commit's tree is the next commit's parent tree, so the trees read for
  // one commit are kept for the next.
  let previous = new Map<string, Uint8Array>();
  let current = new Map<string, Uint8Array>();
  const readTree = async (sha: string) => {
    const known = previous.get(sha) ?? current.get(sha);
    if (known) {
      return known;
    }
    const data = await requireObject(objects, sha, "tree");
    current.set(sha, data);
    return data;
  };

  const chain: ChainCommit[] = [];
  let parentTree = EMPTY_TREE;
  for (const link of links) {
    let facts: Facts;
    if ("facts" in link) {
      ({ facts } = link);
    } else {
      // biome-ignore lint/performance/noAwaitInLoops: trees read for one commit are reused by the next
      facts = await computeFacts(readTree, link.commit, parentTree);
      cache?.set(link.sha, facts);
    }
    chain.push({ facts, sha: link.sha });
    previous = current;
    current = new Map();
    parentTree = facts.tree;
  }
  return chain;
}
