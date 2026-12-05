// The walk (VERSION_CONTROL.md §12.2): the first-parent chain of HEAD, oldest
// first, with each commit's facts.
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

/** The chain `c_0 … c_n` that ends at `head`. */
export async function walkChain(
  objects: ObjectReader,
  head: string
): Promise<ChainCommit[]> {
  const commits: { commit: Commit; sha: string }[] = [];
  // Each commit names the next one to read, so these reads are sequential.
  for (let sha: string | undefined = head; sha; ) {
    // biome-ignore lint/performance/noAwaitInLoops: each read needs the one before it
    const data = await requireObject(objects, sha, "commit");
    const commit = decodeCommit(sha, data);
    commits.push({ commit, sha });
    [sha] = commit.parents;
  }
  commits.reverse();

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
  for (const { commit, sha } of commits) {
    // biome-ignore lint/performance/noAwaitInLoops: trees read for one commit are reused by the next
    const facts = await computeFacts(readTree, commit, parentTree);
    chain.push({ facts, sha });
    previous = current;
    current = new Map();
    parentTree = commit.tree;
  }
  return chain;
}
