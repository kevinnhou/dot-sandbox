// H2 reads the addresses `src/app/` and `public/` serve (VERSION_CONTROL.md
// §8.4). Some Next.js options change them, such as `basePath`, `rewrites`,
// `redirects`, `trailingSlash` and `pageExtensions`, and the check cannot
// read code. So `next.config.ts` sets only options listed here, each known to
// leave the addresses alone; add one only after checking that it does.
import { expect, test } from "bun:test";
import config from "../next.config";

const LEAVES_ADDRESSES_ALONE = new Set([
  "cacheComponents",
  "partialPrefetching",
  "reactCompiler",
  "turbopack",
]);

test("T13 next.config.ts sets only options that leave the site's addresses as H2 reads them", () => {
  expect(
    Object.keys(config).filter((key) => !LEAVES_ADDRESSES_ALONE.has(key))
  ).toEqual([]);
});
