// H2 reads the addresses `src/app/` and `public/` serve (VERSION_CONTROL.md
// §8.4). Some Next.js options change them, such as `basePath`, `rewrites`,
// `redirects`, `trailingSlash` and `pageExtensions`, and the check cannot
// read code. So `next.config.ts` sets only options listed here, each known to
// leave the addresses alone; add one only after checking that it does.
import { expect, test } from "bun:test";
import config from "../next.config";

const LEAVES_ADDRESSES_ALONE = new Set([
  "agentRules",
  "cacheComponents",
  "experimental",
  "partialPrefetching",
  "reactCompiler",
  "turbopack",
]);

/** `experimental` holds many options, so those allowed are listed too. */
const EXPERIMENTAL_LEAVES_ADDRESSES_ALONE = new Set(["agentUpgrade"]);

test("T13 next.config.ts sets only options that leave the site's addresses as H2 reads them", () => {
  expect(
    Object.keys(config).filter((key) => !LEAVES_ADDRESSES_ALONE.has(key))
  ).toEqual([]);
  expect(
    Object.keys(config.experimental ?? {}).filter(
      (key) => !EXPERIMENTAL_LEAVES_ADDRESSES_ALONE.has(key)
    )
  ).toEqual([]);
});

// Pages are prerendered from history, never from the request (ARCHITECTURE.md
// §14.1). With Cache Components on, a build with no dots fails and an unknown
// address answers 200 before 404 (VERSION_CONTROL.md §19).
test("next.config.ts keeps Cache Components and Partial Prefetching off", () => {
  expect(config.cacheComponents).toBe(false);
  expect(config.partialPrefetching).toBe(false);
});

// `next dev` would add `AGENTS.md` to the repository's root and keep it up to
// date, so that running the site changes a tracked file's neighbours.
test("next.config.ts stops `next dev` from writing agent files into the repository", () => {
  expect(config.agentRules).toBe(false);
  expect(config.experimental?.agentUpgrade).toBe(false);
});
