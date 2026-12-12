// Decoding commit objects (VERSION_CONTROL.md A3).
import { HistoryError } from "./repository";
import { normaliseMessage } from "./text";

export interface Commit {
  /** Committer time, in seconds since the Unix epoch. */
  committedAt: number;
  /** The committer's offset from UTC as the commit records it, in minutes east. */
  committedOffset: number;
  /** The message normalised (§7.1); its lossy decoding if not valid UTF-8. */
  message: string;
  /** Whether the message is valid UTF-8 (§7.1). */
  messageIsUtf8: boolean;
  /** In order: the first parent is the branch the commit was made on. */
  parents: string[];
  tree: string;
}

const SHA1 = /^[0-9a-f]{40}$/u;
const COMMITTER_TIME =
  / (?<time>\d+) (?<sign>[+-])(?<hours>\d{2})(?<minutes>\d{2})$/u;

const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const lossy = new TextDecoder("utf-8", { ignoreBOM: true });

export function decodeCommit(sha: string, data: Uint8Array): Commit {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  // The message is everything after the first empty line.
  const split = bytes.indexOf("\n\n");
  const headerEnd = split === -1 ? bytes.length : split;
  const header = bytes.toString("latin1", 0, headerEnd).split("\n");
  const raw = split === -1 ? bytes.subarray(0, 0) : bytes.subarray(split + 2);

  let tree: string | undefined;
  let committedAt: number | undefined;
  let committedOffset = 0;
  const parents: string[] = [];
  for (const line of header) {
    const space = line.indexOf(" ");
    const key = line.slice(0, space);
    const value = line.slice(space + 1);
    if (key === "tree" && tree === undefined) {
      tree = value;
    } else if (key === "parent") {
      parents.push(value);
    } else if (key === "committer") {
      const found = COMMITTER_TIME.exec(value)?.groups;
      committedAt = Number(found?.time);
      committedOffset =
        (found?.sign === "-" ? -1 : 1) *
        (Number(found?.hours) * 60 + Number(found?.minutes));
    }
  }
  if (
    !(tree && SHA1.test(tree)) ||
    parents.some((parent) => !SHA1.test(parent)) ||
    !Number.isSafeInteger(committedAt)
  ) {
    throw new HistoryError(`commit ${sha} cannot be read`);
  }

  let text: string;
  let messageIsUtf8 = true;
  try {
    text = strict.decode(raw);
  } catch {
    text = lossy.decode(raw);
    messageIsUtf8 = false;
  }
  return {
    committedAt: committedAt as number,
    committedOffset,
    message: normaliseMessage(text),
    messageIsUtf8,
    parents,
    tree,
  };
}
