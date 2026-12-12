# [dot] Review

How the code and the architecture get reviewed: what to look at, in what order, how to tell a real concern from a worry and how to fix what is real. [ROADMAP.md](ROADMAP.md) says what to build and in what order. [ARCHITECTURE.md](ARCHITECTURE.md) and [VERSION_CONTROL.md](VERSION_CONTROL.md) say what the system is. This file only says how to question what has been built, and keeps the results. Where it disagrees with the specs, they apply.

> **Where I am:** Pass 4 is done: its six findings are fixed, the last, [RV-12](#rv-12-c3-takes-any-lowercase-tag-with-any-attributes), on 2026-12-08 by the author's choice that a dot holds no HTML, after which `bun run check` passed. A seventh finding from the Vercel logs, RV-17, is fixed and pushed, and CI and Vercel passed. Step 4.1's list for Vercel is settled, but for what its result says was skipped. Passes 1 to 3 are done and their fixes committed. Two [questions for the author](#questions-for-the-author) are open.
> **Next action:** [Step 5.1](#step-51-the-clis-shape).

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
| **Frontmatter parsing (W6, §5).** UTF-8 text has exact frontmatter delimiters. YAML uses string keys, preserves values as JSON, rejects aliases, tags and duplicate keys, and counts every collection toward depth 32. Since 2026-12-11, before any real writing, it also rejects comments and anchors, which YAML leaves out of a value without an error; none of the sandbox's history had either. | **Confident after two decisions.** Unused anchors were permitted until 2026-12-11 (see below), and flow sequence pairs consume a mapping level. Correcting the depth checker before go-live protects old snapshots from a future surprise. After go-live, a correction that rejects saved blobs would require overrides. |
| **Links that record reliance (W6–W8, G6, G7, §5).** Typed edges have unique targets per type. Targets exist in the same tree, self-reliance and `continues` cycles are rejected, and new or changed quotes match the target's committed body. A `continues` edge stays while both dots do (G7, the author's choice on 2026-12-11, before any real writing; the sandbox's history had never removed one). Fixed whitespace and ASCII case comparisons keep readings stable. | **Confident.** Optional edge fields can be added where existing accepted values keep their meaning. Quote and edge identity remain stable across rewrapping. |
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

- [x] **Look at:** `src/lib/check.ts`, `src/lib/history/check.ts`, `scripts/dot.ts`, `scripts/commands/check.ts`, `.githooks/*`, `src/lib/authoring/commit.ts`, `src/lib/build.ts`. **Spec:** VERSION_CONTROL.md §14, §14.1–14.3, T9; ARCHITECTURE.md §15.3.
- **Question:** Does every door reach its verdict through `checkChain` with the same inputs, and can the inputs differ in a way that changes the answer?
- **Try to break:**
  - List what each door feeds in: which tip, where the overrides come from (`HEAD`, the pushed commit, the commit being made), whether caches are present, what the environment holds. Any difference that can change a verdict is a finding.
  - Environment leaks. Git sets variables for hooks (`GIT_DIR`, `GIT_INDEX_FILE`, sometimes others) and the engine passes its environment to every Git process it starts, adding only two. Which inherited variables could change what a process reads, and do the hostile-settings tests cover variables, or only config?
  - The CLI checks a commit built with `commit-tree`, then makes a different commit with `git commit`. They are meant to differ only in dates. Do `commit.gpgsign`, `core.commentChar`, `commit.cleanup`, a `prepare-commit-msg` or `pre-commit` hook someone adds, or `core.hooksPath` point elsewhere change that?
  - A missing door: is there any way to land a commit on `main` that no door checks, apart from `--no-verify` (stated as a limit)? Push of a tag, a push from a worktree, `git push origin HEAD:main` from a detached HEAD, a push of a branch ahead of `main`.
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `fd0c3f3`.** In plain words: every door does reach its verdict through the one function, and the pushes that matter are all stopped. Two things differ between the local doors and the build. The local doors judge a commit by the site code in the working tree, and the build judges it by the commit's own code ([RV-06](#rv-06-the-local-doors-judge-a-commit-by-the-working-trees-rule-code)). And the CLI checks the commit it expects Git to make, without reading the one Git made ([RV-07](#rv-07-the-cli-checks-the-commit-it-predicts-and-does-not-read-the-one-git-makes)).

The promises checked were that every door reaches its verdict through `checkChain`, that a push is judged as the commit pushed with the overrides that commit holds, that the CLI makes the commit it checked, and that a refused command leaves the index as it was. All five doors were read. The 67 existing tests of the hooks, the CLI's agreement with the build, the CLI, the repository guards, the Git reader and the build passed. The probes ran in a scratch clone of the project with its own Git settings, the project's real hooks, a bare remote and a fresh clone for the build.

**What each door feeds in.**

| Door | Tip | Overrides read from | Caches | Rule code that judges |
| --- | --- | --- | --- | --- |
| `bun dot check`, `post-commit`, `post-rewrite` | `HEAD` | `HEAD`'s tree | the project's `.next/cache/dot/` | the working tree |
| `pre-push` | each pushed commit, a tag as the commit it names | that commit's tree | the same | the working tree, whichever commit is pushed |
| The CLI's commit | the candidate: `HEAD` as parent, the index's tree, the message file | the candidate's tree | the same | the working tree |
| The build, CI | `HEAD`, after a shallow clone is completed | `HEAD`'s tree | Vercel's kept cache, or none | the commit's own code |

Only the last column differs in a way a verdict can feel. The rest agrees. `checkChain` has three callers, [dot.ts](scripts/dot.ts#L108), [commit.ts](src/lib/authoring/commit.ts#L64) and [build.ts](src/lib/build.ts#L32), and nothing else works out a verdict (`timings.ts` and `synthetic.ts` call `extract` for measurements only). The verdict reads no variable of the project's own: `DOT_TODAY` and `--today` change how a deferral is shown and never an exit code, `NODE_ENV` only picks the page source, and the Vercel variables only decide whether a shallow clone is completed. Caches are the one remaining difference between doors, and belong to Step 2.2.

**Environment.** Git gives hooks `GIT_INDEX_FILE`, `GIT_PREFIX`, `GIT_EXEC_PATH`, `GIT_EDITOR` and `GIT_REFLOG_ACTION`, and in a linked worktree `GIT_DIR`, the worktree's own git folder. This was recorded for a plain commit, `commit -a`, a partial commit, a commit from a subfolder, an amend, a rebase, `git -C`, a linked worktree and a push. None changes what the engine reads: it never opens the index or the working tree, and `GIT_DIR` there names the right repository. Twenty-seven further variables and settings were run against a repository whose tip breaks R4:

| Outcome | Variables and settings |
| --- | --- |
| Same verdict | `GIT_DIR` naming this repository, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_NAMESPACE`, `GIT_ALTERNATE_OBJECT_DIRECTORIES`, `GIT_REPLACE_REF_BASE`, `GIT_NO_REPLACE_OBJECTS=0`, `GIT_NO_LAZY_FETCH=0`, `GIT_DEFAULT_HASH`, `GIT_CEILING_DIRECTORIES`, `GIT_EXEC_PATH`, tracing to standard error, `core.useReplaceRefs`, `core.commentChar`, `core.abbrev`, `core.quotePath`, `i18n.commitEncoding`, `safe.directory`, `LC_ALL=de_DE.UTF-8` |
| Stopped, in Git's words | `GIT_DIR` or `GIT_OBJECT_DIRECTORY` naming nothing, no `git` on `PATH` |
| Stopped, behind a confusing message | `GIT_TRACE=/dev/stdout`, which puts trace lines into what is read as `rev-parse`'s answer: "the repository stores 06:43:12…" |
| **Different verdict** | `GIT_DIR` naming another repository: "no problems", for a repository whose tip breaks R4 |

The helper that builds test repositories removes every `GIT_` variable and sets config through `GIT_CONFIG_*`, so the tests control config and not an inherited variable. Dismissed below.

**The CLI's candidate against the commit Git makes.** The CLI checks a commit made by `commit-tree`, then runs `git commit`. Each case below compares the checked commit with `HEAD` afterwards, and then runs the check on `HEAD`.

| Case | Result |
| --- | --- |
| Plain | Same tree, parent and message. |
| `commit.gpgsign` with SSH signing | `HEAD` gains a `gpgsig` header the candidate lacked. The verdict is the same, but §14.1's "differ only in their dates" is not exact. |
| `i18n.commitEncoding=ISO-8859-1`, an ASCII and a UTF-8 message | Both commits carry the same `encoding` header, with the same verdict. |
| `commit.cleanup=strip`, `core.commentChar=;`, `commit.verbose`, `commit.template`, a reason with `#` and `;` lines and trailing spaces | The stored message is the candidate's byte for byte: `--cleanup=verbatim` makes these settings irrelevant. |
| **A merge in progress** (`MERGE_HEAD`), the merged branch changing no file | The CLI checked a one-parent commit and then made a **two-parent merge commit**, which G1 rejects. It said it had committed, and `post-commit` reported the rejection straight after. [RV-07](#rv-07-the-cli-checks-the-commit-it-predicts-and-does-not-read-the-one-git-makes) |
| **A `commit-msg` hook that adds a `Change-Id:` line** | `HEAD` has a trailer line the candidate lacked, and the check rejects it. §14.4 and P5 exclude such a hook, so it is evidence for the pattern and not a case in its own right. |
| A `pre-commit` hook that rewrites the staged dot | `HEAD`'s tree differs from the checked tree. The verdict passes only because the rewrite was harmless. Same reading. |
| **`commit-tree` fails** (no author identity) or **the check throws** (a shallow clone) | Nothing is committed, and the dot is **left staged**. [RV-08](#rv-08-the-cli-leaves-the-dot-staged-when-the-check-or-commit-tree-throws) |

**Missing doors.** A commit that the build rejects was pushed in twelve shapes through the real hook and a bare remote: a branch ahead of `main`, `HEAD:main` from a detached HEAD, a push by SHA to a new branch, a forced refspec, a lightweight tag, an annotated tag, `--tags`, `--all`, `--mirror`, a tag of a tree, a tag of a blob and a push from a linked worktree. Every one was stopped, and the remote's `main` did not move. A good commit and a branch deletion went through. The remaining ways to reach `main` are the stated ones (`--no-verify`, a clone without `bun install`, a client that runs no hooks such as GitHub's web editor), which CI and Vercel check again (ARCHITECTURE.md §20.1).

**The build.** In a fresh clone `bun scripts/build.ts` stopped on a bad commit before Next.js started, with the rule's message. Not observed: that Vercel runs the `build` script and not `next build`, which is one of Phase 7's open boxes for the author (Step 4.1).

**Five lenses.**

- **Change cost.** Tier 2. All three findings can be fixed at any time. RV-06 touches no history rule.
- **Two implementations.** Each door has one verdict function. The second implementation is the rule code itself: four doors judge with the working tree's copy and the build with the commit's. The CLI also holds a second idea of the commit, the one it expects Git to make.
- **Failure.** `pre-push` fails closed on every error tried: a shallow clone, a missing object folder, no `git`, a tag that names no commit and an unexpected exception (exit 1). The hooks that only report never block. The CLI leaves the dot staged when the check or `commit-tree` throws (RV-08).
- **Edges of input.** Environment, merge state, signing, and hooks that change the commit, all in the tables above. No push shape bypasses the gate.
- **Scale.** `pre-push` checks one chain for each distinct commit pushed, so `--all` with *n* branches is *n* checks, which Step 2.2's warm cache decides. A CLI commit adds one cache entry for a commit nothing keeps only when the candidate and the real commit fall in different seconds; with the same second they are the same object.

### Step 2.2: Caches

- [x] **Look at:** `cache.ts`, `facts.ts`, `fingerprint.ts`, `version.ts`, `src/lib/content/fingerprint.ts`, `openProjectCaches` in `check.ts`. **Spec:** VERSION_CONTROL.md §13, T7; ARCHITECTURE.md §15.4, §17.
- **From Step 1.2:** [RV-03](#rv-03-reader-fingerprints-miss-changes-outside-the-fixtures) records a warm and cold verdict mismatch after a reader edit. Check how the body cache depends on the history reader and which representation T7 compares, including the signed-zero example.
- **Question:** Can a cache ever change a verdict, and does it stay cheap as it grows?
- **Try to break:**
  - T7 says a cache can spare a read and never change a verdict. Fill a cache from one chain, then check another: a rewritten history, a branch, a clone that lacks an object the cache describes. Compare the verdict with the one from empty caches, commit by commit.
  - Damage that still reads as JSON; two processes writing at once (a hook and a build); a cache written by an older checkout of the code; a reader changed without a new reading (the fingerprint test is the guard, so try to change a reader in a way the fixed inputs do not reach).
  - Growth. "The caches only grow" is a stated limit. Measure `blobs.json` and `facts.json` on the synthetic history, and the cost of rewriting the whole file whenever one value is added, which `post-commit` does after every commit. Is there a size where the one-second target fails, and what is it?
  - The `Caches | ProjectCaches` union and the `"analyses" in caches` test: is that a small wart or a sign that the body cache sits in the wrong place?
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `fd0c3f3`.** In plain words: in everything I ran, a cache never changed a verdict, and it stays cheap at the planned size. But the guard that is meant to stop an old cache being used after a reader changes is weaker than the spec says. Of 17 plausible edits to the readers only 5 changed the stamp, and for three of the 12 it missed I showed a run with the old cache giving a different answer from a cold run ([RV-03](#rv-03-reader-fingerprints-miss-changes-outside-the-fixtures), now confirmed).

The promises checked were that a cache can spare a read and never change a verdict (T7), that a file written by other readers or damaged since is discarded whole, that a write is atomic and happens only after extraction and only when something was added, and that the caches stay cheap as they only grow. All of `cache.ts`, `fingerprint.ts`, `version.ts`, `content/fingerprint.ts`, `facts.ts`, `walk.ts` and both cache-opening functions were read. The probes ran in a scratch clone of the project, on seeded histories from the test helpers, and on synthetic repositories made by `scripts/synthetic.ts`. The existing cache, fingerprint and package tests were **not re-run in this step**: the command runner failed at the end, after the probes. Nothing here depends on them, and they run in Step 7.4's full check.

**Can a cache change a verdict?** The existing tests compare no cache, a filling one, a full one, subsets and a clone. These probes add what they do not cover. In every case the verdict, problems and findings were compared with a run on empty caches.

| Probe | Result |
| --- | --- |
| Every commit of a chain as the tip, caches filling as they go (the project's own 87 commits, two seeded writing histories and two seeded random ones: 235 tips) | Same at every tip. The seeded histories fail the content rules at nearly every tip, so only the project's own history (55 tips with no problem, findings compared) exercises the clean side. |
| A chain rewritten with new SHAs and the same trees, checked with the first chain's caches (every third tip, three histories) | Same. |
| A partial clone with no blobs, given the full repository's caches | Same as the full clone. Cold, it stops with "incomplete history", which is T7's own statement. |
| The same process twice, then the caches reopened from their files, against cold | Same on all five histories. Also same with every value that goes into or comes out of a cache frozen: nothing writes to a value a cache holds. |
| Eight `bun dot check` at once on an empty cache | All eight gave one verdict. Each file was valid, nothing was left over, and the next run found everything in the cache. |
| A writer killed between writing and renaming | By hand: `facts.json.<id>.tmp` stays, and no later run removes it. |
| Two writers with different additions | By reasoning: the later rename wins and the other's additions are gone. This costs time and not correctness. |
| A file written by an older checkout | By reasoning and the existing tests: its stamp differs, so it is discarded whole. Two checkouts that keep switching drop each other's file each time. |

**Does the stamp catch a changed reader?** Seventeen edits that a refactor or a slip could make, each applied alone to a scratch copy and each changing what a reader returns for some input. The question was only whether the stamp changed. (The depth edit is the one RV-03 first found.)

| Stamp | Edits |
| --- | --- |
| **Changed** (5) | `MAX_DEPTH` 32 to 33; U+00A0 not whitespace; U+2028 not whitespace; `changes` not sorted; `href` not an address in a body |
| **Not seen, changes a verdict** (10) | A closing line `---` with a trailing space accepted; the safe-integer check dropped; ids may be upper case; a whitespace-only quote allowed; an edge entry may carry a `note` key; `status: Abandoned` withdraws; only the first parent of a commit kept; a deletion outside `dots/` not noticed; the executable bit ignored; a change of mode alone not a change |
| **Not seen, changes a value** (2) | U+205F not whitespace; duplicate quotes kept |

The depth edit is now caught only because the Step 1.5 depth fix added a depth-33 text to the fixed inputs. Three of the unseen edits were run end to end, in a repository holding the case, with the cache the original code had filled, against a cold run of the same edited code:

| Edit | Original, cold | Edited, with the old cache | Edited, cold |
| --- | --- | --- | --- |
| Only the first parent kept | G1: a merge commit | G1 | **no problems** |
| A deletion outside `dots/` not noticed | E2 | E2 | **no problems** |
| The executable bit ignored | W1 | W1 | **no problems** |

**Growth and cost.** Synthetic histories, every dot directly in `dots/`, commits and dots scaled together. "After one more commit" is `post-commit`'s check, which rewrites each file that gained an entry.

| History | Cold | Warm | After one more commit | Caches |
| --- | ---: | ---: | ---: | ---: |
| The plan: 12,000 commits, 3,650 dots | 4.7 s | 0.31 s | 0.35 to 0.37 s | 15.0 MB: `blobs.json` 9.2, `facts.json` 5.5, `bodies.json` 0.27 |
| Three times the plan: 36,000 commits, 10,950 dots | 34 s | 0.91 s | 0.96 s | 44.6 MB |
| Five times the plan: 60,000 commits, 18,250 dots | 92 s | 1.55 s | 1.49 s | 74.8 MB |

At the planned size, rewriting the whole file after one addition costs about 50 ms of a 0.37 s check, so the target of one second holds with room. It stops holding at about three times the plan in both commits and dots. The cold figure grows faster than the size, because the one big tree is decoded at each commit; it is paid once after each reader change. The two stamps are also worked out again by every process, 16 ms and 20 ms, or 11% of a warm check.

**The union.** `checkChain` takes `Caches | ProjectCaches` and tests `"analyses" in caches`. `ProjectCaches extends Caches`, the fold never reads the body cache, and no caller passes a bare `Caches` to `checkChain` (by reading: `dot.ts`, `build.ts` and `commit.ts` all pass the project's). So the body cache is in the right place, the content layer's, and the test is only a runtime check of something the type could require. Dismissed below.

**Five lenses.**

- **Change cost.** Tier 2. The stamp is the one part that leans on a habit: an edit to a reader that the fixed inputs do not reach, with no new reading, goes unnoticed. The fix can be made at any time and changes no history rule.
- **Two implementations.** Four mechanisms say "the readers changed" (Step 0, entry 7). Two of them, the stamp's fixed inputs and the manual reading, depend on a person or a list to be complete. The source of the readers is the one fact none of them uses.
- **Failure.** A cache that cannot be read, is damaged or was written by other readers is discarded whole. A cache that cannot be written costs time. A killed writer leaves a temporary file that nothing removes, which is as large as its file (9 MB at the plan).
- **Edges of input.** Another chain, a rewritten chain, a partial clone, a damaged file, eight writers at once and `-0` all agreed or failed in the stated way. T7 holds as equality of JSON: `-0` becomes `0` after a cache's round trip, the schema takes both (`int().min(0)`) and pages read JSON. The spec's wording should say so.
- **Scale.** Measured above. The target holds to about three times the plan. Re-measure at about 30,000 commits or 40 MB of caches.

### Step 2.3: Talking to Git

- [x] **Look at:** `git.ts`, `repository.ts`, `walk.ts`, `extract.ts`, `tree.ts`. **Spec:** VERSION_CONTROL.md §12.1–12.3, A1–A8, T2; ARCHITECTURE.md §20.1 (Repository and Git).
- **Question:** When Git or the repository is odd, broken or slow, does extraction fail clearly instead of lying, hanging or leaking?
- **Try to break:**
  - Kill `git cat-file` half way through a read; make it exit with an error; give it a repository with a damaged object, a missing pack, a ref that points nowhere, an object far larger than memory allows. Does every read reject, and does a process remain?
  - The framing parser: an object whose content contains something that looks like a header; a read that arrives in many small chunks; a name the reader asks for twice at once.
  - Git older than 2.43 or 2.45, or missing: what the message is. Git's output in another locale: does anything parse Git's text apart from the framing? (`rev-parse` answers are read by line.)
  - A hung Git. CI stops a run at 15 minutes because of this worry. Is there anything inside the engine that waits for ever?
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `fd0c3f3`.** In plain words: when Git or the repository is broken, extraction fails and says so. It never gave a verdict from a damaged history, and it never left a process behind. Where it falls short is the words. One failure is reported as "not in this clone" for an object that is there but damaged, one as "exit code null", and one (an object over 4 GiB) does not become a failure at all: the read waits for ever ([RV-09](#rv-09-three-failures-of-git-reach-the-author-in-the-wrong-words-or-not-at-all), a local finding). The tree comparison agreed with Git on 600 random pairs.

The promises checked were that a constant number of Git processes runs, that any object extraction cannot read fails it whatever the cause (§12.2), that a damaged repository never passes for an empty one (§12.1), that the framing is exact for any content (A4), that the tree comparison gives Git's own answer (§12.3), and that a failure of Git is reported in Git's words and is never a fact about the history. All five files were read, with `facts.ts` and `commit.ts`, which they call. The probes ran in the scratchpad: real Git in scratch repositories, and a stand-in `git` script where a real Git could not be made to misbehave. The 40 existing tests of the object reader, `findTip` and the walk passed. Existing tests already cover: the framing with content that looks like a header and a 3 MB blob, 300 reads at once from one process, a stand-in Git that dies, garbles or answers out of turn, a shallow and a partial clone, a damaged branch, and one changed entry among names Git orders unusually.

**Killing `git cat-file`.** A blob of 1.5 GB (zeros, so Git stores it small) was read beside two small reads, and Git was killed 120 ms in, while the blob streamed.

| Kill | Result |
| --- | --- |
| `SIGKILL` and `SIGTERM`, mid-stream | The read that had finished kept its answer. Every read after it rejected with the same error, `close()` resolved, no process was left, and a read asked afterwards rejected at once |
| `SIGKILL`, idle, then a read | Rejected with "git cat-file --batch stopped (exit code null): " |
| The process that started Git killed (`SIGKILL`, `SIGTERM`, and `SIGINT` with its default handling) | `cat-file` ended each time: it reads its standard input, which closed. Nothing was orphaned |

**A damaged repository.** Twenty-two kinds of damage, each in a fresh three-commit repository, read with `extract` and `checkChain`. Each took under 30 ms and started one to three Git processes, and none left one behind.

| Outcome | Damage |
| --- | --- |
| Refused: "incomplete history … is not in this clone" (**9**) | A commit, a tree or a blob missing from the loose objects; a loose commit, tree or blob that is garbage, which `cat-file` answers as `missing`; the pack deleted with its index left; the pack truncated; a branch naming an object that does not exist |
| Refused, in Git's words (**5**) | A loose blob truncated ("unable to stream"); a bit flipped in the pack ("packed object … is corrupt"); a garbage `HEAD` file ("not a git repository"); a bad config line; an unknown repository extension |
| Refused, in the engine's words (**5**) | A branch naming a tree, a blob or an annotated tag ("expected … to be a commit, but it is a tree"); an empty or garbage branch file ("HEAD cannot be read: its branch … exists but names no readable commit") |
| Accepted (**3**) | `HEAD` naming a branch that does not exist, which is an unborn branch, as it is to Git; `objects/info/alternates` naming a missing folder, when every object is local; a loose blob rewritten as valid zlib with other content, which Git serves unchecked |

The first row shows a wording problem: a damaged loose object is called "not in this clone", and the message goes on to say "needs a full clone, neither shallow nor partial". It is part of RV-09.

**The framing, and the size of an object.** A stand-in `git` answered in shapes a real one rarely does.

| Case | Result |
| --- | --- |
| The header, the body and the closing newline arriving one byte at a time | Read exactly |
| A body holding `<sha> missing` and a fake `<sha> blob 3` header | Read as content |
| Two empty objects, a missing one and a third empty one, back to back | Four answers, in order |
| The same SHA asked twice at once | Two answers |
| A header claiming 1, 2 or 4 GiB, with no body | The read waits for the body, as it should |
| **A header claiming more than 4 GiB** (Bun's limit for a buffer is 4,294,967,296) | `Buffer.allocUnsafe` throws a `RangeError` inside the stream's `data` handler. It is **not** turned into a failure: Bun printed the trace, carried on, and the read **never settled** |

Only commits, trees, `.mdx` blobs, the overrides file and the site's folders are read, so no real history comes near 4 GiB, and RV-09 records the case only because it is the one place the engine's own code can wait for ever.

**The tree comparison against Git.** `diffTrees` and `listTree` were compared with `git ls-tree` on 600 pairs of trees written by `git mktree`, the second a mutation of the first. They held 802 differences, of which 269 changed the type of an entry, 117 had names that are not UTF-8, 49 had a folder beside a file whose name begins with the folder's, and 36 changed only the mode, with files, executables, symlinks, folders and submodule entries. **No mismatch.** My own check of the check: with the rule that a folder sorts as `name/` removed, my comparison caught it once in 600 pairs, so it is a weak guard for that rule. The project's own test, "finds one changed entry among names Git orders unusually", failed at once on the same change in a scratch copy, so that rule is guarded where it should be.

**Objects Git would not write.** These were made with `git hash-object --literally`, which is the only way to get them, and put at the tip.

| Object | Result |
| --- | --- |
| A tree not in Git's order; the same name twice; an empty name; `dots` replaced by a tree with a name twice and unsorted | Accepted, with the same count of problems as the plain history. The comparison assumes sorted, unique names and does not check |
| A tree entry cut short, or a mode that is not a number | "a tree object cannot be read", with no object named |
| A commit with no `tree` line, a `tree` or `parent` that is not a SHA, no committer, a committer time that is not a number, or empty | "commit `<sha>` cannot be read" |
| A commit whose tree is a blob | "expected `<sha>` to be a tree, but it is a blob" |

Git does not write these. `git fsck` reports them (`treeNotSorted`, `duplicateEntries`, `emptyName`), and a push into a repository with `receive.fsckObjects` set refuses them (not tried). Dismissed below.

**Git missing, old or hung.**

| Case | Result |
| --- | --- |
| No `git` on `PATH` | `git rev-parse …: Executable not found in $PATH: "git"` for both a command and the reader. Plain enough (by reasoning, Node says `spawn git ENOENT`) |
| An old Git without `rev-parse --show-object-format` (emulated: such a Git prints the option back) | "the repository stores --show-object-format objects; [dot] reads only SHA-1 repositories". Wrong words, loud |
| An old Git without `show-ref --exists` (before 2.43; emulated with Git's own usage error), on an empty repository | `GitError`: "git show-ref --exists refs/heads/main failed (exit code 129): error: unknown option `exists'" and then Git's usage text. Loud, and §20.1 states it. Nothing in the code or the docs checks the version |
| A stand-in `git` that sleeps for an hour in `rev-parse`, and one that does in `cat-file` | Both were still waiting after 8 s. Nothing in `src/` or `scripts/` has a timer, except `dev.ts`'s debounce, so every wait is a wait on Git |
| Git older than 2.45 and a partial clone | **Not run**: no old Git here. By reasoning, from §20.1: it would fetch what is missing |
| Git's text in another locale | **Not exercised**: this machine's Git has no translations (a German setting still gave English). By reading, the engine parses only machine output: `rev-parse`'s three lines, `symbolic-ref`'s ref name, exit codes, and framing. Step 2.1 also ran `LC_ALL=de_DE.UTF-8` with the same verdict. The CLI's other uses (`ls-files -z`, `config --type=bool`, `cat-file -t`) are machine formats too |

**Valid but odd states** gave the verdict of the plain repository: a reftable repository (empty, and with a commit), `.git/info/grafts` cutting `HEAD` from its parent, a replace ref for the root commit, and a linked worktree.

**Five lenses.**

- **Change cost.** Tier 2. RV-09 is local code and wording and touches no history rule.
- **Two implementations.** Git's own reading of a tree (`ls-tree`) and the engine's agree. What "missing" means has one place, `requireObject`. One thing to carry forward: `bodyOf` in the CLI gives exit code 128, which is every fatal error Git has, as an answer meaning "no such object" (Step 5.2).
- **Failure.** All 19 refusals fail closed, with no process left, and a killed Git or a killed parent leaves nothing. What fails is the words: "exit code null" for a signal, "not in this clone" for a damaged object, "a tree object cannot be read" without the tree, and a read that waits for ever over 4 GiB (RV-09).
- **Edges of input.** Framing, names and modes, other Git states and a missing, old or silent Git are in the tables above. Not run: an old Git with a partial clone, and a Git that is translated.
- **Scale.** An object is held whole in memory, and the largest read is a `.mdx` file, so the limit is the one in RV-09. Many reads at once and the planned size were measured in Step 2.2 and the existing tests.

## Pass 3: What is derived

Tier 3. Cheap to change, but it is what the author sees and acts on.

### Step 3.1: Reviews and findings

- [x] **Look at:** `reviews.ts`, the edge parts of `edges.ts`, `reading.ts`, `tests/helpers/review-oracle.ts`. **Spec:** VERSION_CONTROL.md §11, F1–F8, T11–T12; ARCHITECTURE.md §3–3.8, §7.
- **Question:** Does the code apply §11 as written, and is §11, applied to real writing, what the author wants?
- **Try to break:**
  - The oracle is "independent". List what it shares with the code under test: `parse`, `norm`, edge extraction, quote search. A bug in a shared piece is invisible to both. Check those pieces directly.
  - Combinations: an edge removed and added back in one commit; the target abandoned and taken up again while a deferral stands; a deferral for a dot that is then retired; a quote that matches twice; a dot that continues and assumes one target; a target with a great many dependants that changes often (the cost note in §12.5).
  - Behaviour on a real week of writing rather than random histories: does `bun dot status` on the sandbox's 80 commits say what the author would expect?
  - `since` and "new" in a report (§11.3): after a rebase that rewrites the commit that made a finding new.
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `86967e4`.** In plain words: the code applies §11 as written. In everything run, no finding was wrongly raised or lost, and each held the commits §11 names. Where it falls short is what the author is told about one: three of the four places that put a finding into words get abandonment wrong, or its date ([RV-10](#rv-10-a-finding-is-put-into-words-in-four-places-and-three-get-it-wrong)). Two behaviours that follow the spec are questions for the author ([below](#questions-for-the-author)).

**The oracle.** `tests/helpers/review-oracle.ts` works out `start`, the checks, the baseline, `rel`, `since`, the deferral and the order for itself. It shares four pieces with the code: `parse`, `norm`, edge reading (`readEdges`) and message classification (`classify`). Each was checked on its own.

| Check | Outcome |
| --- | --- |
| `norm` against a plain reading of §5, and against this runtime's `\s` | No difference over every BMP code unit, nor over 20,000 random strings |
| Edge shapes: a target twice in a type, under both types, `null`, empty and blank quotes, `__proto__` and `constructor` keys, not a list | Each read or refused as §5 and W6 say; reordered, rewrapped and repeated quotes give one key |
| Trailers: no space, two spaces, lower case, outside the last paragraph, two `Defer:` for one dot | Refused by the grammar, or (two `Defer:`) by K4 |
| Random writing histories, far past the default 8 seeds | 300 seeds of 60 commits, and 40 of 80: at every prefix the findings equal §11's |

**Combinations**, each through the real CLI on a scratch repository.

| Case | Outcome |
| --- | --- |
| A deferral, then the target abandoned, then taken up again | Set aside while abandoned, back when the target returns, as §11.3 says |
| A dependant retired with a deferral, then revived | Listed as not counted while retired; returns with its age and deferral |
| `continues` and `assumes` on one target, the quote gone | Two findings. `Checked:` is refused by K3 with a plain fix; after requoting, the `continues` finding remains |
| The same edge written the long way; removed and added back over two commits | Kept as one instance; a new instance with nothing to review (§11.1) |
| A quote that matches twice, the sentence relied on removed | No finding, because the quote still occurs. A [question](#questions-for-the-author) |
| A deferral, then a further change | The finding is no longer hidden, but the report after that commit does not name it. A [question](#questions-for-the-author) |

**Cost, a target with many dependants** (§12.5), history rules and reviews together:

| Dependants × changes | Quoted | Target's size | Time |
| ---: | --- | ---: | ---: |
| 300 × 300 | half | 4 KB | 35 ms |
| 1,000 × 500 | none | 4 KB | 78 ms |
| 1,000 × 500 | all | 4 KB | 0.2 s |
| 1,000 × 500 | all | 40 KB | 1.0 s |

**Real writing, and rebases.** `bun dot status` and `review` on the sandbox's history gave one finding (`two-paths` continues `small-first-steps`, revised after it) and one open question, which is what the commits say. With the hooks on, a rebase that rewrote the commit that caused a finding reported it as new again, which is the definition (§11.3, ARCHITECTURE.md §7.6). A rebase that did not left it counted only, and an empty `revisit:` survived a rebase.

**Five lenses.**

- **Change cost.** Tier 3: findings are recomputed on every build. `Checked:`, `Defer:` and K1–K4 are Tier 1, and nothing found here touches them.
- **Two implementations.** A finding is worded in four places (RV-10). "Which quotes occur" is worked out in `rules.ts` and in `reviews.ts`, and "hidden until its date" in `check.ts` and `status.ts`. The last two pairs agree and are a cleanup, not findings.
- **Failure.** All of it is read-only. A history that breaks a rule gives no findings, and `status` says why instead of showing old ones.
- **Edges of input.** Time zones show through in the days printed, which ROADMAP's friction log already holds for Phase 8. A `status` that a kind does not have is refused by C1 before findings are worked out.
- **Scale.** As above: far under the one-second target at anything like the planned size.

### Step 3.2: Moments and `history.json`

- **From Step 3.1:** a finding holds `since`, when the target first differed, and not when it was abandoned ([RV-10](#rv-10-a-finding-is-put-into-words-in-four-places-and-three-get-it-wrong)). A page built from `history.json` could repeat the mistake. Decide whether the data should hold the second date.

- [x] **Look at:** `moments.ts`, `history.ts`, the diff part of `text.ts`. **Spec:** VERSION_CONTROL.md §10, T4, T8; ARCHITECTURE.md §6.7, §13.4.
- **Question:** Are moments faithful, and is what is written for the pages shaped so that Phase 8 can read it safely?
- **Try to break:**
  - T4, faithful moments, on a history with moves, bundles and asset changes.
  - Memory and time for word diffs on a large dot revised many times; a binary asset change; a very long line.
  - `history.json` and its diffs are read by pages as untyped JSON. Is there one type that both the writer and the future reader use, so the shape cannot drift? Phase 8 is the moment to settle it, so this step proposes the shape and does not build the pages.
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `86967e4`.** In plain words: moments are faithful. Everything checked against Git itself matched, and nothing here is a finding. Nothing reads `history.json` yet, and a page would find two things missing, which are proposed below for Phase 8. One cost is worth knowing: a large dot largely rewritten is expensive to diff, and every build pays it again. (`text.ts` has no diff part; the word diff is in `moments.ts`.)

**T4 and what is beside it.** The existing T4 test already checks the dots changed, paths, fields and assets against an independent fold. This added the rest, read with `git ls-tree` and `git cat-file`.

| Checked over 60 random writing histories of 60 commits | Count | Mismatches |
| --- | ---: | ---: |
| Moments: one per writing commit, in chain order, with Git's committer time and each dot's version | 2,593 | 0 |
| Word diffs: `same` and `del` give back the old body exactly, `same` and `ins` the new one | 2,468 | 0 |
| `versions`: each object of each dot with the first commit holding it | 3,095 | 0 |
| `dots` at `HEAD`; each finding's commits and baseline version | 352; 225 | 0 |

Word diffs also gave back both texts on 60,000 random pairs of awkward text: CRLF, odd spaces, emoji, CJK, combining marks, a NUL and lone surrogates. A one-word change on a 100,000-word line took 11 ms, and a changed binary asset is `mod` with no diff.

**Cost of a word diff** grows with how much changed, not with how long the dot is:

| Words | 5% changed | Half changed | All changed |
| ---: | ---: | ---: | ---: |
| 500 | 2 ms | 16 ms | 54 ms |
| 2,000 | 3 ms | 0.24 s | 1.2 s |
| 5,000 | 16 ms | 1.6 s | 5.6 s |
| 10,000 | 64 ms | 6.5 s | 22 s |

**At the planned size** (12,000 commits, 3,650 dots, 10,782 writing commits): the moments take 31 ms, every word diff 0.26 s, and writing `history.json` (6.0 MB) with its 10,782 diff files (7.4 MB) about 2 s. The build and, after each commit, `bun dev` pay that. Parsing `history.json` takes 13 ms.

**Proposed shape for Phase 8** (built 2026-12-12, in Phase 8 Step 8.1: items 1 and 2 as proposed, `At` holding `at` and `day` both; item 3 as proposed; item 4 decided as the titles at `HEAD`, by default, ARCHITECTURE.md §13.5):

1. **One reader beside the writer.** `history.ts` gains `readHistory(root)` and `readDiffs(root, sha)`, and a name for `Record<Id, Diff>`. The file names stay private to it, so no page spells a path. It reads once per process, and fails plainly if `parser` is not the running `PARSER_VERSION`.
2. **A time on every commit a finding names.** `At` gains `at`. Today a finding whose `since` or `baseline` is a maintenance commit has a SHA and no time anywhere in `history.json`, so a page cannot show its age, which §11.3 says runs from `since`. The two lookups the CLI does for the same thing would go.
3. **No second date for abandonment** (the question from Step 3.1). The moment that abandoned a dot is already in `moments`, as a change of `status` to `abandoned`. Where a maintenance commit did it there is no moment, and a page says "abandoned" without a date.
4. **Titles are not in a moment.** ARCHITECTURE.md §13.5 titles a feed item with the dots' titles. Decide whether those are the titles at `HEAD`, which pages can read now, or the titles at the time, which a moment would have to hold.

**Five lenses.**

- **Change cost.** Tier 3: `history.json` and the diffs are recomputed on every build and can change shape at any time (§18).
- **Two implementations.** Moments are made in one place. When pages arrive, the reader belongs beside the writer (proposal 1).
- **Failure.** Diffs are written first, `history.json` is renamed into place and stale diffs go last; a chain that breaks a rule leaves neither. Two writers at once ran clean three times at the planned size.
- **Edges of input.** As above: awkward text, binary assets, a very long line, moves, a file becoming a bundle, overrides.
- **Scale.** As above. The one sharp edge is the word diff of a large rewrite.

## Pass 4: Build, content and site

Tier 3, and the part of the system that meets the outside world. Reviewed as built so far (Phase 7). It is looked at again after Phase 8.

### Step 4.1: Build, development and deployment

- [x] **Look at:** `scripts/build.ts`, `dev.ts`, `next.ts`, `src/lib/build.ts`, `src/lib/unshallow.ts`, `src/lib/site/content.ts`, `.github/workflows/check.yml`, `package.json` scripts. **Spec:** VERSION_CONTROL.md §15; ARCHITECTURE.md §15, §16.
- **From Step 2.3:** `git fetch --unshallow` is the one Git command that reaches a network, and `git.run` has no timeout, so a hung fetch waits for CI's limit. Also find out which Git version Vercel's build image and the Actions runner have: §20.1 needs 2.45 or later to refuse a partial clone and 2.43 or later for an empty repository, and nothing checks.
- **Question:** Does the build stop when it should, never build from half a history, and do the same thing on Vercel as here?
- **Try to break:**
  - `.generated/` is removed on a failed verdict and written on a good one. Kill the build between `history.json` and `content/`; what do the pages read next?
  - `next start` is run directly by the `start` script and skips the Node guard. Does anything depend on that guard at start?
  - The unshallow fallback builds a URL from environment variables and gives it to `git fetch`. What happens with an unset, odd or fork-shaped owner or repository name, on a preview of a branch that is not the author's?
  - What the author can verify only on Vercel: the open boxes of Phase 7. This step records, for each, the exact observation that would settle it, so the author's push is one step.
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `a3ab0ed`.** In plain words: the build stops when it should, and in everything run here nothing could be deployed from half a history. The fallback for a shallow clone completed every shape of clone a deployment makes, and stopped with a message when it could not. One local weakness: a failure after the checks gives a stack trace and leaves `.generated/` half new and half old ([RV-11](#rv-11-a-build-that-fails-after-the-checks-leaves-a-stack-trace-and-half-of-generated)). What only Vercel can show is listed below as observations for one push. Linux was not tried: Docker is not running here, and CI has not yet seen the commits since `6a9ac4e`.

**The shallow-clone fallback.** A depth-10 clone of one ref, then the project's own `completeHistory`.

| Deployment | Outcome |
| --- | --- |
| `main`; a branch with 3 commits of its own; one with 15, more than the clone holds; an older commit of `main` | Complete, and checked in full |
| The source is another repository; the branch was deleted and pruned meanwhile | Still shallow, and stopped: "incomplete history: this is a shallow clone" |
| The source does not exist | Stopped: "fetching the rest from … failed" |

**Build, development and start.**

| Try | Outcome |
| --- | --- |
| A failure between `history.json` and `content/` | `next build` is never reached, and the next run writes both again. The half state stays on disk meanwhile (RV-11) |
| `next start` with `.generated/` removed | Every page and asset served, and unknown addresses 404, all from prerendered output. Nothing at request time reads it or depends on the Node guard |
| `dev`'s watch on `.git/logs/HEAD` | Noticed commits and resets, and still did after `git reflog expire` replaced the file |
| The three `try/` branches, rebased onto `main` in a scratch clone | Each build stops before Next.js: C1 `confidence` should be a number; C2 `/nowhere` is not a dot, line 7; C3 an `import` or `export`, line 7 |
| Git on the runner and on Vercel (from Step 2.3) | GitHub's `ubuntu-24.04` image 20261129 has Git 2.56.1, past the 2.45 that §20.1 needs. Vercel lists Node 26 as available, and states no Git or Bun version |
| A Turbopack panic | One build earlier in the day printed a Rust panic from inside Turbopack ("task … no longer exists") and still succeeded. Not seen again in 12 builds |

**What to look for on Vercel, so one push settles it.** First rebase the `try/` branches, which are older than the review's fixes, so that Vercel builds the current code: `for b in bad-frontmatter broken-link disallowed-mdx; do git rebase main try/$b; done; git switch main`.

| Do | It is settled when the log or response shows |
| --- | --- |
| Push `main` | "Checked HEAD, N commits and 7 dots: no problems", N being `git rev-list --count main`, before "▲ Next.js"; no "The rules that judged this" line and no "panicked" |
| Push the three `try/` branches with `--no-verify` | Each preview fails with "[dot] The build is stopped" and its rule as above, without "▲ Next.js", and CI fails too |
| On Preview, unset `VERCEL_DEEP_CLONE` and push a branch | The same "Checked HEAD" line with every commit counted, not 10 |
| Also set `DOT_NO_UNSHALLOW=1` there | "incomplete history: this is a shallow clone" |
| On one preview, set the Build Command to `git --version && bun --version && bun run build` | Git 2.45 or later, and which Bun Vercel uses. Restore the command afterwards |
| `curl -sI <preview>/two-paths/sketch.svg`, twice | `x-vercel-cache` of `PRERENDER` or `HIT` |

Phase 7 also had an unticked box, "a dot with no text renders its title and does not fail the build". It holds here (`hey` builds as a title alone). A test now covers it and the box is ticked.

**Settled so far, 2026-12-07, at `1bfaba5`.** CI passed and Vercel deployed it. On production, `/two-paths/sketch.svg` answered `PRERENDER` and then `HIT`, with its media type and `nosniff`; `/hey` shows its title and an unknown address is a 404. The build log of the first row is behind Vercel's sign-in and was not read.

**After the pushes of `06e70e2` and the three `try/` branches.** `main` passed CI and deployed. Each `try/` branch, one dot file away from it, failed CI and Vercel, and its preview address shows Vercel's "Deployment has failed" page for every path. Production has no page for the tried dot. Their logs, read by the author, settle the second row: each stopped at `bun run build` with its rule and the message expected, and never reached Next.js. `main`'s log says 104 commits and 7 dots, no problems. Vercel ran Bun 1.4.4, as pinned; its Git version was not shown. The logs also showed [RV-17](#rv-17-a-content-problems-advice-mentions-an-override).

**The shallow clone, 2026-12-08.** With `VERCEL_DEEP_CLONE` removed from Preview, as the author confirms, `try/shallow` built and deployed, so the fallback fetched the history. The `DOT_NO_UNSHALLOW` row was skipped by the author's choice and rests on the tests, as does the Build Command row's Git version, still unseen.

**Five lenses.**

- **Change cost.** Tiers 3 and 4: nothing here touches what history accepts.
- **Two implementations.** "Read an object the build needs" is written in `requireObject` and again in `site/content.ts` (RV-11). The Node line is read from `package.json` by CI and by `next.ts` alike.
- **Failure.** A broken rule or an incomplete history stops the build in plain words and the live site stays. The exception is RV-11.
- **Edges of input.** The fetch address is one argument that begins `https://github.com/`, so no owner or repository name can become an option or another host (by reasoning). A repository with no commit stops `dev` with an error from the watch.
- **Scale.** Writing `.generated/` was measured in Step 3.2. Fetching a history of the planned size on Vercel is not measured.

### Step 4.2: Content rules and compiling

- [x] **Look at:** `src/lib/content/*`, `src/mdx/components.ts`, `src/lib/site/types.ts`. **Spec:** ARCHITECTURE.md §2.6, §14.1–14.3, §15.3 (C1–C3).
- **Question:** Does the check find what the compiler would, and does it enforce what ARCHITECTURE.md §2.6 says content may be?
- **Try to break:**
  - **Agreement.** C3 claims the check finds what the build would. Take a corpus of bodies (valid, invalid, odd MDX, relative addresses, HTML elements, references, definitions, nested lists) and compare `analyse`'s verdict and its addresses with what `compile` does with each. Disagreement is the most structural thing this step can find.
  - **What content may be.** §2.6 says content supplies data and logic lives in site code. The check refuses imports, exports and computation. What does it let through that still behaves as code: `<script>`, `on…` attributes, `javascript:` addresses, `<iframe>`? The author is the only writer, so relevance is low, but the doc's claim is wider than the check. Content rules apply only at `HEAD`, so tightening later is cheap; the question is whether to claim less or check more.
  - The `as unknown as Node` cast at `body.ts:77`: what does it hide?
  - The body cache keys on text only. What it holds depends on the rest of the site at `HEAD` for links and components, which is decided each run; check that the split holds.
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `e4912b3`.** In plain words: the check and the compiler agree on what is valid MDX. They part where the page is produced. The check takes any lowercase tag with any attributes, so a body can pass every local door and stop the build, or carry code into the page ([RV-12](#rv-12-c3-takes-any-lowercase-tag-with-any-attributes)). Two smaller findings: an address written in a template string is not seen ([RV-13](#rv-13-an-address-in-a-template-string-is-neither-checked-nor-rewritten)), and the body cache can outlive the parser that filled it ([RV-14](#rv-14-the-body-caches-stamp-does-not-move-when-the-parser-underneath-changes)). No dot at `HEAD` uses any HTML, so none of this affects a page today.

| Try | Outcome |
| --- | --- |
| **Agreement.** 40,000 random bodies through `analyse`, then compile and render | None passed the check and failed to compile or render, neither side crashed and both found the same addresses at the same places. The random pieces held no attribute that React minds, which the next row does |
| **Agreement.** 55 chosen bodies, the telling ones again in a real `bun run build` of a scratch clone | Several pass the check and fail the render, or render something other than what was meant (RV-12, RV-13) |
| `<script>`, `dangerouslySetInnerHTML` | Pass, and are in the prerendered page as written (RV-12) |
| `onClick="…"`, `javascript:` addresses | Pass, and do nothing: React leaves the handler out of the HTML and replaces the address with one that only throws |
| `<iframe>` | Passes. With an address it embeds another page; `srcdoc` is code (RV-12) |
| The cast `as unknown as Node` | What it hides is a renamed node type, which would stop a rule matching in silence. Each of the 10 names `body.ts` compares was renamed in turn, and each time a test failed |
| The body cache keys on the text only | The split holds: the entry has only what the text gives, line numbers included, and links and components are decided each run (`tests/content/cache.test.ts`; for components, by reading). Its stamp is RV-14 |

**Five lenses.**

- **Change cost.** Tier 3: the content rules apply at `HEAD` only, so they can tighten or loosen later, with the dots changed in the same commit.
- **Two implementations.** What a body may hold is decided by C3 and again by React at render (RV-12). What text a prop holds is read twice (RV-13).
- **Failure.** A render failure stops the build with the dot's address and React's own words, not a rule and a fix. The live site stays.
- **Edges of input.** HTML pasted from elsewhere is the likely way in: `style="…"`, or an embed that brings a script.
- **Scale.** Nothing new: each body is read once and kept by its text.

### Step 4.3: Pages, routes and assets

- [x] **Look at:** `src/app/**`, `src/lib/site/source.ts`, `src/lib/site/types.ts`, `src/lib/history/site.ts`, `next.config.ts`, `tests/next-config.test.ts`. **Spec:** VERSION_CONTROL.md §8.4 (H2), T13; ARCHITECTURE.md §13.1, §14.1.
- **From Step 1.1:** [RV-01](#rv-01-dot-identity-in-the-working-tree) already verifies the mismatch at the page source. Check how the actual routes surface it and which draft errors should appear in development.
- **Question:** Can any route or file ever answer at a dot's address, and does development show what the build will?
- **Try to break:**
  - Development and the build read dots from two sources (`workingTree` and `exported`) behind one `Source` interface. Walk both through the same odd layouts and compare what they list and what they refuse.
  - H2 reads route names, and a test compares its list of Next.js's special files with Next.js's own. What does a Next.js update that adds a convention do? Does the test fail before the site is wrong?
  - Assets are served with their media type and `nosniff`. An SVG opened directly runs its own scripts at the site's origin. State who could be hurt (the origin holds nothing and only the author writes dots) and whether that is an accepted limit that needs a row in §20.1.
  - H2 lives in the history engine but knows Next.js's conventions. Is that the right home, or is it kept there only for the engine's single entry point?
  - Every page reads and checks its entry twice (`generateMetadata` and the page). Only a cost, or two places that can disagree?
- **Done when:** every item has an outcome, and the five lens lines are written.

**Result, 2026-12-07, at `e4912b3`.** In plain words: nothing the site holds now can answer at a dot's address, and development shows what the build will for every draft tried but one kind. A file or folder that macOS names in its other Unicode form is not seen, by the preview or by the CLI ([RV-15](#rv-15-a-name-in-macoss-other-unicode-form-is-invisible-to-the-preview-and-the-cli)). The route check does not know all that Vercel reads ([RV-16](#rv-16-the-route-check-names-one-of-vercels-configuration-files)).

| Try | Outcome |
| --- | --- |
| Odd drafts against `bun run dev` (from Step 1.1) | A new draft shows at once and a removed one is a 404. A draft that breaks a content rule, or only the render, errors on its own page. A layout problem (a stray file, one id twice, a name that is not an id, a bundle with no file yet) errors on every page. Each says the rule, or React's reason |
| The two sources on the same layouts | The layout rules are one piece of code. The difference found is which files are seen (RV-15) |
| Other places addresses can come from | RV-16 |
| A Next.js update that adds a file convention (simulated) | The test does not fail first (RV-16) |
| 24 awkwardly named bundle files, `next start` and `next dev` | All served with the right bytes ([dismissed](#looked-at-and-dismissed)) |
| 3,650 more dots in one commit | 3,662 pages generated in 7 s, the whole build in 11 s, the exported index 150 KB. Under `bun dev` about 1.1 s a page |

**Five lenses.**

- **Change cost.** Tier 3, and H2 applies at `HEAD` only. RV-15 reaches further: the CLI can commit the wrong thing, and a dot's birth stays.
- **Two implementations.** Which files exist is asked of Git and of the disk, and matched as text (RV-15). What Next.js and Vercel read is written down again by hand (RV-16).
- **Failure.** A broken draft or layout is said plainly where it is seen. RV-15 fails quietly in the CLI.
- **Edges of input.** Awkward characters in names are fine. Accented names made by Mac apps are not.
- **Scale.** The build is quick at the planned size. Development pages slow to about a second.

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
- **From Step 2.1:** [RV-07](#rv-07-the-cli-checks-the-commit-it-predicts-and-does-not-read-the-one-git-makes) (the commit Git makes can differ from the one checked) and [RV-08](#rv-08-the-cli-leaves-the-dot-staged-when-the-check-or-commit-tree-throws) (the dot stays staged when the check or `commit-tree` throws) are both in `commitChecked`. Both are fixed (2026-12-07), in one `try`/`finally`. Test the interrupts here against that single restore.
- **From Step 2.3:** `bodyOf` in `change.ts` gives `git cat-file -t` the answers `[0, 128]`, and 128 is every fatal error Git has, not only "no such object". Check what `review` shows for a damaged object.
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
  - **From Step 2.2:** the 17 reader edits tried against the stamp are a ready list of mutations. Only the stamp was looked at there, so run the whole suite on each, and on the three whose cache effect was shown end to end first. An edit that no test notices is a finding about a test.
  - **From Step 2.1:** every T9 test judges all doors with one copy of the checker, so none could see [RV-06](#rv-06-the-local-doors-judge-a-commit-by-the-working-trees-rule-code), and the CLI's scenarios (`tests/scripts/agreement.test.ts`) have no merge in progress, no hook that changes the commit and no thrown error with a staged dot.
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

**Step 1.2 · Tier 2 · Confirmed and widened in Step 2.2 · Fixed in the Pass 2 fixes, 2026-12-07**

VERSION_CONTROL.md §13 says a reader change discards stale values even before a reading is added. In a scratch copy, changing `MAX_DEPTH` from 32 to 33 kept parser version 6 and the history fingerprint identical. Its CLI check on the same two-commit repository still rejected with W6 using the earlier cache and passed after the cache was removed. The historical blob sat exactly at depth 33, and the current file satisfied the content schema. The old cache's integrity digest was valid throughout. [VERSION_CONTROL.md §13](VERSION_CONTROL.md#13-caching) · [fingerprint.ts](src/lib/history/fingerprint.ts#L17) · [version.ts](src/lib/history/version.ts#L8) · [cache.ts](src/lib/history/cache.ts#L112)

**Why it matters.** This is a failure in the guard during reader development. A refactor can change behaviour on an unrepresented input while a laptop and CI reach different conclusions depending on whether they have an earlier cache. Adding a reading as required changes the existing stamp and clears the stale entries. The experiment shows the gap when that step is missed. The body cache also depends on upstream parse results through `PARSER_VERSION`, while its own fingerprint samples the body analyser. [check.ts](src/lib/check.ts#L58)

**Fix at cache identity.** Carry this into Step 2.2 to design a shared, deterministic identity for the reader code and pinned dependencies that determine a value. Include the upstream parse identity where the body cache consumes its output. Keep sample fingerprints as regression checks and the version history as the record of intentional changes. A larger fixture list can catch more edits and still miss the next unrepresented input.

**Step 2.2 update.** The edit in the evidence above is now caught, but only because the Step 1.5 depth fix added a depth-33 text to the fixed inputs. The pattern is as wide as feared. Of 17 plausible reader edits, 12 left the stamp unchanged, and 10 of those change a verdict (the list is in [Step 2.2](#step-22-caches)). Three were run end to end in a repository holding the case. With the cache the original code had filled, the edited code still said G1, E2 and W1. Run cold, it said "no problems". Each of these is a loosening, so the stale cache refused what the edited code would accept, and a tightening would go the other way. The two stamps also cost 35 ms in every process, 11% of a warm check.

**Fix at cache identity, in `openCaches` and `openProjectCaches`.** Make the stamp a digest of the readers' own source, the `.ts` files of `src/lib/history/` for the history caches and those of `src/lib/content/` for the body cache, together with the `yaml`, `diff` and `@mdx-js/mdx` entries of the lockfile. Then no edit can go unseen, whatever a fixed input covers. Any edit to the engine, a comment included, empties the caches once, which costs 4.7 s at the planned size and only time. Keep the readings as the record of intentional changes, and keep the fixed-input fingerprint as a test that asks for a reading when a reader changes. Two constraints: the sources must be on disk, which they are for every door because all of them run under Bun, but not in the Node bundle that one test builds, which must then take its stamp from a value written at build time or run without caches; and the history engine must stay standalone, which reading its own folder does. The 17 edits are a ready list of tests that fail without the fix. Also change T7 to say "equal as JSON", since `-0` becomes `0` in a cache and no rule can tell. Not lower: more fixed inputs catch these 12 and miss the 13th. Whether to digest the sources or to lengthen the list is for the author to decide at Step 7.2.

**Fixed, 2026-12-07 (the author asked for Pass 2's fixes before Step 3.1).** Each cache file now records the readers' *identity*: a digest of the `.ts` source of `src/lib/history/` and the installed versions of `yaml` and `diff` ([identity.ts](src/lib/history/identity.ts)). The body cache's also holds `src/lib/content/` and `@mdx-js/mdx` ([identity.ts](src/lib/content/identity.ts)). Chosen by default from the two options above, the digest, because the 12 unseen edits show that a longer list stays one input behind. The versions are the installed ones, read from `node_modules`, and not the lockfile's entries, since that is what runs. The fixed-input fingerprint no longer stamps a cache. The history one stays as the test that asks for a reading, and the body's own was deleted, with `RECORDED` and `MDX_VERSION`, since nothing needed it. T7 says "equal as JSON". Spec: VERSION_CONTROL.md §13, T7, ARCHITECTURE.md §15 and the ROADMAP friction entry.
- *Tests.* `tests/history/identity.test.ts`: six of the 17 edits, a comment, a new file, a rename and a package version each change it, a copy of the source elsewhere does not, and a folder with no source has none.
- *Replay of the evidence.* A scratch copy with `MAX_DEPTH` 32 to 33, run with the cache the original had filled, now says "no problems", as a cold run does. It said W6 before.
- *Cost.* About 2 ms in every process, against 35 ms for the two stamps.
- *A consequence.* A bundle for Node has no source on disk, so it has no identity and runs with no caches (`Cache.none`). The two Node tests now run cold, which is the better test: Node used to read what Bun had cached. They take about 5 s and 4 s, so they were given the 30 s the hook tests have.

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

### RV-06 The local doors judge a commit by the working tree's rule code

**Step 2.1 · Tier 2 · Fixed in the Pass 2 fixes, 2026-12-07**

The content rules take what the site has from the checker's own code. `checkContent` imports the component list from `@/mdx/components`, and the schema and the body reader are code in the same way. `bun dot check`, the hooks and the CLI run the copy that is checked out, uncommitted edits included. The build runs the commit's own copy. A commit is therefore judged by the site code of the place it is judged in, which is the same only when the working tree matches the commit. [check.ts](src/lib/content/check.ts#L12) · [components.ts](src/mdx/components.ts) · [VERSION_CONTROL.md T9](VERSION_CONTROL.md#17-guarantees) · [VERSION_CONTROL.md §14.3](VERSION_CONTROL.md#143-pre-push)

**Evidence.** In a scratch clone the component `Note` was added to `src/mdx/components.ts` and left uncommitted. A dot using `<Note />` was committed alone, as the CLI and E2 require.

| Door | Result |
| --- | --- |
| `bun dot check` | "no problems" |
| The real `pre-push` hook | The push went through |
| `bun scripts/build.ts` in a fresh clone of what was pushed | Stopped: C3, `<Note>` "is not a component the site has", with the fix "commit it before the dot that uses it" |

By reasoning, the reverse also holds. A push of a commit that is not checked out is judged by the checkout's rules, which can refuse a commit the build would accept. The same applies to the frontmatter schema and the body reader, which are code too. [ARCHITECTURE.md §14.2](ARCHITECTURE.md#142-content-schema) says the schema can change with the dots migrated in the same commit. The T9 tests judge every door with one copy of the checker (`prePush` and `buildAt` in `tests/history/guarantees.test.ts`, `buildAccepts` in `tests/scripts/agreement.test.ts`), so they could not have shown it.

**Why it matters.** Phase 8 adds components "when a dot needs one", and `components.ts` itself says each is "committed before the first dot that uses it". Only that habit stands between a new component and a push that passes every local gate and then fails CI and Vercel. The cost is small: the site stays as it was, the content rules apply only at `HEAD`, and the next commit that adds the component repairs it with no override. But T9 says that what `pre-push` accepts the build accepts, and that is false here. Routes are done the right way round: [site.ts](src/lib/history/site.ts) reads `src/app` and `public` from the commit's tree, not from disk.

**The pattern.** The same fact, what the site has, is read from the checkout by four doors and from the commit by one. The principle is that a verdict is about a commit and says which code it was reached with.

**Fix at the verdict, in the shared function.** `checkChain` already knows the tip. It can also say whether the working tree's rule code (`src/`, `package.json`, `bun.lock`) differs from that commit's, and each door then says so beside its verdict. Whether `pre-push` refuses or warns is for the author to decide at Step 7.2: refusing is exact and annoying when unrelated site code is half-edited. Not lower, because a fix that reads only component names from the commit leaves the schema and the body reader open. Whatever is chosen, T9 must name the condition under which it holds.

**If nothing is done.** The first push of a dot that uses a new component without committing the component first fails the build. It is found by CI and Vercel, a few minutes later.

**Fixed, 2026-12-07.** `checkChain` says which files of the rule code differ between the working tree and the commit it checked, in `Verdict.ruleCode` (`RULE_CODE`: `src/lib`, `src/mdx`, `package.json`, `bun.lock`; one `git diff --name-only`). `renderVerdict` and each door give it beside the verdict: `bun dot check`, the CLI's commit and its refusal, `post-commit` and `pre-push`. The note is one paragraph naming up to three files. **Decided by default, for the author to change: `pre-push` says so and lets the push through,** as the finding leaned. Making it refuse is `blocks` on one branch of `prePush`. Spec: VERSION_CONTROL.md §14 ("Which rules reached the verdict") and T9's preconditions.
- *Tests.* `tests/scripts/rule-code.test.ts`: named when they differ (staged or not, only for rule code, for the commit given and not HEAD), said by every door, and a test that follows every import of `check.ts` and fails if a module falls outside `RULE_CODE`, so the list cannot go stale.
- *Not covered.* A new file Git has not been told of is not listed, because `git diff` names tracked files only. It can change a verdict only through a tracked file that imports it, which is listed.
- *Cost.* One more Git process per check, which `--debug` shows and `tests/scripts/dot.test.ts` expects.

### RV-07 The CLI checks the commit it predicts, and does not read the one Git makes

**Step 2.1 · Tier 2 · Fixed in the Pass 2 fixes, 2026-12-07**

VERSION_CONTROL.md §14.1 says `git commit` "makes the commit for real, with the same parent, tree and message". The CLI never reads what Git made. It builds a candidate with `commit-tree` from `HEAD`, the index and the message file, checks it, and then runs `git commit` and reports `HEAD`. The candidate and the commit are the same only if nothing else decides their parents, tree or message. [commit.ts](src/lib/authoring/commit.ts#L55) · [commit.ts](src/lib/authoring/commit.ts#L70) · [VERSION_CONTROL.md §14.1](VERSION_CONTROL.md#141-cli) · [VERSION_CONTROL.md T9](VERSION_CONTROL.md#17-guarantees)

**Evidence.** All in a scratch clone with the project's hooks. The comparison is the checked commit against `HEAD`, then the check on `HEAD`.

| Situation | What Git made |
| --- | --- |
| A merge in progress (`MERGE_HEAD`) | A two-parent commit. The candidate had one, and passed. `HEAD` fails. |
| A `commit-msg` hook that adds a trailer | A message the candidate lacked. `HEAD` is rejected. |
| A `pre-commit` hook that rewrites the staged dot | A tree the candidate lacked. It passes by luck. |
| `commit.gpgsign` | A `gpgsig` header the candidate lacked. Harmless, but §14.1's "differ only in their dates" is not exact. |

In each case `post-commit` reported the result right after, and the CLI printed it, so a rejected commit is caught at once and not missed. Nothing else would have told the CLI that its check was about a different commit.

**Why it matters.** Low for the author: merges are not part of the workflow and G1 rejects them (ARCHITECTURE.md §20.1), and hooks that change messages or trees are excluded by §14.4 and P5. But T9's proof for the CLI names "parent `HEAD`" as a fact, and it is false during a merge, and the CLI is the one door that says "committed" for a commit nobody checked. The first row needs only Git's own state. The other rows need a hook the project excludes.

**The pattern.** A check that predicts what Git will do instead of reading what it did, which is the reason §14.4 gives for having no `commit-msg` hook.

**Fix at the shared commit function.** After `git commit`, `commitChecked` reads `HEAD`'s tree, parents and message and compares them with the candidate's. When they differ it says so plainly and shows the verdict on the commit that was made. T9's proof then says the CLI confirms what Git made. An `if` for `MERGE_HEAD` would cover one row of four. The author may instead prefer that the real commit be the candidate itself, with `update-ref`, which is exact by construction and gives up Git's own `pre-commit` and `post-commit` hooks for CLI commits. §14.1 also changes: the commits differ in their dates, and in a signature when signing is on.

**If nothing is done.** The CLI says "committed" for a merge commit or an altered commit that fails. `post-commit` reports it a moment later and `pre-push` stops it.

**Fixed, 2026-12-07, at the shared commit function.** After `git commit`, `commitChecked` reads `HEAD` back with the engine's own `decodeCommit` and compares its tree, parents and message with the candidate's (dates and a signature are not read by any rule). Where they differ it returns `differs`, checks the commit that exists, prints which parts differ and the verdict on it, and exits 1 if that verdict has problems. **Decided by default, for the author to change: this and not `update-ref`,** which would be exact by construction but gives up Git's own `pre-commit` and `post-commit` for CLI commits. Spec: VERSION_CONTROL.md §14.1 and the proof of T9.
- *Tests.* `tests/authoring/commit.test.ts`: a merge in progress (two parents, verdict G1) and a `commit-msg` hook that adds a line, each through `commitChecked`; and `tests/scripts/revise.test.ts` through the CLI, with the exit code and the words.

### RV-08 The CLI leaves the dot staged when the check or `commit-tree` throws

**Step 2.1 · Tier 2 · Fixed in the Pass 2 fixes, 2026-12-07 · the interrupts stay with Step 5.2**

VERSION_CONTROL.md §14.1 says that if a rule fails, or Git refuses, the CLI "commits nothing and puts the index back as it found it". `commitChecked` restores the index in two places: when the rules fail, and when `git commit` fails. It stages first, and the two steps between, `commit-tree` and `checkChain`, can throw. [commit.ts](src/lib/authoring/commit.ts#L52) · [commit.ts](src/lib/authoring/commit.ts#L55) · [commit.ts](src/lib/authoring/commit.ts#L64)

**Evidence.** In a scratch clone with a clean index, one edited dot:

| Cause | Result |
| --- | --- |
| No author identity, so `commit-tree` fails | `bun dot` reports Git's refusal, and `dots/writing-to-think.mdx` stays staged |
| A shallow clone, so `checkChain` throws "incomplete history" | The same: the dot stays staged |

`tests/scripts/agreement.test.ts` checks `git status` only after a rule failure.

**Why it matters.** A new machine with no `user.name` and `user.email` meets the first case on the first command. Nothing is lost, and the next run stages the dot again. But the next command, for a different dot, commits the staged one too, and the check refuses with R3 ("changes `writing-to-think` without naming it"), naming a dot the author did not mean. This was run: `revise hey` after a failed `revise writing-to-think`.

**The pattern.** A guarantee kept for each failure path in turn, and not once for the whole function.

**Fix at the shared commit function.** One `try`/`finally` in `commitChecked` restores the index unless the commit was made, so every failure inside it is covered, and all four writing commands inherit it. A kill or Ctrl-C is not a thrown error, and Step 5.2 covers it.

**If nothing is done.** A confusing second refusal, about a dot the author did not touch, after a first one that was clear.

**Fixed, 2026-12-07, with RV-07, in the same function.** One `try`/`finally` restores the index unless the commit was made, so the explicit restores for a refusal and a failed `git commit` are gone, and every other failure is covered. A kill or Ctrl-C is still not a thrown error. Spec: VERSION_CONTROL.md §14.1.
- *Tests.* `tests/authoring/commit.test.ts`: no author name (`commit-tree` refuses) and a shallow clone (the check throws) each leave nothing staged and the edit in the working tree; a rule refusal still leaves the index as found, with something else staged. The first two fail without the fix.

### RV-09 Three failures of Git reach the author in the wrong words, or not at all

**Step 2.3 · Tier 2 · Fixed in the Pass 2 fixes, 2026-12-07 · a local finding, in two files**

Three places where a failure of Git is not reported as what happened. Every one fails closed, none changes a verdict, and the three share files, not a principle. [git.ts](src/lib/history/git.ts#L162) · [git.ts](src/lib/history/git.ts#L85) · [git.ts](src/lib/history/git.ts#L211) · [repository.ts](src/lib/history/repository.ts#L99) · [VERSION_CONTROL.md §12.2](VERSION_CONTROL.md#122-walk)

| Failure | What the author sees | Evidence |
| --- | --- | --- |
| **An object whose header claims more than 4 GiB.** `Buffer.allocUnsafe(Number(size))` runs inside the `data` handler, outside any `try` | A `RangeError` trace on standard error, and the read **never settles**: the build waits until CI stops it. The reader rejects every other failure, and this is the one path where its own code can wait for ever | A stand-in `git` that printed `<sha> blob 5000000000`, and one that printed `99999999999999999999`. With 1, 2 and 4 GiB the read waited for a body, as it should |
| **Git killed by a signal.** `close` gives `code` as `null` and the signal separately, and only the code is used | "git cat-file --batch stopped (exit code null): " with nothing after it, and "failed (exit code -1)" for a command | `SIGKILL` and `SIGTERM` on a real `cat-file` mid-read, and while idle |
| **A damaged loose object.** `cat-file` answers `missing` for a loose file that is garbage, and `requireObject` says what it believes of every missing object | "incomplete history: blob `<sha>` is not in this clone. [dot] needs a full clone, neither shallow nor partial." The clone is full; the object is damaged. §12.2 says extraction fails "whatever the cause", and the message names a cause | A loose commit, tree and blob each overwritten with garbage |

**Why it matters here.** Little. The first needs an `.mdx` file of more than 4 GiB. The second needs something to kill Git without killing its parent, such as the out-of-memory killer. The third needs a damaged file, which is rare, but it is the one with a cost: the author checks a clone that is fine. Each was found because Step 2.3's question was whether extraction fails *clearly*.

**The pattern.** The first is the pattern of [RV-08](#rv-08-the-cli-leaves-the-dot-staged-when-the-check-or-commit-tree-throws): a guarantee, that every failure rejects the reads, kept at each place in turn (`fail` is called from three) and not once for the whole handler. The other two are wording.

**Fix at local code.** In `openObjectReader`, one `try`/`catch` around the body of the `data` handler that sends anything thrown to `fail`, and a plain message for an object too large to hold ("`<sha>` is `<n>` bytes, more than the reader can hold"). In `run` and the reader's `close` handler, say "killed by `<signal>`" when there is one. In `requireObject`, say the object "is missing or unreadable" and point at `git cat-file -t <sha>`, which gives Git's reason, and `git fsck`. Not higher: no principle changes, and the tests of "Git dies, garbles or answers out of turn" already show the shape to extend.

**If nothing is done.** A confusing message once in a long while, and a build that waits for the CI limit if a huge `.mdx` is ever committed.

**Fixed, 2026-12-07, as proposed.** In [git.ts](src/lib/history/git.ts): a header that claims more than a buffer can hold (`buffer.constants.MAX_LENGTH`, 4 GiB in Bun) rejects the reads with "`<sha>` is `<n>` bytes, more than the object reader can hold" and stops Git; the `data` handler's body is wrapped in one `try`/`catch` that rejects the reads with whatever was thrown; and a process killed by a signal says "killed by SIGKILL", where `run` also no longer lets a signal count as an exit code. In [repository.ts](src/lib/history/repository.ts): "is missing or unreadable in this clone", with `git cat-file -t <sha>` and `git fsck`. Spec: VERSION_CONTROL.md §12.2. Three tests that matched "is not in this clone" now match the new words.
- *Tests.* `tests/history/git.test.ts` (a signal on the reader and on `run`, two oversized headers, and the exit-code wording kept) and `tests/history/repository.test.ts` (a loose blob overwritten with garbage). All but the exit-code pin fail without the fix.

### RV-10 A finding is put into words in four places, and three get it wrong

**Step 3.1 · Tier 3 · Fixed with Pass 3, 2026-12-07**

A finding says whether its target was abandoned (`withdrawn`) and when the target first differed (`since`). It does not say when it was abandoned. Four places turn it into a sentence, each choosing its own facts. [check.ts](src/lib/check.ts#L312) · [status.ts](src/lib/authoring/status.ts#L113) · [change.ts](src/lib/authoring/change.ts#L91) · [writing.ts](scripts/writing.ts#L144) · [ARCHITECTURE.md §7.7](ARCHITECTURE.md#77-actionable-findings)

| Where the author reads it | What it says of an abandoned target | Evidence |
| --- | --- | --- |
| `post-commit` | "which has been abandoned". Right | By reading |
| `bun dot status` | "`premise` was abandoned on 2026-03-10", for a dot changed on 10 March and abandoned on 20 May | Run |
| `bun dot review` | "which was abandoned on 2026-03-10", the same | Run |
| The question `revise` asks at a terminal | "which has changed since `claim` last looked at it", for a dot whose text had not changed at all | Run, through `revise` with scripted answers |

**A correction.** Step 3.1 first listed a second fault here: `status` and `review` print a commit's UTC day while "today" is local. That was a mistake of this review. ROADMAP's friction log already records it and moves it to Phase 8, Step 8.1, to decide once for the site and the CLI, so it is a standing decision ([register of intent](#the-register-of-intent)) and not part of this finding.

By reading, the group header in `status` has a related weakness: it says "abandoned" if any finding in the group is, beside the earliest `since` of all of them.

**Why it is real and matters.** Abandoning a dot after hedging it first is ordinary writing, and the review queue is where the author decides what to do about it. A wrong date sends them to the wrong commit, and "has changed" invites "yes, it still holds" about a premise that was withdrawn. Nothing is stored wrongly: the findings themselves are right.

**The pattern.** The same fact worked out in more than one place. Only one of the four states what a finding holds and no more.

**Fix at a shared function.** One function puts a finding into words, and the four use it. It says "abandoned" whenever `withdrawn`, and gives a date only with the words that are true of it ("has differed since"). Not lower, because correcting two sentences leaves the question `revise` asks and the next surface, the site's, free to differ. If the author wants the day a target was abandoned, that is a field in the derivation and Step 3.2's to decide.

**If nothing is done.** The queue goes on giving a wrong day for some abandoned dots.

**Fixed, 2026-12-07, with Pass 3.** `happenedTo` in [check.ts](src/lib/check.ts) says what happened to a finding's target, and the four surfaces use it. With a day: "has been abandoned, and has differed since 2026-03-10", or "has changed since 2026-03-10". Without one: "has been abandoned", or "has changed since `claim` last looked at it". How a day is worked out is unchanged. Spec: ARCHITECTURE.md §8.6.
- *Tests.* `status.test.ts` and `review.test.ts` expect the new words, and `revise.test.ts` asks about an abandoned target through `revise` with scripted answers, which fails without the fix.

### RV-11 A build that fails after the checks leaves a stack trace and half of `.generated/`

**Step 4.1 · Tier 3 · Fixed with Pass 4, 2026-12-07**

The history checks read no asset. `writeContent` reads each one, through its own copy of "this object is needed", and throws a plain `Error` when one is missing. `build.ts` catches `HistoryError`, so the author gets a stack trace. And `prepare` removes `.generated/` for a broken rule only, not when a step throws. [content.ts](src/lib/site/content.ts#L81) · [build.ts](src/lib/build.ts#L34) · [VERSION_CONTROL.md §15.3](VERSION_CONTROL.md#153-order)

**Evidence.** A scratch clone with the object of `two-paths/sketch.svg` removed:

| Step | Result |
| --- | --- |
| `bun dot check` | "no problems" |
| `bun run build` | An uncaught error with its stack: "dots/two-paths/sketch.svg is not in this clone" |
| After a good build, a new dot, then the same failure | `history.json` holds the new dot and `content/` does not; `content.next/` is left behind |

**Why it matters here.** Little. It needs a damaged or partial clone, or a full disk, and the build fails either way, so nothing wrong is deployed. Locally the half state matters only to `next build` run by hand and, from Phase 8, to pages in `dev` that read `history.json`. The words are the ones [RV-09](#rv-09-three-failures-of-git-reach-the-author-in-the-wrong-words-or-not-at-all) replaced: its fix changed `requireObject` and missed this second copy.

**The pattern.** Two seen before: the same fact in two places, and a guarantee ("nothing is ever built from half a history") kept for one way of failing and not once for the whole step, as in [RV-08](#rv-08-the-cli-leaves-the-dot-staged-when-the-check-or-commit-tree-throws).

**Fix at the shared function.** `writeContent` reads assets with `requireObject`, which gives a `HistoryError` in the project's own words. `prepare` removes `.generated/` whenever it does not finish, whatever stopped it. Not lower: rewording the one message leaves the folder, and the next kind of failure.

**If nothing is done.** A confusing trace once in a long while, and a `.generated/` that does not agree with itself until the next good build.

**Fixed, 2026-12-07, as proposed.** [content.ts](src/lib/site/content.ts) reads each file of a bundle with `requireObject`, which now also takes the path, so the message still names the file. [build.ts](src/lib/build.ts) removes `.generated/` unless the run finishes. Spec: VERSION_CONTROL.md §15.3.
- *Tests.* `tests/site/source.test.ts` removes a bundle file's object and expects a `HistoryError` naming the file and no `.generated/`. It fails without the fix.

### RV-12 C3 takes any lowercase tag with any attributes

**Step 4.2 · Tier 3 · Fixed, 2026-12-08, more strictly than proposed**

C3 names what MDX syntax may not do: imports, expressions, spreads and props that are not data. It takes every lowercase name for an HTML element and lets any attribute through. What those mean is decided by React when the page is rendered, which no check reaches. [body.ts](src/lib/content/body.ts#L220) · [ARCHITECTURE.md §2.6](ARCHITECTURE.md#26-mdx-components-and-assets) · [VERSION_CONTROL.md §14.3](VERSION_CONTROL.md#143-pre-push)

**Evidence.** Each in a real build of a scratch clone, after the checks said "no problems":

| Body | What happened | The sentence it contradicts |
| --- | --- | --- |
| `<div style="color: red">` | The build fails: "The `style` prop expects a mapping". `pre-push` accepted the commit | "what it accepts, the build accepts" (§14.3) |
| `<br>text</br>` | The build fails: "br is a self-closing tag" | the same |
| `<script>…</script>`, `<div dangerouslySetInnerHTML={{__html: "…"}} />` | Built, and in the page as written, where a browser runs it (by reasoning) | "Logic lives in components; content supplies data" (§2.6) |
| `<margin>`, meant as `<Margin>` | Built as an element no browser knows, so the note shows as ordinary text | "Only HTML elements and registered components are used" (§2.6) |

A plain React render showed more of the first kind: text inside `<hr>` or `<img>`, a `<textarea>` with a value and text, an object where text goes.

**Why it matters here.** `style="…"` comes with almost any HTML pasted from the web. It costs a failed CI run and deployment, found after the push; the live site stays and a new commit fixes it, with no override. Code in a body needs the author to put it there, and a pasted embed is how. The miscased component matters from the first component on.

**The pattern.** A check that predicts what the build will do, instead of saying what a body may be. It forbids what it knows to be wrong and leaves the rest to something it does not run.

**Fix at the spec.** C3 says what a body may hold: a short list of HTML elements with the attributes each takes, as text, numbers or true and false, void elements with nothing inside; anything else is a component. One list settles all four rows. Not lower: forbidding `style` and `script` leaves the next one. How much HTML a dot may use is the author's [choice](#questions-for-the-author). A component's own refusal of a prop would still be seen only by the build.

**If nothing is done.** A pasted `style` or tag now and then fails a deployment, and the specs promise more than the check gives.

**Fixed, 2026-12-08, by the author's choice.** The list is empty: C3 refuses every HTML element, and what Markdown cannot say is a component. So there are no elements, attributes or void elements to keep a list of, and loosening it later changes no dot. A component's `src` and `href` are the addresses. One thing is still seen only by the build, a component refusing what it is given, and VERSION_CONTROL.md §14.3 now says so. Spec: ARCHITECTURE.md §2.6, §15.3.
- *Tests.* `tests/content/mdx.test.ts`. The links tests write their addresses on components.

### RV-13 An address in a template string is neither checked nor rewritten

**Step 4.2 · Tier 3 · Fixed with Pass 4, 2026-12-07**

A prop may be a template string with nothing computed in it, which `notPlain` counts as plain text. `addressOf` knows only a quoted string, so an `href` or `src` written that way is not an address to C2 or to the compiler. [body.ts](src/lib/content/body.ts#L228) · [ARCHITECTURE.md §15.3](ARCHITECTURE.md#153-integrity-checks)

**Evidence.** A real build, after "no problems":

| Written | In the page |
| --- | --- |
| ``<a href={`/nowhere`}>`` | `href="/nowhere"`, a link to nothing that C2 exists to stop |
| ``<img src={`sketch.svg`}>`` in a bundle | `src="sketch.svg"`, which the browser looks for at `/sketch.svg` |

`href={["/nowhere"]}`, a list, renders the same broken link (plain render). `poster`, `srcSet` and `data` are not among the spec's addresses, so a relative one is left alone too (`poster` seen in the build).

**Why it matters here.** Seldom: the quoted form is the natural one. But the page is silently wrong.

**The pattern.** The same fact worked out in two places: what text a prop holds.

**Fix at the shared function.** One function gives the text a prop holds, used for both questions, and an address that is not text breaks C3. With RV-12's list, each element's entry says which attributes are addresses.

**If nothing is done.** A broken link or image that no check reports.

**Fixed, 2026-12-07, as proposed.** `textOf` in [body.ts](src/lib/content/body.ts) gives the text a prop holds, and both the address reader and C3 use it. An `href` or `src` that holds anything else breaks C3. `poster`, `srcSet` and `data` are still not addresses: that belongs to RV-12's list. Spec: ARCHITECTURE.md §15.3.
- *Tests.* `tests/content/links.test.ts` (checked, and rewritten in the compiled page) and `tests/content/mdx.test.ts`. Three fail without the fix.

### RV-14 The body cache's stamp does not move when the parser underneath changes

**Step 4.2 · Tier 3 · Fixed with Pass 4, 2026-12-07, in another way than proposed**

The stamp has the installed version of `@mdx-js/mdx`, but a body is parsed by packages it depends on, such as `micromark` and `acorn`. [identity.ts](src/lib/content/identity.ts#L14) · [VERSION_CONTROL.md §13](VERSION_CONTROL.md#13-caching)

**Evidence.** In a scratch clone, giving `micromark`, `micromark-extension-mdx-jsx`, `acorn` or `remark-mdx` another version left the stamp the same. `@mdx-js/mdx` changed it. `yaml` and `diff` have no dependencies, so the history caches are not affected.

**Why it matters here.** Little. After a lockfile change that moves a parser package alone, an unchanged body keeps the old parser's verdict, here and in Vercel's build cache. Pages are compiled afresh.

**The pattern.** A list kept by hand of what a reader depends on, as in [RV-03](#rv-03-reader-fingerprints-miss-changes-outside-the-fixtures).

**Fix at the shared function.** The body cache's stamp takes a digest of `bun.lock` in place of the named versions. Any dependency change then empties it once, which costs time only. VERSION_CONTROL.md §13 changes with it.

**If nothing is done.** A rare, stale content verdict that deleting `.next/cache/dot/` cures.

**Fixed, 2026-12-07, in another way.** `bun.lock` says what should be installed, and can be ahead of `node_modules` between a pull and `bun install`. A check run then would stamp the old parser's values with the new lockfile (by reasoning). Instead `identityOf` in [identity.ts](src/lib/history/identity.ts) follows each package's dependencies as installed, so no list is kept by hand and no lockfile is read. It takes about 10 ms. Spec: VERSION_CONTROL.md §13.
- *Tests.* `tests/history/identity.test.ts`, which fails without the fix. By hand, a changed version of each of the four packages above now changes the stamp.

### RV-15 A name in macOS's other Unicode form is invisible to the preview and the CLI

**Step 4.3 · Tier 2 for the CLI, Tier 3 for the preview · Fixed with Pass 4, 2026-12-07**

macOS keeps an accented name in whichever of two Unicode forms the program that made it used. Git, with `core.precomposeunicode` (on in this repository), records the composed form. `readWorkingTree` walks the disk and keeps the names that are also in Git's list, compared as text, so a name stored decomposed is dropped. [working-tree.ts](src/lib/working-tree.ts#L101) · [VERSION_CONTROL.md §5](VERSION_CONTROL.md#5-definitions): the working tree is "the files under `dots/` that Git would stage".

**Evidence.** A scratch clone:

| Setup | Result |
| --- | --- |
| A draft in a folder with an accented name, stored decomposed. `bun dot new "In folder" --id in-folder` | Committed a new `dots/in-folder.mdx` with no text. The written draft stayed untracked. `bun dot check`: no problems |
| The same, with the folder's name composed | The draft was committed, text and all |
| A bundle whose one image has a decomposed name | Every development page errors with "W3 … holds nothing but its index.mdx", before and after the commit, while `bun dot check` passes |
| A file written through macOS's Foundation framework, the composed name asked for | Stored decomposed. The shell stored it composed |

**Why it matters here.** It takes an accented name made by a Mac app, such as a folder made in Finder (by reasoning: native apps use Foundation). Folders are how dots are organised. The empty birth is the cost: a dot is never deleted, so after go-live that moment stays.

**The pattern.** One fact asked in two places and matched as text. [RV-01](#rv-01-dot-identity-in-the-working-tree)'s follow-up made Git the judge of which files count, and still took their names from the disk.

**Fix at the shared reader.** Take the names from Git's list, and ask the disk only what each one is. Git's composed name finds the decomposed file (checked). No Unicode handling of our own.

**If nothing is done.** Harmless with plain names. With an accented one, a preview that cannot be used, or a dot born empty.

**Fixed, 2026-12-07, as proposed.** [working-tree.ts](src/lib/working-tree.ts) takes its names from Git's list and asks the disk only what is at each. Spec: VERSION_CONTROL.md §5. Two more cases of the same fault turned up while fixing it: the folder walk went through a linked folder, counting files Git would not stage, and a tracked file whose folder changed only in letter case went unseen.
- *Tests.* `tests/working-tree.test.ts` compares the reader with what `git add --all` stages, and `tests/scripts/new.test.ts` repeats the empty dot. Four fail without the fix.
- *Not covered.* A name that is not UTF-8 is read from Git's list as text, so it is not found on disk. macOS refuses to create one (tried), and a commit that holds one is still refused under W2.

### RV-16 The route check names one of Vercel's configuration files

**Step 4.3 · Tier 3 · Fixed with Pass 4, 2026-12-07**

H2 promises that nothing that could serve an address goes unread. It refuses `vercel.json`. Vercel also reads [`vercel.ts`](https://vercel.com/docs/project-configuration/vercel-ts), or `.js`, `.mjs`, `.cjs` or `.mts`, and [`vercel.toml`](https://vercel.com/docs/project-configuration/vercel-toml), and these too can rewrite and redirect addresses. [site.ts](src/lib/history/site.ts#L43) · [VERSION_CONTROL.md §8.4](VERSION_CONTROL.md#84-head)

**Evidence.**

| In a commit | The route check |
| --- | --- |
| `vercel.json` | Refuses |
| `vercel.ts`, `vercel.js`, `vercel.mjs`, `vercel.cjs`, `vercel.mts`, `vercel.toml` | Accepts each |
| `api/hello.ts` at the top | Accepts. Vercel's documentation makes a function of each file in a [root `api/`](https://vercel.com/docs/functions/runtimes/node-js); it does not say so for Next.js projects, and it was not tried |
| A new image name added to Next.js's own matcher (simulated) | Next.js treats the file as a route, the check says it serves nothing and all 13 route tests pass |

**Why it matters here.** A `vercel.ts` is a likely way to add a header or a redirect one day, and a rewrite in it could take a dot's address with every check passing. The last row matters only after an update adds a name, and only if such a file is then written.

**The pattern.** A list written by hand of what another system reads, as in [RV-14](#rv-14-the-body-caches-stamp-does-not-move-when-the-parser-underneath-changes).

**Fix at the spec.** H2 refuses any `vercel.*` at the top, as it does any `proxy.*`, and a top-level `api/`. The test takes its image names from the table Next.js exports (`STATIC_METADATA_IMAGES`). H2 applies at `HEAD` only, so it can tighten at any time.

**If nothing is done.** The guarantee T13 holds only while no one adds such a file.

**Fixed, 2026-12-07, as proposed.** [site.ts](src/lib/history/site.ts) refuses any `vercel.*` and an `api/` at the top. Spec: VERSION_CONTROL.md §8.4, ARCHITECTURE.md §20.1.
- *Tests.* `tests/history/site.test.ts`. The metadata test takes names and extensions from `STATIC_METADATA_IMAGES`; with a `touch-icon` added to Next.js by hand, two tests now fail where all passed. A name Next.js added to its patterns and not to that table would still go unseen.

### RV-17 A content problem's advice mentions an override

**Step 4.1, from the Vercel logs · Tier 4 · Fixed, 2026-12-07 · a local finding**

For a pushed commit at the tip, the report said "fix it in a new commit, which can carry an override for this one", whatever the rule. The content rules, H2 and O1–O4 read `HEAD` alone, so no override answers them. [problems.ts](src/lib/history/problems.ts) · [VERSION_CONTROL.md §14.2](VERSION_CONTROL.md#142-post-commit-and-post-rewrite)

**Evidence.** All three Vercel logs showed the sentence. On a scratch clone of `try/broken-link`:

| Then | Result |
| --- | --- |
| A new commit that repairs the link | No problems, and the dot keeps its `dot` moment |
| Also a note-only override of the commit reported, as the sentence suggests | No problems, and the dot has no moment |

**Why it matters here.** Whoever follows the sentence loses the record of when the dot was written, until the override is taken out again. Nothing warns them.

**Fixed, 2026-12-07.** Those rules now say only "fix it in a new commit". Spec: VERSION_CONTROL.md §14.2.
- *Tests.* `tests/history/problems.test.ts`, which fails without the fix.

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
| 2.1 | An inherited `GIT_DIR` (or a trace written to standard output) changes what the engine reads | It needs a wrapper that points Git at another repository, or someone debugging Git with `GIT_TRACE=/dev/stdout`, which fails closed. Git's own hook variables were recorded in every flow and are harmless. If it ever matters, `openGit` clears the variables that `git rev-parse --local-env-vars` lists |
| 2.1 | `commit.cleanup`, `core.commentChar`, `commit.template`, `commit.verbose` or a commit encoding make the stored message differ from the checked one | `--cleanup=verbatim` makes the first four irrelevant, and the stored message was the candidate's byte for byte with `#` and `;` lines and trailing spaces. Both commits carry the same `encoding` header |
| 2.1 | Some shape of push reaches `main` without `pre-push` | Twelve shapes were tried through the real hook and all were stopped, a tag of a tree or a blob included ("names no commit"). What remains is stated: `--no-verify`, a clone without hooks, a client that runs none |
| 2.1 | `pre-push` reads the overrides of `HEAD` and not of the commit pushed | Code and tests agree: the overrides come from the pushed commit's tree (`tests/scripts/hooks.test.ts`, "checks the commit pushed, not HEAD" and "reads the overrides the pushed commit holds") |
| 2.1 | The verdict differs between Bun and Node | Every door reaches it under Bun (hooks, `bun dot`, `scripts/build.ts`, CI). Node only runs `next build`, which reads what was written. `parse` itself was compared on both in Step 1.2 |
| 2.2 | A cache filled from another chain, a rewritten chain or a partial clone changes a verdict | 235 tips on five histories, a rewritten chain with the first chain's caches and a partial clone with no blobs all agreed with empty caches. T7 holds as stated, and a partial clone passes only with a warm cache, which the proof says |
| 2.2 | Something writes to a value a cache holds, so a later run sees a changed value | A run with every value frozen as it entered or left a cache threw nothing on five histories |
| 2.2 | Two writers lose or corrupt each other's file | Eight at once gave one verdict, valid files and no leftovers. The later rename wins and drops the other's additions, which costs time only |
| 2.2 | A killed writer leaves a temporary file for ever | True, tried by hand, but it needs a kill inside a write that takes about 50 ms, the file is as large as its cache (9 MB at the plan), and deleting `.next/cache/dot/` is stated safe |
| 2.2 | The caches outgrow the one-second target | Measured: 0.37 s at the plan, 0.96 s at three times it in both commits and dots. Rewriting the whole file after one addition costs about 50 ms at the plan. ARCHITECTURE.md §20.1 already states that they only grow, and "Re-review triggers" gets a size |
| 2.2 | The `Caches \| ProjectCaches` union and `"analyses" in caches` show that the body cache is in the wrong place | It is in the right place, the content layer's. `ProjectCaches extends Caches`, the fold never reads it and no caller passes a bare `Caches` to `checkChain`. The test is a runtime check of something the type could require. A cleanup for when the code is next touched: `checkChain` takes `ProjectCaches` |
| 2.2 | `-0` becoming `0` through a cache's JSON round trip changes a verdict | The schema takes both (`int().min(0)`) and pages and moments read JSON, where both are `0`. T7 holds as equality of JSON, which its wording should say (in the fix of RV-03) |
| 2.1 | A `commit-msg` or `pre-commit` hook that rewrites the commit changes the CLI's verdict | It needs a hook the project excludes (§14.4, P5), and `.lintstagedrc.mjs` leaves `dots/` out. The same gap is [RV-07](#rv-07-the-cli-checks-the-commit-it-predicts-and-does-not-read-the-one-git-makes), found through a likelier case, a merge in progress |
| 2.3 | Killing `git cat-file`, or the process that started it, leaves reads waiting or a process running | `SIGKILL` and `SIGTERM` mid-stream and idle: every unfinished read rejected, `close()` resolved, nothing left. A killed parent (`SIGKILL`, `SIGTERM`, `SIGINT`) leaves no `cat-file`, which exits when its input closes. Only the wording of the error is a finding (RV-09) |
| 2.3 | A damaged repository gives a verdict | 19 of 22 kinds of damage were refused, with no process left. The 3 accepted were an unborn `HEAD`, which Git reads the same way, an `alternates` file naming a missing folder when every object is local, and a loose blob forged as valid zlib with other content, which needs deliberate work (zlib's checksum catches accidents) and which Git serves unchecked (A1, A7; `git fsck` finds it) |
| 2.3 | The framing parser misreads content, chunks, repeats or empty objects | One byte at a time, a fake header and a fake `missing` inside a body, empty objects back to back, and one SHA asked twice at once were all read exactly. The existing tests add a 3 MB blob and 300 mixed reads |
| 2.3 | `diffTrees` or `listTree` disagrees with Git on awkward names, modes or a file turning into a folder | 600 random pairs written by `git mktree`, 802 differences with 269 type changes, 117 names that are not UTF-8 and 49 folders beside similar names, gave no mismatch with `git ls-tree`. The folder-sorts-as-`name/` rule is guarded by the walk test, which failed when the rule was removed |
| 2.3 | Trees Git would not write (not in order, a name twice, an empty name) give a silent answer | They exist only through `git hash-object --literally`. `git fsck` reports them, and a hostile or hand-made object is outside this project (one author, a public repository, no forged objects). If the author wants it said, A2 could state in one clause that trees are written sorted and unique and the engine does not check (Step 7.2) |
| 2.3 | A hung Git hangs the engine for ever | True: a stand-in that slept in `rev-parse` and in `cat-file` was still waited on after 8 s, and nothing in `src/` or `scripts/` has a timer. But a local read of a local object store has no reason to block (by reasoning), Ctrl-C ends the wait and leaves nothing behind, and CI stops a run at 15 minutes. The one command that reaches a network is `git fetch --unshallow`, carried to Step 4.1 |
| 2.3 | An older Git misreads a repository | §20.1 already limits the versions. With a Git without `show-ref --exists` (emulated), an empty repository fails loudly with Git's usage text, and one without `--show-object-format` (emulated) fails loudly with odd words. Neither gives a verdict. The partial-clone half could not be run here. No code checks the Git version, which is a choice and not a defect for one author on a current Git |
| 2.3 | Git's text in another locale changes a verdict | The engine parses only machine output (`rev-parse`'s three lines, `symbolic-ref`'s name, exit codes, framing), and this machine's Git has no translation to try. Step 2.1 ran a German locale with the same verdict |
| 2.3 | A reftable repository, grafts, a replace ref or a linked worktree changes a verdict | Each gave the plain repository's verdict, and an empty reftable repository an empty chain |
| 3.1 | The oracle hides bugs in what it shares with the code (`parse`, `norm`, edge reading, classification) | Each shared piece was checked against the spec's wording on its own, and 340 random histories agreed at every prefix |
| 3.1 | An edge removed and added back, or rewritten, in one commit loses or keeps the wrong baseline | Edges are compared as §5 compares them, so a rewrite keeps the instance. Removal over two commits starts a new one, which §11.1 intends |
| 3.1 | A deferral is lost when the target is abandoned and revived, or the dependant retired | It was set aside and came back, and a retired dependant returned with its age, as §11.3 says |
| 3.1 | `continues` and `assumes` on one target cannot be answered apart | One `Checked:` covers both by §11.1, K3 refuses it while a quote no longer matches and says what to do, and after requoting the other finding is still there to answer |
| 3.1 | A target with many dependants makes the fold slow | 35 ms at 300 dependants and 300 changes. A second needs 1,000 quoting dependants of a 40 KB dot that changed 500 times |
| 3.1 | A rebase reports an old finding as new | It is new by definition: its `since` is a commit the rebase made (§11.3, ARCHITECTURE.md §7.6) |
| 3.1 | "Frontmatter other than `status` is excluded" means a question being answered should raise a finding | The bullets and the plain words of §11.2 name abandonment only, and the code does that |
| 3.1 | "Which quotes occur" and "hidden until its date" are each written twice | Each pair agrees, and the random histories compare the first. A cleanup for when the files are next touched |
| 3.1 | `status` and `review` print UTC days | Already in ROADMAP's friction log, moved to Phase 8, Step 8.1. Listed in RV-10 by mistake and taken out |
| 3.2 | The word diff of a large rewrite slows every build, because diffs are computed again each time | Real, and not yet relevant: the sandbox's dots average about 50 words, where the cost is nothing, and a second needs about 2,000 words wholly rewritten. In "Re-review triggers", with the two ways to fix it |
| 3.2 | Writing 10,782 diff files on every build and every commit under `bun dev` is too slow | About 2 s at the planned size, after the checks, with no target it breaks |
| 3.2 | A word diff loses or invents text on odd input, so a moment page would misquote | Both texts came back exactly from 60,000 awkward pairs and 2,468 real ones |
| 3.2 | Two writers of `.generated/` at once break each other | Clean in three overlapping runs. By reasoning, one's sweep can remove the other's temporary file, a window one file wide, and the next run repairs it |
| 3.2 | A file becoming a bundle is recorded as a move | Both paths are recorded exactly. What a page calls it is Phase 8's wording |
| 4.1 | `git fetch --unshallow` has no timeout (from Step 2.3) | It fetches only where a clone is shallow, which CI's is not. A hung build is ended by Vercel's own limit and the live site stays |
| 4.1 | A branch longer than the clone stays shallow, because only the remote's `HEAD` is asked for | Run: Git deepens every shallow point, and a branch with 15 commits of its own was completed |
| 4.1 | When the fetch leaves the clone shallow, the message advises the fetch just tried | It needs a source that lacks the deployed commit, which the build's environment does not give. The build stops either way |
| 4.1 | An odd or hostile owner or repository name steers the fetch | Vercel sets both from the connected repository, and the address is one argument that begins `https://github.com/` |
| 4.1 | `next start` skips the Node guard | Everything is prerendered, and nothing at request time depends on it |
| 4.1 | `dev` stops noticing commits after Git rewrites the reflog, or crashes without one | The watch survived the rewrite. Only a repository with no commit has no reflog, which no clone of this project is |
| 4.1 | A Turbopack panic would fail a deployment | Seen once, the build succeeded, and 12 more did not show it. On the Vercel list above |
| 4.1 | Two writers of `content/` at once | By reasoning: it needs a commit during a build run by hand, and the next run repairs it |
| 4.2 | The check accepts a body the compiler refuses | 40,000 random bodies and the chosen ones: every compile failure was one the check reports. What fails does so later, at render (RV-12) |
| 4.2 | An `on…` attribute or a `javascript:` address runs code | Seen in a real build: the handler is left out of the HTML and the address is replaced with one that only throws |
| 4.2 | The cast `as unknown as Node` hides a rule that no longer matches | Each node type renamed in turn failed at least one test |
| 4.2 | The body cache holds something that depends on the rest of the site | Links and components are decided each run, and a test shows a link mended with no body changed |
| 4.2 | A component written as `Parts.Member` could never be registered | True by reading, and no component exists. The first one with members would show it at once |
| 4.3 | A bundle file with an awkward name is not served | 24 names, with spaces, a no-break space, accents, `#`, `?`, `%`, brackets, `.html` and `.rsc`, came back with the right bytes, a media type and `nosniff` from `next start` and `next dev`, and 9 of them also when typed by hand without encoding. Not tried on Vercel |
| 4.3 | An SVG opened directly runs its own scripts at the site's origin | It would (by reasoning). The origin holds no login, cookie or stored data and only the author adds files, so there is nobody to hurt, and an `<img>` runs none. Look again if the site ever holds something for each reader |
| 4.3 | H2 does not belong in the history engine, which then knows Next.js | It reads only names in a commit's tree and imports nothing from Next.js. Being there is what gives every door one verdict |
| 4.3 | H2 does not look inside the asset route's folder | Next.js refuses anything after a catch-all, so such a file fails the build (three tried) |
| 4.3 | A page reads and checks its dot twice | In the build both read the same exported files. In development a save between the two could give one load the title of another version |
| 4.3 | The exported index is read again on every call, though its comment says once | 0.5 ms a call, and 3,662 pages are generated in 7 s. A cleanup for when the file is next touched |
| 4.3 | Development is slow at the planned size | About 1.1 s a page at 3,650 dots, where one scan of the working tree takes 50 ms and a page makes several. Nothing at today's size; in "Re-review triggers" |
| 4.3 | A broken layout stops every page in development | The stated design (ARCHITECTURE.md §15.1), and each page says the rule |

## Questions for the author

Decisions recorded on 2026-12-07.

| Question | Author's decision | Cost |
| --- | --- | --- |
| Should frontmatter accept unused YAML anchors? | Yes. Align the architecture and the parser specification. | Docs and a regression test. The existing reader already accepts these values. [VERSION_CONTROL.md §5](VERSION_CONTROL.md#5-definitions) |
| Should scoped or marked spellings of known writing kinds count as near misses? | Yes. For example, reject `revise(scope):` and `revise!:` without requiring a trailer to detect them. | A classification change before go-live. The local refs contain no such subjects. A later change could require overriding an accepted historical commit. [VERSION_CONTROL.md §7.4](VERSION_CONTROL.md#74-classification) |
| Should the frontmatter depth check count the mappings inside flow sequence pairs? | Yes. Enforce the documented depth of 32 on all collection forms. | A parser change and a new reading. The sandbox chain passes the stricter check. Any later rejection of a previously accepted blob could require an override. [RV-02](#rv-02-the-depth-check-misses-implicit-mappings) |

### Open, from Step 3.1

Both follow the spec as written. Each asks whether the spec is what the author wants in real writing.

| Question | What happens now | The choice |
| --- | --- | --- |
| Is "the quote still occurs somewhere in the body" the test you want? | `quote: "scarce"` on "Attention is scarce. Time is scarce." raises nothing when the first sentence becomes "Attention is plentiful". Likewise a passage kept inside a sentence that now qualifies or denies it. ARCHITECTURE.md §3.4 says edits elsewhere stay quiet | Leave it and quote whole sentences; or have G6 or the CLI warn when a new quote occurs twice or is very short. A warning is cheap and can be added at any time; refusing would tighten a permanent rule |
| Should the report after a commit name a finding whose deferral that commit set aside? | You defer, then change the premise again. The report goes from "1 finding outstanding, 1 of them deferred" to "1 finding outstanding" and names nothing. ARCHITECTURE.md §7.4 says a later change "raises a new finding"; VERSION_CONTROL.md §11.3 calls one new only when its `since` is in the report's commits | Name it in the report (derived, changeable at any time), or reword §7.4 to "is no longer hidden" |

### Open, from Step 3.2, taken by default on 2026-12-12

| Question | What happens now | The choice |
| --- | --- | --- |
| Should a feed item's title use a dot's title as it is now, or as it was at that moment? | The title at `HEAD`, since a moment holds no titles and a reader meets the dot under its present name. A retitled dot's older items read under the new title. ARCHITECTURE.md §13.5 | Display only. Holding the title at the time means a field on a moment, which changes only what `history.json` holds |

### Decided on 2026-12-08, from Step 4.2

| Question | Author's decision | Cost |
| --- | --- | --- |
| How much HTML should a dot be able to use? ([RV-12](#rv-12-c3-takes-any-lowercase-tag-with-any-attributes)) | None. A dot is Markdown and the site's components, and anything special is a component | Cheap to loosen, since no dot changes. Tightening after go-live would have meant editing every dot that used what was banned |

### Decided on 2026-12-11, investigations

| Question | Author's decision | Cost |
| --- | --- | --- |
| How is an investigation recorded, and how does a dot join one? (ARCHITECTURE.md §19) | A central question on a starting dot. Its members are what continues from it ([ARCHITECTURE.md §4.2](ARCHITECTURE.md#42-investigations)) | One optional frontmatter field, read at `HEAD`. Nothing on the permanent surface: no trailer, no history rule and no change to `parse`. Probed in a scratch copy ([ROADMAP.md](ROADMAP.md#phase-8-the-mvp-site)) |
| Are investigations in the first release, and does the homepage still feature the latest revision? | Both. The latest revision at the top, investigations below ([ARCHITECTURE.md §13.2](ARCHITECTURE.md#132-homepage)) | More in Phase 8: a field, one function and a part of the homepage. Nothing added to the permanent surface |
| How does the homepage show a question inside another, and a dot in two? | Nested. A dot is drawn in full under its narrowest investigation and as an outline elsewhere ([ARCHITECTURE.md §13.2](ARCHITECTURE.md#132-homepage)) | Display only, so it can change at any time |
| Does a dot page name its investigations? | Yes ([ARCHITECTURE.md §13.3](ARCHITECTURE.md#133-dot-page)) | Display only |
| Must pages work without JavaScript? | Not as a design goal, since such readers are very few. The writing is in the page as built | Drawings may be made in the browser |

### Decided on 2026-12-11, links and groups

| Question | Author's decision | Cost |
| --- | --- | --- |
| May a dot stop continuing another? | No. A `continues` link is permanent while both dots exist, and `assumes` stays removable ([VERSION_CONTROL.md §8.1](VERSION_CONTROL.md#81-all-commits), G7) | On the permanent surface: one more history rule, which could not be added once real writing existed. The sandbox's history already kept it |
| What makes a group on the homepage? | `continues`. An investigation only names a group, so a line of thought with no name is still shown as one ([ARCHITECTURE.md §13.2](ARCHITECTURE.md#132-homepage)) | Display only |
| Must an investigation be a question? | No, its name is any one line | Wording only |
| May a `#` in frontmatter cut text short? | No, fix it, at the root: `parse` refuses frontmatter that is not data alone ([VERSION_CONTROL.md §5](VERSION_CONTROL.md#5-definitions)) | On the permanent surface, so decided while no real writing exists. No version of any dot in the sandbox's history had a comment or an anchor |

### Decided by default on 2026-12-11, the homepage and anchors

The author asked for what was still open to be settled. These were taken from the mock-up the author had seen, and from their earlier choice to keep both drawings.

| Question | Taken by default | To change it |
| --- | --- | --- |
| Does an unused anchor stay allowed, as decided in Step 1.5? | No. `&` drops a word in the same way `#` drops a line's end, and one rule covers both | Give `anchor` null in `TOKENS` in `parse.ts`, with a new reading. Easy before go-live, and a loosening, so possible after |
| Does the homepage show findings? | Yes, as one more surface of [ARCHITECTURE.md §8.6](ARCHITECTURE.md#86-attention-surfaces), under its rules, with a count of dots | Display only: §8.6 and §13.2 |
| Stacks, a timeline or both? | Both behind a switch, stacks first, with the same groups, order and marks | Display only: §13.2 |
| In what order? | Dots have one order everywhere: after what they continue, then the earliest born. Groups, and dots on their own, with the most recently changed first | §13.2, and `placesOf` in `src/lib/content/groups.ts` |

### Decided by default while fixing Pass 2, 2026-12-07

The author asked for Pass 2's fixes before Step 3.1. Three of them had a choice that the findings left "for the author to decide at Step 7.2". The default taken is the one the finding leaned to, and each is a small change to reverse.

| Question | Taken by default | To change it |
| --- | --- | --- |
| Should the cache stamp be a digest of the readers' source, or a longer list of fixed inputs? ([RV-03](#rv-03-reader-fingerprints-miss-changes-outside-the-fixtures)) | The digest. Any edit to the history engine empties the caches once (4.7 s at the plan, only time) | Return to `readersFingerprint()` in `openCaches`. The 12 unseen edits would be unseen again |
| Should `pre-push` refuse when the working tree's rule code differs from the commit's, or only say so? ([RV-06](#rv-06-the-local-doors-judge-a-commit-by-the-working-trees-rule-code)) | Say so and let the push through, since refusing stops every push while unrelated site code is half edited, and the build is still the gate | Make `prePush` set `code = WRONG` when `renderRuleCode` is not empty |
| Should the CLI read back the commit Git made, or make the candidate itself with `update-ref`? ([RV-07](#rv-07-the-cli-checks-the-commit-it-predicts-and-does-not-read-the-one-git-makes)) | Read it back and give the verdict on the commit that exists. Git's own `pre-commit` and `post-commit` still run | `update-ref` of the candidate: exact by construction, but those hooks no longer run for CLI commits, and §14.1 changes |

### Decided by default on 2026-12-12, the drawings

The pages were first built from the spec, not from the mock-up the author had reacted to, and were redrawn from the mock-up the same day (ROADMAP.md, Step 8.3). Where the mock-up and the spec could not both hold, the choice below was taken at once, with the author's leave, so the author can judge each. Every row is display only: none touches the permanent surface.

| Where they disagreed | Taken by default | To change it |
| --- | --- | --- |
| Every version has a short name in the mock-up. A moment keeps the reason and not the commit's subject (VERSION_CONTROL.md §10). | A version is named by the first paragraph of its reason; the rest is its note. "First written" and "Looked at again" where there is none. The subject is not on the site. | Add the subject to a moment: a new reading and a field in `history.json`, cheapest before go-live. |
| The mock-up's writing is plain words. Real dots are Markdown with links, images and components. | The newest writing is the build's own rendering. A chosen version, the newest included, is read as the source it was written in, with what it changed marked. | Drawing old Markdown as built is excluded (§2.6). Drawing the newest as source too would lose its links and images. |
| The mock-up says "3 months ago" and ends its timeline today. The site is static and pages never depend on the date (§20.1). | The timeline ends on the latest moment's day and no drawing says "ago". The pile names the stretch between two versions. | Needs a build that runs daily, or script that reads the clock; §20.1 would change. |
| The mock-up works out how each link stood on any past day. The build keeps findings only as they are at `HEAD`. | A replay draws a finding from the day it began and only while it is outstanding. One that was put right earlier is not drawn. | Derive findings through time in the engine: a large change to something that decides verdicts. |
| The mock-up has a dark theme and text in `#a3a3a3` (2.5:1). §13.6 is white only, and every text colour reads at 4.5:1. | The spec's tokens; no dark theme. One thing is left below 4.5:1: the fade §13.2 asks for on the dots that are not pointed at, and on the dots that do not need a re-check when that is chosen. It lasts only while the pointer is there or the switch is on. | Change a token in `globals.css` and the table together; a test holds them. |
| The mock-up's dot page is 1280px wide. §13.6 says the page is at most 1120px. | A dot's own page is at most 1280px, because its stage holds three columns. The rest stay at 1120px. §13.6 says so. | One number in `drawings.css`; below about 1040px the stage already folds to two columns. |
| The mock-up groups by the first link of any kind and names only a dot that asks a question. §13.2 groups by `continues`, and a group of dots with no name is still a group. | The spec's groups: a tree for every group, named or not, and "On their own" for a dot in none. | None needed: it is what the spec says. |
| The mock-up leaves out what §13.3 asks a dot page to show: kind and status with abandonment marked, the born and last-revisited days, a note's source, passages quoted on a link, what mentions the dot, and for each moment its field, asset and path changes, who it changed with and what it looked at or put off. | Added: the kind and status line, "born" in the facts, the source under them, what else a moment did under its reason on the stage, and the plain lists of relationships and history under the stage. | Remove the lists under the stage once the stage is trusted to carry all of it. |
| The mock-up has no latest revision or recent moments, which §13.2 has, and §13.2 put the latest revision above the groups. | The groups first, then the latest revision, then the recent moments. §13.2 says so. | Put the revision back above them: a swap in `HomeView`. |
| The mock-up says "ideas", "questions" and "let go". The spec says dots, investigations and abandoned. | "Ideas" and "investigations" in the lines a reader sees, "abandoned" for the status, and `continues`, `assumes` and "re-check" as the spec has them. The mock-up's one line under the mark, "Things I think, and how they change.", is its own placeholder and is kept as one. | Wording only, in `home.tsx`, `dot-page.tsx` and `stage.tsx`. |
| The mock-up keeps the chosen view in the browser, and a link that has moved rocks for ever. | The view is not kept, since a static page would flash the wrong one first and §13.2 says the switch changes nothing else. A link that has moved rocks twice, since motion is for what shows a change. | Both are one line. |

### Decided on 2026-12-12, covers from pictures

The author's choices, made while trying a photograph as a cover (ROADMAP.md Step 8.4, ARCHITECTURE.md §13.8).

| Question | Author's decision | Cost |
| --- | --- | --- |
| How does a picture become a cover? | It is given as a web address or a path on the author's machine and turned into the dithered cover when the author writes, before the push: the result is saved in the repository, the reference is changed to point at it and the result is checked. Nothing outside the repository hosts anything, so the site stays as independent as it can. | A command, a schema key and a content rule. The build never fetches. |
| Is a cover for the dot or for each version? | Each version has its own. | The picture is a file in the version's own tree, so the build reads one for each version, cached by its blob. |
| How is a cover changed? | With `revise` and a reason, like any change. | A cover change is a moment and a version. |
| Should the picture also be shown flat? | No. | Only the tilted block carries it, which turns upright lines such as buildings into slanted stripes. Pictures of texture, light and shapes without upright lines do best. |
| Is a one-bit dither of a photograph good enough? | Yes, after seeing the photograph on a block. | The cover is the site's look, not a faithful photograph. |
| Which looks, and colour? | The command shows every look with its file size before anything is saved. Colour is wanted where it helps, though it often will not. | A menu in the command, and an `accent` in the key. |
| Which file format? | WebP, enforced. | A lossy WebP must be decoded only in the build (see below), with lossless as the fallback. |
| Should halftone be tried on a second photograph before the spec is written? | No: note what matters and update the spec. | Halftone and hatching have been seen on one dark picture only (Step 8.4). |

### Decided by default on 2026-12-12, covers from pictures

Where the author's choices needed a means, the means below was taken so that the spec could be written, with the author's leave, so the author can judge each. None touches the permanent surface: the schema applies at `HEAD`, and the one change to history is to `rel`, which is derived (VERSION_CONTROL.md §18).

| Where it was open | Taken by default | To change it |
| --- | --- | --- |
| The effect "comes from the paper shaders library". | The library is not used. The dither is the site's own code, the one the words' picture already uses. A WebGL shader needs a canvas for each cover, and a homepage has about 40 dots and 111 versions, more than the contexts browsers allow, besides a client library and covers no longer drawn on the server. The library's ordered dither is the same algorithm. | Use the library for a look it has and the site lacks: a client component for each cover, with that limit. |
| "If no image is given a default thing should appear." | The picture of the dot's words, which every dot has now. | A placeholder picture the site ships. |
| How a version's picture is found. | The bundle's `cover.webp`, a fixed name, with a `cover` key holding the look; a dot has both or neither. A path in the key would need a check that it names a file, would let a URL be typed there, and would make history read frontmatter to leave the file out of findings. | A `file` field in the key: the rule and `rel` then read frontmatter, so history depends on more than `parse`, edges and `status`. |
| What a cover does to findings. | A cover change raises none (VERSION_CONTROL.md §11.2). | Leave it in: every `revise --cover` raises a finding on every dependant. |
| What is stored. | One 160 pixel square WebP in colour, lossy at quality 80; the original is never kept. The rule allows 256 pixels and 16 kB, judged from the header. | Grey (1.9 kB against 2.6), a larger size, or lossless (10.6 kB grey, 26.6 kB colour). |
| A lossy file can decode a little differently between decoders, and a cover must be the same in every build. | Decode only in the build with `sharp` pinned in `bun.lock`, with a test on a fixed file; the browser is given drawn pixels. Measured here: the encoder repeated itself on one machine and a lossy file moves under 1% of a cover's pixels from the original. Decoders have not been compared across machines. | Lossless WebP. |
| Which looks the command offers. | Five: `dither-8`, `dither-4`, `halftone`, `hatching`, `threshold`. Random grain, error diffusion and a colour for each pixel were tried and left out (§13.8). | Add a look: one function and a name in the schema's list. |
| How colour comes in. | An `accent`, a second ink, chosen with the look: a colour on the site that is not a token (§13.8). | Drop it, or give it a token. |
| How halftone behaves. | Round dots, about 14 across, on the grid of the block's edges, drawn as `dither-8` below 84 pixels, which is the 34 pixel cover. | A different cell or shape: a parameter. A fixed cell would make the small covers noise. |
| The original picture and where it came from. | Never kept. `from` records a web address for credit, never a path, and nothing fetches it. | Keep the original beside the cover: a larger repository for ever. |
| The options the command takes, and its limits. | `--focus`, `--invert` and `--contrast`, which change what is stored; `--look` and `--accent` alone to draw again. 25 MB, `http` or `https` only. | Other options or limits, in `scripts/commands/`. |
| How the menu shows in a terminal. | A table of weights and a contact sheet opened in the system's viewer. Without a terminal there is no menu, so `--look` is required. | An interactive picker. |
| How words leave a picture cover on a dot's page. | From the whole face, since a picture has no tile for a phrase. Not yet tried. | Leave from a corner, or fade in. |

## Re-review triggers

What to look at again, and when:

- **After Step 8.4:** whether a lossy WebP decoded to the same pixels on this laptop, in CI and on Vercel (one test holds one file; the three have not been compared); how halftone and hatching look on pictures with more mid-tones; and whether a dot page misses the words' own picture changing where a phrase changed.

- **When a dot of a few thousand words is largely rewritten, or a build is noticeably slower:** word diffs (Step 3.2). Either keep each by its two blobs, as other values derived from blobs are kept, or give `diffWordsWithSpace` a fixed `maxEditLength` and record a larger change as one removal and one insertion.
- **After Phase 8:** the pages, the shape `history.json` is read in, backlinks, the feed, and anything the design adds to the content rules (Steps 3.2, 4.2, 4.3). Add: whether a version's name, the reason's first paragraph, reads well in real writing, and how big the homepage has grown.
- **When investigations are built:** the one function for membership (two implementations) and the schema against ARCHITECTURE.md §2.2 and §14.2, both checked as they were written on 2026-12-11 and open to a later review, and two defaults to look at with real writing: two dots may ask the same question, which gives two headings that read alike, and a dot can join an investigation with no change of its own, so no moment of that dot says when.
- **Before Phase 10:** Pass 1's list, against any change to the permanent surface since it was signed off, and the repository setup checklist for the real repository (ROADMAP.md).
- **After any change to a tier 1 file** (the message grammar, a history rule, `parse`, the edge syntax): Step 1.5's list.
- **At about 30,000 commits or 40 MB of caches:** `post-commit`'s time against its one second (Step 2.2 measured 0.37 s at 12,000 commits and 0.96 s at 36,000).
- **At every `bun outdated`:** whether a pinned package change touches a reader (a new reading in `version.ts`) or a Next.js convention (`src/lib/history/site.ts`).
- **When a page is noticeably slow under `bun dev`:** each page scans the whole working tree several times (Step 4.3: about 1.1 s a page at 3,650 dots). One scan for each request would do.
