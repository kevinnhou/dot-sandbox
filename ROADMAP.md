# [dot] Roadmap

How [dot] gets from an empty Next.js app to its first release: what to build, in what order and how to tell each step is finished. [ARCHITECTURE.md](ARCHITECTURE.md) and [VERSION_CONTROL.md](VERSION_CONTROL.md) say what the system is; this file only says the order. Where they disagree with this file, they apply.

> **Where I am:** Phase 7, first pages live, is done (2026-12-08), as are Phases 0 to 6: history is read, checked, folded into moments and findings, made fast and tried by hand, the CLI (`new`, `revise`, `revisit`, `review`, `status` and `find`) writes it with a verdict equal to the build's, and the site builds from checked history on Vercel, with a page for every sandbox dot and a broken rule stopping the build.
> **Next action:** The pages were first built from the spec and were redrawn from the mock-up on 2026-12-12 (Step 8.3, "The drawings"); the conflicts that found, and what was done about each, are in REVIEW.md "Decided by default on 2026-12-12, the drawings", for you to judge. Phase 8 is done except Step 8.4, covers from pictures (decided and written into the specs on 2026-12-12, not yet built: ARCHITECTURE.md §13.8, with the author's choices in REVIEW.md "Decided on 2026-12-12, covers from pictures"), and two things that need you: subscribe to the deployed `/feed.xml` in a feed reader once and note what it shows, and set `DOT_SITE_URL` in Vercel first. Then Phase 9. Pages call `site().history()` and `site().diffs(sha)`, and read `day` and never work a date out. Steps 8.1, 8.2 and the main work of 8.3 are done (2026-12-12). Pages take their colours and type from the tokens in `src/app/globals.css`, never their own. The design is decided: the homepage draws each group as a tree of what continues what (§13.2, 2026-12-12), tried on `~/Documents/dot-design/2026-12-12-continues/` (open `open-me.html`, or https://claude.ai/artifact/8xNmt27z5CQDV2X6V2rLT7); rebuild it from the repository with `python3 -I build.py <repo>` in `2026-12-11-investigations/` and then `python3 -I build.py` in `2026-12-12-continues/`. The sandbox has 39 simulated dots written for this, and the script that made them is in `~/Documents/dot-sandbox-writing/` (see the Step 8.1 list).
> **Review:** the code and the specs are also being reviewed, in [REVIEW.md](REVIEW.md), which has its own "Where I am". Its first pass, on what history accepts, is done and committed, so the fixes that had to come before Phase 9 are in. Its second pass, on whether the verdict can be trusted, is done: Step 2.1, whether every gate gives one verdict, found three findings, Step 2.2, the caches, confirmed that the guard against a stale cache was weaker than the spec said, and Step 2.3, talking to Git, found that Git's failures are refused cleanly but sometimes reported in the wrong words. All five findings are fixed (2026-12-07), with three choices taken by default that the author can change (REVIEW.md "Questions for the author"). Its third pass, on what is derived, is done: findings and moments are worked out as the spec says, and the one finding, that a finding was sometimes worded or dated wrongly, is fixed. It left two questions for the author, and a shape for `history.json` that Phase 8, Step 8.1 takes up. Its fourth pass, on the build, content and site, has begun: Step 4.1 found that the build stops when it should, with one small weakness open, and listed what to look for on Vercel. Step 4.2, content, found that the check and the compiler agree, but that the check lets through HTML which then stops the build or carries code into the page, with two smaller weaknesses; what a dot may hold is a question for the author. Step 4.3, pages and files, found that on macOS the preview and the CLI can miss files with accented names, so that `new` can publish an empty dot, and that the route check does not know all of Vercel's configuration files. Pass 4's fixes are all in (2026-12-08), the last being the author's choice that a dot holds no HTML, only Markdown and the site's components. Next is Pass 5.

## In short

- The first release (the MVP) is **going live**: moving from the `dot-sandbox` repo to the real `kevinnhou/dot` and writing for real.
- **Why the line is there:** once writing is real, every commit is permanent. The build re-checks all of history forever and published commits are never rewritten. So before go-live comes everything that decides what goes into history, enough of what reads it to prove those decisions in daily use and what a reader needs on day one. The rest, such as search and the graph, only reads history, so it can be added later at no cost.
- There are eleven phases, 0 to 10. The large ones are split into steps, and every step ends with everything working.
- Each phase has a list of work and a "done when" list. A phase is finished only when every "done when" box is ticked.
- There are no dates. Phases end when they are done, and any of them can be paused.
- Phase 1 (writing by hand) runs alongside Phase 2. Everything else is one phase at a time.
- Work is pushed straight to `main`. A hook blocks bad pushes; CI and Vercel re-check every push.

## Contents

- [Principles](#principles)
- [The MVP](#the-mvp)
- [Working rules](#working-rules)
- [How to use this file](#how-to-use-this-file)
- [Phase 0: Groundwork](#phase-0-groundwork)
- [Phase 1: Write the format by hand](#phase-1-write-the-format-by-hand)
- [Phase 2: Answer the unknowns](#phase-2-answer-the-unknowns)
- [Phase 3: Read history](#phase-3-read-history)
- [Phase 4: Enforce the rules](#phase-4-enforce-the-rules)
- [Phase 5: Moments, findings and speed](#phase-5-moments-findings-and-speed)
- [Phase 6: The CLI](#phase-6-the-cli)
- [Phase 7: First pages live](#phase-7-first-pages-live)
- [Phase 8: The MVP site](#phase-8-the-mvp-site)
- [Phase 9: Rehearsal](#phase-9-rehearsal)
- [Phase 10: Go live](#phase-10-go-live)
- [After the MVP](#after-the-mvp)
- [Repository setup checklist](#repository-setup-checklist)
- [Friction log](#friction-log)

## Principles

These keep the build slow, steady and free of debt. When a new question comes up, answer it at this level before making a special case.

1. **History first, display later.** Before go-live, build three things: everything that decides what goes into history, enough of what reads it to prove those decisions in daily use and what a reader needs on day one. Everything else waits.
2. **Use it before you freeze it.** A format is only proven once you have used the tools that read it. That is why findings, the CLI and the timeline are in the MVP, and why review commits are first written by hand (Phase 5) before the CLI fixes their format in code. A format change found this way is only cheap before go-live.
3. **The spec is the test plan.** Every rule and every guarantee in VERSION_CONTROL.md gets a test named after it. A coverage test fails the check if one is missing.
4. **The docs stay the source of truth.** When building shows a spec is wrong, the spec changes in the same commit as the code, not later.
5. **Experiments are thrown away.** Unknowns are answered with small experiments on branches that are never merged. The answer goes into the docs and the code is deleted. Anything worth keeping is rebuilt properly in the phase that needs it.
6. **Every step ends working.** At the end of every step, `bun run check` passes locally and in CI and, from Phase 7 on, the site deploys.
7. **Decide open questions with real writing.** The items in ARCHITECTURE.md §19 are decided when real writing gives a reason, not in advance.
8. **Add only what is needed.** A library, component or option is added when current work needs it, and every dependency is pinned to an exact version.
9. **Nothing is tied to one repository.** Code and config never name the sandbox or the real repo; anything that needs to know comes from the environment. Writing (`dots/`), overrides (`vcs/`) and history belong to the repository they were made in and never cross over, not even as test data: tests build every repository they read. Go-live therefore carries only code, docs and config.

## The MVP

**In:**

- **History engine:** reading Git, every rule, overrides, moments, findings and caches.
- **Local checks:** `bun dot check` and the `post-commit`, `post-rewrite` and `pre-push` hooks.
- **CLI:** `new`, `revise`, `revisit`, `review`, `status` and a basic `find`.
- **Site:** dot pages with their assets, the timeline, moment pages, the homepage with its groups of dots, RSS and review indicators.
- **Deployment:** Vercel with full Git history, build caching and branch previews, plus CI.
- **The real repo:** set up with the [repository setup checklist](#repository-setup-checklist).

**Out, until after go-live:** the search page and query language, the authoring network, historical search, the graph, semantic discovery, reminders and editor integration.

These only read history, so adding them later changes nothing already written. A basic `bun dot find` is in, because writing links needs a quick way to look up ids.

## Working rules

### How changes reach `main`

- Push straight to `main`. From Phase 4 the `pre-push` hook blocks a push that would fail the build, and CI and Vercel re-check every push.
- For a preview of bigger site work, use a branch. Publish it by rebasing it onto `main` locally and pushing. Don't use GitHub's merge buttons: GitHub's rebase merge gives every commit a new ID, so the commits you checked would not be the ones published (VERSION_CONTROL.md P2).
- If `main` ever fails a check, the live site stays as it was. Fix it with a new commit, or with an override for a commit that breaks a rule (VERSION_CONTROL.md §9). Never rewrite history or force-push.

### Before every push

- `bun run check` passes.
- New behaviour has tests.
- If the change alters something the specs describe, the spec changed in the same commit.
- Finished roadmap boxes are ticked in the same commit as the work.
- A new deliberate limit is listed in ARCHITECTURE.md §20.1. A known gap in what is built is work in the phase that closes it, so moving a friction-log item into a phase means adding it there.

### Engineering ground rules

The rules that turn the principles into checks are in [ARCHITECTURE.md §18.4](ARCHITECTURE.md#184-engineering-rules): exact versions, a history engine that stands alone, tests that repeat anywhere and say what they test, one shape for errors, no prompt without a flag and a debug switch. This file keeps the routine that goes with them.

- **At the start of each phase,** run `bun outdated`, take the patch and minor updates and re-run `bun run check`. With every version pinned exactly, its Update column always repeats the current version, so read the Latest column and install each update with `bun add --exact <name>@<version>`. A new major version is a decision of its own, taken with a reason, never as part of this routine; one declined earlier, such as TypeScript 7 (see the friction log), is reconsidered here each time. The GitHub Actions in `.github/workflows/check.yml` are pinned by SHA: compare each with its newest release too.

## How to use this file

- The "Where I am" lines at the top give the current phase and the next action. Update them whenever either changes: they are the way back in after a break.
- Work on one phase at a time, except Phase 1, which runs alongside Phase 2. Pausing is fine, because every step ends working.
- A phase is finished when every "done when" box is ticked. If a phase drags, split it further; don't skip its "done when".
- Anything awkward noticed along the way goes in the [friction log](#friction-log).

## Phase 0: Groundwork

**Goal:** a clean, checked base, deployed. **Size:** small.

Work:

- [x] Sandbox remote set up; this folder cannot push to the real repo.
- [x] Specs committed.
- [x] `.gitattributes` stores dot files with LF line endings (VERSION_CONTROL.md P4).
- [x] Biome and the pre-commit hook skip `dots/` (VERSION_CONTROL.md P5).
- [x] The editor keeps trailing spaces in `.mdx` files, where two trailing spaces are a line break: `.editorconfig` and `.vscode/settings.json` treat `.mdx` like `.md`.
- [x] `bunfig.toml` pins every dependency exactly, and the version ranges already in `package.json` become exact versions.
- [x] `bun run typecheck` runs `next typegen` first, so it passes on a fresh clone.
- [x] Tests run with `bun test` through a `test` script that `bun run check` includes, with one placeholder test so there is something to run.
- [x] The [repository setup checklist](#repository-setup-checklist), done for the sandbox. It adds CI and connects Vercel.

Done when:

- [x] `bun run check` passes locally and in CI.
- [x] Vercel deploys `main` and a preview of another branch.
- [x] Every item in the setup checklist is done and checked on the sandbox, with the result recorded in VERSION_CONTROL.md §19.

## Phase 1: Write the format by hand

**Goal:** find out whether the file and commit formats feel right before any code depends on them. **Size:** a couple of weeks of writing, alongside Phase 2. Finish the checklist before Phase 3 starts; keep writing afterwards if you like.

For the sandbox run, Claude wrote these dots on the author's behalf (2026-12-05). Write in the sandbox with hand-written commit messages (VERSION_CONTROL.md §7, ARCHITECTURE.md §6.2). Use plain Markdown only, with no MDX components: a component is site code and has to exist before any dot uses it (ARCHITECTURE.md §2.6). If a dot wants one, note it in the friction log.

Work:

- [x] A thought, a question and a note with a source.
- [x] A bundle: a dot folder holding `index.mdx` and an image, referenced with plain Markdown for now.
- [x] A dot that `continues` another and one that `assumes` another with a quoted passage. Commit the dot being relied on first.
- [x] A `revise:` with a reason.
- [x] A dot moved into a folder, in a maintenance commit.
- [x] A dot retired with `status: abandoned`.
- [x] One deliberate mistake, pushed, such as a `revise:` with no reason. Phase 4 must catch it, and fixing it tests overrides.

Done when:

- [x] Every kind, relationship and commit type has been used at least once.
- [x] The friction log has been read through, and each item is fixed in the spec or moved to a later phase.

Don't rewrite pushed commits, mistakes included: from Phase 4 the sandbox's own build checks them, so they are real test data. Review commits (`Checked:` and `Defer:`) wait until Phase 5, when you can see the findings they answer.

## Phase 2: Answer the unknowns

**Goal:** answer every open technical question before building on it. **Size:** medium.

Each item is a small experiment on a `spike/<topic>` branch that is never merged, deployed as a Vercel preview where it needs one. Record each answer, with its date, in VERSION_CONTROL.md §19, and each choice, with its reason, in the spec section it affects. Then delete the branch, locally and on GitHub.

Work:

- [x] Vercel gives the build full Git history with `VERCEL_DEEP_CLONE=true`, or the `git fetch --unshallow` fallback works with the owner and repository read from Vercel's environment (VERSION_CONTROL.md §15.2).
- [x] Vercel keeps `.next/cache/dot/` between builds.
- [x] Next.js 16 serves a top-level `[id]` route beside the homepage and pages under `src/app/-/`, both with no dots and with some. Confirm how route groups, metadata files, `public/` and `/_next/` map to URLs (VERSION_CONTROL.md H2).
- [x] fumadocs-mdx meets the three requirements in ARCHITECTURE.md §14.1; if not, bodies are compiled with `@mdx-js/mdx` directly. Confirm the versions in §14.1 exist and fit.
- [x] Choose the YAML library. Confirm that under its core schema dates stay strings and duplicate keys and custom tags fail.
- [x] Measure `git cat-file --batch` throughput on a throwaway synthetic repository of about 3,650 dots and 12,000 commits. Its generator is deleted with the branch; Phase 5 builds a proper one.

If either Vercel history check fails, stop and re-plan hosting before Phase 3. The likely fallback is building in GitHub Actions and deploying the finished output to Vercel.

Done when:

- [x] Every "Not yet verified" item in VERSION_CONTROL.md §19 and the "Implementation verification" row in ARCHITECTURE.md §19 has its answer recorded, except the repository settings (Phase 0) and extraction timings (Phase 5).
- [x] Any "no" has changed the spec.
- [x] Every spike branch is deleted.

## Phase 3: Read history

**Goal:** read every dot at every commit, straight from Git objects. **Size:** medium. **Spec:** VERSION_CONTROL.md §4–6, §12.

Work, in `src/lib/history/`:

- [x] The lint rule that keeps history code independent of Next.js and React.
- [x] The test-repository helper (see [engineering ground rules](#engineering-ground-rules)).
- [x] Seeded random histories, built in memory and written with one `git fast-import`, in place of a copy of the sandbox history (Principle 9).
- [x] `parse`, the one reader of dot files (§5), on `yaml` with the options in §19 and a test for each case §19 lists.
- [x] The object reader: one `git cat-file --batch` process serves every read.
- [x] Guards: the repository must use SHA-1 and not be shallow; a missing object fails with "incomplete history"; an empty repository gives an empty history (§12.1–12.2).
- [x] Walk the first-parent chain and compute each commit's facts (§12.3). Tree comparison skips unchanged entries without decoding them: with every dot directly in `dots/`, decoding took most of a full walk (§19).
- [x] The first half of the fold: files, dots, bundles, snapshots, ids and every version of every dot (§12.4).
- [x] `PARSER_VERSION`.

Done when:

- [x] On seeded random histories, every dot and every version matches what Git itself reports for each commit, checked by a test using `git ls-tree`.
- [x] Tests cover moves, bundles, a file becoming a bundle, CRLF text, a shallow clone and an empty repository.
- [x] A test confirms extraction starts the same number of Git processes however many commits there are.

## Phase 4: Enforce the rules

**Goal:** every rule checked on every commit, locally and in CI. **Size:** large, in three steps. **Spec:** VERSION_CONTROL.md §6–9, §14.

- [x] First, TypeScript 7 tried on its own: adopted, or the reason to wait added to the friction log.

**Step 4.1: The rules**

- [x] Well-formed trees (§6), kept up to date one change at a time and compared on every commit of the seeded random histories with a check from scratch. A repeated id is an error (W5); the fold still lets the dot with the first path stand for it, so one build reports every problem.
- [x] Commit messages: normalisation, grammar, trailers and classification (§7). A rejected message says why, in plain words.
- [x] Rules for all commits, editorial commits and review trailers (§8.1–8.3). On the 44 commits the sandbox then had, they find only Phase 1's deliberate mistake, `7f5ac83` (R4).
- [x] Rules for `HEAD` (§8.4), including the route check over what `src/app/` and `public/` serve. A test compares its list of Next.js's metadata files with Next.js's own. The rule for the overrides file (H1) is built with overrides in Step 4.2.
- [x] Error records and their one renderer (see [engineering ground rules](#engineering-ground-rules)). Every record's wording lives in `problems.ts`, except that C1 words each schema issue beside the schema, in `src/lib/content/check.ts`, which knows Zod's issues (Step 4.2).

**Step 4.2: Overrides and content at `HEAD`**

- [x] Overrides (§9), including a missing file meaning none, holding the snapshot at an overridden commit that is not well-formed (§12.4) and a fixture test of taking a dot off the site (§9.2). With them, H1: the overrides file satisfies O1–O4, which now also fix the file's form. An overridden `HEAD` needs no rule, because no override can name the commit that holds it (see the friction log). Seeded random histories end with an overrides file, and the check from scratch holds the snapshot where it says.
- [x] The content schema checked at `HEAD` (ARCHITECTURE.md §14.2), so hand-written dots are checked long before pages exist: C1, the first content rule (§15.3), in `src/lib/content/`. Every sandbox dot passed it, so none needed a `revise:`.

**Step 4.3: The gates**

- [x] `scripts/dot.ts` with `bun dot check`, and a `dot` script in `package.json`. It checks the history rules and the content rules through one function, `checkChain` in `src/lib/check.ts`, which the hooks and, from Phase 7, the build also use.
- [x] `bun run check` runs `bun dot check` on the whole chain, so CI enforces the rules from now on.
- [x] Hooks: `pre-push` blocks; `post-commit` and `post-rewrite` report rule problems. Findings join the report in Phase 5.
- [x] The debug switch (see [engineering ground rules](#engineering-ground-rules)): `bun dot check --debug` prints each Git process and how long each stage took.
- [x] The coverage test: it reads every rule id from VERSION_CONTROL.md and fails if any rule has no test named after it. It reads test names with TypeScript's parser, and requires one test that accepts and one that rejects for every rule, including any the code reports from ARCHITECTURE.md, such as C1. It also checks that each rule's record cites the section that states it.

Done when:

- [x] Every rule has at least one test that accepts and one that rejects.
- [x] The sandbox's history passes, with Phase 1's deliberate mistake fixed by an override.
- [x] `pre-push` blocks a bad commit.
- [x] `post-commit` reports a bad commit after `commit`, `commit --amend`, `cherry-pick` and `revert`. During a rebase it stays quiet and `post-rewrite` reports once.
- [x] A bad commit pushed with `--no-verify` fails CI.

### Check-up after Phase 4

Before Phase 5, seven reviews read everything built so far: the history reader, the rules, the gates, the tests, the docs, the tooling and readiness for Phase 5. Each finding was fixed at the level of the principle behind it (2026-12-06):

- [x] Parse limits nesting to 32 levels and finds repeated keys in one pass, so Bun and Node accept the same files and no frontmatter can stall a build. The overrides file is read within the same limits, and a test runs `bun dot check`, built for Node, beside Bun (VERSION_CONTROL.md §5, §19).
- [x] Tree entry modes are read as Git reads them (VERSION_CONTROL.md §5).
- [x] A `Checked:` or `Defer:` line in a maintenance commit is rejected, like a `Dot:` line (VERSION_CONTROL.md §7.4).
- [x] H2 fails on anything else that could serve an address, and a test allows `next.config.ts` only options that leave addresses alone (VERSION_CONTROL.md §8.4).
- [x] Edges are keyed so that no quote can make two different edges look the same.
- [x] An overrides file that cannot be read applies no entry. The code already worked so; the spec now says it (VERSION_CONTROL.md §9.1).
- [x] `pre-push` stops on a line it cannot read, and the object reader rejects every waiting read when Git answers out of turn.
- [x] The hooks run from the tracked folder `.githooks/`, so every clone and worktree has them, and husky is gone. The pre-commit formatter's pattern leaves out `dots/`, so it never stashes or restores a dot (VERSION_CONTROL.md P5).
- [x] The build runs `bun dot check` before `next build`, so Vercel refuses what CI refuses. Until Phase 7 adds the unshallow fallback, a shallow clone fails the build.
- [x] The history engine imports nothing from the rest of the project, and the content schema takes the id pattern and whitespace from history.
- [x] Every message shows a name that is not UTF-8 as `\xNN`.
- [x] The coverage test checks that each rule's rejecting test expects that rule's problem and each accepting test expects something, and that every id the documents mention is defined. New tests close each gap a mutation run found.
- [x] The engineering rules moved to ARCHITECTURE.md §18.4, and the docs were corrected where they had drifted.

What it found for Phase 5 is Step 5.0 below; smaller items are in the friction log, each moved to a phase.

#### Left from the check-up

Needs the author:

- [x] Set aside by the author on 2026-12-06: that Vercel refuses a bad commit and runs the `build` script, not plain `next build`. Phase 7's "done when" proves both, because its failures must fail the build on Vercel too.
- [x] Set aside by the author on 2026-12-06: the two settings of the repository setup checklist that no record shows, email on failed builds, and squash merging and merge commits off. Phase 10 works through the checklist for the real repo.
- [x] The stack no longer lists "selected fumadocs-core 16 helpers": nothing used or planned them once fumadocs-mdx was ruled out (ARCHITECTURE.md §14.1, §20.2).

Smaller fixes, done on 2026-12-06:

- [x] `bun dot check` says it checked `HEAD`, and that changes not yet committed are not checked.
- [x] Parse rejects a number that would be read as another value, such as `0.1e-400`, which became `0`, and tags of every kind, so that `!!float 1` fails clearly and the YAML library's own reading of tags never decides which files parse. Both were decided with the author and make a new reading of history (VERSION_CONTROL.md §5).
- [x] Hook tests for `git merge`, `rebase --apply`, a rebase that stops for a conflict and is continued, and a commit and the CLI from a folder inside the repository. `rebase --apply` turned out to report once, through `post-rewrite`, and the spec now says so (VERSION_CONTROL.md A8, §14.2).
- [x] A test follows a `continues` loop through an id that two dots share as each comes and goes, and the check from scratch agrees at every commit (W5 with W8).
- [x] Under planted hostile personal Git settings, test repositories give the same SHAs and `bun dot check`, run in an ordinary user's environment, gives the same verdict.
- [x] The metadata test compares the address Next.js's own functions give each metadata file at the root, in route groups and in slots, suffix included. Robots, the manifest and the favicon in a route group are not metadata, as Next.js reads them.
- [x] A test checks histories of 250 and 1,000 commits over the same dots: four times the commits must take less than eight times as long. It measures about 2.5 times.
- [x] Stale text corrected in ARCHITECTURE.md §14.1, §17 and §18.2 and VERSION_CONTROL.md §19.
- [x] A line in plain words under each family of rules in VERSION_CONTROL.md §8–12.
- [x] Nits: CI stops a run after 15 minutes. `.gitattributes` stores SVG assets with LF and every other asset byte for byte, so `core.autocrlf` cannot alter a binary asset it takes for text, and a test confirms it (VERSION_CONTROL.md P4).

## Phase 5: Moments, findings and speed

**Goal:** the public history and the review queue, fast enough for every commit, with review commits tried by hand. **Size:** large, in five steps. **Spec:** VERSION_CONTROL.md §10–13, §17.

**Step 5.0: Settle the spec**

The check-up found questions that §10–13 and §17 left open. Each is answered in the spec, at the level of a principle, before any code depends on it (2026-12-06):

- [x] `since` is the start of the current unbroken run in which `rel` differs from the baseline, as `start(e)` is for edges, so a change that is reverted and later made again dates from the second time (§11.3).
- [x] A report about particular commits calls a finding new when its `since` lies among them: `post-commit` the commit just made, `post-rewrite` the commits a rebase rewrote. `bun dot check` and the build give totals (§11.3, §14).
- [x] One pass confirms that every commit on the chain is present, whatever the caches hold, and `Facts` gains the commit's tree. T2 and T7 are restated: a cache can spare a read, never change a verdict (§12.2, §17).
- [x] The fold and the build never read the clock, and count findings with a deferral on record. Only `bun dot status` and the reports after a commit compare dates with today, which `--today` or `DOT_TODAY` sets for tests (§11.3, §14).
- [x] Word diffs are kept out of the fold, every check and `history.json`: the step that writes `history.json` writes each moment's diffs to a file of their own beside it (§10).
- [x] Deferrals: the state is the test, so a return to the deferred state brings the deferral back, and only an editorial commit, after overrides, defers. A `revise` can defer too (§11.3).
- [x] The outcomes of a review are F1–F8, and every guarantee and outcome has a test named after it that expects something (§11.3, ARCHITECTURE.md §18.4).
- [x] §10 and §11.3 fix what moments and findings hold and their order; the rest of `History` waits for the pages. Order is chain order throughout, and "last revisited" is the last moment in chain order (§10).
- [x] Edges count their quotes as the set they normalise to, so rewrapping a quote is not a new baseline, and G6 does not check it again. Removing an edge and adding it back still starts afresh, as T12 says. A quote that has gone is requoted, not checked (F1, K3) (§5, §11.1, ARCHITECTURE.md §20.1).
- [x] A finding records its baseline and `since` with whether each made a moment, and any commit can remove an edge or change its quotes (§11.3).
- [x] A dependant that is itself withdrawn keeps its findings, marked and left out of the counts. `withdrawn` applies to `continues` as well as `assumes` (§11.3, ARCHITECTURE.md §8.1).
- [x] The reports after a commit print new findings and the numbers outstanding and deferred, or nothing about findings, and name the commits in their window that change dots without being writing. Findings never change an exit code (§14, §14.2).
- [x] Moments, findings and `history.json` come only from a chain that keeps every rule (§10), and §12.5 counts a target with many dependants.
- [x] T3 promises only that every commit is well-formed, and T1 is a partition by how each commit is read after overrides (§17).
- [x] Each cache file records a fingerprint of the readers that filled it, so a change to `Reading` or `Facts` can never load stale values. Each reading names the pinned `diff` as well as `yaml` (§13).
- [x] `post-commit` meets its one-second target by making the check cheaper, never by checking less. Go-live makes the trailers, K1–K4 and every other rule permanent, while `rel`, `since` and the shapes of moments and findings stay cheap to change (§14.2, §18).

**Step 5.1: Moments**

- [x] Moments: field changes, word diffs with the `diff` package, asset changes and versions (§10). `diff` 9.0.0 is pinned exactly, and a new reading names it (§13).
- [x] `history.json` written to `.generated/`, which `.gitignore` lists, with each moment's word diffs in a file of their own beside it, and only for a chain that keeps every rule (§10). `writeHistory` writes them, and removes them for a chain that breaks a rule; Phase 7's `scripts/build.ts` runs it.

**Step 5.2: Findings**

- [x] Findings: baselines, what each dependant relies on, `since`, withdrawal and deferrals (§11). They go into `history.json`, and each outcome, F1–F8, has a test named after it, which the coverage test requires.
- [x] `bun dot check` prints the numbers of findings outstanding and with a deferral on record, and nothing about findings when there are none (§14).
- [x] `post-commit` and `post-rewrite` also report the findings new in their window, the numbers outstanding and deferred, and the commits in their window that change dots without being writing (§14.2). `--today` and `DOT_TODAY` set the date.
- [x] Seeded random histories also make writing commits, with edges, quotes, `Checked:` and `Defer:`, and an independent oracle applies §11 literally at every commit to check the findings. A separate generator makes them, so that every commit keeps every rule; the first generator keeps exploring broken trees.

**Step 5.3: Speed**

- [x] A synthetic-repository generator, `scripts/synthetic.ts`: a plain script whose history passes every rule, in the mix of Phase 2, with edges, quotes, `Checked:` and `Defer:`, bundles, moves and withdrawn dots. It came first, so that extraction was timed before any cache existed (4.2 s and 1.6 s; VERSION_CONTROL.md §19).
- [x] Blob and fact caches under `.next/cache/dot/`, each file recording the readers' fingerprint and a digest of its entries (§13). The walk takes parents from the fact cache, and one pass confirms that every commit on the chain is present (§12.2). `Facts` hold the commit's tree, which is the reading added for it.
- [x] A test fingerprints what parse, normalisation, edge extraction and facts return on fixed inputs and compares it with the newest reading, so that changing a reader, not only a package, needs a new `PARSER_VERSION` (see the friction log).
- [x] `git cat-file --batch-command --buffer` timed against `--batch` on it. It gave no gain through the object reader, so §12.1 keeps `--batch` (see the friction log).
- [x] Full and incremental extraction timed on it, on this laptop, by `scripts/timings.ts`. Timings are recorded in §19, not pass-or-fail, except one: `post-commit` must finish in under a second with warm caches (ARCHITECTURE.md §17.2). It takes about a third.
- [x] The test suite stays quick as it grows: a helper commit starts two Git processes, not four, the oracle asks Git once about each commit's tree, and each seeded history is built once by the tests that only read it. The suite took 52.7 s and now takes about 44 s, with 29 more tests (see the friction log).

**Step 5.4: Reviews by hand**

In the sandbox, with hand-written messages, before the CLI fixes their format in code:

The trials ran on 2026-12-06 on a throwaway branch of the sandbox clone, with a scratch script that lists the findings at `HEAD`, because `bun dot check` only counts them (`bun dot status` is Phase 6). Nothing was pushed, and the branch is deleted.

- [x] Change a dot that another assumes and see the finding. Revising `writing-to-think` raised a finding for a new dot that assumes it without a quote and for the dot that continues it, and none for `writes-and-write-nots`, which quotes a sentence the revision left alone (§11.2).
- [x] A `revisit:` with `Checked:`, and another with `Defer:`. `Checked:` cleared the finding of the dependant it named and no other (F1). `Defer:` kept the finding on record, and the reports hid it until its date and showed it after (F5). A further change to the target set the deferral aside, and putting the text back brought it back. It also cleared the other dependant's finding (F7).
- [x] Change a quoted passage so the quote no longer matches. The dependant got a finding. `Checked:` on it was refused, by `bun dot check`, `post-commit` and `pre-push` alike (K3), and the fix it printed said to requote. Revising the dependant to quote the new wording ended the finding and began a new baseline (F4).
- [x] Abandon a dot that another assumes and see its finding marked withdrawn. All three findings on it were marked, whether the edge assumes with a quote, assumes without one or continues. Only the one that had no earlier finding was reported as new. Abandoning a dependant kept its finding, marked and out of the counts, and taking the dependant up again brought it back with its age (F8).

Done when:

- [x] Every question in Step 5.0 is answered in the spec.
- [x] Each review written by hand in Step 5.4 gives the finding, or clears it, as §11 says.
- [x] Every outcome in §11.3, F1–F8, has a test named after it, which the coverage test requires.
- [x] Every guarantee in §17 has a test named after it, and the coverage test checks guarantees and outcomes as well as rules. They are in `tests/history/guarantees.test.ts`, except T7 in `cache.test.ts` and T13's precondition in `next-config.test.ts`. Each measures the guarantee on seeded histories that Git has confirmed, without the code that gives it, and fails when the code is broken so that it does not hold. T9 is tested for `pre-push`; the CLI half is in `tests/scripts/agreement.test.ts` (Phase 6).
- [x] Timings are recorded in VERSION_CONTROL.md §19 and `post-commit` meets its target.
- [x] The friction log has been read through again (2026-12-06). Every item is fixed in the spec, moved into a phase's work that names it, or left with its reason. It found one more, on H2, moved to Phase 7.

## Phase 6: The CLI

**Goal:** daily writing without typing commit messages by hand. **Size:** medium. **Spec:** ARCHITECTURE.md §18.2, VERSION_CONTROL.md §14.1.

Work:

- [x] `bun dot new [--question] [--continues <id>]`: proposes an id from the title and refuses any id ever used. It also takes `--note --source`, and commits a dot the author wrote by hand, a file or a bundle, with `--id` (ARCHITECTURE.md §18.2). It started with the routine `bun outdated`, which offered only the two majors already put off.
- [x] `bun dot revise <id>`: asks for the reason and offers `Checked:` for the dot's findings. It stages the named dots as they are in the working tree, a bundle's assets included, and takes several ids for one moment, `--checked` and `--defer`.
- [x] `bun dot revisit <id>`, with the same `--checked` and `--defer`.
- [x] `bun dot review [<id>]`: findings grouped by changed dot, or every finding for one dependant; for each, still holds, defer or open the dot to revise. Each answer is a commit; without a terminal it shows the changes, and `--checked`/`--defer` record a decision for a finding the dot has.
- [x] `bun dot status`: findings, due deferrals and open questions; `--all` includes deferred findings.
- [x] `bun dot find <query>`: a basic search of titles and current text that prints ready-to-paste links. The full query language comes after the MVP.
- [x] Every committing command checks the exact commit first and commits the checked message verbatim. Built once, in `commitChecked` (VERSION_CONTROL.md §14.1), and used by `new`, `revise`, `revisit` and `review`.
- [x] Every rule's fix says how to correct a published commit as well as one not yet pushed (see the friction log). A fix says what to change, and each commit in a report also says what to do if it is already pushed, which follows from the rule, so no fix repeats it (VERSION_CONTROL.md §14.2).
- [x] `--help` works for every command, and running outside a repository says so plainly (see the friction log). Each command declares its own usage, which the dispatcher prints.

Done when:

- [x] Every command is tested against fixture repositories, using flags rather than prompts. What a person is asked at a terminal is tested in-process with scripted answers and a stand-in editor.
- [x] For every committing command and for `pre-push`, the verdict equals the build's on the same fixture, including partly staged files, `commit -a` and amends (`tests/scripts/agreement.test.ts`, the CLI half of T9).
- [x] A week of writing in the sandbox without typing a commit message by hand. Claude simulated it for the author (2026-12-06), so it is not yet a week of the author's own writing; Phase 9 is that. It ran on a throwaway local branch of the sandbox's dots, never pushed and deleted afterwards, with each commit dated across 7 to 13 December (`GIT_AUTHOR_DATE`, `GIT_COMMITTER_DATE` and `DOT_TODAY`) so that a deferral could fall due. Twenty commits, every one made by the CLI: seven new dots (three thoughts, one of them a bundle with an image, a question and three notes, one of them hand-written with a quoted `assumes` and committed with `new --id`), nine revisions and four revisits. It went through what a week brings: a dot others rely on revised twice, once leaving their quotes alone and once removing a quoted sentence; a finding checked, one deferred until it fell due on the day and then answered by resolving the question; two dots revised in one moment; a dot retired while another continued it, and the dependant moved off it; `review` and `new` driven in a real terminal (through `expect`, with a stand-in editor). The refusals read well: an unchanged `revise` (R2, R3), one with no reason (R4), a used id, a `continues` that is not a dot (W7, with the file kept and the command to commit it once fixed), an unknown id, and `--checked` for a quote that no longer matches (K3, which says to requote instead). `status` took 0.09 s and a committing command, with its hook, 0.4 s on 90 commits. Every commit passed `bun dot check`, and `bun run check` passed on the branch with 14 dots. What it found went to the friction log: bun's own lines around every command (fixed), a line that said nothing about an abandoned dot (fixed), and four things left for later.

## Phase 7: First pages live

**Goal:** every dot on a public page, deployed from the sandbox on every push. **Size:** medium. **Spec:** ARCHITECTURE.md §2.6, §8.4, §14–16; VERSION_CONTROL.md §15.

Work:

- [x] `scripts/build.ts` and `scripts/dev.ts`: history runs before Next.js and, in development, again whenever `HEAD` moves (VERSION_CONTROL.md §15.3). The build reaches its verdict through `checkChain`, as `bun dot check` does, then writes `.generated/`: `history.json` with `writeHistory`, and `content/`, each dot as `parse` read it and each bundle file as committed, which is all the pages read, so the site shows exactly what was checked. A history that breaks a rule writes nothing and removes what an earlier run wrote. The `build` and `dev` scripts use them, and run Next.js on the Node `package.json` names. Tests run the real build on a copy of the site in a repository of their own (`tests/site/build.test.ts`).
- [x] The route behaviour VERSION_CONTROL.md §19 records against Next.js 16.4.6 is checked again on the version in use, 16.5.0: all of it held, on a throwaway site and on the real one, and §19 records it. The two claims that need a Vercel preview wait for a push (see "Done when").
- [x] The build log prints the findings totals: the verdict `bun dot check` prints comes first.
- [x] The unshallow fallback from Phase 2, with the owner and repository taken from the build environment (`VERCEL_GIT_REPO_OWNER` and `VERCEL_GIT_REPO_SLUG`), and `DOT_NO_UNSHALLOW` to switch it off so that a preview can show what a shallow clone does. Tested against local shallow clones (`tests/site/unshallow.test.ts`); the Vercel half is in "Done when".
- [x] The Node version the build runs on is pinned, and `@types/node` matches it (see the friction log). `package.json` names the line, `engines.node` is `26.x`, which is what Vercel runs by default and Node's current long-term support line; Vercel reads it, CI is told to read it (`actions/setup-node` with `node-version-file`) and `@types/node` is 26.6.11, with a test that keeps the three in step. `bun outdated` offered nothing else, and each pinned Action was already the newest release.
- [x] Route types left by `next dev` no longer break `typecheck` after switching branches (see the friction log): `typecheck` clears `.next/dev/types` and makes the types again.
- [x] Bodies compiled with `@mdx-js/mdx` after `parse` splits off the frontmatter (ARCHITECTURE.md §14.1). Error positions count from the top of the dot's file, not from the start of its body: `parse` says which line the body starts on (a new reading), and the content rules, and the compiler's errors, use it.
- [x] In development the content schema also checks the working tree, and a dot that is not committed yet still renders, on its first request (see the friction log). Pages read the working tree and check each dot as the build would, so a broken one is an error naming the rule. A dot added while the server runs needed two requests for addresses no dot can have, which `scripts/dev.ts` makes, before Next.js listed it; a dot or bundle written during a run rendered on its first request.
- [x] Decide whether `next dev` may write `AGENTS.md` to the repository root (see the friction log). It may not: nothing writes into the repository while the site runs, so `agentRules` and `experimental.agentUpgrade` are off, with a test. An agent file, if one is wanted, is written by hand.
- [x] MDX restrictions: no imports, exports or computation; props are plain data (C3, ARCHITECTURE.md §15.3). C3 also rejects a body that is not valid MDX and any component the site does not have, since both would fail the build and the check must find what the build does. Positions are counted from the top of the dot's file. What each body uses is kept by its text's SHA (`bodies.json`), so a check reads only the bodies that changed: on the synthetic history of 3,650 dots the content rules took 0.25 s cold and 9 ms warm, and `post-commit` still takes about 0.36 s.
- [x] Body links must point to dots that exist at `HEAD` (C2), and to files that exist in the bundle they name, which includes a relative address in a bundle (see the friction log).
- [x] The coverage test also checks the content rules C1–C3: each is in `RULES`, so each needs a test that accepts and one that rejects.
- [x] Turn off Cache Components and Partial Prefetching in `next.config.ts`, with a test. Every dynamic route sets `dynamicParams = false` and every route handler is prerendered (ARCHITECTURE.md §14.1): the prerender manifest gives both `fallback: false`, and lists only the dots' pages and bundle files.
- [x] H2 refuses any top-level dynamic route but `[id]`, such as `src/app/[slug]/` or `src/app/[...rest]/`, which it read as safe because the folder's name is not id-like (VERSION_CONTROL.md §8.4, and see the friction log), with the test that accepts and the one that rejects.
- [x] A dot with no text renders its title and does not fail the build (see the friction log). It did already, and `tests/site/build.test.ts` now holds it there.
- [x] `/<id>` showing the title and body of a dot in any folder, and bundle assets at `/<id>/<path>`. Dates, "last revisited" among them, arrive with the full dot page in Step 8.1 and come from `history.json`, never from an MDX hook.
- [x] Decide whether bundle images use plain Markdown or a component (ARCHITECTURE.md §2.6), and bring the sandbox dots in line. Plain Markdown: a component is for what Markdown cannot say, and `two-paths` already writes `![…](sketch.svg)`. The build resolves a dot's relative asset paths to `/<id>/<path>`, in Markdown and in the `src` or `href` of an element, since on the page `/two-paths` a browser would resolve `sketch.svg` to `/sketch.svg` (see the friction log); one that names no file fails C2.
- [x] Any component the friction log asked for, each committed before any dot uses it. It asked for none, and `src/mdx/components.ts` is empty: C3 rejects a component the site does not have, so one is added when a dot needs it.

Done when:

- [x] Every sandbox dot renders at `/<id>`: all seven answered 200 under `next start`, `morning-pages` at `/morning-pages` and not at its folder's `/habits/morning-pages`, `two-paths` with its sketch at `/two-paths/sketch.svg`.
- [x] The site builds with no dots at all (`tests/site/build.test.ts`).
- [x] An unknown id or asset path is a 404: `/no-such-dot`, `/two-paths/missing.svg` and `/Two-Paths` gave 404 and `/two-paths/` a 308 to `/two-paths`, with no code running, since both dynamic routes have `fallback: false`.
- [x] Invalid frontmatter, a broken link and disallowed MDX each fail the build with a clear message, locally and on Vercel. Locally done (`tests/site/build.test.ts` runs the build on each and finds the rule, the file and the line); on Vercel done (2026-12-07): each of the three previews stopped at `bun run build` with its rule and file, and the line for the two that are in a body.
- [x] A preview with deep cloning switched off still gets full history through the fallback, and a shallow clone with the fallback disabled fails clearly. The first on Vercel (2026-12-08): with `VERCEL_DEEP_CLONE` removed from Preview, `try/shallow` built and deployed, which a shallow clone cannot. The second was not tried on Vercel, by the author's choice; `tests/site/unshallow.test.ts` and `tests/site/build.test.ts` cover it.
- [x] A commit pushed past the hook to a throwaway branch (`git push --no-verify`) fails its preview, which shows that Vercel runs the `build` script and refuses what CI refuses. The author makes this push: the permission system stops Claude from making it. Done 2026-12-07 with three branches, each one dot file away from `main`: all failed their previews and CI, while `main` passed both and deployed pages that only the `build` script can write.

From here on, every step ends deployed.

## Phase 8: The MVP site

**Goal:** every page the first release needs, in one calm visual language. **Size:** large, in three steps, each deployed. **Spec:** ARCHITECTURE.md §1.1, §4.2, §8.6, §13.

**Step 8.1: Design and the dot page**

Investigations (ARCHITECTURE.md §4.2) are in the first release because the homepage is built around them. A throwaway prototype on 2026-12-11 confirmed on real commits that a revision adding only the question passes every rule, shows as a field change and raises no finding, that the CLI needs no new option and that the membership rule holds on random histories. The field and the one function for membership are in (2026-12-11).

- [x] Add `investigates` to the schema for every kind, not blank, with a test that accepts and one that rejects. Update ARCHITECTURE.md §2.2 and §14.2 in the same commit. The sandbox dots can use it only after this.
- [x] One function that works out every investigation's members, which every page and command reads. It reads edges with the history's own reader, and ends on a cycle or a missing target, which an uncommitted working tree can hold although no commit can. Its tests cover each row of the table in §4.2 and compare it with a second, simple version on seeded random graphs.
- [x] Give sandbox dots at least two questions, with a fork and a dot that continues both, so that the design has real data. There are three, one inside another, so ten dots make thirteen entries on a homepage that lists each investigation with its dots: the design has to settle how a dot that is in several shows. Three findings are open and one has been checked off.
- [x] Redo the sandbox's dots as one cohesive set to design and test on (2026-12-12). The sandbox's history was started again (2026-12-12): one baseline commit of the code and docs with no dots and no overrides, then the new set written on top, and force pushed to `main`. The first run's 137 commits, with its ten dots, Phase 1's deliberate mistake and its override, are kept on the branch `archive/first-run`, and every record in these documents of a SHA, a count or a dot from before that date describes that branch, not `main`. The new set is 39 dots in 107 commits, 105 of them made by the CLI and two by plain git (the baseline and one move), dated across 2026 (12 January to 10 December) with `GIT_*_DATE` and `DOT_TODAY`, so it is a simulation, not the author's own writing. It is a year of notes on thinking, writing, taste and starting: four named investigations (one nested in another, four dots in two or three of them), two groups of `continues` with no name, and ten dots in none. It has every kind and status, confidence set, changed and removed, three bundles (two revised by their image alone), folders and a move, a dot born long before its first commit, one with no text and one about 360 words long with headings, a list and a quote, a long title with a colon, a quote and a number sign, a retitle and a renamed investigation, a mutual `assumes`, and `continues` with a quote. Findings: 16 outstanding, with a quoted `assumes` that stayed quiet and another whose quote vanished, a `continues` with a quote, a target abandoned (both types), a dependant abandoned, a deferral that is due and one still to come, a finding that went away when its target returned to the baseline, one answered by a revision, one by a `Checked:` and one by dropping the edge. The commit script is kept outside the repository, in `~/Documents/dot-sandbox-writing/`, because writing never crosses into code (Principle 9).
- [x] Design how an investigation looks, tried on a mock-up first (2026-12-11): ARCHITECTURE.md §13.2 and §13.3 say how it is drawn, nested ones included, how it works on a phone and from the keyboard, and that a dot page names its investigations. Working without JavaScript is not a design goal.
- [x] Make `continues` permanent (VERSION_CONTROL.md G7), decided while no real writing exists (2026-12-11).
- [x] Show which dot continues which inside a group, forks included, at 375 pixels wide too (2026-12-12). Tried on the mock-up against the 39 redone dots as three ways (the shared line, words under each name, a tree); the author left the choice to Claude, which took the tree: it is the only one that shows a fork, a merge and a nested question hanging from the dot it continues. §13.2 now says how it is drawn, at phone width too. The mock-up is the evidence for it, not code: the page that draws it is Step 8.3.
- [x] Design before pages: type, spacing and colour decided once, in ARCHITECTURE.md §13.6 (2026-12-12). The site is white only, with no dark theme, at the author's word. Done in code (2026-12-12): Newsreader and Geist Mono are served from `src/fonts/` with `next/font/local` (latin only, with their licences beside them) in place of `next/font/google`, and the tokens are in `src/app/globals.css`. The files are outside `src/app/` because H2 refuses any folder there but `-` and `[id]`, since a folder named `fonts` could serve `/fonts`, an address a dot could have.
- [x] Titles and source addresses are checked for what the page will show: one line, no control characters (see the friction log).
- [x] Decide which day a commit is on, and make `status` and `review` agree with it (2026-12-12): the committer's own day, from the offset the commit records, so a morning at +11:00 is not the night before. It is `Moment.day` in `history.json`, the facts hold `committedOffset`, and pages and the feed read `day` and never work a date out themselves. `born` and a deferral's date are typed as the author's own day, and the CLI takes today from the local date, so all of them agree.
- [x] Settle the shape pages read `history.json` and the diffs in, with their one reader (2026-12-12, REVIEW.md Step 3.2): `readHistory` and `readDiffs` beside the writer, reached by pages as `site().history()` and `site().diffs(sha)`, refusing plainly where the build has not run, where its reading is not the running code's and for a name that is not a full SHA. `At` holds its commit's time and day, so a finding's age needs no lookup, and `status` and `review` use it. No second date for abandonment. A feed item's title uses the dots' titles at `HEAD`, a default the author can change (§13.5).
- [x] The full dot page (2026-12-12): kind and status (an abandoned dot boxed), confidence, born and last-revisited days, the investigations it is in and the one it starts, history newest first with reasons, field, asset and path changes and the words that changed (each in a `<details>`, each moment at `#v-<sha>`), relationships in both directions with their quotes, and a quiet mark for what it relies on that has changed. What it shows is worked out in `src/lib/site/dot-page.ts` and drawn by `src/components/`; `tests/site/dot-page.test.ts` holds it. Looked at on the 39 sandbox dots at 1280 and 375 pixels wide, with no sideways scroll. An absent `status` shows as the kind's own (`open` or `held`), not "none".
- [x] Backlinks: what continues, assumes and references each dot, resolved from `HEAD` without the search index (2026-12-12). The build writes each dot's frontmatter and the dots its body links to (`linkedDots`) into `index.json`, and a page reads backlinks from that; "referenced" is a link to another dot's page, not to a file in its bundle or to itself.
- [x] Ids of dots taken off the site shown as plain text. The build test takes a dot off through an override (§9.2) and checks that the page of the dot it was born with names it as text, with no link, and that it has no page of its own.
- [x] Headings in order: the page's title is its one `h1`, and a body's own headings sit a level lower (`src/components/writing.tsx`). A diff of a long dot shows only the words that changed with 12 words around them (`src/lib/site/excerpt.ts`).

**Step 8.2: Timeline and moments**

- [x] `/-/timeline` and `/-/moment/<sha>` (§13.4, 2026-12-12). The timeline lists every moment newest first by commit time, grouped by month; a moment's page gives its reason, what it looked at again or put off, and for each dot its field, asset and path changes and the words that changed. A dot taken off the site is its id as plain text and nothing more. Each moment in a dot's history links to its page. The model is `src/lib/site/moment-pages.ts`, held by `tests/site/moment-pages.test.ts`; the build test checks that both pages are prerendered. Looked at on the sandbox at 1280 and 375 pixels wide.

**Step 8.3: Homepage and feed**

- [x] The homepage (2026-12-12), from `src/lib/site/home.ts` (the model, held by `tests/site/home.test.ts`) and `src/components/home.tsx`: the latest revise in detail with its words, then the groups, then the dots on their own, then the eight most recent moments. Groups are most recently changed first; each is a tree of what continues what (a dot hangs from the first dot it continues in the group, and says "also continues" for the rest), a group that starts inside another hangs inside it under its name, and a dot is drawn in full once, under the narrowest group holding it, and as a dashed "Also here" box elsewhere. A switch (two radio buttons, no script) draws the same groups as rows over true dates, each opening into its moments. Findings show as "Re-check" on a dot, and the page says how many dots have one. At phone width a fork of three or more, or with a dot below, stands in a column; a tree wider than the screen scrolls within itself. Looked at on the sandbox at 1280 and 375 pixels wide. Wording decided by default: "The latest revision", "Lines of thought", "On their own", "Recent moments"; with nothing written yet the page says so.
- [x] Pointing at or focusing a dot lights what it continues and what continues it and quiets the rest (§13.2, 2026-12-12). It is a small script that stands in the stacks and listens on them (`src/components/moving/field.tsx`), so the stacks are the server's and are sent once.
- [x] The drawings (2026-12-12). The first pages were built from the spec and not from the mock-up the author had reacted to, so they were redrawn from it: a pile of blocks for each dot, with a dithered picture of its words on top; the tree of what continues what; the timeline with a date that can be dragged or played, and rows that open into sheets joined to their days; and a dot's own page as a stage, with the pile that opens by time, the words of each version with what it changed marked, new words that come off the block, and the dots it assumes or is assumed by that can be read in place. ARCHITECTURE.md §13.7 says how each is made and §13.2, §13.3, §13.6 and §20.1 were amended. Eleven places where the mock-up and the spec disagreed were settled by default and are in REVIEW.md for the author to judge. New code: `src/lib/site/` (`cover.ts`, `png.ts`, `pile.ts`, `versions.ts`, `stage.ts`, `days.ts`, and `home.ts` extended), `src/components/` (`pile.tsx`, `drawings.css` and `moving/`); held by `tests/site/drawings.test.ts`. Looked at on the sandbox at 1280 and 375 pixels wide. Not tried: touch (the pile is built to be pressed, and the pointer-only parts have a touch hint), and a screen reader.
- [x] `/feed.xml` (2026-12-12): the latest 50 moments (`FEED_LIMIT`, not final), each with the moment's SHA as its id, its page as the link, the commit time as its date, a title with the dots' titles at `HEAD` (a dot off the site is its id), and the reason, field changes and words that changed as escaped HTML. Written once at build (`force-static`); its links are whole, from `DOT_SITE_URL`, else Vercel's production address, else `http://localhost:3000`, so **set `DOT_SITE_URL` in Vercel before go-live**. Every page names it in `<head>` (`alternates`), and page titles read `<title> · [dot]`. Read back as XML on the sandbox: 50 items. Not yet tried in a feed reader (see "Done when").

**Step 8.4: Covers from pictures**

A dot can give a photograph for the top of its blocks, one for each version, brought in by `bun dot revise <id> --cover <path-or-address>`, dithered by the site and stored as a small WebP in its bundle, with nothing hosted anywhere else (ARCHITECTURE.md §13.8). Decided on 2026-12-12 from trials on one photograph, drawn on the real tilted face and measured; every choice in it is the author's or is listed in REVIEW.md for the author to judge. It is written into the specs and not yet built. What the trials found: a 160 pixel WebP at quality 80 is 2.6 kB (a PNG of it is 51 kB); five looks hold up (the 8×8 and 4×4 dithers, halftone, hatching, a hard threshold), with halftone failing below 84 pixels; a second ink adds 0.3 kB to a cover; a colour for each pixel is nearly six times the weight and looks dull; and the one risk that is not visible, that a lossy picture decodes a little differently between decoders, is held by decoding only in the build with `sharp` pinned. The first thing it turned up is in the friction log: a cover is an asset, and an asset raises findings.

Work, in this order, each step leaving the build working:

- [x] The spec (2026-12-12): ARCHITECTURE.md §2.2, §2.6, §13.7, §13.8, §14.2, §15.3, §16.1, §18.1, §18.2, §19 and §20.1, and VERSION_CONTROL.md §5, §11.2 and §20. No code, and no new rule id yet: the content rule is numbered when it is built, since the coverage test asks for a test that accepts and one that rejects for every id.
- [ ] Add `sharp` as a dependency of its own, pinned as the others are. It is in `node_modules` now only because Next.js brings it. Check that a Vercel build runs it and that `bun run check` still passes.
- [ ] Add `cover` to the content schema (`src/lib/content/frontmatter.ts`) and §14.2 in the same commit, with a test that accepts and one that rejects.
- [ ] The content rule: a dot has `cover` exactly when its bundle has `cover.webp`, and the file is a WebP, square, at most 256 pixels across and at most 16 kB, read from its header. Give it a number in §15.3 and add it to `RULES` with C1 to C3, so the coverage test asks for its two tests.
- [ ] Leave `cover.webp` out of `rel` (`src/lib/history/reviews.ts`, VERSION_CONTROL.md §11.2), with a new reading (`version.ts`), the review oracle (`tests/helpers/review-oracle.ts`) brought to agree, and seeded histories that include covers. Tests: a cover added, changed or removed raises no finding on a dependant, and a change to any other asset still does.
- [ ] Draw it. `coverOf` takes its darkness from the words' tiles or from a picture. Five looks, the accent, paler for an abandoned dot, and the halftone fallback below 84 pixels, as pure functions. Tests: a golden picture for each look at 34, 106 and 116 pixels, every look different from the rest, a drawing that repeats exactly, and the fallback.
- [ ] A test that decodes a small fixed WebP and expects fixed pixels, so that a change of decoder fails a test.
- [ ] The build reads each version's `cover.webp` by blob SHA, draws it and caches it by the blob, the look, the accent, the size, whether the dot is abandoned and the version of the drawing code (§15.4). Each version has its own cover, and one with none draws its words. Test on a history where a dot gains, changes and gives up a cover, and one that shows the build reads no address a dot names, `from` included.
- [ ] The CLI (§18.2): `revise --cover` from a path and from an address, the menu with its table and contact sheet, `--look`, `--accent`, `--focus`, `--invert`, `--contrast`, `--look` alone and `--cover none`. Tests: both sources (the address a server on `localhost`, never the real network), refusing another scheme, a file over 25 MB, something that is not an image and no terminal without `--look`; a dot written as a file becoming a bundle in the same commit; nothing committed when the check fails; the reason asked for (R4). Tests draw their own pictures. No photograph goes anywhere in the repository outside `dots/` (Principle 9).
- [ ] Look at it again with pictures that have more mid-tones, and settle halftone, which way hatching runs and how it looks at 34 pixels, and where the words come off a picture cover on a dot's page. Bring §13.8 and REVIEW.md up to what was found.
- [ ] Measure a homepage with picture covers on several dots. It should weigh what it did, since only the drawn PNG is in the page.
- [ ] Give three or four sandbox dots a cover to see it in use: two looks, one with an accent, and one that gains a cover and later gives it up.

Throughout, MDX components are added only when a dot needs one, each committed before the dots that use it.

Done when:

- [x] Every route in §13.1 except search exists (2026-12-12).
- [ ] The feed works in a feed reader. It reads back as XML with 50 items on the sandbox, and has the channel and item parts RSS 2.0 asks for, but no reader has opened it: subscribe to the deployed `/feed.xml` once and note here what the reader shows. `DOT_SITE_URL` must be set in Vercel first.
- [x] A build test shows each group on the homepage with exactly its dots, named or not, in the order of §13.2, the same in both drawings (`tests/site/build.test.ts`; the model's own order is in `tests/site/home.test.ts`).
- [x] Every page type is checked at 375 and 1280 pixels wide, with no sideways scrolling (2026-12-12: the homepage, a dot, the timeline and a moment; the 404 is one short column). A tree wider than the screen scrolls inside itself.
- [x] Keyboard navigation works, text contrast is readable and headings are in order (2026-12-12). Every control is native (a link, a `<summary>` or a radio button) so each is one tab stop in reading order, and the switch shows a ring on its label. Faint and Soft were too light for text (2.5:1 and 4.3:1) and are now `#767676` and `#6b6b6b` (4.5:1 and better; a test holds this). The default 404 followed the reader's dark setting; the site now has its own. Headings run `h1`, `h2`, then `h3` and below on every page. Checked by reading the markup, not with a screen reader.
- [ ] Covers from pictures (Step 8.4) are built: a dot with one builds and its blocks show it, each version its own, and a version before it shows its words. Changing a cover raises no finding and changing another asset still does. `bun run check` passes, and it has been looked at on the sandbox at 1280 and 375 pixels wide.

## Phase 9: Rehearsal

**Goal:** prove the whole system in daily use, then freeze the format. **Size:** at least three weeks of writing.

Work:

- [ ] Write in the sandbox as if it were real, using only the CLI and the site: at least 15 new dots and 3 revisions.
- [ ] Among them, at least two investigations, one with a dot that continues both. Look at whether two names can read alike, and whether a dot joining through a dot above it, with no change of its own, matters.
- [ ] At least one full rebase: change a dot others assume and review every dependant (ARCHITECTURE.md §5.4).
- [ ] At least one deferral that comes due and is then dealt with.
- [ ] Clear the friction log.
- [ ] Read both specs against the code and fix anything that has drifted.
- [ ] Tag the rehearsed commit `rehearsed`.

Done when:

- [ ] Nothing in the friction log concerns the file format, frontmatter, commit format, bundle layout or what components mean.
- [ ] You would be happy for those to be permanent.

The numbers are a floor, not a target; change them if they don't fit how you write.

## Phase 10: Go live

**Goal:** the real repo, written in for real. **Size:** small. Follow the steps in order.

- [ ] Clone `kevinnhou/dot` fresh into a new folder and work from there. The sandbox folder cannot push to the real repo, by design.
- [ ] Copy the code, docs and config from the `rehearsed` tag, leaving out `dots/` and `vcs/` (Principle 9).
- [ ] Compare the copy with the tag: nothing may differ except the missing `dots/` and `vcs/`. Commit it as a few clean commits.
- [ ] `bun install`, then `bun run check` and a full build, which must pass with no dots.
- [ ] Work through the [repository setup checklist](#repository-setup-checklist) for the real repo.
- [ ] Push, and confirm the live site deploys with full history and no dots.
- [ ] Re-commit any sandbox writing worth keeping as fresh `dot:` commits, in dependency order, because a quote is checked against its target when it is written. `born` keeps the original date; revision history stays in the sandbox.
- [ ] Make a backup: a mirror clone somewhere other than GitHub and this laptop. Refresh it regularly, for example monthly.
- [ ] Archive the sandbox.

Done when:

- [ ] The first real dot is live on the site.

## After the MVP

None of this is scheduled. Each feature starts by deciding its open questions from ARCHITECTURE.md §19 and writing the answers into the spec, then gets its own work list, "done when" list and tests. Anything that adds to history does so by addition (VERSION_CONTROL.md §18).

| Feature | Start when | Open decisions to settle first |
| --- | --- | --- |
| Search: `index.json`, the query language, `/-/search`, the full `bun dot find` | Looking things up with the basic `find` gets slow | Query language, retrieval and ranking, index delivery |
| Authoring network: `bun dot network` and `post-commit` hints | You notice connections between dots going missed | Network, suggestions |
| Historical search: `was:` and `why:` | There is enough revision history worth searching | Historical search |
| Graph and visual navigation | There are enough relationships that lists stop showing their shape | Visual interface, further pages |
| Investigation stopping points and lifecycle | An investigation wanders off its question or needs ending | Stopping point, lifecycle |
| Hypotheticals | Provisional lines of reasoning need telling apart from settled ones | Hypotheticals |
| Semantic discovery and topic groups | Word-matching misses things you know are related | Groups, suggestions, analysis execution |
| Reminders and time intentions | Deferrals pass unnoticed | Time intentions |
| Editor integration | Switching to the terminal while writing gets in the way | Editor integration |

## Repository setup checklist

Used in Phase 0 for the sandbox and in Phase 10 for the real repo, so the two cannot drift apart. Any new setting goes here first. The boxes stay empty: the list is a template, and each repository's results are recorded in VERSION_CONTROL.md §19.

GitHub:

- [ ] `main` is protected: no force pushes, no deletion and linear history required (VERSION_CONTROL.md P1, P2).
- [ ] Those rules target `main` only, so other branches, such as spikes and previews, can still be rebased and deleted.
- [ ] Squash merging and merge commits are off. Rebase merging stays on only because GitHub needs one method; it is not used.
- [ ] Check: a force push to `main` is rejected.

GitHub Actions, in `.github/workflows/check.yml`:

- [ ] Runs `bun run check` on every push to any branch. It does not run on pull requests: they are not used, and GitHub would test a temporary merge commit that the rules reject.
- [ ] Checks out the pushed commit with full history (`fetch-depth: 0`).
- [ ] Installs with `bun install --frozen-lockfile`.
- [ ] Has read-only permissions (`permissions: contents: read`), no secrets and no `pull_request_target`.
- [ ] Stops a run after 15 minutes (`timeout-minutes`), so a hung process fails the push quickly.

Vercel:

- [ ] Project connected to the repository, with `main` as the production branch and previews for other branches.
- [ ] Full history: the environment variable `VERCEL_DEEP_CLONE=true` for Production and Preview. The build's unshallow fallback covers any build where it doesn't take effect (VERSION_CONTROL.md §15.2).
- [ ] Build cache on, so `.next/cache/dot/` persists.
- [ ] Email on failed builds.

Local clone:

- [ ] `bun install`, which switches on the Git hooks in `.githooks/`.

## Friction log

Anything awkward noticed while writing or building. Each item is either fixed in the spec or moved into a phase's work.

- **Bundle images point at the wrong address.** `two-paths` shows its sketch with `![…](sketch.svg)`. Its page is `/two-paths`, without a trailing slash, so a browser would look for `/sketch.svg` instead of `/two-paths/sketch.svg`, and `/two-paths/` redirects to `/two-paths` (checked in Phase 2). *Fixed in Phase 7: the compiler resolves relative addresses against the dot's bundle, and the page's image is `/two-paths/sketch.svg`.*
- **Quotes match the source, not the page.** A quote is compared with the dot's source, so a passage containing Markdown such as `*emphasis*` or a link must be quoted with that syntax. *Fixed in the spec: rules compare source text as written (VERSION_CONTROL.md §3 principle 6, ARCHITECTURE.md §3.4).*
- **Retiring a dot had no stated commit type.** It wasn't clear whether a frontmatter-only change such as `status: abandoned` counts as a revision. *Fixed in the spec: retire with a `revise:` whose reason says why, and frontmatter is part of a dot's content (ARCHITECTURE.md §2.7, VERSION_CONTROL.md §5).*
- **Each writing commit repeats things by hand.** The id appears in the filename and the `Dot:` line, the title in the frontmatter and the subject, and a plain revisit needs `git commit --allow-empty`. Easy to mistype. *Fixed in Phase 6: `new`, `revise` and `revisit` write them, and `new` takes the title from the file when the author wrote it first.*
- **Nothing caught the deliberate mistake.** `7f5ac83` is a `revise:` with no reason. *Fixed: Phase 4 rejects it (R4), and `vcs/overrides.json` gives it a message with its reason (Step 4.2).*
- **A new dot is a 404 at first in `next dev`.** In the Phase 2 MDX experiment, a dot created while the dev server was running was a 404 on its first request and rendered from the second. *Fixed in Phase 7: with `dynamicParams = false` the server rebuilds its list of addresses only after a request for one that is not on it, so `scripts/dev.ts` makes two such requests when a dot is added or removed (VERSION_CONTROL.md §19).*
- **`next dev` writes `AGENTS.md`.** Next.js 16.4 adds an `AGENTS.md` for AI coding tools to the repository root whenever the dev server starts. *Fixed in Phase 7: nothing writes into the repository while the site runs, so `agentRules` and `experimental.agentUpgrade` are off in `next.config.ts`.*
- **Stale dev types break `typecheck` after switching branches.** `next dev` writes route types to `.next/dev/types/`, which `tsconfig.json` includes and `next typegen` does not refresh. Back on `main` after the MDX experiment, they still named the spike's routes and `bun run check` failed until the folder was deleted. *Fixed in Phase 7: `typecheck` deletes the folder first. Taking it out of `tsconfig.json`'s `include` would not do: `next dev` puts it back, and reformats the file while it does (VERSION_CONTROL.md §19).*
- **Biome now formats Markdown.** Ultracite 8.3 turns on Biome 2.6's Markdown formatter, which pads every table in the specs to equal column widths and rewrites `*emphasis*` as `_emphasis_`. Editing one cell would then re-pad the whole table. *Fixed: `biome.json` turns Markdown formatting off, so the docs stay as written (Phase 3).*
- **Two major updates are waiting.** At the start of Phase 3, `bun outdated` offered TypeScript 7 and `@types/node` 26. *TypeScript 7 is a new compiler; Next.js 16.5 supports it by running the command-line `tsc` (its docs, `config/typescript.md`). Moved to the start of Phase 4, tried on its own rather than mid-phase. `@types/node` follows the Node version the build runs on, which Phase 7 settles with `scripts/build.ts`.* Settled at the start of Phase 7: Node 26, so `@types/node` 26.6.11 is in. TypeScript 7 is still waiting.
- **TypeScript 7 waits.** Tried at the start of Phase 4, 7.0.2 passed `bun run check` locally and in CI, and type-checked in 0.7 s instead of 1.6 s. It needed one change: TypeScript 6 and later no longer load every installed `@types` package, so `tsconfig.json` has to name Bun's types. *Waiting: TypeScript 7 has no editor server in `node_modules/typescript/lib`, where `.vscode/settings.json` points the editor, so the editor would fall back to its own TypeScript and lose Next.js's plugin, all to save under a second. The TypeScript version never changes what history holds, so adopting it later costs nothing. Try again when the editor supports it or type-checking gets slow. It is reconsidered at the start of each phase, with the other updates (engineering ground rules).*
- **TypeScript rejected named capture groups.** `tsconfig.json` targeted ES2017, where TypeScript 5.9 rejects the named groups in regular expressions that the linter asks for. *Fixed: it targets ES2022 (Phase 3). Next.js picks its output targets from Browserslist, not `tsconfig.json`, so only type-checking changed.*
- **`cat-file --batch` flushes after every object.** On this repository the object reader kept pace with Git alone, about 80,000 small objects a second, well short of the 210,000 measured in Phase 2. `git cat-file --batch-command --buffer`, which flushes only when asked, was about 25% faster on the same reads. *Answered in Phase 5 (Step 5.3): on the synthetic repository, through the real reader, `--batch-command --buffer` was no faster, because the time goes to moving trees and to waiting for each commit's reads. §12.1 keeps `--batch` (VERSION_CONTROL.md §19).*
- **A copy of the sandbox history would have crossed into the real repo.** Phase 3 first saved the sandbox's history, dots included, as a test fixture. Go-live copies everything but `dots/` and `vcs/`, so the copy would have become a permanent part of the real repo's history, with another binary copy for every refresh. *Fixed: Principle 9 now covers history, test data included. Tests build every repository they read, seeded random histories replace the copy, and from Phase 4 the sandbox's own build reads its real history.*
- **Test repositories depended on the file system's letter case.** On macOS, `git init` turns on `core.ignoreCase`, and `git fast-import` then merged `a.mdx` and `A.mdx` into one file, so a seeded history differed between this laptop and CI. *Fixed: the test helper turns it off (Phase 4).*
- **H1 could never fail.** H1 required an overridden `HEAD` to be well-formed, but no override can name the commit that holds it: a commit's SHA depends on its files, so the overrides file would have to contain a hash of itself. *Fixed in the spec: H1 now checks the overrides file, which was H3, and G3 covers `HEAD` (VERSION_CONTROL.md §8.4, §9.1; Step 4.2).*
- **The overrides file's form was unstated.** O1–O4 checked values but not that the file is a JSON list of objects, so an unknown key would have been ignored, and `JSON.parse` keeps the last of two equal keys without a word. *Fixed in the spec: O1 now fixes the form, with no key repeated and every value text (VERSION_CONTROL.md §9.1; Step 4.2).*
- **The content schema let two mistakes through.** A title of only spaces passed `z.string().min(1)`, and Zod's `z.url()` accepted `javascript:alert(1)` as a source URL, which the page would link to. *Fixed in the spec: titles are trimmed before the length check and source URLs must be `http` or `https` (ARCHITECTURE.md §14.2; Step 4.2).*
- **`post-commit` does not follow every commit.** The spec said Git runs it after every command that makes a commit, but `git merge`, `git am` and `rebase --apply` run other hooks instead. *Fixed in the spec: A8 names the commands that run it, and ARCHITECTURE.md §20.1 lists the limit. A merge commit still fails G1 at `pre-push` (Step 4.3).*
- **`post-commit` would have hidden problems in published commits.** The spec had it report only commits not yet on the remote's `main`. A problem in a published commit fails the build and stops every push until an override corrects it, so hiding it only delays the news. *Fixed in the spec: it reports every problem the build would, saying how to correct each (VERSION_CONTROL.md §14.2; Step 4.3).*
- **Some fixes assume the commit is not pushed yet.** W4 and W5 say to rename a dot, which G4 forbids once it is published; G5 says to add a dot "in a commit of its own", though one `dot:` commit may add several; G1 says to rebase. The closing paragraph of every report says how a published commit is corrected, but the fix lines do not. *Fixed in Phase 6: a fix says what to change, and a report says of each commit what to do if it is already pushed, which follows from the rule broken: an earlier commit gets an override, with a corrected message or exempting it, and the tip is corrected by a new commit (VERSION_CONTROL.md §14.2). No fix line repeats it.*
- **`PARSER_VERSION` watched only package versions.** A test fails when the installed `yaml` differs from the newest reading, but nothing fails when the reading code itself changes, and `diff` has no check yet. *Fixed in Phase 5 (Step 5.3): each cache file records a fingerprint of the readers' output on fixed inputs, and a test compares it with the newest reading, so changing a reader, or the shape of what it returns, needs a new reading (VERSION_CONTROL.md §13). `diff` was already checked by the moments test. Then widened (Review RV-03): fixed inputs miss edits they do not cover, 12 of 17 tried, so each cache file now records a digest of the readers' own source and of the installed packages' versions, and the fixed-input fingerprint only asks for a reading.*
- **The tests are getting slower.** About 33 seconds, most of it starting Git and Bun: each test commit runs four Git processes, and each seeded history is rebuilt by each file that needs it. Phase 5 adds findings to every hook test and an oracle to every random commit. *Fixed in Phase 5 (Step 5.3): a helper commit starts two processes, not four, it reads its parent's time from what it made, the oracle asks Git once per commit's tree, and the suite went from 52.7 s to about 44 s while gaining 29 tests. What is left is Bun and Git starting, mostly in the hook tests, which run the real hooks.*
- **The build fetches fonts from Google.** The layout Next.js generated loads its fonts with `next/font/google`, so every build needs Google to answer. *Fixed in Phase 8, Step 8.1: the fonts are served from the repository (`src/fonts/`, `next/font/local`), and a build makes no request to Google.*
- **Titles and source addresses may hold control characters.** C1 accepts a title with a line break or a zero-width space, and a source URL with a leading space or a tab. *Fixed in Phase 8, Step 8.1: text a page shows is one line with something to see, and a source URL has no spaces or hidden characters (ARCHITECTURE.md §2.2). One rule, which the investigation's question shares.*
- **Cold extraction with every dot directly in `dots/` takes 4 s.** Git hands over the 177 KB `dots/` tree for every commit, about 2 GB for 12,000 commits, and a folder layout takes 1.6 s. *No action: only the first build after a change of reading, or in a clone with no caches, pays it, and Vercel keeps `.next/cache/dot/`. If it ever matters, the lever is reading the next commit's trees while the last one is compared (VERSION_CONTROL.md §19).*
- **The CLI's messages for misuse are rough.** `bun dot check --help` is an error, and outside a repository it prints Git's own error. *Fixed in Phase 6: `--help` works for every command, and outside a repository it says so in plain words.*
- **Seeing which findings there are took a script.** `bun dot check` prints a count and the reports after a commit name only the new findings, so listing the outstanding ones in Step 5.4 needed a scratch script over the same fold. *Fixed in Phase 6: `bun dot status` lists them, and `bun dot review` shows each one's change.*
- **A hand-written `revise:` without a reason got through the commit.** Step 5.4 left one out, and Git accepted it; `post-commit` reported R4 at once, and `bun dot check` then withheld the findings, as §14 says. *No action: this is the design, since a rule is checked after the commit and never blocks it (§14.4), and Phase 6's CLI asks for the reason before it commits, and refuses to make a `revise:` without one.*
- **The guarantee tests added about 12 seconds.** The suite takes about 57 s in all. T1's setup builds and confirms the eight seeded histories that `random-reviews.test.ts` also builds (3 s between them), and T9 and T10 start Bun and Git for every push they check and every commit they rewrite (about 2.5 s each). *No action: sharing the seeded histories between test files would save only the 3 s, and each file must still dispose of its own repositories. Look again if the suite passes about a minute and a half.* In Phase 6 it passed that mark: about 92 s, 481 tests, 33 s of them the CLI's. Looked at then: Bun starts in 50 ms and a command runs in about 80 ms, so the time is Git starting, some 50 times for each scenario of the agreement test (11 s) and 10 or so for each other CLI test, mostly to build fixtures. *No action: each test is one guarantee or behaviour, and merging them would only hide which broke. Look again at two minutes. The levers are fixtures shared between tests that only read them, and running `main` in-process in the tests that do not need a real process.* In Phase 7 it reached two minutes (541 tests, 118 s): the build tests are 14 s of it, since each runs the real build, two of them a full `next build` of a copy of the site. *No action: they are the only check that the pages, the assets and a refused build are what the build does, and a unit test of each part would not show that. Look again at two and a half minutes.*
- **H2 reads a route's name, not what it matches.** It refuses a top-level folder whose name looks like an id, but a dynamic folder such as `src/app/[slug]/` passes, though it serves every dot's address. Next.js's own build refuses it beside `[id]` ("You cannot use different slug names for the same dynamic path"), so the gap is open only where there is no `[id]`, and there no dot has a page. *Fixed in Phase 7: H2 refuses any top-level dynamic route but `[id]`.*
- **At a terminal a reason is one line.** `revise` and `review` ask "Why?" through one line of input, so a reason of several paragraphs needs `--reason`, and no editor opens for it as Git's does for a message. *No action yet: Phase 9, which writes as if for real, shows whether one line is enough or an editor should open for the reason.*
- **The formatter hook spoke on every commit of writing.** `.githooks/pre-commit` printed "lint-staged could not find any staged files" when only dots were staged. *Fixed in Phase 6: it runs `lint-staged --quiet`, which still prints a failing task.*

- **Every command printed bun's own lines.** `bun dot status` began with `$ bun scripts/dot.ts status`, and every refusal ended with `error: script "dot" exited with code 1`, around messages that were already complete. The week's trial saw it on every command. *Fixed: `bunfig.toml` sets `[run] silent = true`, which is what the Git hooks already asked for with `--silent`.*
- **`review` said nothing for an abandoned dot.** Its lead line says the dot was abandoned, and the next line said "Its text is the same: its files or its status changed", which reads as if something were missing. *Fixed: when the target was abandoned and its text is the same, the lead is all `review` shows (`tests/scripts/review.test.ts`).*
- **A commit's day is its UTC day.** `status` and `review` print the UTC day of the commit a change began in, so an author at +11:00 who revises at 09:00 on the 9th reads "has changed since 2026-12-08". `born` and a deferral's date use the local day, and the site will show these days too. *Moved to Phase 8, Step 8.1, and fixed (2026-12-12): a commit is on its committer's own day, by the offset on its committer line (VERSION_CONTROL.md §5). `Moment.day` holds it, and `status` and `review` print it.*
- **Pages cannot yet read what the build writes.** Nothing reads `history.json` or the diffs. A page would need one reader beside the writer, a time on a maintenance commit that a finding names, since `history.json` holds none, and a decision on whether a feed item's titles are those at `HEAD` or at the time. *Moved to Phase 8, Step 8.1 (the shape is proposed in REVIEW.md Step 3.2).*
- **A finding does not say its quote has gone.** When a target loses the sentence a dependant quotes, `status` and `review` say, as for any change, that it "has changed". Only trying to check it says why it cannot be (K3, "does not contain …", with the fix). *No action yet: the refusal is clear, and Phase 9 shows whether the finding should say so first.*
- **`review` shows what changed, not why.** The reason the target's `revise:` gave is in the commit but not beside the word diff, so a decision is made from the wording alone. *No action yet: Phase 9. If it matters, the reason is one more line under the lead (§7.7).*
- **A dot can be only a title.** `bun dot new "…"` with no `--body` and no terminal commits a dot with no text, as the sandbox's `hey` is. The specs do not forbid it, and capturing a title first is what `new` is for. *Moved to Phase 7: a dot with no text renders its title and does not fail the build.*
- **`Defer:` accepts any real date, and any dot the dependant relies on.** The trial deferred for a past date and for a reliance with no finding; both commit. *No action: K4 asks for a valid date and a relied-on dot, a past date is simply due at once, and the commit says in plain words what the author meant.*
- **YAML dropped typed text without saying so.** `investigates: Why does issue #3 return?` was read as `Why does issue`, a quote on `assumes` with a `#` quietly narrowed to what came before it, and a title starting `&Co` lost that word. *Fixed in Phase 8, Step 8.1, before any real writing: `parse` refuses comments and anchors as it does tags and aliases, so history can never record text cut short, and a value holding `#` or `&` is written in quotes (VERSION_CONTROL.md §5).*
- **A moment keeps the reason and not its commit's subject.** The drawings want a short name for each version and the author already writes one, as the subject, but `history.json` holds only the reason, so a version is named by the first paragraph of its reason. *No action yet. If the names read badly in real writing, add the subject to a moment (a new reading, cheapest before go-live): REVIEW.md, "Decided by default on 2026-12-12, the drawings".*
- **A homepage's size grows with the number of versions.** About 1 kB for each cover, sent twice by Next.js (164 kB compressed for 39 dots and 111 versions). *No action yet: Phase 9 shows how it grows. Covers served as files under `/-/` would be the fix.*
- **A cover is an asset, so a new one would raise a finding.** A dependant relies on its target's body and assets (VERSION_CONTROL.md §11.2), and a cover picture would be an asset, so each `revise --cover` would have raised a finding on every dot that assumes the one it was run on. Nothing says a picture changes an argument. *Fixed in the spec (2026-12-12): the cover is the file `cover.webp`, which `rel` leaves out, and `rel` is derived, so nothing accepted changes. Built in Step 8.4.*
- **A photograph cannot follow the words.** The picture of a version's words changes where a phrase changes (§13.7), and a photograph does not. *Accepted (2026-12-12): a dot with a picture trades the one for the other, and a version with none still draws its words (ARCHITECTURE.md §13.8).*
