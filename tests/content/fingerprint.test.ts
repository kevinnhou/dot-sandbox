// What is kept of each body (ARCHITECTURE.md §15.3, VERSION_CONTROL.md §13) is
// a function of its text and of how bodies are read. So the reading carries a
// fingerprint, and a changed reader or MDX package never loads what an older
// one found: its cache file is discarded whole.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  bodyFingerprint,
  MDX_VERSION,
  RECORDED,
} from "@/lib/content/fingerprint";
import { PROJECT } from "../helpers/repo";

test("the body reader is the one whose fingerprint is recorded", () => {
  // If this fails, `analyse` changed. Record the fingerprint below in
  // src/lib/content/fingerprint.ts.
  expect(bodyFingerprint()).toBe(RECORDED);
});

test("the MDX package installed is the version the fingerprint was recorded with", () => {
  const { version } = JSON.parse(
    readFileSync(join(PROJECT, "node_modules/@mdx-js/mdx/package.json"), "utf8")
  ) as { version: string };
  expect(version).toBe(MDX_VERSION);
});
