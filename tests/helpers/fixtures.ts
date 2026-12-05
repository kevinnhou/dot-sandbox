import { join } from "node:path";

/** A frozen copy of the sandbox's `main` (tests/fixtures/README.md). */
export const SANDBOX_BUNDLE = join(
  import.meta.dirname,
  "..",
  "fixtures",
  "sandbox.bundle"
);

/** The commit `main` pointed at when the sandbox copy was frozen. */
export const SANDBOX_HEAD = "2f2223f71027bc49bc7826c3710c62bde584b6f1";
