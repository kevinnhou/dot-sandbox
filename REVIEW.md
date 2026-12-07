# [dot] Review

How the code and the architecture get reviewed: what to look at, in what order, how to tell a real concern from a worry and how to fix what is real. [ROADMAP.md](ROADMAP.md) says what to build and in what order. [ARCHITECTURE.md](ARCHITECTURE.md) and [VERSION_CONTROL.md](VERSION_CONTROL.md) say what the system is. This file only says how to question what has been built, and keeps the results. Where it disagrees with the specs, they apply.

> **Where I am:** [Step 1.5](#step-15-sign-off-on-the-permanent-surface) is complete (2026-12-07). The author settled all three questions, and the fixes are committed. The sandbox history and focused checks pass. Production build verification is blocked in this environment.
> **Next action:** [Step 2.1](#step-21-one-verdict-many-doors). The cache findings in RV-03 carry forward to Step 2.2.

## In short

- **Quality over quantity.** A worry becomes a finding only when it is shown to be real, relevant to this project and traced to a pattern. Most worries should end up in "Looked at and dismissed", with a reason. A short findings log is a good result.
- **Ordered by what is hard to change later.** Go-live freezes what decides which commits are accepted and what they record (VERSION_CONTROL.md §18). A mistake there is cheap to fix now and permanent after Phase 10. So the review starts there, then checks that every gate gives the same verdict, then looks at what is derived, then at the rest.
- **Design choices are not findings.** What the docs decided on purpose is in [the register of intent](#the-register-of-intent). A concern about a choice is a question for the author, never a fix.
- **Fix at the level of the principle.** A fix that is an exemption, a special case or an `if` for one input is the wrong level. Each fix names the principle it restores and goes into the spec and the tests in the same commit, as ROADMAP.md says.
- **Assess first, fix afterwards.** Steps only find, test and record. Fixes happen once a pass is complete, when the patterns across its findings can be seen.
- **Slow, one step at a time.** Each step ends with this file updated and "Where I am" moved on.
- **This file is scaffolding.** Lasting answers go into the specs, the tests and the friction log. When the review closes (Step 7.4), what is left here is archived or deleted, like a spike branch (ROADMAP.md Principle 5).

## Contents

- [How this review works](#how-this-review-works)
  - [The register of intent](#the-register-of-intent)
  - [The four questions](#the-four-questions)
  - [Evidence](#evidence)
  - [What is hard to change](#what-is-hard-to-change)
  - [Lenses](#lenses)
  - [How a step is run](#how-a-step-is-run)
  - [Fixing](#fixing)
  - [Settled by default](#settled-by-default)
  - [Out of scope](#out-of-scope)
- [Step 0: Baseline and census](#step-0-baseline-and-census) (done)
- [Pass 1: The permanent surface](#pass-1-the-permanent-surface)
- [Pass 2: The verdict can be trusted](#pass-2-the-verdict-can-be-trusted)
- [Pass 3: What is derived](#pass-3-what-is-derived)
- [Pass 4: Build, content and site](#pass-4-build-content-and-site)
- [Pass 5: The authoring surface](#pass-5-the-authoring-surface)
- [Pass 6: Tests, tooling and docs](#pass-6-tests-tooling-and-docs)
- [Pass 7: Close](#pass-7-close)
- [Findings log](#findings-log)
- [Looked at and dismissed](#looked-at-and-dismissed)
- [Questions for the author](#questions-for-the-author)
- [Re-review triggers](#re-review-triggers)

## How this review works

### The register of intent

Nothing in the docs is argued again here for taste. What was decided on purpose is recorded in these places, and this file points to them instead of copying them, because information is never maintained twice (ARCHITECTURE.md §1.4):

1. **ARCHITECTURE.md §20.1 and §20.2**: every deliberate limit, and every excluded or deferred approach, each with its reason. The canonical list.
2. **VERSION_CONTROL.md §3** (principles), **§4** (what Git is assumed to do, and the repository settings P1–P5), **§17** (the guarantees) and **§18** (how rules may change, and what go-live fixes).
3. **ROADMAP.md Principles 1–9**, its working rules, and the engineering rules in **ARCHITECTURE.md §18.4**.
4. **ARCHITECTURE.md §19**: open on purpose. An open decision is not a defect.
5. **Recorded answers in VERSION_CONTROL.md §19**: facts checked against Git, Bun and Next.js on a date. They can be checked again when a version changes, but they are not opinions.
6. **Friction-log items closed with "no action" or "waiting"** in ROADMAP.md. Each is a standing decision with a reason, and several name the moment to look again:
   - Cold extraction with every dot directly in `dots/` takes about 4 s.
   - TypeScript 7 waits for editor support.
   - A hand-written `revise:` with no reason is accepted by Git and reported at once, by design (§14.4).
   - A reason is one line at a terminal; a finding does not say its quote has gone; `review` shows what changed but not why. Phase 9 decides each.
   - `Defer:` accepts any real date and any dot the dependant relies on.
   - The test suite is slow on purpose: one test per guarantee. Look again at two and a half minutes.
7. **Gaps already tracked**, which are work and not findings: the unticked boxes of Phases 7 to 10, the fonts fetched from Google, control characters in titles and source addresses, which day a commit is on, and a dot with no text.

How a concern relates to a choice:

- **The code does not do what the choice says.** A finding: the code is wrong.
- **The code does what the choice says, but a doc overstates or misstates what that gives.** A finding: the doc is wrong.
- **The choice has a consequence no doc mentions.** A finding about the docs. The author decides whether to accept it, and if so it becomes a row in ARCHITECTURE.md §20.1.
- **The choice itself looks wrong.** Not a finding. It goes under [Questions for the author](#questions-for-the-author) with what it costs to change now and what it costs later. Nothing changes until the author decides. Choices on the permanent surface are collected once, in Step 1.5.

### The four questions

Every worry is put through these in order. The first two decide whether it is kept at all.

1. **Is it real?** It must be shown: a test that fails, a command whose output shows it, a history that makes it happen, or an exact line of code that contradicts an exact sentence of a spec. "This could go wrong" is a suspicion, not a finding.
2. **Is it relevant here?** Here means one author, a public repository, a static site, a laptop plus CI plus Vercel, and a history that should reach about 12,000 commits and 3,650 dots. Ask who meets it, how often and what it costs them. A problem that needs a second author, a hostile committer or ten times the planned size is relevant only if a doc claims otherwise, and then the doc is what is wrong.
3. **Is it structural?** Is it one case of a pattern, such as the same fact worked out in two places, a rule enforced at only one of several doors, a limit stated in one place and assumed in another, or a check that predicts what Git will do instead of reading what it did? The pattern is written down before any fix.
4. **Is the fix at the right level, and worth its cost?** Name the highest level the fix can sit at: a principle, then a spec, then a shared function, then local code. Say whether it touches the permanent surface, and what happens if nothing is done.

What follows from the answers:

- Fails 1 or 2: dismissed, with a one-line reason, so it is not raised again.
- Passes 1 and 2 but fails 3: a **local finding**. It gets the smallest honest fix, and is not dressed up as a pattern.
- Passes all four: a **structural finding**, with a proposed fix and its level.

### Evidence

From strongest to weakest:

1. A test that fails, written in the scratchpad or on a throwaway branch and never pushed.
2. The output of a command or a script run on a scratch repository.
3. Two quotations side by side: the line of code and the sentence of the spec it contradicts.
4. Reasoning alone. Allowed only for a finding about a consequence or a doc, and marked "by reasoning". Never enough for a finding that something is a bug.

Probes are made in the scratchpad or on a throwaway branch. Nothing is pushed. Nothing is added to the repository until a fix step.

### What is hard to change

This decides the order of the passes, and how a finding is ranked.

| Tier | What it is | Why it comes where it does |
| --- | --- | --- |
| 1. Permanent | What decides which commits are accepted and what they record: the message grammar, kinds and trailers, every history rule including K1–K4, `parse`, the edge syntax, what a dot is in a tree, ids | After go-live every build re-checks all of history for ever. A rule can grow but not tighten, so a mistake here costs overrides or a scar in history |
| 2. The verdict | Whether every gate (CLI, hooks, CI, build) gives the build's answer, and whether caches ever change it | A gap lets a commit through that the build then refuses, which stops every push, or blocks a good one. It can be fixed at any time but everything leans on it |
| 3. Derived | Findings (`rel`, `since`), moments, `history.json`, pages | Recomputed on every build, so cheap to change. It matters because it is what the author sees and acts on |
| 4. Supporting | The CLI's manners, the tests, the tooling, the docs | Easy to change, and where quality quietly drifts |

The content rules (C1–C3) apply only at `HEAD`, so they are Tier 3 in cost even though they feel like rules (VERSION_CONTROL.md §18).

### Lenses

Five questions are asked in every step. At the end of a step there is one line for each, or "nothing".

- **Change cost.** Which tier is this in?
- **Two implementations.** Is the same fact worked out in more than one place? This is the project's own "one reader" principle (VERSION_CONTROL.md §3, principle 6) applied everywhere. [Step 0](#step-0-baseline-and-census) lists the places found so far.
- **Failure.** What happens when this fails, stops half way or is killed? Is anything left half-written, and is the message plain?
- **Edges of input.** What arrives that the author did not intend: odd names or bytes, odd Git states, another tool (an editor, a GUI Git client, GitHub's web page), another version of Git, Bun or Node?
- **Scale.** What happens at the planned size, and with a few large assets?

### How a step is run

1. Read "Where I am", then the step, then only the spec sections it names.
2. List the promises the code must keep, in plain words, from those sections.
3. Read the code with that list in hand. Note where a promise is kept by a test and where by trust.
4. For each promise and each "try to break" item, make a concrete scenario and run it in the scratchpad. Record what happened, including when nothing did.
5. Put each survivor through [the four questions](#the-four-questions).
6. Look across the survivors and the dismissals for a pattern. Write the pattern before thinking about a fix.
7. Write the results: findings in the log, dismissals in their table, questions for the author, the five lens lines. Tick the step. Move "Where I am" on.
8. Stop and report, in plain words: what was checked, what was found, what was dismissed and why. Do not start the next step unless asked.

The "try to break" items are **suspicions from one first reading of the code, not findings**. Many are expected to be dismissed. A step may also find that a suspicion points at the wrong place. That is recorded as well.

### Fixing

- Fixes wait until their pass is complete (Step 7.3 for the rest). The exception is Pass 1: its fixes are made before Phase 9, because after the freeze they cost more.
- A fix names the principle it restores. If it needs more than one special case it is at the wrong level, so go up.
- The spec changes in the same commit as the code (ROADMAP.md Principle 4), a new deliberate limit goes into ARCHITECTURE.md §20.1, and each fix has a test that fails without it. `bun run check` passes before a push.
- A fix to a history rule follows VERSION_CONTROL.md §18: add, never tighten. If a finding on the permanent surface can only be fixed by tightening, it is a question for the author before go-live, not a patch.
- Nothing is committed or pushed by the review unless the author asks. Commits follow the project's own message conventions.

### Settled by default

Change any of these by saying so.

- **Pace:** one step, then stop and report.
- **Fixes:** made per pass, after the pass, in small commits, each at the level of its principle. Pass 1's before Phase 9.
- **Findings and dismissals** live in this file until Step 7.4.
- **Sandbox only.** Probes use scratch repositories. This folder cannot push to the real repository, and branches for the Vercel checks are the author's push to make.
- **Pinned versions are not questioned.** Next.js 16.5.0, React 19.3.1, TypeScript 5.9.3 and the rest are what the project pinned and what the lockfile holds. Only how they are used is reviewed.

### Out of scope

- The prose of the dots themselves.
- Features that are not built: search, the query language, the authoring network, the graph, investigations, semantic discovery, reminders and editor integration (ARCHITECTURE.md §4–5, §9–12). They are looked at only where they put a requirement on what is built, such as the shape of `history.json`.
- The Phase 8 pages and their design. They do not exist yet. See [Re-review triggers](#re-review-triggers).
- Third-party code, and Vercel's and GitHub's internals, except through the answers recorded in VERSION_CONTROL.md §19.
- Speed beyond the planned size, and style that Biome already settles.

## Step 0: Baseline and census

**Done 2026-12-07**, at commit `7192fa2`, with a clean working tree.

**Baseline.**

| Measure | Result |
| --- | --- |
| `bun run check` | Passes: lint, typecheck, tests, build |
| Lint | 134 files |
| Tests | 542 pass, 0 fail, 8,725 `expect` calls, 45 files, 123 s |
| `bun dot check` on `HEAD` | 80 commits, 7 dots, no problems |
| Source | The history engine 5,471 lines; content 854; authoring 595; site and app 505; build, check and unshallow 357; scripts 2,454. About 10,200 in all |
| Tests | 12,796 lines, of which 2,185 are helpers: more test code than code |
| Docs | ARCHITECTURE.md 1,459 lines, VERSION_CONTROL.md 900, ROADMAP.md 546 |

**What was checked.**

- The history engine imports only its own files. The import graph agrees with the lint rule that says so.
- A search of `src/`, `scripts/`, the hooks, the workflow, `package.json`, `next.config.ts` and `biome.json` finds no repository name (ROADMAP.md Principle 9). One comment in `src/lib/authoring/scaffold.ts` says "the sandbox's dots", which is harmless.
- No `TODO`, `FIXME`, `@ts-ignore` or `@ts-expect-error` anywhere in `src/` or `scripts/`. There are 13 `biome-ignore` lines, 12 of them `noAwaitInLoops`, each with a stated reason (the order matters, or one process serves every read), and 2 casts through `unknown` (`src/lib/content/body.ts:77`, `scripts/cli.ts:106`). These are looked at in Steps 4.2 and 5.1.
- A search of the engine for `trim`, `\s`, case changes, `localeCompare`, `normalize` and `Intl` finds none applied to a dot's text or to a message being judged. `trim` is used on Git's own output, case changes only on words of A–Z and on one trailer key shown in a message. The one `trim` that composes a message is dismissed below. This agrees with the fixed lists of whitespace and letter case in VERSION_CONTROL.md §5.

**Where the same fact is worked out in more than one place.** This list drives the "two implementations" lens. Each entry is a candidate, not a finding.

1. **What a dot is in a tree.** `src/lib/history/tree-dots.ts` for history, `scan()` in `src/lib/site/source.ts` for the live preview, `src/lib/authoring/drafts.ts` for `new`, and the `HEAD` path used for staging in `scripts/commands/revise.ts`. [RV-01](#rv-01-dot-identity-in-the-working-tree) carries the results into Steps 4.3 and 5.2.
2. **What a body uses and breaks.** `analyse` in `src/lib/content/body.ts` for the check, and `compile` in `src/lib/content/compile.ts` for the page. C3 says the check finds what the compiler would. (Step 4.2)
3. **The verdict.** One function, `checkChain`, by design, reached from `bun dot check`, the three hooks, the CLI's check before a commit and the build. The inputs each door gives it differ: the overrides it reads, which commit, the caches. (Step 2.1)
4. **The rules and their independent oracles** in `tests/helpers/oracle.ts` and `review-oracle.ts`. Independent on purpose. How independent is the question. (Step 6.1)
5. **Which files Next.js treats as routes.** `src/lib/history/site.ts` holds its own list, which a test compares with Next.js's. (Step 4.3)
6. **Opening the caches.** `openCaches` in `src/lib/history/cache.ts` and `openProjectCaches` in `src/lib/check.ts`, with a `Caches | ProjectCaches` union checked by `"analyses" in caches`. (Step 2.2)
7. **"The readers changed."** Four mechanisms say so: `PARSER_VERSION` and its readings (`version.ts`), the readers' fingerprint (`fingerprint.ts`), the body reader's fingerprint (`content/fingerprint.ts`) and the file header of each cache. (Step 1.2, 2.2)

## Pass 1: The permanent surface

Tier 1. After go-live these cannot be tightened. The pass ends with a list the author signs off.

### Step 1.1: What a dot is in a tree

- [x] **Look at:** `src/lib/history/tree.ts`, `tree-dots.ts`, `wellformed.ts`, `text.ts`, `src/lib/authoring/ids.ts`. **Spec:** VERSION_CONTROL.md §5, §6, §12.3–12.4; ARCHITECTURE.md §2.1–2.3.
- **Question:** Does the code define a dot, a bundle and a well-formed tree exactly as the spec does, at the edges as well as in the middle, and are those definitions ones to live with for good?
- **Try to break:**
  - The check that is kept up to date one change at a time must equal the check from scratch. Do the seeded histories ever make the cases that matter: a symlink, a name that is not UTF-8, names that differ only in the case of A–Z, a file becoming a bundle and back, a folder and a file with one name, a bundle inside a bundle, a file named `dots`? Measure what the generators reach instead of assuming it.
  - Is "what a dot is" worked out in one place? Compare `scan()` in `src/lib/site/source.ts`, which finds dots in the working tree for development, with `tree-dots.ts` on odd layouts. Does development show a dot the build refuses, or the reverse?
  - What a person does in daily writing that trips W1–W3, and whether the refusal reads clearly. W3's "a bundle holds at least one asset" means adding a first image changes a dot's form; is the move a person must make clear and cheap?
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `7192fa2`.** The promises checked were that the path determines a dot's id and form, each entry is checked with Git's mode and exact name, `dots` itself is outside the collection when it is a file, and applying a change gives the same dots, versions and well-formedness as reading the new tree from scratch. Seventy-seven existing tests passed across the history, authoring-id and site-source suites. Five additional probes passed in scratch repositories. The focused run measured the default seeds and exercised the cases below.

| Case | Reach in the default eight seeds | Result |
| --- | ---: | --- |
| Symlink under `dots/` | 69 commits | The fold agreed with `git ls-tree`. A targeted transition gave W1 when a link appeared as a bundle asset and cleared W1 when it was removed. |
| Names differing only by ASCII case | 151 commits | W2 agreed with the full-tree comparison, including a case clash removed from a bundle. |
| File and directory trading one Git path | 32 changes | The Git diff comparison agreed that each swap has one path with both sides. |
| Bundle inside a bundle | 117 commits | The outer bundle's second text raised W3. A targeted repair cleared it. |
| Same id from file to bundle, then back, between well-formed trees | 0 in either direction | A focused repository exercised both directions. The same id survived, and `fold.test.ts` verifies that returning to identical file text reuses its original version. |
| Invalid UTF-8 name | 0 changes | A scratch history added and removed the raw filename `\377.svg`. W2 appeared and cleared, and the fold agreed with the byte-preserving `git ls-tree` comparison. |
| Regular file named `dots` at the root | 0 commits | Swapping the directory for a file and back changed the dot entries only on the directory side. Editing the root file by itself set `otherChanged` and left the dot-entry delta empty. |

Ordinary writing exposed the gap recorded in [RV-01](#rv-01-dot-identity-in-the-working-tree). Removing the last asset while leaving `index.mdx` produced W3, which advised returning the text to `<id>.mdx` or adding an asset. Returning it to a file exposed the same staging failure as adding a first asset. A stray image beside a dot gets a W3 diagnostic that names the file and says where it belongs.

**Five lenses.**

- **Change cost.** The Git layout rules are Tier 1. The demonstrated fault is in how preview and authoring resolve draft paths, so it can be fixed without changing the history rules.
- **Two implementations.** The preview, `new` and `revise` resolve a working-tree id differently. Git history remains the source for committed identity and versions. [RV-01](#rv-01-dot-identity-in-the-working-tree)
- **Failure.** All three `revise` refusals in the probe kept `HEAD` and the previously clean index intact. Restoring an already staged index and interruption recovery belong to Step 5.2.
- **Edges of input.** The incremental fold matched a fresh tree reading through malformed layouts and their repairs. The preview accepted an executable MDX file and followed a symbolic link to valid text in the fixture. The build rejected both under W1.
- **Scale.** The fold re-derives affected dots and walks the changed bundle's asset paths to rebuild its asset map. An asset's byte size is outside that layout walk. The scope here is the bundle's entry count and the number of affected dots. Revisit the cost claims in Step 2.3 if measurements warrant it. [tree-dots.ts](src/lib/history/tree-dots.ts#L185)

### Step 1.2: How a dot file is read

- [x] **Look at:** `parse.ts`, `edges.ts`, `reading.ts`, `version.ts`, `fingerprint.ts`, `text.ts`. **Spec:** VERSION_CONTROL.md §5, §13, §16; ARCHITECTURE.md §2.2.
- **Question:** Is `parse` the one reader, and does it give the same answer on Bun and Node, for every input, for good?
- **Try to break:**
  - Run `parse` on the same hostile and odd inputs under Bun and under Node: a byte-order mark, lone CRs, CRLF in the frontmatter, a `---` inside a string, a mapping key that is a number, a number at the edge of ±(2^53 − 1), depth 32 and 33, an alias, a tag, a repeated key written two ways. Today one test runs the whole check under Node; the engine runs under Node inside Next.js, so Node is where the page is built.
  - Is anything outside `parse` reading frontmatter or splitting a body? Search for second readers: the content layer, the CLI, `scaffold.ts`, `drafts.ts`.
  - Four mechanisms say "the readers changed" (see Step 0). Do they overlap, or can one be changed without another noticing? Can a change to a reader slip past all four? This is the fixed-inputs fingerprint's weakness: it can only cover what the fixed inputs cover.
  - Edge identity: the same target as both `continues` and `assumes`, quotes that differ only in whitespace, the order of quotes. Does the code read an edge the way §5 defines "the same edge"?
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `7192fa2`.** Compared 37 frontmatter inputs and seven edge cases under Bun 1.4.4 and Node 26.13.0, using the same Node-targeted bundle and checking it against Bun's direct execution. The full results agreed. There were also 108 passing repository tests and eight passing scratch tests covering the parser, package pins, relationships, cache behaviour and the CLI.

| Check | Observed behaviour |
| --- | --- |
| Bytes, line endings and boundaries | Leading BOM, malformed UTF-8 and an opening delimiter followed by a lone CR failed. CRLF became LF, and a lone CR inside a value or body survived. An indented `---` in a literal block and `"---"` in a quoted scalar survived. The first exact `---` line closed frontmatter, including when a multiline quote crossed it. |
| YAML values and keys | The two safe-integer endpoints passed, values just outside them failed, and decimals that would round or underflow failed. `5e-324` passed. Dates stayed strings. A numeric key, a repeated key written with a YAML escape, an alias and an explicit core tag all failed. An unused anchor passed, which exposes a difference between the specs. A bare `%YAML` directive failed, while a directive followed by `--- {…}` parsed with the pinned core schema, including for `%YAML 1.1`. The existing directive test exercises only the bare form. |
| Nesting | Ordinary block and flow collections passed at depth 32 and failed at 33. Compact flow pairs such as `[key: value]` accepted depth 33 and 63. The production history check accepted a chain containing the depth-33 blob after a later revision removed the old field. [RV-02](#rv-02-the-depth-check-misses-implicit-mappings) |
| One reader | History, development and `new` use `parse`. Production pages read the exported result, and the scaffold writes YAML. The CLI's finding diff also calls `parse`, but decodes Git stdout to text first. It showed a replacement character when called directly on an invalid UTF-8 blob that W6 rejected. Current findings use validated snapshots, so this stays a note for Step 2.3's object-reader review. [change.ts](src/lib/authoring/change.ts#L21) |
| Edge identity | One target may appear in both types. Repeating the `(type, target)` pair in one type failed across short and mapping forms. Quote order, duplicates and normalised whitespace left the edge key equal. A changed quote made a different key, and a quote made entirely of whitespace failed. The preview's separate schema accepted two cases the canonical edge reader rejected. [RV-01](#rv-01-dot-identity-in-the-working-tree) |
| Reader changes | `PARSER_VERSION` is the manual revision, the history fingerprint samples `Reading` and `Facts`, and the body fingerprint independently samples MDX analysis with the recorded package version. Cache headers compare the relevant version and fingerprint, then check a digest of the file's entries. A scratch change to the depth limit kept the stamp identical and produced different warm and cold CLI verdicts. [RV-03](#rv-03-reader-fingerprints-miss-changes-outside-the-fixtures) |

**Five lenses.**

- **Change cost.** The collection grammar is Tier 1. The version stamp is Tier 2. Updating the parser before go-live needs a reading bump and a check of accepted history.
- **Two implementations.** `parse` still owns the frontmatter and body split. Zod implements part of the edge grammar again for preview, and YAML composition creates collections the preliminary syntax walk undercounts.
- **Failure.** Both runtimes gave the same diagnostics on the rejected samples. In the edited-reader probe, a valid old cache silently chose a different verdict from a cold run. The entries digest correctly verified the bytes it was given.
- **Edges of input.** `confidence: -0` was negative zero in a fresh parse and positive zero after the cache's JSON round trip. The moment objects carry the same sign difference. The verdict and the serialised moments agree. Step 2.2 should state whether T7's equality means the JSON values that callers publish or the exact in-memory JavaScript values.
- **Scale.** The focused tests passed for 50,000 mapping keys and rejected 100,000 ordinary nested flow sequences. In the current sandbox's 80 commits and 11 text blobs, the deepest mapping or sequence was depth 3. The depth correction would have no observed effect on this history.

### Step 1.3: What a commit says

- [x] **Look at:** `message.ts`, `commit.ts`, the classification part of `rules.ts`. **Spec:** VERSION_CONTROL.md §7, §14.4; ARCHITECTURE.md §6.2.
- **Question:** Is the message grammar exact and total, and does it behave sensibly for messages that tools write, not only the ones the CLI writes?
- **Try to break:**
  - Messages from other makers: `git revert`'s `Revert "…"`, `git commit --fixup` subjects, a message from GitHub's web editor, a message with a `#` line, CRLF, a trailing block of trailers from a tool, `Co-authored-by` in mixed case, a subject like `fix(scope):` or `feat!:`. For each, is the class what a person would expect and what §7.4 says?
  - A near miss: `Dot :`, `dot:` in capitals, `Dot: ` with no id, two `Dot:` lines for one id. Does the refusal say what to change in plain words? A refusal here is permanent once pushed, so the wording matters.
  - Is classification a pure function of the message text and its UTF-8 flag, as T1 needs?
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `7192fa2`.** A separate implementation of §7 in the scratchpad agreed with the classifier on 3,808 combinations of subjects, bodies, line endings and UTF-8 flags. For editorial messages it also matched the kind, reason, ordered `Dot` and `Checked` trailers and deferrals. The review passed 187 existing tests across ten files and 13 additional scratch tests.

| Case | Result |
| --- | --- |
| Git revert and web-style subjects | `git revert --no-edit` stored `Revert "revise: A"`. The revert restored the text and counted as maintenance with no moment. An edit with the simulated web-editor message `Update a.mdx` also counted as maintenance. A simulated web creation of a new dot failed G5, which requires its birth to be editorial. |
| Git fixup and autosquash | Actual `fixup!` and `amend!` messages for a code commit counted as maintenance and disappeared after autosquash. An `amend!` of an editorial commit copied its `Dot:` trailer and hit G2 until autosquash. A literal `fixup:` is a reserved unknown subject word under §7.4. |
| Comments, CRLF and stored bytes | In the trailer paragraph `git commit -m` kept `# Editor note.` and got G2. Explicit `--cleanup=strip` removed it and the same writing commit passed. The same message with CRLF, outer blank lines and trailing tabs normalised to the LF form. For a commit object marked ISO-8859-1 with a non-UTF-8 byte, code text classified as maintenance and editorial text rejected under G2. |
| Tool trailers and near misses | Git's `Signed-off-by` and exact `Co-authored-by` passed. Mixed-case `Co-Authored-By` named the required spelling; `Reviewed-by` named the permitted keys. `Dot : a`, `Dot:a` and an empty `Dot:` reported the required trailer form or a missing name. An uppercase editorial subject reported the lowercase spelling. Two valid `Dot: a` lines reached E1, which said to name the dot once. |
| Scope and bang | `fix(scope):` and `feat!:` counted as maintenance as specified. So did `revise(scope):` and `revise!:` when an existing dot changed with no writing trailer. A `Dot:` line brought the scoped spelling into G2. The accepted maintenance cases appeared in the after-commit report as changes with no moment. The sandbox's 80 subjects contain none of the scoped or marked writing forms. See [Questions for the author](#questions-for-the-author). |
| What makes classification pure | Identical normalised bytes and the same UTF-8 flag classified identically across different parents, times, committers and trees. The tree change was evaluated independently by E2 and V1. An override with CRLF and trailing whitespace restored the intended `revisit` after the same normalisation. [commit.ts](src/lib/history/commit.ts#L23) · [rules.ts](src/lib/history/rules.ts#L220) · [check.ts](src/lib/history/check.ts#L64) |

**Five lenses.**

- **Change cost.** The stored-message grammar is Tier 1. [RV-04](#rv-04-cli-fields-can-turn-into-reasons-or-trailers) needs a CLI-side fix before candidate creation. Recognising more subject prefixes as near misses would tighten a permanent rule and belongs at sign-off.
- **Two implementations.** The CLI formats a message and the history engine reads the Git object's stored bytes. The history engine parses those bytes correctly. The formatter can turn one structured input field into more than one part of the stored grammar.
- **Failure.** The near-miss diagnostics identified the offending line, spelling or duplicate. An invalid commit created by Git stayed a commit and received its verdict afterwards, as §14.4 intends. The CLI cases in RV-04 instead wrote valid commits with unintended fields.
- **Edges of input.** Exact case, hidden trailing whitespace and non-UTF-8 bytes followed the documented rules. Git-generated comments and fixup subjects depended on the operation that stored them, and classification used the stored form.
- **Scale.** A 2,000-line ordinary reason parsed to the expected text on repeated reads. The classifier examines a single message at a time. The full suite sampling this boundary showed no reason to change the approach.

### Step 1.4: What a commit must satisfy

- [x] **Look at:** `rules.ts`, `overrides.ts`, `problems.ts`, `fold.ts`. **Spec:** VERSION_CONTROL.md §8, §9, §17, §18; ARCHITECTURE.md §20.1 (Commits and history).
- **Question:** Does every rule do what its sentence says, no more and no less, and is the way out for a mistake that has been published really reachable?
- **Try to break:**
  - For each rule, read its sentence and its code side by side, then look at what the test for it rejects and accepts. The coverage test proves a test with the rule's name exists and expects the rule's problem. It does not prove the test is about the rule's boundary. Check the boundary cases by hand for the rules with the most room: E2, D1–D2, R1–R4, V1–V2, K1–K4, G1–G6.
  - The recovery path, end to end, in a scratch clone with the real hooks: publish a commit that breaks a rule, find that every push is now stopped, correct it with an override in the next commit, push. Then the harder cases: a bad tip that is also a dot's only revision; an override that names a commit a rebase has since rewritten (O2); two overrides for one commit.
  - What an override cannot undo. If a published commit is wrong in a way no rule can describe, what then? Is "nothing" an acceptable and stated answer?
  - Do the fix lines in `problems.ts` hold up when read as instructions? The friction log shows fix text was wrong before. Follow three of them literally.
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `7192fa2`.** Compared each rule in §8 and §9 with its implementation and acceptance and refusal tests. The focused runs passed 137 repository tests across nine files and 13 scratch tests, including 27 targeted rule cases. The push and recovery exercises used the project's hooks, local bare remotes and fresh clones. `prepare` exercised the build's history check and content export.

| Rules | Boundary exercised |
| --- | --- |
| G1–G6 | The existing fixtures cover merges, invalid messages and malformed trees. In the targeted histories a move kept its id, removal raised G4, and a new id under a scoped code subject raised G5. A new quote had to include the target's Markdown syntax; differences in whitespace passed. An old edge could retain a stale quote, which K3 then refused to acknowledge. |
| E1–E2 and D1–D2 | A repeated `Dot:` raised E1, and changing a path outside `dots/` raised E2. One `dot:` successfully introduced two ids with two matching trailers. Naming an old id while omitting one of the new ids raised D1 and both directions of D2. |
| R1–R4 | A newly created dot under `revise:` raised R1 and G5. Moving a dot while editing its text passed; a move alone or a change consisting only of whitespace raised R2. Naming an extra unchanged dot raised R2 and R3. An omitted reason raised R4, and a whitespace-only paragraph with extra separators normalised into a grammar error under G2. |
| V1–V2 | An unchanged tree and existing id passed. An unknown id raised V2. A file change under `dots/` raised V1, and one outside it also raised E2. |
| K1–K4 | The `dot:` kind refused review trailers. A target relied on by one of several named dots could be checked. Repeated and unrelated targets raised K2, and one stale quote among two named dependants raised K3. For K4, 2000-02-29 passed and 1900-02-29 failed. Deferring a target twice, checking and deferring it, or deferring an unrelated target produced the corresponding diagnostics. |
| H1–H2 and O1–O4 | The overrides and route tests checked the candidate tip's committed files. A duplicate JSON key written with a Unicode escape invalidated the whole overrides file, and a blank note failed O4 even when its message removed the earlier R4. Route and asset behaviour still gets its own pass in Step 4.3. |

**Recovery and the instructions in the report.**

- A bad tip held the dot's only revision, with the reason missing. After deliberately putting it on a local bare remote, later pushes containing that commit failed R4. A message override supplied the reason. The normal push passed and a fresh clone exported the revision at its original SHA with the corrected reason.
- A rebase changed the target of an unpushed override. The old object remained in Git and failed O2 because it was outside the new chain. Repointing the entry restored the correction. A duplicate entry still stopped the push under O3, with the first entry applied for the report. Keeping that entry alone passed.
- Two note-only overrides held the snapshot across a malformed stretch. The new dot appeared in the effective history only when the tree became well-formed, with its first moment and version assigned to the repair's `dot:` commit. The repaired tip passed the hooks and exported the final text.
- Following the R4, E2 and K3 instructions worked for the missing reason, splitting site changes before an unpublished birth, and revising a dependant's stale quote. The move-only R2 instruction needed one more change, removing the writing trailers. Published E2 and D2 cases exposed a larger problem with the same repair guidance. [RV-05](#rv-05-recovery-advice-can-prescribe-an-impossible-message)
- An accepted factual error was corrected by a later revision. The original wording remained readable in Git. Taking a dot off the site through §9.2 removed it from the export, kept its moment and old versions and reserved its id. An attempted rebirth failed D1. [VERSION_CONTROL.md §9](VERSION_CONTROL.md#9-overrides)

**Five lenses.**

- **Change cost.** The historical rules and override semantics are Tier 1. RV-05 affects the diagnostics that guide recovery. Its fix belongs in the report, where it can describe the existing rule outcomes accurately.
- **Two implementations.** The push hook and build reached the same verdict through `checkChain`. The report separately guessed which override could work from the rule labels, which lost information about the commit's combined changes.
- **Failure.** The rejected pushes left the remote tip in place. A corrected chain passed from a fresh clone. A duplicate or stale override continued to block publication until its file was corrected.
- **Edges of input.** A historical SHA can still exist as a Git object after a rebase and be invalid for O2. A commit introducing a dot can also require exemption even when its only reported problem is E2 or D2.
- **Scale.** The fold keeps the ids affected while a snapshot is held and catches up at the next valid tree. The multi-commit repair exercised that path. Large override files and wide commits were outside this focused test run.

### Step 1.5: Sign-off on the permanent surface

- [x] **Look at:** the findings of 1.1 to 1.4. **Spec:** VERSION_CONTROL.md §18 "What go-live fixes"; ROADMAP.md Phase 9 "done when".
- **Question:** If these were frozen today, would the author be happy?
- **Do:** write one list, in plain words, of everything the freeze covers, and for each item one of "confident", "confident, with a reason it is cheap to extend" or "a doubt, with the cost of changing it now and later". Gather every choice the earlier steps wanted to question under [Questions for the author](#questions-for-the-author). Ask the author to decide them. Make Pass 1's fixes.
- **Done when:** the author has answered each doubt, the fixes are in, and the list is in this file.

**What is ready to carry into rehearsal**

| What goes into real history | Assessment |
| --- | --- |
| **Dot identity and layout (W1–W5, G4–G5).** An id belongs to one dot for life, wherever its file or bundle sits. A bundle has assets and one text file. An ordinary file holds a dot without assets. A move can preserve an id, while a new dot needs its own birth. | **Confident.** The staged candidate and preview use the same layout rules. The CLI handles both directions of the file–bundle conversion and stages only the relevant old paths. |
| **Frontmatter parsing (W6, §5).** UTF-8 text has exact frontmatter delimiters. YAML uses string keys, preserves values as JSON, rejects aliases, tags and duplicate keys, and counts every collection toward depth 32. | **Confident after two decisions.** Unused anchors are permitted and flow sequence pairs consume a mapping level. Correcting the depth checker before go-live protects old snapshots from a future surprise. After go-live, a correction that rejects saved blobs would require overrides. |
| **Links that record reliance (W6–W8, G6, §5).** Typed edges have unique targets per type. Targets exist in the same tree, self-reliance and `continues` cycles are rejected, and new or changed quotes match the target's committed body. Fixed whitespace and ASCII case comparisons keep readings stable. | **Confident.** Optional edge fields can be added where existing accepted values keep their meaning. Quote and edge identity remain stable across rewrapping. |
| **Commit messages (G2, §7).** The stored bytes, fixed normalisation and final trailers decide whether a commit records writing. The three kind names require their exact form. Their scoped and marked spellings are rejected, even without trailers. | **Confident after the subject decision.** Future bare kind words and new trailer keys are reserved by the grammar. Adding an exact kind and its own rules leaves accepted bare subjects alone. Extending this decision to historical near misses after go-live could require overrides. |
| **Chain and editorial records (G1, G3, E1–E2, D1–D2, R1–R4, V1–V2).** History is linear and every snapshot is checked. A writing commit names exactly its dots, excludes other paths, and records a birth, a changed revision with a reason, or a revisit with an identical tree. A change in layout alone is maintenance. | **Confident.** Rehearsal is the place to test whether this vocabulary fits daily writing. A new kind can express a new record with its own rules. |
| **Recorded review decisions (K1–K4).** Only a revision or revisit can acknowledge a current reliance or defer it. Acknowledged quotes must still match, and a deferral names an actual target and date. | **Confident.** Findings, their dates and how the site displays a deferral are recomputed. Their interpretation can evolve while stored review decisions keep their meaning. |
| **Published corrections (H1, O1–O4, §9.1).** Overrides are read at the tip and identify a historical SHA once, with a note. A replacement message goes through the original rules. A note-only entry exempts the commit and contributes no moment. An ill-formed overridden tree holds the preceding snapshot. | **Confident.** Recovery was exercised through the hooks and a fresh clone. The report now gives a conditional message repair and explains when exemption is required. |
| **Repository and URL invariants (P1–P5, H2).** Builds read a complete SHA-1 chain. Publication protects the linear chain, dot text retains LF, assets retain the specified bytes, and dot ids reserve their URLs. | **Confident.** The go-live checklist verifies the real repository's settings. Page, feed and content changes can be made at the tip within the reserved address rules. |

Phase 9 still needs daily writing, the rebase and deferral rehearsal, and the final check of the file format, frontmatter, commit format, bundles and component meanings. The review can sign off on the current rules before that rehearsal.

**Verification, 2026-12-07.** The uncached history check passed on all 80 commits and seven dots. Bun and Node agreed at the depth 32 and 33 boundary and on unused anchors. Lint, type checking and the focused parser, history, CLI and preview tests passed. The paired recovery test shows that the same E2 report can require different overrides. The full run reported 547 passes and three failures in production-build tests. A direct build reached the correct history verdict before Turbopack was denied permission to bind a local port. A baseline build from `7192fa2` also failed in this environment because it could not fetch Google Fonts. The fixes were then committed one at a time, and each commit passed lint, type checking and the whole suite on its own in a clean clone.

**Five lenses.**

- **Change cost.** The two acceptance changes are in before real writing begins. The anchor decision documents the current reading.
- **Two implementations.** Working-tree authoring and preview use the same dot and bundle discovery as the historical tree. Recovery advice describes the outcome of checking the whole chain.
- **Failure.** Duplicate ids and malformed CLI fields are reported before staging. A rejected Git candidate goes through the existing index restoration.
- **Edges of input.** Tests include a pre-staged move, implicit and explicit flow pairs, a marked writing subject without trailers, and a pasted multiline summary or trailer value.
- **Scale.** The historical layout fold still processes diffs. Preview and authoring inventory the current working tree. Step 2.2 retains the open cache identity work.

## Pass 2: The verdict can be trusted

Tier 2. Everything else leans on "the hook, the CLI, CI and the build give one answer".

### Step 2.1: One verdict, many doors

- [ ] **Look at:** `src/lib/check.ts`, `src/lib/history/check.ts`, `scripts/dot.ts`, `scripts/commands/check.ts`, `.githooks/*`, `src/lib/authoring/commit.ts`, `src/lib/build.ts`. **Spec:** VERSION_CONTROL.md §14, §14.1–14.3, T9; ARCHITECTURE.md §15.3.
- **Question:** Does every door reach its verdict through `checkChain` with the same inputs, and can the inputs differ in a way that changes the answer?
- **Try to break:**
  - List what each door feeds in: which tip, where the overrides come from (`HEAD`, the pushed commit, the commit being made), whether caches are present, what the environment holds. Any difference that can change a verdict is a finding.
  - Environment leaks. Git sets variables for hooks (`GIT_DIR`, `GIT_INDEX_FILE`, sometimes others) and the engine passes its environment to every Git process it starts, adding only two. Which inherited variables could change what a process reads, and do the hostile-settings tests cover variables, or only config?
  - The CLI checks a commit built with `commit-tree`, then makes a different commit with `git commit`. They are meant to differ only in dates. Do `commit.gpgsign`, `core.commentChar`, `commit.cleanup`, a `prepare-commit-msg` or `pre-commit` hook someone adds, or `core.hooksPath` point elsewhere change that?
  - A missing door: is there any way to land a commit on `main` that no door checks, apart from `--no-verify` (stated as a limit)? Push of a tag, a push from a worktree, `git push origin HEAD:main` from a detached HEAD, a push of a branch ahead of `main`.
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 2.2: Caches

- [ ] **Look at:** `cache.ts`, `facts.ts`, `fingerprint.ts`, `version.ts`, `src/lib/content/fingerprint.ts`, `openProjectCaches` in `check.ts`. **Spec:** VERSION_CONTROL.md §13, T7; ARCHITECTURE.md §15.4, §17.
- **From Step 1.2:** [RV-03](#rv-03-reader-fingerprints-miss-changes-outside-the-fixtures) records a warm and cold verdict mismatch after a reader edit. Check how the body cache depends on the history reader and which representation T7 compares, including the signed-zero example.
- **Question:** Can a cache ever change a verdict, and does it stay cheap as it grows?
- **Try to break:**
  - T7 says a cache can spare a read and never change a verdict. Fill a cache from one chain, then check another: a rewritten history, a branch, a clone that lacks an object the cache describes. Compare the verdict with the one from empty caches, commit by commit.
  - Damage that still reads as JSON; two processes writing at once (a hook and a build); a cache written by an older checkout of the code; a reader changed without a new reading (the fingerprint test is the guard, so try to change a reader in a way the fixed inputs do not reach).
  - Growth. "The caches only grow" is a stated limit. Measure `blobs.json` and `facts.json` on the synthetic history, and the cost of rewriting the whole file whenever one value is added, which `post-commit` does after every commit. Is there a size where the one-second target fails, and what is it?
  - The `Caches | ProjectCaches` union and the `"analyses" in caches` test: is that a small wart or a sign that the body cache sits in the wrong place?
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 2.3: Talking to Git

- [ ] **Look at:** `git.ts`, `repository.ts`, `walk.ts`, `extract.ts`, `tree.ts`. **Spec:** VERSION_CONTROL.md §12.1–12.3, A1–A8, T2; ARCHITECTURE.md §20.1 (Repository and Git).
- **Question:** When Git or the repository is odd, broken or slow, does extraction fail clearly instead of lying, hanging or leaking?
- **Try to break:**
  - Kill `git cat-file` half way through a read; make it exit with an error; give it a repository with a damaged object, a missing pack, a ref that points nowhere, an object far larger than memory allows. Does every read reject, and does a process remain?
  - The framing parser: an object whose content contains something that looks like a header; a read that arrives in many small chunks; a name the reader asks for twice at once.
  - Git older than 2.43 or 2.45, or missing: what the message is. Git's output in another locale: does anything parse Git's text apart from the framing? (`rev-parse` answers are read by line.)
  - A hung Git. CI stops a run at 15 minutes because of this worry. Is there anything inside the engine that waits for ever?
- **Done when:** every item has an outcome, and the five lens lines are written.

## Pass 3: What is derived

Tier 3. Cheap to change, but it is what the author sees and acts on.

### Step 3.1: Reviews and findings

- [ ] **Look at:** `reviews.ts`, the edge parts of `edges.ts`, `reading.ts`, `tests/helpers/review-oracle.ts`. **Spec:** VERSION_CONTROL.md §11, F1–F8, T11–T12; ARCHITECTURE.md §3–3.8, §7.
- **Question:** Does the code apply §11 as written, and is §11, applied to real writing, what the author wants?
- **Try to break:**
  - The oracle is "independent". List what it shares with the code under test: `parse`, `norm`, edge extraction, quote search. A bug in a shared piece is invisible to both. Check those pieces directly.
  - Combinations: an edge removed and added back in one commit; the target abandoned and taken up again while a deferral stands; a deferral for a dot that is then retired; a quote that matches twice; a dot that continues and assumes one target; a target with a great many dependants that changes often (the cost note in §12.5).
  - Behaviour on a real week of writing rather than random histories: does `bun dot status` on the sandbox's 80 commits say what the author would expect?
  - `since` and "new" in a report (§11.3): after a rebase that rewrites the commit that made a finding new.
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 3.2: Moments and `history.json`

- [ ] **Look at:** `moments.ts`, `history.ts`, the diff part of `text.ts`. **Spec:** VERSION_CONTROL.md §10, T4, T8; ARCHITECTURE.md §6.7, §13.4.
- **Question:** Are moments faithful, and is what is written for the pages shaped so that Phase 8 can read it safely?
- **Try to break:**
  - T4, faithful moments, on a history with moves, bundles and asset changes.
  - Memory and time for word diffs on a large dot revised many times; a binary asset change; a very long line.
  - `history.json` and its diffs are read by pages as untyped JSON. Is there one type that both the writer and the future reader use, so the shape cannot drift? Phase 8 is the moment to settle it, so this step proposes the shape and does not build the pages.
- **Done when:** every item has an outcome, and the five lens lines are written.

## Pass 4: Build, content and site

Tier 3, and the part of the system that meets the outside world. Reviewed as built so far (Phase 7). It is looked at again after Phase 8.

### Step 4.1: Build, development and deployment

- [ ] **Look at:** `scripts/build.ts`, `dev.ts`, `next.ts`, `src/lib/build.ts`, `src/lib/unshallow.ts`, `src/lib/site/content.ts`, `.github/workflows/check.yml`, `package.json` scripts. **Spec:** VERSION_CONTROL.md §15; ARCHITECTURE.md §15, §16.
- **Question:** Does the build stop when it should, never build from half a history, and do the same thing on Vercel as here?
- **Try to break:**
  - `.generated/` is removed on a failed verdict and written on a good one. Kill the build between `history.json` and `content/`; what do the pages read next?
  - `next start` is run directly by the `start` script and skips the Node guard. Does anything depend on that guard at start?
  - The unshallow fallback builds a URL from environment variables and gives it to `git fetch`. What happens with an unset, odd or fork-shaped owner or repository name, on a preview of a branch that is not the author's?
  - What the author can verify only on Vercel: the open boxes of Phase 7. This step records, for each, the exact observation that would settle it, so the author's push is one step.
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 4.2: Content rules and compiling

- [ ] **Look at:** `src/lib/content/*`, `src/mdx/components.ts`, `src/lib/site/types.ts`. **Spec:** ARCHITECTURE.md §2.6, §14.1–14.3, §15.3 (C1–C3).
- **Question:** Does the check find what the compiler would, and does it enforce what ARCHITECTURE.md §2.6 says content may be?
- **Try to break:**
  - **Agreement.** C3 claims the check finds what the build would. Take a corpus of bodies (valid, invalid, odd MDX, relative addresses, HTML elements, references, definitions, nested lists) and compare `analyse`'s verdict and its addresses with what `compile` does with each. Disagreement is the most structural thing this step can find.
  - **What content may be.** §2.6 says content supplies data and logic lives in site code. The check refuses imports, exports and computation. What does it let through that still behaves as code: `<script>`, `on…` attributes, `javascript:` addresses, `<iframe>`? The author is the only writer, so relevance is low, but the doc's claim is wider than the check. Content rules apply only at `HEAD`, so tightening later is cheap; the question is whether to claim less or check more.
  - The `as unknown as Node` cast at `body.ts:77`: what does it hide?
  - The body cache keys on text only. What it holds depends on the rest of the site at `HEAD` for links and components, which is decided each run; check that the split holds.
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 4.3: Pages, routes and assets

- [ ] **Look at:** `src/app/**`, `src/lib/site/source.ts`, `src/lib/site/types.ts`, `src/lib/history/site.ts`, `next.config.ts`, `tests/next-config.test.ts`. **Spec:** VERSION_CONTROL.md §8.4 (H2), T13; ARCHITECTURE.md §13.1, §14.1.
- **From Step 1.1:** [RV-01](#rv-01-dot-identity-in-the-working-tree) already verifies the mismatch at the page source. Check how the actual routes surface it and which draft errors should appear in development.
- **Question:** Can any route or file ever answer at a dot's address, and does development show what the build will?
- **Try to break:**
  - Development and the build read dots from two sources (`workingTree` and `exported`) behind one `Source` interface. Walk both through the same odd layouts and compare what they list and what they refuse.
  - H2 reads route names, and a test compares its list of Next.js's special files with Next.js's own. What does a Next.js update that adds a convention do? Does the test fail before the site is wrong?
  - Assets are served with their media type and `nosniff`. An SVG opened directly runs its own scripts at the site's origin. State who could be hurt (the origin holds nothing and only the author writes dots) and whether that is an accepted limit that needs a row in §20.1.
  - H2 lives in the history engine but knows Next.js's conventions. Is that the right home, or is it kept there only for the engine's single entry point?
  - Every page reads and checks its entry twice (`generateMetadata` and the page). Only a cost, or two places that can disagree?
- **Done when:** every item has an outcome, and the five lens lines are written.

## Pass 5: The authoring surface

Tier 4 for manners, Tier 2 where a command makes a commit.

### Step 5.1: The CLI's shape

- [ ] **Look at:** `scripts/cli.ts`, `dot.ts`, `prompt.ts`, `writing.ts`, `scripts/commands/*`, `src/lib/authoring/*`. **Spec:** ARCHITECTURE.md §18.2, §18.4 (no prompt without a flag, one shape for errors).
- **From Step 1.3:** [RV-04](#rv-04-cli-fields-can-turn-into-reasons-or-trailers) covers field boundaries shared by the writing commands. Check that the resulting input diagnostics use the CLI's existing usage and error conventions.
- **Question:** Is the line between `scripts/` and `src/lib/authoring/` where the specs put it, and does every command behave the same way?
- **Try to break:**
  - Where logic lives. `scripts/commands/new.ts` (243 lines) reaches into history's `rules` and `parse`; `review.ts` is 278. Is policy sitting in scripts that tests reach only through a process or a scripted terminal?
  - The `spec as unknown as Command` cast in `cli.ts`: what does the type system not know there?
  - Exit codes, `--help`, `--debug`, `--today` and "outside a repository" are meant to work the same for every command. Run every command with every flag in a scratch repository, with no terminal, and compare.
  - Output that two commands each word for themselves (the lines for a finding, the lines for a refusal), against "one function turns a record into text".
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 5.2: Making a commit safely

- [ ] **Look at:** `src/lib/authoring/commit.ts`, `change.ts`, `src/lib/working-tree.ts`, `scripts/writing.ts`. **Spec:** VERSION_CONTROL.md §14.1, T9, P5.
- **From Step 1.1:** [RV-01](#rv-01-dot-identity-in-the-working-tree) already verifies that `revise` stages the previous path on a layout change. Use this step to check that staging both paths would preserve the guarantees around unrelated staged changes and recovery.
- **Question:** Whatever happens while a command commits, is the repository left as it was, or with the commit made, and nothing in between?
- **Try to break:**
  - Interrupt a committing command at each stage (after staging, after `commit-tree`, mid-hook, at a prompt, in the editor) with Ctrl-C and with a kill. What is staged, what temp files remain, what does the next run do?
  - The CLI stages the named dots and commits anything else already staged, which the rules then refuse. Is "refuse and put the index back" exact when the index was partly staged by the author before?
  - A file changed between the check and the commit; a hook that runs at the real commit and changes the tree; the editor left open for ever.
  - What `new --id` does with a file that is not valid, already used, or in a folder that W-rules refuse.
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 5.3: Hooks and Git integration

- [ ] **Look at:** `.githooks/*`, the `--hook` path in `scripts/commands/check.ts`, `package.json` `prepare`, `.vscode/settings.json`. **Spec:** VERSION_CONTROL.md §14, §14.2–14.3, A8; ARCHITECTURE.md §20.1 (hooks).
- **Question:** When Git runs a hook from somewhere other than a tidy terminal, does it still do the right thing?
- **Try to break:**
  - A Git client that does not start from a shell (the editor's source-control panel, a desktop app) may lack `bun` on its path. `pre-push` then fails with "command not found", which blocks the push. Is the message plain, and is failing closed what is wanted? `post-commit` failing is noise only.
  - A linked worktree, a commit from a subfolder, a bare repository, a repository on a path with spaces, `GIT_DIR` set by a wrapper.
  - A fresh clone without `bun install` has no hooks, so the gate is CI and Vercel (a stated limit). Does anything claim more?
  - `post-rewrite` for rebase, amend and `commit --amend` in a rebase; many commits in one rebase (cost per commit).
- **Done when:** every item has an outcome, and the five lens lines are written.

## Pass 6: Tests, tooling and docs

Tier 4, but the tests are what the whole design leans on (ROADMAP.md Principle 3).

### Step 6.1: Do the tests catch things?

- [ ] **Look at:** `tests/coverage.test.ts`, `tests/helpers/*`, `tests/history/guarantees.test.ts`, `random*.test.ts`. **Spec:** ARCHITECTURE.md §18.4; ROADMAP.md Principle 3.
- **Question:** If the code were wrong in a way that matters, would a test fail?
- **Try to break:**
  - **Mutation spot checks.** Choose about 20 small changes to the code that should break a rule or guarantee (flip a comparison, drop a clause, change a trailer key, skip a cache check, swap `since`'s start and end) and run the suite after each. A mutation that survives is a finding about a test. The earlier check-up did this for Phase 4; focus on code added since: findings, moments, caches, the CLI, content rules, the build. Everything runs on a scratch copy.
  - **Oracle independence.** What the two oracles import from `src/`. What they would still agree on if `norm` or `parse` were wrong.
  - **Generator reach.** Which rules the seeded histories can actually break, and how often. A rule that is only ever broken by hand-written fixtures is tested by examples, not by exploration.
  - The coverage test finds a test by its name and checks it mentions the rule's id in a string. What a test can do to satisfy that without testing the boundary.
  - Flakiness and clocks: the timing-ratio test (four times the commits in under eight times as long) on a slow or busy machine; tests that depend on the date; order dependence between files.
  - Runtime: 123 s now, against a limit "look again at two and a half minutes". What the next 50 tests will cost.
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 6.2: Tooling, CI and dependencies

- [ ] **Look at:** `package.json`, `bunfig.toml`, `biome.json`, `tsconfig.json`, `src/lib/history/tsconfig.json`, `.github/workflows/check.yml`, `.githooks/*`, `.lintstagedrc.mjs`, `.gitattributes`, `.editorconfig`. **Spec:** ROADMAP.md Working rules, Repository setup checklist; ARCHITECTURE.md §18.4.
- **Question:** Does the tooling enforce what the docs say it does, and does it fail loudly when something drifts?
- **Try to break:**
  - For each statement in the setup checklist and the engineering rules, find the file that enforces it and what fails if the file is changed. Statements enforced by nothing are named.
  - Bun runs the checks and tests; Node builds the site. List what only Bun exercises and what only Node does.
  - What lint covers (`tests/`, `scripts/`, config) and what its 13 suppressions say about the code they sit in. If every one is "the order matters", is there a helper that would say so once instead of 12 times?
  - Dependencies: what is runtime and what is dev; anything installed that nothing uses; when the update routine last ran.
  - CI: SHA-pinned actions, read-only token, `fetch-depth: 0`, the timeout; anything that runs on a branch push that a fork or a collaborator could abuse.
- **Done when:** every item has an outcome, and the five lens lines are written.

### Step 6.3: The docs match the code

- [ ] **Look at:** all three docs, against the code. **Spec:** ROADMAP.md Principle 4; this is a head start on Phase 9's "read both specs against the code".
- **Question:** Does what the docs say still describe what the code does, and can a reader tell what is built from what is intended?
- **Try to break:**
  - Sample about 40 concrete claims across VERSION_CONTROL.md §5–15, ARCHITECTURE.md §14–18 and the ROADMAP's ticked boxes, spread so every section is touched. For each, find the code or test that makes it true. Record the ones that are false or unsupported.
  - **Built or intended?** ARCHITECTURE.md's layout table (§18.1) lists `src/components/`, `src/lib/index/` and `scripts/network.ts`, which do not exist. §4–5 and §9–12 describe unbuilt features at length. Can a future reader tell, without ROADMAP.md, which sections are live behaviour?
  - **Said twice.** Where the same limit or definition is written in more than one place, so that one can go stale. List them and check them against each other.
  - "Where I am" in ROADMAP.md, against the repository: is it true, and is it enough to start from after a break?
  - Whether a fresh reader could use the docs. Size is 260 KB; the "in short" and "in plain words" sections are the way in. Are they accurate?
- **Done when:** every item has an outcome, doc fixes are listed, and the five lens lines are written. Fixes to doc drift are made in place, and Phase 9's matching box is ticked only if this step was complete enough to count.

## Pass 7: Close

### Step 7.1: Roll up

- [ ] Group every finding by the principle behind it, not by where it was found. Merge findings that are one pattern. Rank by tier and by realism. Re-read the dismissals: does any group of them hide a pattern the individual dismissals did not show?

### Step 7.2: Decide with the author

- [ ] Take [Questions for the author](#questions-for-the-author) and each proposed fix, plainly worded, with cost now and later. Record the decisions here.

### Step 7.3: Fix

- [ ] Fix per pattern, highest level first, in small commits, each with its spec change and a test that fails without it. Pass 1's fixes were made at 1.5.

### Step 7.4: Re-baseline and close

- [ ] Run `bun run check` and compare with Step 0. Move lasting answers into the specs, the friction log and the tests. Fill [Re-review triggers](#re-review-triggers) with what is now known. Archive or delete this file.

## Findings log

An entry is written when a worry has passed the four questions, in this shape:

```text
### RV-01 Short name of the pattern
Step: 1.2 · Tier: 1 · Status: open | decided | fixed | accepted
Where: file:line, and every other place the pattern shows up
What: one or two plain sentences.
Why it is real: the evidence, as in "Evidence" above.
Why it matters here: who meets it, how often, what it costs. Name the design choice it touches, if any.
The pattern: the principle it breaks (VERSION_CONTROL.md §3, ROADMAP.md Principles).
Fix at: the level (principle, spec, shared function, local code), what changes, and why not lower.
If nothing is done: what happens.
Decision: the author's, with the date.
```

### RV-01 Dot identity in the working tree

**Step 1.1 · Tier 2 for the CLI staging defect, Tier 3 for the preview · Fixed in Step 1.5**

The version-control spec identifies a dot by its id, and the authoring spec says `revise` stages the named dots as they are in the working tree. `revise` gets both identity and the staging path from `HEAD`. The preview walks the filesystem and keeps only one entry per id. `new --id` chooses the first matching Git path and passes just that path to staging. Each can therefore act on a different set of files for the same id. [VERSION_CONTROL.md §5](VERSION_CONTROL.md#5-definitions) · [VERSION_CONTROL.md §14.1](VERSION_CONTROL.md#141-cli) · [ARCHITECTURE.md §18.2](ARCHITECTURE.md#182-cli) · [revise.ts](scripts/commands/revise.ts#L35) · [source.ts](src/lib/site/source.ts#L99) · [working-tree.ts](src/lib/working-tree.ts)

**Evidence.**

| Scratch scenario | Observed result |
| --- | --- |
| Add the first image by moving `dots/a.mdx` to `dots/a/index.mdx` and adding `p.svg`. Repeat for the reverse conversion and for moving an edited dot into another folder. | In all three cases `bun dot revise a --summary A --reason <reason>` staged the old path only, reported G4 (dot deleted), then restored the clean index. A Git revision with the same working-tree changes staged together passed the production check. |
| Preview a dot beside a stray image, an empty bundle, and a bundle holding a second dot's text. | The page source returned entries in all three cases. In the nested case it listed `b/index.mdx` as an asset of the outer bundle. The production check reported W3 for each layout. |
| Write drafts `dots/alpha/a.mdx` and `dots/zeta/a.mdx`. | The preview exposed one `a`. `bun dot new --id a` committed `alpha/a.mdx` and left `zeta/a.mdx` untracked. Staging both reproduced W5 in the production check in a separate fixture. |

**Why it matters.** Adding the first image and removing the last are part of normal writing under W3. Moving folders is an explicit part of how Dot organises writing. The false deletion diagnostic sends the author back to a path they just moved correctly. Duplicate drafts are less common, but the preview and `new` currently lose the information needed to tell the author which paths claim the id. The production checker rejects an invalid candidate tree correctly. [ARCHITECTURE.md §2.1–2.3](ARCHITECTURE.md#21-files-and-identity) · [VERSION_CONTROL.md §6](VERSION_CONTROL.md#6-well-formedness)

**Fix at the shared path rules.** Give preview and authoring one way to resolve an id, its text path and its bundle boundary from working-tree entries. Return all candidate paths when an id is ambiguous. Have `revise` compare the committed and working-tree locations and stage both sides of a move or change of form. Keep Git's check of the staged candidate as the publication gate. Define explicitly which layout problems development reports while a draft is in progress. Use the same fixtures to cover lookup, preview and staging. A special case for the first image would leave the reverse conversion, ordinary moves and ambiguous drafts unresolved.

**If left open.** Layout changes continue to require manual staging and committing. The preview can present a draft layout that fails at publication, and `new --id` can commit one of several drafts claiming that id without pointing out the ambiguity.

**Related preview evidence from Step 1.2.** `assumes: [b, b]` and a `quote: " "` both passed the development page source and failed W6 when checked as Git objects. C1's Zod schema describes the field shape but lacks the duplicate-target and normalised-whitespace checks. The same preview fix should surface draft edge problems from `readEdges`, where their meaning already lives. [frontmatter.ts](src/lib/content/frontmatter.ts#L18) · [edges.ts](src/lib/history/edges.ts#L24) · [source.ts](src/lib/site/source.ts#L162)

**Follow-up, found after the first fix.** The first fix gave the preview and the CLI one layout reader, but not one idea of which files exist. The CLI asked Git (tracked files, and untracked files that are not ignored). The preview read everything on disk. A `.DS_Store` in `dots/`, which Finder makes and Git ignores, was therefore reported as a W3 stray file by the preview only. Every preview lookup reads the whole tree, so it stopped every page in development, and the build would never have refused it.

**Follow-up fix, at the shared reader.** `readWorkingTree(root, git)` now takes its list of files from Git itself, so every kind of ignore rule applies (`.gitignore`, `.git/info/exclude`, the author's own ignore file) and no file name is special. `authoringTree` was only a wrapper that supplied that list, so it is gone, and both callers use the reader directly. [VERSION_CONTROL.md §5](VERSION_CONTROL.md#5-definitions) defines the working tree once, and the other places point to it. The tests compare the reader with what `git add --all` stages, and show the same `.DS_Store` as harmless while ignored and an error once it is not. Without the fix four of them fail.

**The executable bit.** The reader first took every regular file as `100644`, so the preview missed an executable `.mdx` that the build refuses under W1. It now reads each file's mode as Git would record it: the execute bit counts where `core.fileMode` is on, which is Git's own setting, and not where it is off. The W1 rule is unchanged and judges the mode it is given. §5 says so, a test compares the reader with `git ls-files --stage`, and the W1 advice now also covers a file that is not in Git yet. One case is not covered: with `core.fileMode` off, a file Git already tracks as executable stays executable in a commit, and the preview calls it ordinary. The history check still catches it, since it is already in a commit.

### RV-02 The depth check misses implicit mappings

**Step 1.2 · Tier 1 · Fixed in Step 1.5**

The pre-parse walker counts collection tokens. A YAML flow sequence entry written `[key: value]` also produces a one-entry mapping when composed. The mapping has no collection token of its own, so the walker counts one collection where the composed frontmatter contains two. Sixteen nested pairs under the root mapping produced depth 33, and 31 pairs produced depth 63. Both parsed under Bun and Node. [VERSION_CONTROL.md §5](VERSION_CONTROL.md#5-definitions) · [parse.ts](src/lib/history/parse.ts#L161)

**Why it matters.** Depth 32 is a published limit on what history accepts. The scratch two-commit history passed the canonical check with a depth-33 historical blob and an ordinary `HEAD`. Once this form enters real history, enforcing the documented limit can make a later build reject that commit. The current content schema uses far shallower structures, and the sandbox history scan found no affected blobs. This is a pre-go-live contract correction with a verified edge case.

**Fix at the pre-composition depth check.** Count the implicit mapping level when walking a flow sequence pair, so every collection produced by the pinned composer counts toward the documented limit before recursion begins. Test the 32/33 boundary for compact, ordinary flow and block forms on both runtimes. Bump the reading and re-check accepted history before applying the stricter verdict to any live repository. Keep the depth cap in the history parser, where older blobs also pass through it.

### RV-03 Reader fingerprints miss changes outside the fixtures

**Step 1.2 · Tier 2 · Open in Step 2.2**

VERSION_CONTROL.md §13 says a reader change discards stale values even before a reading is added. In a scratch copy, changing `MAX_DEPTH` from 32 to 33 kept parser version 6 and the history fingerprint identical. Its CLI check on the same two-commit repository still rejected with W6 using the earlier cache and passed after the cache was removed. The historical blob sat exactly at depth 33, and the current file satisfied the content schema. The old cache's integrity digest was valid throughout. [VERSION_CONTROL.md §13](VERSION_CONTROL.md#13-caching) · [fingerprint.ts](src/lib/history/fingerprint.ts#L17) · [version.ts](src/lib/history/version.ts#L8) · [cache.ts](src/lib/history/cache.ts#L112)

**Why it matters.** This is a failure in the guard during reader development. A refactor can change behaviour on an unrepresented input while a laptop and CI reach different conclusions depending on whether they have an earlier cache. Adding a reading as required changes the existing stamp and clears the stale entries. The experiment shows the gap when that step is missed. The body cache also depends on upstream parse results through `PARSER_VERSION`, while its own fingerprint samples the body analyser. [check.ts](src/lib/check.ts#L58)

**Fix at cache identity.** Carry this into Step 2.2 to design a shared, deterministic identity for the reader code and pinned dependencies that determine a value. Include the upstream parse identity where the body cache consumes its output. Keep sample fingerprints as regression checks and the version history as the record of intentional changes. A larger fixture list can catch more edits and still miss the next unrepresented input.

### RV-04 CLI fields can turn into reasons or trailers

**Step 1.3 · CLI input, with permanent editorial records affected · Fixed in Step 1.5**

The CLI inserts the summary and trailer values into a text template before validating the resulting Git object. When a summary contains a blank line, the remainder can be read as a reason. In scratch repositories `revise` succeeded without `--reason` and the exported moment used that second summary paragraph as its reason. When `--reason` was supplied as well, the moment combined both. `revisit` and `review --checked` accepted the same summary shape. One multiline `--checked` value also produced two `Checked:` trailers when both targets were valid dependencies. The production verifier accepted the resulting messages as valid Git history. [writing.ts](scripts/writing.ts#L44) · [review.ts](scripts/commands/review.ts#L118) · [message.ts](src/lib/history/message.ts#L73)

**Why it matters.** In a paste or scripted command, text supplied as the subject can become the recorded reason. A single option can also record more than one review decision. Both are durable if published. Checking the exact candidate still works as specified, since its message is valid by the time the history rules see it. The missing validation is at the earlier boundary where the CLI still knows which field the user supplied. [VERSION_CONTROL.md §14.1](VERSION_CONTROL.md#141-cli)

**Fix at the shared authoring boundary.** Validate the structured draft before formatting or staging. Require a non-empty one-line summary, one valid id for each `Checked` argument, and the defined fields for each deferral. Keep multiline reasons in `--reason`, and point there in the summary diagnostic. Use the existing id rule and keep checks that depend on the tree or relationships in the candidate validator. Cover pasted summaries and repeated review flags across the writing commands. A `revise`-only check would leave the same loss of field boundaries in `revisit` and `review`.

### RV-05 Recovery advice can prescribe an impossible message

**Step 1.4 · Recovery diagnostics · Fixed in Step 1.5**

For an earlier published commit, `renderProblems` chooses between a replacement `message` and a note-only exemption using a fixed list of rule ids. This treats E2 and D2 as always repairable by rewording. Whether a replacement exists depends on the whole tree and its parent. [problems.ts](src/lib/history/problems.ts#L718) · [VERSION_CONTROL.md §8](VERSION_CONTROL.md#8-commit-rules) · [VERSION_CONTROL.md §9.1](VERSION_CONTROL.md#91-correcting-a-published-commit)

| Published changes | What the report recommended | What passed |
| --- | --- | --- |
| Edit an existing dot and update the README | Replace the message for E2. | A maintenance message worked and the edit stayed in Git without a moment. |
| Introduce a dot and update the README | Replace the message for the same E2. | An editorial message still hit E2, and maintenance hit G5 because it introduces a dot. A note-only exemption worked and kept the new dot without a birth moment. |
| Introduce a dot and edit an existing dot together | Replace the message for D2. | Naming both under `dot:` hit D1 for the existing id. A `revise:` or maintenance message hit G5. A note-only exemption worked and kept both changes. |

Changing only the subject as the move-only R2 fix suggests also gave a second rejection under G2. Removing the `Dot:` trailer along with changing the subject passed. The same issue applies when a maintenance reword leaves `Checked:` or `Defer:` behind. [problems.ts](src/lib/history/problems.ts#L382) · [message.ts](src/lib/history/message.ts#L127)

**Why it matters.** The wrong advice sends an author toward an impossible repair while the bad ancestor keeps descendant pushes blocked. Conversely, a genuine message correction such as R4 can preserve a revision's original moment, so defaulting every case to an exemption would give up useful history.

**Fix at the recovery guidance.** Explain both override forms and when each applies. Reserve a definite recommendation for a repair the checker can establish from the historical change, and otherwise say which conditions the author should verify using the same chain check. Maintenance rewords should include removing the writing trailers. Keep paired regressions where the same reported rule needs different repairs because the tree change differs.

## Looked at and dismissed

One row for each worry that failed the first two questions. The reason is kept so it is not raised again.

| Step | Worry | Why it is not a finding |
| --- | --- | --- |
| 0 | `trim()` in `src/lib/history/message.ts:87` uses the runtime's whitespace, not the fixed list | It only composes the subject of a message the CLI then checks as the real commit, so the fixed list still decides the verdict |
| 1.1 | Adding an asset requires changing W3 or allowing an assetless bundle | Both forms and the transitions between them worked in Git. The W3 diagnostic explained the conversion, and RV-01 identifies the fault in staging the result. |
| 1.1 | The incremental fold loses layout state after a malformed tree | The seeded and targeted histories agreed with the full-tree comparison, including when a later commit removed the violation. Deterministic walk and fold tests already cover the cases that the default seeds missed. |
| 1.1 | The W2 comparison should fold Unicode case and normalise filenames | ARCHITECTURE.md §20.1 explicitly accepts those filesystem differences so a Unicode upgrade cannot change a verdict. The review exercised the agreed ASCII and UTF-8 rules. |
| 1.2 | Reordering or rewrapping quotes creates a new edge, or one target cannot appear under both types | The edge keys agreed after reordering, deduplication and whitespace normalisation, and the two types had independent keys. |
| 1.2 | The CLI's Git stdout decoding currently changes the review shown for a valid history | Direct use on a malformed fixture replaced invalid bytes. W6 excludes that blob from a usable snapshot, and overrides of malformed trees hold the previous snapshot. |
| 1.3 | Dot needs a separate gate for Git-generated `fixup!` and `amend!` subjects | The actual maintenance messages and the autosquashed history matched §7. An interim editorial fixup carrying writing trailers was reported until it was folded into its target. |
| 1.3 | A `commit-msg` hook should clean up editor comments before enforcing the grammar | Git's two cleanup modes stored different messages from the same input. The check of the stored object produced the matching verdict in both cases. |
| 1.4 | An override loses the only revision or requires rewriting the bad tip first | The scratch remote accepted a correction in a later commit, and the subsequent build export retained the original revision SHA and showed its replacement reason. |
| 1.4 | A paragraph break by itself should count as changed content under R2 | The resulting source still compares equal under the explicit `norm` rule. The design records that kind of change as maintenance even when the rendered paragraph layout changes. |

## Questions for the author

Decisions recorded on 2026-12-07.

| Question | Author's decision | Cost |
| --- | --- | --- |
| Should frontmatter accept unused YAML anchors? | Yes. Align the architecture and the parser specification. | Docs and a regression test. The existing reader already accepts these values. [VERSION_CONTROL.md §5](VERSION_CONTROL.md#5-definitions) |
| Should scoped or marked spellings of known writing kinds count as near misses? | Yes. For example, reject `revise(scope):` and `revise!:` without requiring a trailer to detect them. | A classification change before go-live. The local refs contain no such subjects. A later change could require overriding an accepted historical commit. [VERSION_CONTROL.md §7.4](VERSION_CONTROL.md#74-classification) |
| Should the frontmatter depth check count the mappings inside flow sequence pairs? | Yes. Enforce the documented depth of 32 on all collection forms. | A parser change and a new reading. The sandbox chain passes the stricter check. Any later rejection of a previously accepted blob could require an override. [RV-02](#rv-02-the-depth-check-misses-implicit-mappings) |

## Re-review triggers

What to look at again, and when:

- **After Phase 8:** the pages, the shape `history.json` is read in, backlinks, the feed, and anything the design adds to the content rules (Steps 3.2, 4.2, 4.3).
- **Before Phase 10:** Pass 1's list, against any change to the permanent surface since it was signed off, and the repository setup checklist for the real repository (ROADMAP.md).
- **After any change to a tier 1 file** (the message grammar, a history rule, `parse`, the edge syntax): Step 1.5's list.
- **At every `bun outdated`:** whether a pinned package change touches a reader (a new reading in `version.ts`) or a Next.js convention (`src/lib/history/site.ts`).
