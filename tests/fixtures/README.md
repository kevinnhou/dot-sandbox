# Test fixtures

`sandbox.bundle` is a frozen copy of the sandbox repository's `main`: real history, mistakes included, for the history tests (ROADMAP.md Phase 3). Tests clone it with `cloneRepo(SANDBOX_BUNDLE)` from `tests/helpers/`.

Refresh it deliberately, never automatically, from a clone whose `main` holds the history you want:

```sh
git bundle create tests/fixtures/sandbox.bundle main
```

Then update `SANDBOX_HEAD` in `tests/helpers/fixtures.ts`, run `bun test` and change any test that depends on the old contents in the same commit.
