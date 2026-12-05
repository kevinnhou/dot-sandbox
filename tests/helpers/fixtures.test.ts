import { expect, test } from "bun:test";
import { SANDBOX_BUNDLE, SANDBOX_HEAD } from "./fixtures";
import { cloneRepo } from "./repo";

test("the frozen sandbox copy clones at the commit it was frozen at", () => {
  using repo = cloneRepo(SANDBOX_BUNDLE);
  expect(repo.sha()).toBe(SANDBOX_HEAD);
  expect(repo.git(["rev-parse", "--is-shallow-repository"]).trim()).toBe(
    "false"
  );
  expect(repo.git(["fsck", "--no-progress", "--strict"])).toBe("");
});
