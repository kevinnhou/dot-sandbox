// The two caches (VERSION_CONTROL.md §13): what extraction computes from
// immutable objects, kept between runs so that it can spare reading them. A
// cache can spare a read, never change a verdict (T7): everything in it is a
// function of the object it is keyed by and of how history is read, and a
// file that was not written by these readers, or was damaged since, is
// discarded whole, as if it were empty.
//
// A file is a header line, then the entries as JSON:
//
//   {"parser":5,"fingerprint":"…","digest":"…"}
//   {"<sha>": <value>, …}
//
// The header names the readers that filled it (their identity, from
// identity.ts) and holds a digest of the entries, so that damage which still
// reads as JSON, such as a changed byte, is found as truncation is.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Facts } from "./facts";
import { readersIdentity } from "./identity";
import type { Reading } from "./reading";
import { PARSER_VERSION } from "./version";

/** What extraction asks of a cache. */
export interface Memo<V> {
  get: (key: string) => V | undefined;
  set: (key: string, value: V) => void;
}

/** Which readers filled a file: a file made by others is not read. */
interface Stamp {
  fingerprint: string;
  parser: number;
}

interface Header extends Stamp {
  digest: string;
}

const NEWLINE = 0x0a;

const digestOf = (bytes: Uint8Array) =>
  createHash("sha1").update(bytes).digest("hex");

export class Cache<V> implements Memo<V> {
  /** How many values were asked for and found, and how many were not. */
  hits = 0;
  misses = 0;
  private readonly entries: Map<string, V>;
  private readonly file: string | undefined;
  private readonly stamp: Stamp | undefined;
  /** How many values were added since the file was last written. */
  private added = 0;

  private constructor(
    file: string | undefined,
    stamp: Stamp | undefined,
    entries: Map<string, V>
  ) {
    this.entries = entries;
    this.file = file;
    this.stamp = stamp;
  }

  /** The cache that `file` holds, or an empty one if it cannot be used. */
  static async open<T>(file: string, stamp: Stamp): Promise<Cache<T>> {
    return new Cache(file, stamp, await load<T>(file, stamp));
  }

  /**
   * A cache that starts empty and writes nothing, for readers whose identity
   * is not known (identity.ts): it only costs time.
   */
  static none<T>(): Cache<T> {
    return new Cache<T>(undefined, undefined, new Map());
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string): V | undefined {
    const value = this.entries.get(key);
    if (value === undefined) {
      this.misses += 1;
    } else {
      this.hits += 1;
    }
    return value;
  }

  set(key: string, value: V): void {
    this.entries.set(key, value);
    this.added += 1;
  }

  /**
   * Writes the file if a value was added since it was last written. The file
   * is written whole under another name and then renamed into place, so a
   * reader finds the old file or the new one. A cache that cannot be written
   * only costs time, so a failure is left unreported.
   */
  async save(): Promise<void> {
    if (this.added === 0 || !(this.file && this.stamp)) {
      return;
    }
    this.added = 0;
    const body = Buffer.from(JSON.stringify(Object.fromEntries(this.entries)));
    const header: Header = { ...this.stamp, digest: digestOf(body) };
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    try {
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(
        temporary,
        Buffer.concat([Buffer.from(`${JSON.stringify(header)}\n`), body])
      );
      await rename(temporary, this.file);
    } catch {
      await rm(temporary, { force: true }).catch(() => undefined);
    }
  }
}

/** The entries a file holds; none if it is missing, damaged or another reading's. */
async function load<V>(file: string, stamp: Stamp): Promise<Map<string, V>> {
  try {
    const bytes = await readFile(file);
    const end = bytes.indexOf(NEWLINE);
    const header = JSON.parse(bytes.toString("utf8", 0, end)) as Header;
    const body = bytes.subarray(end + 1);
    if (
      header.parser !== stamp.parser ||
      header.fingerprint !== stamp.fingerprint ||
      header.digest !== digestOf(body)
    ) {
      return new Map();
    }
    const entries = JSON.parse(body.toString("utf8")) as Record<string, V>;
    return new Map(Object.entries(entries));
  } catch {
    return new Map();
  }
}

export interface Caches {
  /** What each blob of a dot's text reads as (§12.3). */
  blobs: Cache<Reading>;
  /** What each commit's object and trees say (§12.3). */
  facts: Cache<Facts>;
  /** Writes whatever was added to either. */
  save: () => Promise<void>;
}

/** Where the build keeps them (§13), from the project's root. */
export const CACHE_DIR = ".next/cache/dot";

/**
 * The caches in `dir`, filled by the readers running now. Where those readers
 * cannot be identified, the caches are empty and stay so.
 */
export async function openCaches(dir: string): Promise<Caches> {
  const fingerprint = readersIdentity();
  const [facts, blobs] =
    fingerprint === undefined
      ? [Cache.none<Facts>(), Cache.none<Reading>()]
      : await Promise.all([
          Cache.open<Facts>(join(dir, "facts.json"), {
            fingerprint,
            parser: PARSER_VERSION,
          }),
          Cache.open<Reading>(join(dir, "blobs.json"), {
            fingerprint,
            parser: PARSER_VERSION,
          }),
        ]);
  return {
    blobs,
    facts,
    save: async () => {
      await Promise.all([facts.save(), blobs.save()]);
    },
  };
}
