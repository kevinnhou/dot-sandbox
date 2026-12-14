# Building dot from the clean baseline

Write one sentence, change it, reconsider it without an edit, then restore the original wording. Open each of those four moments from a fresh browser tab. Someone who has never used Git should be able to tell which sentence they are reading and why the author came back to it.

That small journey crosses the parts most likely to disagree. Git has two versions of the sentence. The author made four editorial decisions. The reader sees three writing layers. If those counts and the words agree, the same design can grow to cover arguments, investigations and reviews.

[Start the next change](#the-next-three-changes) · [Stage plan](#stage-plan) · [Worked acceptance cases](#the-acceptance-cases) · [Verification register](#verification-register) · [Release decision](#the-release-decision)

## Starting point

| Item | Record |
| --- | --- |
| Development branch | `kevinnhou/dot-sandbox` → `rebuild/format-1` |
| Parent of the first documentation change | `kevinnhou/dot` main at `96d953e65119cdde95801fb7d2d3f99b516eed02` |
| Accepted design | [Specification](spec/README.md), edition 1. Copied from sandbox commit `c4cc1b7`, Git tree for `spec/` is `f8d40f5ef606dd68972bd12545f4e4755d505614`. |
| Initial state | Baseline application, specification, fictional casebook and this plan. No writing archive has been activated. |
| What stays behind | The previous sandbox's application, generated output, sample writing, Git ancestry and earlier planning documents. Inspect a past experiment when useful. Carry a behaviour forward only with a current requirement and a test. |

The [specification](spec/README.md#contents-and-authority) owns the meaning of stored data and the reader's promises. This roadmap orders the work. Its paths, test names, work breakdown and engineering choices are proposals. A checked box means the evidence described beside it exists. An unchecked box remains open even if a mock-up already looks convincing.

**Keep three histories separate.** Build the software on this branch. Generate test collections in temporary repositories. Rehearse publication in a separate disposable remote. A future production archive starts from reviewed application commits on a clean chain, with its own isolated activation. Never import a test collection into that chain. The production repository remains untouched during the rebuild.

## Stage plan

| Stage | Start when | Demonstrate before closing |
| --- | --- | --- |
| [0 · Establish the evidence](#stage-0) | Now | Reproduce the examples, show a real failure and establish the clean application checks. |
| [1A · Read the examples](#stage-1a) | The fixture vocabulary is understood | A reader can find two origins, choose a date and explain a revisit. |
| [1B · Read the objects](#stage-1b) | Alongside 1A | An independent reader rejects a disguised edit and reconstructs real Git snapshots. |
| [2 · Carry one thought through time](#stage-2) | 1A has a useful reading flow and 1B handles the single-dot cases | Record and read the ferry example end to end in a disposable checkout. |
| [3 · Connect and reconsider](#stage-3) | The single-dot path works | Every prefix of the casebook agrees with the independent reader, including scoped reviews. |
| [4 · Record safely](#stage-4) | The complete transition can be previewed | Competing and interrupted recordings preserve drafts and create at most one accepted result. |
| [5 · Finish reading and writing](#stage-5) | Verified projections and recording are available | Complete all four journeys on the static reader and local editor, including historical images. |
| [6 · Rehearse acceptance and recovery](#stage-6) | An edition can be built from a selected commit | Demonstrate all sixteen properties, a blocked promotion, a good release and recovery. |
| [7 · Use it privately](#stage-7) | Rehearsal and recovery are credible | Real writing exposes the remaining friction. Decide whether format 1 is ready to freeze. |
| [8 · Publish a first edition](#stage-8) | The release decision passes and publication is authorised | A fresh clone and a second device agree with the exact accepted and live edition. |

The stage numbers follow [Building dot](spec/09-delivery.md#3-a-vertical-first-build). Close stages in dependency order. Bring forward the route experiment, proof definitions and a small image trial because their results can change the design. Leave visual polish, large caches and production policy changes until there is working behaviour to measure.

### The next three changes

Each change below should be reviewable on its own. The first two can land in either order.

1. **Make the starter reproducible.** Capture the baseline checks, remove the build's network dependency for fonts, protect authored bytes from formatting and add a single test entry point. Demonstrate a cold build with network access disabled after installation. See [0.2](#stage-0).
2. **Make the cases reusable.** Add a disposable history builder under `tests/fixtures/`. Give a test the exact Git tip and a map from case labels to OIDs. Preserve the Python example as an independent reference. Run the real-history smoke test and a negative control. See [0.3](#stage-0).
3. **Show the first disagreement.** On the reader side, show P03 beside P04 and W04 beside W07. On the history side, create a real commit that changes “I agree” to “I disagree” under a maintenance subject. Capture the expected rejection and the corrected revision. Agree on the minimum data the two views need before extending either implementation.

The first integrated demonstration ends at [stage 2](#stage-2). A useful review question at that point is “Can I leave, reopen the older link, and explain the change without looking at Git?”

## How the implementation fits together

Use TypeScript in one repository. Start with internal modules that have clear inputs. Extract packages only when something needs to consume them separately. The following paths describe where new responsibilities can live.

| Suggested location | Receives → returns | Boundary to test |
| --- | --- | --- |
| `src/lib/git/` | Complete repository and pinned OID → ordered commits, raw messages, offsets, modes, trees and bytes | A dirty worktree, replacement ref or later branch movement cannot change a pinned read. |
| `src/lib/format/` | Format, paths and bytes → documents, message tokens, inert prose nodes and diagnostics | Decoding has no network, browser, Git subprocess or executable MDX dependency. |
| `src/lib/protocol/` | Parent, resulting tree and stored message → valid transition with per-dot effects, or errors | One implementation classifies changes for the reader, CLI and editor. |
| `src/lib/history/` | Prior state and checked transition → immutable snapshot, intervals, moments and reviews | Inputs include position and explicit calendar values. No ambient “today”. |
| `tests/reference/` | Raw history through a specified position → complete independently computed answer | Scan full trees and prefixes. Never call the production reducers or reuse their derived indexes. |
| `src/lib/reading/` | Snapshot and selection → articles, neighbours, layers, search, comparisons and activity | One selected position flows through every lookup. Comparing two states requires two explicit positions. |
| `src/lib/covers/` | Versioned local input and geometry → deterministic face plus effective treatment | Editor preview and export share final pixels. Acquisition of originals stays private. |
| `src/app/`, `src/components/` | Reading data → accessible pages and optional interactions | No history reconstruction in React. No authoring imports in the public build. |
| `src/authoring/`, `scripts/` | Draft and expected parent → proposal, verified candidate, record result | CLI and private UI call the same operations. Only an explicit record action advances a ref. |
| `src/edition/`, `proofs/`, `tests/` | Verified inputs → static files, evidence and reproducible comparisons | A generated file never supplies evidence for its own correctness. |

Keep four identifiers distinct in types and fixtures. A **dot** uses its stable ID. A **version** uses the object format, dot ID and full blob or bundle tree OID. An **occurrence** uses a dot ID and a commit OID. A **moment** uses an editorial commit OID and can have several effects. Exact snapshots include maintenance commits, which have no moment.

A valid query may return **missing** when the piece did not exist yet. Return **invalid** for a broken rule and **unavailable** for incomplete evidence. The latter two stop a build. Include rule, position, path or ID, actual value, expected value and a reversible next step. Sort diagnostics deterministically and suppress errors that depend on an earlier parse failure.

<a name="stage-0"></a>
## Stage 0 · Establish the evidence

Can a new checkout distinguish an example that works from one that only looks right?

### 0.1 · Completed during planning, 14 December 2026

- [x] Confirm the clean parent against the source repository and the new sandbox branch. Compare the entire specification tree with the original, including file modes.
- [x] Run the [casebook](spec/examples/README.md). It produced 29 commits including activation, 27 editorial moments, one pure move, 16 dots and four investigations. All 71 expectations and 18 rejection cases passed. The single-assumption model agreed on 177,155 bounded transitions.
- [x] In an isolated copy, change W03's expected phone layer count from two to one. The runner reports the wrong count. Independently change M09 to check Margins against Supply. The missing quotation rejects that check under M07. Discard both mutations.

Reproduce the baseline from the repository root with Python 3.9+ and Git supporting SHA-1 fast-import.

```sh
python3 spec/examples/check.py
python3 spec/examples/check.py --show P02 P03 P04 P05 P06
python3 spec/examples/check.py --show W02 W03 W04 W05 W06 W07 W08
python3 spec/examples/check.py --show M06 M07 M08 M09 M10 M11 M12 M13
```

The runner computes selected expectations from trusted fixture instructions and reads the generated positive history back from Git. The invalid proposals are evaluated in the model. It does not establish that arbitrary Git bytes will be parsed, rendered or recorded correctly. That gap drives 0.3 and 1B.

### 0.2 · Establish an application baseline

- [ ] Record OS, Git, Python and Bun versions. The planning environment reported Bun 1.4.4. Start with Bun 1.3.13 as declared in [package.json](package.json) and a frozen [lockfile](bun.lock). Run `bun install --frozen-lockfile`, then `bun run lint`, `bun run typecheck`, `bun run build` and the existing composite `bun run check`. Save each failure separately. Test type checking before any generated Next types exist. If the layout needs generated route types, add a reproducible type generation step and retest in a fresh checkout.
- [ ] Inspect [the empty home](src/app/page.tsx), [layout](src/app/layout.tsx) and [Next configuration](next.config.ts). Replace the Google font build dependency with local licensed files or system fallbacks. Prove a minimal static page and direct nested URL work with the chosen export settings. Test existing compiler, cache and prefetch options in that build before retaining them.
- [ ] Keep Husky as the single hook mechanism initially. [The staged fixer](.lintstagedrc.json) currently includes MDX. Exclude authored content from every rewriting path, define byte handling in `.gitattributes` and test that staging a fixture preserves final LF, significant trailing spaces and bundle bytes. Keep examples and generated output out of automatic rewrites.
- [ ] Add `bun test` suites and a documented command for the Python witnesses. Separate fast feedback from a clean full run. A successful application build currently says nothing about Git history. Keep both results visible.

### 0.3 · Build a disposable test harness

- [ ] Materialise each positive step in **file order** from [collection.json](spec/examples/collection.json), including the interleaved W, M and P stories. Write real objects, deterministic identities, dates and offsets, an activation fixture and a label-to-commit map outside the collection. Support both root activation and a linear application prefix.
- [ ] For each [rejected case](spec/examples/reject.json), start from its named valid parent, construct the actual invalid candidate in isolation and check the named rule. Keep its parent readable. Use the fixture decision day of 12 December 2026. Add a separate builder for invalid raw messages, paths, modes and missing objects that the JSON language cannot express.
- [ ] Provide one helper to read the exact tree, body and message independently through Git. Store expected results separately from inputs. Delete the temporary repository on success. On failure print a minimal reproduction, label, seed and actual OIDs with no private paths or prose.
- [ ] Check that repeated runs leave the developer's HEAD, index, working tree and configured remotes unchanged. Support a freshly cloned environment without generated files.

### Evidence to close this stage

Keep the cold starter build result, byte comparison of the authored fixture, recorded model results and a reproducible real Git history. A deliberately wrong expectation must make the suite fail.

<a name="stage-1a"></a>
## Stage 1A · Let someone read the examples

Use [Writing and thinking](spec/01-writing.md) and [Reading](spec/05-reading.md). The experiment should be cheap to discard. Its useful output is a tested reading sequence and a small view contract.

- [ ] **1A.1 · Pick three fixed positions.** Use W04 to show Waiting with two predecessors and no memberships, M11 for Capture's two origins and changed reliance, and P04 for an unchanged revisit. Add their nearest contrasting positions. Supply typed fixture data with explicit position, date, current selection and links. Keep fixture labels out of persisted URLs.
- [ ] **1A.2 · Draw four surfaces.** A small home with standalone writing, one article with history, one investigation with a linear roster, and a day control with Present. Start with ordinary links and text, then add the stack. Make the history mark, solid layer and two incoming connections understandable without colour or hover.
- [ ] **1A.3 · Exercise selection.** Focus may reveal context. Activation makes a durable choice. Return through browser Back with selection and scroll intact. Choose a day before the selected piece exists. Explain the absence and offer the enclosing collection. Inspect the return to Present separately.
- [ ] **1A.4 · Test comprehension.** Give a reader an unprompted task to find both parents of Capture, explain why P04 has no new sentence, and discover when the phone connection was noticed. Record the route, first mistaken interpretation, missing label and a revised attempt. Repeat with touch and keyboard at 360 and 1440 CSS pixels.
- [ ] **1A.5 · Test the host assumption early.** Export a nested historical article, a historical asset and a comparison query. Open each directly, reload, then disable scripting. Record the actual response and visible prose. If the host cannot resolve arbitrary positions, test a read-only history shell against pre-rendered pages for a small collection.

### Evidence to close this stage

Keep the interactive study, short observation notes and the minimum data needed for each screen. Any drawing that hides a second parent or suggests a revisit added new writing needs another pass. Carry the working interaction into stage 2 and replace fixture lookups there.

<a name="stage-1b"></a>
## Stage 1B · Read the objects and reject the wrong history

Build the slow, independently inspectable reader first. Use [Documents](spec/02-documents.md), [Commits](spec/03-commits.md) and [Time and reasoning](spec/04-time.md) as the contracts. Until a feature is understood, refuse unsupported input explicitly. Do not accept an unknown record by ignoring it.

### 1B.1 · Start with a complete chain

- [ ] Pin a full lowercase 40-character SHA-1 commit OID. Walk actual parent headers to the root and replay forward. Read raw objects in batches, keeping stored message bytes, committer instant, numeric offset, tree entries and modes. Ignore local grafts and replacements. Never execute historical project code.
- [ ] Exercise missing objects, a shallow boundary, ambiguous revision, merge, corrupt parent, unsupported object format and a working tree that disagrees with its tip. Verify that a missing ancestor cannot be presented as an empty collection.
- [ ] Apply G01–G03. Recognise a linear uninitialised application prefix containing neither reserved path. Accept exactly one isolated activation adding `protocol/version` containing `1\n`, with subject `chore: activate dot format 1` and no body. Reject extra files, a second activation, earlier writing, a deleted marker, unknown protocol paths and downgrades. Report the last supported position at a future boundary.
- [ ] Test activation only in disposable histories. Development checks can report “uninitialised”. Publishing requires an active format.

### 1B.2 · Decode a document without changing it

| Work | Positive witness | Failure or boundary to try |
| --- | --- | --- |
| D01–D06 · Ownership | A single file becomes a bundle, moves folders and becomes a file again. The ID persists. A pure move retains the version. | Duplicate stems across folders, reserved device name, `index`, invalid length, symlink, executable, stray child, deletion, ID change, unowned empty tree, route collision. |
| D07–D10 · Text and fields | Preserve original bytes and ranges. Parse a restricted YAML 1.2 mapping or whole JSON header. Show implied status changes and distinguish absent confidence from zero. | Invalid UTF-8, BOM, CR, missing terminal LF, blank body, duplicate keys, implicit booleans, anchors, comments, invalid leap day, illegal source or status. H14 must offer the quoted title. |
| D19–D20 · Prose | Pin dialect and parser. Produce an inert tree for supported Markdown and the literal Margin and Sketch forms. Resolve parsed links, reference-style syntax, fragments and earlier fixed occurrences. | Expressions, imports, spreads, raw HTML, unknown props, malformed destinations, missing dots, future links. Code examples must create no backlinks. Missing headings warn. |
| D21–D22 · Assets and source | Fully decode allowed local stills. Match each body image with a sibling, valid type, actual dimensions and nonblank alt text. Preserve the source through read, stage and export. | Renamed payload, animation, missing file, remote image, `cover.webp` in prose, formatter drift. Flag unused ordinary files. |
| C01–C03 · Stored cover | Validate pairing, allowed fields and the small square image before any renderer consumes it. | Mapping without file, file without mapping, metadata, alpha, extra frames, out-of-range dimension or size. |

- [ ] Keep parsing, cross-document resolution and transition checks separate. For example, a well-formed quote may cease to match months after declaration. Rejecting every later snapshot with a missing quote would erase a finding the writer needs to see.
- [ ] Add byte-level golden cases independently of both readers. Use ordinary YAML and the casebook's JSON headers. Include mixed scripts, combining characters, whitespace-sensitive Markdown, default changes, equivalent lists in new orders and invalid nested keys.

### 1B.3 · Classify the change from both trees

- [ ] Parse M01–M04 from the actual commit bytes. Preserve headline and full reason separately. Test terminal LF handling, paragraph boundaries, exact prefixes, trailer order, duplicates, pair arity, malformed dates and reserved trailer text in prose. Read any legal order within sections. Emit sorted IDs and pairs from the writer.
- [ ] Compute new IDs N, disappearing IDs X, changed versions U, relocations L, named scope T and outside paths O before trusting the subject. Account for both sides of every move and each asset. Reject any disappearance. Assert the following [M05–M08](spec/03-commits.md#4-determine-the-effects-first) cases against real trees.

| Intent | Necessary shape | Counterexample |
| --- | --- | --- |
| Create | N nonempty, U empty, T equals N, no reviews or outside changes | Adds a new piece and fixes one old sentence. |
| Revise | U nonempty, optional N, T equals their union, reason present | An unchanged dependent is named merely to check it. |
| Revisit | Identical tree, nonempty T of existing IDs | One space changes or a file moves. |
| Maintenance | Only application paths change, or only complete version-preserving relocations occur | An empty commit, a relocation with CSS changes, a hidden byte edit or an unknown prefix. |

For create and revise, every relocated existing dot must itself change version. A move alongside an edit of a different piece needs a separate maintenance commit. For a review, validate the named dependent and specific surviving scope against the resulting state in stage 3.

- [ ] Emit one shared moment plus exactly one effect per named ID. Compare actual before and after objects for paths, fields, body, assets and relationships. Derive creation, writing, reasoning, position, evidence, organisation, presentation, source-only, revisit and decision facets. A layout-only frontmatter change is still a revision.
- [ ] Reproduce H01. Reject a maintenance reversal under M08. Accept an explained revision of the same words, then a revisit. Read the final text directly from the stored object at the revisit. Repeat with a one-byte change.

### 1B.4 · Pin time before adding shortcuts

- [ ] Build the T01–T03 reference query by scanning the complete prefix. Compute the recorded day with the committer's offset. Build a monotone display day using the running maximum of editorial days. Select the last eligible editorial position. Expose exact maintenance positions and Present separately.
- [ ] Try no moments, multiple events on one day, dates either side of midnight with different offsets, H03's 10 → 8 → 12 May clock reversal, P06's move and P07's early birth date. An earlier `born` never inserts a dot into a prior tree.
- [ ] Write the first pure state definitions for the [proof programme](#proof-track). Use the same vocabulary for the slow reader's inputs and results. Keep the implementations independent.

### Evidence to close this stage

Raw Git and the slow reader agree on single-dot bytes, paths, times and moments. H01, H03 and H14 distinguish valid from invalid cases. A request before W03 cannot reveal the November connection. A gap in history stops the read with the offending position.

<a name="stage-2"></a>
## Stage 2 · Carry one thought through time

Demonstrate the ferry story from the terminal through to the browser. Use a disposable repository and a minimal command path. Keep any test-only writer confined to the harness until stage 4 establishes safe recording.

- [ ] **2.1 · Make a real sequence.** Use a standalone Jetty fixture with the P02–P06 wording and no relationships. Repeat with the complete casebook in stage 3, including Light and Field Note. Create the original, revise the wording with a reason, revisit without edits, restore the original bytes, then relocate the file. Run the checker at each candidate. Never infer a restore from similar text.
- [ ] **2.2 · Implement the first shared operations.** Expose draft new, revise, revisit, preview and committed-state check over an explicit base. The disposable recording path must verify the exact proposed object and compare the expected parent before advancing. Print the actual OID and reason. Hide a supported general-purpose record command until recovery is tested.
- [ ] **2.3 · Replace the mock data.** Feed the article, history list and selected-day controls from a typed `at(commit)`, `occurrence(id, commit)`, `moment(commit)` and `compare(id, from, to)` interface. Keep application code out of historical inputs. Render readable article HTML first.
- [ ] **2.4 · Export and reopen.** Serve a static directory. Navigate from the current article to each full-OID occurrence, refresh it, open it in a separate browser context and use Back. Compare the exact endpoints with independent Git reads. Missing content gets an explanation and an escape route.
- [ ] **2.5 · Break the path deliberately.** Repeat with a maintenance edit, a changed tree under revisit, a missing blob and an invalid prefix followed by an apparently valid correction. Each must stop assembly before replacing a known-good output.

| Ferry position | What a reader should see | Layers | Distinct versions | Editorial occurrences |
| --- | --- | ---: | ---: | ---: |
| P02 | The reflection disappeared before the boat did. | 1 | 1 | 1 |
| P03 | The ferry erased its own reflection. | 2 | 2 | 2 |
| P04 | Same wording as P03 and a dated reconsideration | 2 | 2 | 3 |
| P05 | P02 wording again, with the reason for the return | 3 | 2 | 4 |
| P06 | Same public address, underlying path now under photography | 3 | 2 | 4 |

### Evidence to close this stage

Open P02 and P05 side by side. Their version IDs match, their commit IDs differ and their surrounding history differs. Comparing them explains the excursion through P03 and P04. An exact query at P06 resolves the new path without adding activity. Save the terminal transcript, route checks and byte comparisons.

<a name="stage-3"></a>
## Stage 3 · Connect and reconsider

The hardest distinction here is between **what another piece says now**, **what it said when the connection was made** and **what the author last checked**. Give each its own position and label. A single “last updated” date cannot answer all three questions.

### 3.1 · Resolve every declaration in the resulting collection

- [ ] Build D11–D15 and T04–T05 over the complete post-state. Allow simultaneous creation and repair. Deduplicate repeated Markdown mentions in backlinks. Keep references, continuations and assumptions independent even between the same pair. Reject missing, self and duplicate typed targets.
- [ ] Check acyclicity across the complete continuation graph, with a useful cycle path. Accept mutual assumptions with an advisory. Traverse direct and reverse neighbours with visited IDs. Follow branches on demand and retain every predecessor at a convergence.
- [ ] Store half-open intervals for each uninterrupted connection. Removal and re-addition begin different runs. Resolve “Read as connected” to the target in the resulting declaration tree, including when both pieces changed together. Offer the prior state separately. H15 must preserve the continuation when the reliance ends.
- [ ] Implement D16–D18 as starting dot plus explicit participants. Test label changes, two starts with the same label, overlapping rosters, interrupted membership, withdrawal of the start, simultaneous removal of all participants and reintroduction at the same ID. A graph edit alone must leave membership unchanged.

### 3.2 · Compute reviews twice

First build a slow definition using every prefix. Then implement incremental state with separately tested transitions. Compare the complete results, including closed intervals. A correct final empty list at M13 is insufficient.

1. **Scope, R01–R02.** For whole pieces compare exact body bytes, sorted ordinary asset names and blob IDs, and abandonment. For passages compare literal presence and abandonment. Collapse only ASCII space, tab and LF runs and trim them at the ends. Preserve case, punctuation, Markdown and Unicode. Test repeated matches, last-match loss, nonbreaking spaces and quoted text in a negation.
2. **Baseline, R03.** Use the current instance start or most recent valid check for this exact dependent and premise. New and changed scopes must match at declaration. A revised dependent and a plain revisit leave the baseline intact.
3. **Divergence, R04.** Track the first step of the current uninterrupted difference. A → B → C stays open from B. A → B → A → C reopens at C. Record whether an interval ended by restoration, review, removal or scope change.
4. **Deferral, R05.** Allow a future day only for a surviving pair with an outstanding difference. Keep the baseline. A later change to a different relevant value cancels the deferral permanently, even on return to the deferred value. Test the day before, the day of and the day after expiry. Keep abandoned dependents in history and out of active counts.
5. **Finding, R06.** Return the pair, scope, declaration, baseline, first divergence, compared versions, withdrawal state, relevant difference, trigger and eligible deferral. Keep all historical intervals queryable. Use an explicit agenda day. Public pages show dated decisions without computing a live overdue label.
6. **One transaction, R07 and M07.** Build the resulting graph, end or start instances, compare surviving pairs, apply checks and deferrals, then emit one state. A same-commit check sees the resulting premise. Reject an absent quote, a redundant check of a new scope or an unnamed dependent. Never expose an intermediate finding that the same transition acknowledges.

### 3.3 · Make the full casebook executable through the production reader

- [ ] Run both readers at activation and after every positive transition. Compare paths, exact versions, effective fields, declarations and inverses, membership runs, moments, facets, layers, review intervals, search and day selection. Also query every earlier position from the completed build. Report the first disagreement by case, rule and field.
- [ ] Reject all 18 independent invalid candidates for their intended reason. The fixture counts are two M08, one M05, three M06, three M02, four M07, one D12, one D13, one D15 and two D17. Include the specified rule when several diagnostics apply. Keep the valid prefix unchanged.
- [ ] Add real histories for H02, H04–H07, H15 and H16. Include chart-only evidence, a cover-only change and a premise edited alongside its dependent. Run the [acceptance cases](#the-acceptance-cases) with the actual CLI and reader projections.
- [ ] Begin a review desk with a read-only list by premise, counts of pairs and affected dots, old and new passages, the initiating change and a preview of an individual decision. Apply decisions only through stage 4.

### Evidence to close this stage

Both implementations agree at every prefix. A broken deferral, backdated connection or accidental check of a second dependent makes a named test fail. A reviewer can explain why M11 changes Capture's review state without creating a Capture writing layer.

<a name="stage-4"></a>
## Stage 4 · Record safely

The [authoring contract](spec/07-authoring.md) gives the writer three deliberate actions. **Save draft** preserves private work. **Record** makes one local commit. **Publish** requests remote acceptance. Give each a separate result. A later failure must never obscure a successful earlier action.

### 4.1 · Make the candidate the unit of approval

| Step | Implementation task | Evidence before moving on |
| --- | --- | --- |
| A01 · Isolate | Open an attached writing branch in a dedicated checkout. Keep drafts, locks and recovery data private and outside tracked files. Import only deliberately selected paths. | Refuse staged files, unrelated tracked changes, conflicts, detached state and in-progress operations without altering them. Protect untracked files at proposed destinations. |
| A02 · Pin | Bind branch, parent, draft revision, affected base versions, selected bytes and review targets. | Even an unrelated fast-forward makes the preview stale. Refresh recomputes consequences and asks for a new decision on a changed premise. |
| A03 · Prepare | Initialise a private index from the parent. Apply literal selected paths, including both sides of a bundle conversion. Check modes and actual staged bytes. Construct the final unreferenced object with exact identity, timestamps, message and any signature. | Unexpected attributes or bytes stop recording. Neither the user's ordinary index nor private image originals enter the candidate. Explain the local recoverability of an unaccepted Git object. |
| A04 · Check | Run the trusted full verifier and projection checks on that object. Bind the receipt to the OID, parent, intended ref, draft and policy. | Editing the message, file, scope, author, rule version or parent invalidates approval. A failed check leaves the draft recoverable. |
| A05 · Advance | Take the writer lock, recheck the selected branch and local state, persist the recovery record and conditionally update the named ref from expected parent to the checked OID. | H10 yields exactly one success and one stale result. Never recreate the object or retry automatically on a different base. |
| A06 · Reconcile | Update only affected paths in the isolated checkout where bytes still match the base or selected proposal. Preserve unexpected writes. Verify actual ref, index, files and projection before clearing recovery state. | H11 detects an already accepted commit. Repeat submission returns the same OID. A later reconciliation error retains the successful commit and recovery instructions. |

- [ ] Inject interruption immediately before the conditional update, immediately after it, during file reconciliation and before clearing the journal. Restart twice in each case. At the parent, recover the draft and discard the receipt. At or beyond the candidate, finish reconciliation only. With different or uncertain history, preserve both copies and stop writes with base, candidate and actual IDs.
- [ ] Test two editors, duplicate submissions, a branch switch, changed worktree bytes, a destination collision, failure to persist recovery state and failure after a successful update. Compare untouched files and the ordinary index byte for byte where no transition was accepted.
- [ ] Keep the writer's preview honest. Show exact message, author metadata, selected paths, body and asset changes, links, admissions, departures, checked pairs, remaining findings, cancelled deferrals and public credits. Label every consequence as a result of the current proposal. Never preselect a check because the author edited an argument.

### 4.2 · Deliver one planner through the CLI

These are planned `bun dot` commands. The starting package does not yet expose them. Add a single command dispatcher and keep Git operations in the service.

| Group | Commands | Test through the command boundary |
| --- | --- | --- |
| Capture | `new`, `revise <id>`, `continue <id>` | Suggest a stable ID and day, allow a non-ASCII title, offer a visible contextual membership and keep unrelated memberships empty. |
| Review | `revisit <id>`, `review [premise]` | Plain revisit, explicit pair selection, re-scope, defer and leave open. Changing one pair cannot check its neighbours. |
| Inspect | `find <text>`, `status [--today YYYY-MM-DD]`, `check [--at <oid>]` | Search bodies locally. Separate private drafts, outgoing commits, active and deferred pairs. Check only pinned committed state. |
| Decide | `preview`, `record` | Distinguish an empty draft from a requested revisit. Return the exact recorded identity, including after a later error. |
| Complete in stages 5–6 | `cover <id>`, `edit`, `publish` | Use the same planner for a local image, a private browser session and a deliberate verified publication request. |

- [ ] Test machine-readable output and exit classes 0 success including open findings, 1 invalid proposal, 2 invocation error, 3 stale or conflicting state, 4 incomplete environment. Non-interactive actions require explicit intent, scope and expected parent.
- [ ] Split a batch with revised and unchanged dependents into a revision and a separate revisit. Preview both, verify the second against the actual first result and preserve the remaining work if the second fails. Report each outcome independently.
- [ ] Install fast staged diagnostics and message checks through the chosen hook system. Inspect final commits and rewritten history. Run required checks explicitly on the service's direct object path. Complete the independent outgoing and remote checks in stage 6.

### Evidence to close this stage

A recorded object is the one the writer saw. Crash recovery can distinguish no commit, committed but unreconciled, and conflicting history. Save evidence for H10, H11 and V14 with the actual parent, candidate, resulting OID and preserved draft state.

<a name="stage-5"></a>
## Stage 5 · Finish reading and writing

Start from the working article. Deliver each subsection as a usable addition. The public reader and private writer share validated data and rendering rules. Build and inspect their outputs separately.

### 5.1 · Read a collection at one position

- [ ] **Home.** Show recently developed pieces once each, initially six on wide screens and three on phones. Sort by last writing layer descending then ASCII ID. Order investigations by their last label, roster or member-layer change, then starting ID. Add All writing, title/ID search and latest activity. A revisit changes activity without shuffling the writing. Try empty, one dot and no matches.
- [ ] **Stack, S01–S03.** Count creation plus one per moment changing writing, reasoning, position or evidence. Revisit, decision, organisation, presentation and source-only changes alone receive accessible dated marks. Cap physical height while retaining the true count. The resting face belongs to the selected snapshot. Opening a layer resolves its own historical face.
- [ ] **Article.** Prioritise readable prose, title, date, status and a note's source. Offer Read and Changes, two explicit comparison endpoints, plain-text diffs and intervening events. Show all reciprocal continuation, reliance and mention labels plus admission dates. A disappearing selection gets an explanation. A missing historical component exposes labelled stored source.
- [ ] **Investigation.** Show the starting dot, every explicit member and outward links to non-members. Offer a linear list by current uninterrupted admission, then creation and ID. Lay out only internal continuation edges in topological order with deterministic ties. Keep disconnected members and all parents reachable. Include arrivals and departures in activity by checking both sides.
- [ ] **Timeline.** Use proportional calendar spacing, distinct layer and mark ticks, an ordered same-day list, common-event focus across rows, declaration intervals and a separate membership interval. Retain mode, selected dot, investigation, date and scroll on return. Label a retrospective view explicitly.
- [ ] **Activity, search and feed.** One story per editorial commit. Use event-time titles and the common reason once. Escape feed content, use stable full commit identities and link to the moment. Test a recent window of 50 with a 51st event. Public search stays within the selected prefix. A result count cannot reveal future writing.

### 5.2 · Treat URLs as acceptance tests

Exercise each row by following a link, opening a cold direct request and refreshing against the exported site. In this table `<oid>` always means a full accepted commit. Keep [the route contract](spec/05-reading.md#6-addresses-and-retrieval) authoritative.

| Surface | Routes to exercise | Critical assertion |
| --- | --- | --- |
| Present | `/`, `/?view=timeline`, `/<id>`, `/<id>/<asset>` | The tip includes later maintenance. Asset bytes belong to the current version. |
| Inquiry | `/-/investigation/<start>`, `/-/at/<oid>/-/investigation/<start>` | A renamed investigation keeps its key. A gap in its history has a real missing state. |
| Activity | `/-/timeline`, `/-/at/<oid>/-/timeline`, `/-/moment/<oid>` | Only editorial events get moment pages. A shared commit has one address. |
| Pinned collection | `/-/at/<oid>`, `/-/at/<oid>?view=timeline` | No future titles, silhouettes, counts, links or decisions, even in search data and metadata. |
| Pinned article and asset | `/-/at/<oid>/<id>`, `/-/at/<oid>/<id>/<asset>` | Ordinary links retain the selected prefix. Fixed links retain their authored older position. Verify historical bytes in H13. |
| Compare | A current or pinned article with `?compare=<older-oid>` | Resolve both endpoints for the same ID. Reject missing or invalid positions without falling through to Present. |
| Lookup and syndication | `/-/find`, `/-/at/<oid>/-/find`, `/feed.xml` | Stable empty results, correct title at the time and one feed entry per event. |

- [ ] Enumerate route collisions against actual public files, framework paths, reserved product routes and host rewrites. Exercise unknown IDs, an unrecognised OID, a non-ancestor, a missing asset, a maintenance moment URL and a dot before creation.
- [ ] Pre-render current articles and material editorial occurrences. Verify ordinary reading and links without scripting. Choose expansion versus a history shell from the 1A route experiment and stage 6 measurements. Do not publish a URL class the host cannot reload.

### 5.3 · Make covers identifiable across time

Use the [cover contract](spec/06-covers.md). First verify what is stored, then test drawing and authoring separately. Run the small rendering trial early enough to change renderer 1 before it is frozen.

- [ ] **Words.** Key a repeatable face by ID, body digest, renderer and output geometry. Try up to nine phrase tiles with a stable identity motif. Test one sentence, empty extracted tiles, mixed scripts, repeated words and a restored body. The same body at the same ID and size must reproduce the same result.
- [ ] **Private import, C01–C04.** Start with local still JPEG, PNG and WebP files. Bound input at 25 MiB and decoding at 40 megapixels with a timeout. Orient, crop, flatten and strip private metadata before encoding a square opaque sRGB WebP. Start at 160 px and quality 80. Show actual stored bytes, irreversible choices and the optional public credit. Cancel without changing draft content, Git objects, index or files.
- [ ] **Stored boundaries.** Accept 116–256 px inclusive, at most 16,384 bytes. Try 115, 116, 256 and 257 px, and either side of the byte ceiling with otherwise valid files. Target 2–5 KiB as a size experiment. Test lowercase accent hex, exactly one paired mapping and source, the first-asset conversion and removal while evidence remains.
- [ ] **Compare, C05–C06.** Render dither-8, dither-4, halftone, hatching and threshold in one and two inks on the actual tilted face. Compare 34, 106 and 116 CSS pixels and high density. Show the effective treatment, including the proposed small halftone fallback. Test 83 and 84 px, pale accents, flat inputs, gradients, orientation, phase, rounding and threshold ties.
- [ ] **Freeze a reproducible corpus.** Include skies, foliage, dark interiors, faces, diagrams, near-white images and tiny type. Compare final preview pixels against build pixels. Pin decoder and recipe dependencies. Record output digests and decisions for flat tones, percentile stretch, accent mapping and unavailable historical renderers.
- [ ] **Deliver, C07.** Reuse face files by content hash. Key caches on every input including density, effective look, inks, renderer and relevant status treatment. Fetch visible faces initially and defer older ones. Keep a usable text link for decorative faces. Measure source bytes, face bytes and compressed page transfer separately.
- [ ] **Walk H07 and H08.** Text only → cancel an import → add an accented cover → restyle the same source → revise prose → remove the cover. Repeat with a chart. Check the face, layer count, bundle OID and review state at every stop. Only a change to relevant evidence or writing can affect the whole-piece reliance in this sequence.

### 5.4 · Make the private editor usable offline

- [ ] Build title and body capture, suggested ID and date, private autosave, atomic recovery, export, live preview, revision reason and a deliberate Record action. Restore an interrupted draft after process restart while offline. Check the repository and outgoing state before and after saving.
- [ ] Offer Continue with a visible predecessor and only the contextually selected investigation. Offer reliance on a source passage with duplicate-match feedback. Keep ordinary links easy to insert. Show the final public record before accepting it.
- [ ] Group direct findings by changed premise, prioritise withdrawal and show the exact reviewed and resulting text. Let the writer check, revise, narrow, remove, defer or leave one pair open. Invalidate a stale decision in a second draft. Distinguish open questions and changed continuation context from required reviews.
- [ ] Bind the editor to loopback and one selected repository. Require a short-lived launch secret and expected host and origin. Restrict mutation to named authorised operations. Test rejected cross-site requests, inert previews and absence of secrets in URLs, logs, commits, history and public bundles.
- [ ] Keep URL import isolated to an explicit local action with bounded public HTTP(S) retrieval, destination and redirect checks, no credentials or ambient cookies. Test controlled fixtures only. If the destination cannot be enforced, disable URL import and keep local files usable. No external retrieval during replay, CI or reading.

### 5.5 · Finish the interactions

- [ ] Try 360, 768 and 1440 CSS pixels, 200% zoom, keyboard, touch, screen reader, reduced motion and scripting disabled. Include long Latin and Chinese titles, a one-line thought, a thousand-word argument, a hundred layers, overlapping investigations, a six-way fork and a convergence with a finding.
- [ ] Check text contrast of at least 4.5 to 1, visible focus, no colour-only meaning, no clipped controls or page-wide horizontal scroll. Titles open on first tap. Arrow keys navigate an open history list, Enter selects and Escape steps back one level. A pointer leaving cannot cancel a choice. Keep browser search, normal scrolling and Back intact.
- [ ] Start with local type, near-black text, a paper ground and roughly 60–72 characters per reading line. Try 180–350 ms settling for motion following a deliberate action. Measure responsiveness separately. Reduced motion preserves all content and selection.

### Evidence to close this stage

Run the four [acceptance journeys](#four-journeys-to-repeat) against a real static export and private writer. Keep the route inventory, observed failures, comparison images, keyboard results and historical asset hashes. A polished home page cannot close a broken historical route.

<a name="stage-6"></a>
## Stage 6 · Rehearse acceptance and recovery

Follow the [verification standard](spec/08-verification.md). Run the remote work against a disposable repository under the intended hosting policy. Record the actual settings and observed results. A local simulation alone cannot establish V15.

### 6.1 · Build an edition from a pinned commit

- [ ] Resolve the tip once. Check ancestry and format before assembly. Validate each transition and derive safe documents, positions, membership and relationship intervals, search, diffs and covers. Build in a new directory, then check links, manifest references, metadata and historical assets with the network off after installation.
- [ ] Store each safe body once per relevant input and compiler identity. Store binary assets by content. Index changed versions, paths and interval boundaries separately from editorial occurrences. A revisit remains addressable even when the body is shared. Measure a simple uncached build before introducing an optimisation.
- [ ] Record a manifest with exact accepted tip, active format, compiler, parser, renderer, toolchain, lockfile and policy identities, semantic digests and output hashes. Eliminate local paths, current time and ambient locale from semantic results. Where packaging differs, verify semantics independently and retain the precise tested artifact.
- [ ] Compare no cache, cold cache, warm cache and a fresh clone. Interrupt a cache write, corrupt an entry, change a decoder, switch branches and change a neighbour without editing the selected dot. Treat incompatible entries as misses. A cached answer never excuses a missing authoritative object. Preserve the prior healthy edition on any failure.

### 6.2 · Measure before optimising

Use the [initial workloads](spec/09-delivery.md#4-quality-targets) as experiments. Record device, OS, browser, toolchain, input seed, cold or warm state, sample size and spread. Explain a missed target and repeat the same workload after a change.

| Workload | Measurements and expected result |
| --- | --- |
| 16-dot casebook | Every promised route and explicit edge reachable. Zero disagreement with independently queried positions. |
| 250 dots and 2,500 commits | Aim for warm preview below one second at p95 on the writer's laptop. Separate Git I/O, decoding, validation and rendering. |
| 3,000 dots and 30,000 commits | Cold time, peak memory, historical lookup latency, duplicate bodies and assets, file count and export size. Compare growth at intermediate sizes to catch quadratic work. |
| 100 layers and a six-way fork | Aim for initial feedback within 100 ms on a named phone. Measure mounted elements, hydration and label readability. |
| Initial article and home | Prose usable before hydration. Start with 250 KiB compressed home markup and view data. Report JS, fonts and images separately on ordinary and image-heavy histories. Count requests for hidden versions. |

<a name="proof-track"></a>
### 6.3 · Proof track, started in 1B

Keep the pure model small. Start with abstract IDs and object equality, finite maps, a validity predicate, an executable step and an independent prefix definition. Pin the Lean toolchain. Compile in CI, reject unfinished placeholders and list trusted axioms. Track these four obligations independently.

| Target | Begins | What has to be shown | Current status |
| --- | --- | --- | --- |
| Persistence and coverage | 1B | Every accepted step preserves IDs, accounts for each version change exactly once and leaves references well formed. | Open |
| Review equivalence | 3 | For every legal finite history, incremental edge state agrees with the prefix definition, including first divergence, restoration and cancellation of deferrals. | Open |
| Prefix isolation | 2–3 | Equal prefixes yield equal authored and review states there under fixed rules. | Open |
| Exclusive advancement | 4 | Under stated monotonicity assumptions, two different candidates cannot both advance the same branch from the same parent. | Open |

- [ ] Expand bounded exploration to two dependents, absent edges, two and three premise values, simultaneous changes, malformed messages and restoration. Compare after every step. Retain a minimal failing sequence and seed.
- [ ] Deliberately break one rule at a time in a throwaway run. Accept a maintenance edit, check all pairs together, backdate an edge, keep a cancelled deferral, order by author time or trust a damaged cache. Name the test that catches each mutation.
- [ ] Record which statements are specifications, informal arguments, finite searches, machine-checked theorems and integration results. Until checked refinement or extraction exists, the connection from TypeScript to the model is tested. Parsing, Git I/O, browser behaviour and hosting still need their own evidence.

### 6.4 · Rehearse the complete path to publication

1. **Local outgoing check.** Inspect every outgoing ref and newly reachable commit with complete objects and trusted rules. Fail closed on unknown destinations, malformed input, unchecked tags or protected deletion. Test ordinary Git, amend, rebase, cherry-pick, changed messages and intentional local hook bypass in isolation.
2. **Candidate.** Record accepted base P, candidate C and every intervening commit. Send only intended public bytes to a verification ref through the explicit publish action. A public candidate ref already exposes its contents. Keep it separate from the site.
3. **Trusted verification.** Use a controlled policy revision. A candidate changing the checker or workflow cannot certify itself. Run candidate code in an isolated secret-free, read-only job. Require clean installation, full replay, reference comparisons, proof build, application checks, export and browser smoke tests.
4. **Evidence.** Bind P, C, policy, toolchain, lockfile digest, required job identities and results, and artifact digest. Exercise failure, cancellation, skipped, neutral, duplicate-name and stale outcomes. Only explicit success from the expected source qualifies.
5. **Promotion.** Restrict the rehearsal main ref to the promotion identity. Require linear history and deny deletion, forced updates and routine bypass. Serialize attempts and re-read P. Advance only from P to the exact verified C. Change P during a run and require a fresh check. Verify a changed checker, hook bypass or missing status cannot advance the ref.
6. **Release.** Verify accepted OID and artifact again. Deploy atomically, then test representative public links. Delay an older job past a newer deployment and confirm it cannot replace it. Display accepted and live identities separately. If the host cannot enforce the policy, record the gap and hold production promotion.

### 6.5 · Recover without losing history

- [ ] Restore a complete second clone without generated files. Compare semantic digests, historical anchors, media and reviews against the live rehearsal edition. Lose a required object and verify the diagnosis. Restore from a trusted complete source.
- [ ] Break the build after acceptance. Keep the prior deployment healthy. Roll back to a previously verified artifact without moving main backwards, then publish a corrected forward revision. Confirm both publication identities at each step.
- [ ] Rehearse a verifier defect. Freeze promotion, retain offending objects and the prior policy, isolate the smallest history and distinguish a reader bug from an invalid accepted prefix. Require any exceptional recovery to name the affected object, consequences, rule and regression case.
- [ ] Write a separate exposure procedure covering distribution, credentials, artifacts, backups, copies and owner-authorised emergency response. Ordinary abandonment preserves old bytes. Test the procedure with fictional data.

### Evidence to close this stage

A rehearsal record links each V-property to a passing witness and an independent check, names the four proof statuses and identifies the exact good deployment restored. Show a failed candidate remaining outside main and a failed deployment leaving the previous site reachable.

<a name="stage-7"></a>
## Stage 7 · Use it privately

- [ ] Start a fresh private rehearsal archive with original, non-sensitive writing. Aim for roughly two weeks of normal use. Include a one-line capture in transit, a longer revision, a shared change, a late connection, overlapping investigations, a changed premise, a revisit, a deferred review and an image replacement.
- [ ] Keep a private log of the task, intended result, actual result, time lost, manual workaround and whether recovery was clear. Watch for abandoned drafts, accidental memberships, misunderstood marks, hidden findings and surprises about what became public. Do not add telemetry to the archive.
- [ ] Reopen an older link on another device and reconstruct the collection from a clean clone. Ask someone unfamiliar with Git to explain a change and follow both parents of a convergence.
- [ ] Sort observations into interpretation defects, data-loss or privacy risks, misleading reading behaviour and ordinary friction. Reduce each blocking issue to a witness and retest it. Repeat the affected journey before deciding to freeze.

### Evidence to close this stage

A short dated decision records what was observed, the alternatives considered, the chosen trade-off and the test that would reopen it. Pilot duration is a guide. Keep the pilot's private history out of the public archive.

<a name="stage-8"></a>
## Stage 8 · Publish a first edition

- [ ] Confirm the [release decision](#the-release-decision), intended destination and authorisation. Inspect the full linear pre-activation chain, application baseline and policy. Verify that neither reserved path nor any fixture ancestry has entered it. Determine the clean application changes to carry forward and validate their resulting identities again.
- [ ] Rehearse activation on a copy of the target chain. Then add the isolated G02 marker through the approved path. Verify the empty state before recording the first intended writing. Keep application work, activation and editorial commits separate.
- [ ] Preview the public message, author metadata, sources and assets. Record and promote the exact checked first piece. Verify the manifest, feed, ordinary article, pinned occurrence and direct refresh from a second device. Compare raw Git bytes and the live reader.
- [ ] Recover from a separate complete clone and exercise the next ordinary revision. Record the accepted commit, live artifact, last known good edition and tested recovery instructions.

### Evidence to close this stage

The writer can capture, review, record and publish again. A reader can recover an earlier sentence at its permanent link. A failed next release has a tested recovery path.

## The acceptance cases

These cases double as a review script. Run them against real commits, then against an export built from the final tip. Compare the same earlier position in both runs. Case labels below belong to the [fictional collection](spec/examples/README.md). For example, case M07 is a deferral, while rule M07 governs decision validity.

### When was the connection noticed?

Begin at W01 with a single open question, Boredom. There is no phone article or investigation yet. P01 later introduces Last light. Jetty and Field Note enter together at P02. Field Note belongs to Last light without continuing the starting question. At P07, Timetable first appears even though its authored `born` date predates the whole collection.

| Select | Inspect | Expected answer |
| --- | --- | --- |
| W02 → W03 | Phone and Boredom | Two independent pieces in April. On 20 November a continuation and a prose reference appear, with a reason. Phone goes from one layer to two. |
| W04 → W05 | Waiting, then Attention | Waiting grows from Phone and Jetty without joining either inquiry. Attention starts on 1 December with its start, Boredom and Phone. Phone stays at two layers. |
| W06 → W07 | Waiting | Two memberships survive the correction. Jetty changes from predecessor to ordinary reference. The W04 link still shows both parents. |
| W08 → W05 | Investigation title | The newer name is “Choosing what to notice”. The older page still says “Attention”. |

### Which argument needs attention?

| Select | Open findings after the moment | What would expose a bug |
| --- | --- | --- |
| M03–M05 | None | Membership leaks to Measurement, or Capture loses either Adoption or Pricing as a parent. |
| M06 | Pricing → Supply | Margins opens despite its quotation surviving the edit. |
| M07 | Pricing → Supply, deferred until 1 May | The finding disappears from history or remains hidden on the due day with this prefix held fixed. |
| M08 | Pricing → Supply and Margins → Supply | The new change leaves Pricing deferred, resets its divergence from M06 or fails to notice the missing quote. |
| M09 | Margins → Supply | Naming both dependents in a revisit checks both. Only Pricing was checked. |
| M10 | Pricing → Supply | Restoration is presented as an explicit review of Margins. Pricing's baseline should still be M09. |
| M11 | Capture → Pricing | The event appears twice, Conversion inherits membership, or an unchanged Capture gains a layer. |
| M12 → M13 | Capture → Pricing, then none | Changing Capture to a question clears the finding before its explicit check. |

M10 and M11 both fall on 24 April. The day selects M11. An exact link to M10 still shows only the earlier result. M13's empty list must leave both intermediate states recoverable.

### Four journeys to repeat

| Journey | Start and action | Finish and evidence |
| --- | --- | --- |
| Capture on the train | Offline, write a sentence. Interrupt the editor, reopen, record and publish later in rehearsal. | The restored bytes match, one local commit exists and only deliberate publication sends writing out. |
| Follow an argument | At M11, read the shared reason, follow both parents of Capture, move to before M04 and return. | The absent selection is explained. Back restores the exact reading position. The reader can explain what changed in Pricing. |
| Find a changed premise | Follow M06–M10. Defer Pricing, lose the quotation, check only Pricing and restore the passage. | The writer predicts the remaining pair, its baseline and the effect of the next change. |
| Recognise an old piece | Compare P02 and P05, preview and cancel a replacement face, then record a real change in an extended fixture. | The two original occurrences remain distinct. Cancellation leaves no source behind. The old permalink retains its face after replacement. |

## Verification register

All sixteen production outcomes are **open** at planning time. The completed casebook run is supporting evidence only. For each row, retain the implementation revision, policy, fixture or seed, passing witness, smallest counterexample, independent result and last run. Link failing evidence as well as successful runs. Use [the property definitions](spec/08-verification.md#3-property-register) and [engineering cases H01–H16](spec/examples/README.md#5-additional-cases-required-of-the-implementation) for exact scope.

| Property | First exercised | Required comparison or failure |
| --- | --- | --- |
| V01 · Complete ancestry | 1B | Independently enumerate the chain. Reject a merge, gap, shallow boundary, replacement-dependent read or unsupported format. |
| V02 · Persistent identity | 1B–2 | Count creations across full trees. P06 retains the same ID and version. Copy, collision, rename and bundle cases exercise the distinction. |
| V03 · Complete editorial effects | 1B–3 | Compare actual changed versions with named effects. H01 catches a maintenance reversal. Include a byte-only change and asset edit. |
| V04 · Exact occurrence bytes | 2–5 | Read the blob or bundle independently at every selected endpoint. P04 and H13 exercise unchanged text and later asset replacement. |
| V05 · Valid graph | 3 | Generate simultaneous declarations, corrections and cycles. H06 allows mutual reliance. H15 keeps origin distinct from reliance. |
| V06 · Explicit participation | 3 | Compute rosters directly from declarations. W04–W08 cover overlap, admission and correction. Add start removal, a gap and re-entry. |
| V07 · Scoped baseline | 3 | Compare independent review traces for two dependents. M09 checks only one. H04 resets the instance. H16 checks the resulting state. |
| V08 · Exact open predicate | 3 | Compare each premise to its baseline at every prefix. H05 and H07 cover withdrawal and evidence. M10 closes by restoration. |
| V09 · Deferral validity | 3 | H02 tests the due date with fixed history. A → B → C → B must never revive the first deferral. |
| V10 · Irrelevant edits | 3–5 | Vary only admission, then only cover, then a chart. H07 and H08 separate evidence from presentation. |
| V11 · Historical isolation | 2–5 | Compare a truncated build with a full build pinned to the same position. H03, H13 and W02 catch clock, media and future-link leakage. |
| V12 · One shared event | 3–5 | M11 has one feed item and two named effects. W05 has one shared reason and three named dots. No membership or edge follows from co-editing. |
| V13 · Repeatability | 6 | H09 compares cold, warm, corrupted, divergent and clean-clone runs. Missing source objects stop the build. |
| V14 · Exact recording | 4 | H10 and H11 compare actual refs to verified receipts across races, crashes and retries. Preserve unexpected files. |
| V15 · Protected acceptance | 6 | H12 tries invalid or self-certifying candidates on an enforced disposable remote. Compare accepted and live identities before and after failed jobs. |
| V16 · Faithful reading | 2–6 | Compare visible article, history, search, timeline, direct link, cover and feed against independent fixtures. H01, H08, H13 and H14 catch silent substitutions. |

## The release decision

At the end of the pilot, make one explicit decision on format 1. Keep the evidence with the reviewed implementation. A design can be accepted for building while its stored format is still open to correction.

- [ ] All V01–V16 outcomes have a passing executable witness and an independent check appropriate to the claim. The full casebook, all 18 negative proposals and H01–H16 agree with the implementation.
- [ ] The four proof targets have individual statuses. The default is to hold freeze until they are proved. A deliberate proof-scope change needs a dated decision naming the missing theorem, risk and compensating evidence. Passing a finite search alone cannot close a theorem.
- [ ] The Markdown dialect, link and quote interpretation, renderer 1 corpus, object format, activation procedure and interpretation of older prefixes are pinned. Record migration policy and the last supported position on unknown formats.
- [ ] Every supported route reloads on the actual host. The four journeys have been observed on the intended devices. Known performance costs and remaining usability issues have written outcomes.
- [ ] The rehearsal demonstrates trustworthy acceptance, privacy of local drafts, an atomic deployment, restoration of the previous artifact and recovery from a cold clone. No unresolved data-loss, historical-fidelity or publication blocker remains.

### Decisions to revisit only with evidence

| Keep for the first edition | Reconsider when |
| --- | --- |
| One dot per stack, explicit overlapping investigations and unnamed paths through continuations | Readers repeatedly cannot locate origins or authors need an independently curated sequence and introduction. Try a reading change before introducing stored structure. |
| One literal passage or the whole premise | Repeated real arguments need independent decisions on disjoint passages. Define how partial acknowledgement works before extending the format. |
| Every authored byte change gets an editorial record | Small corrections overwhelm reading. Try display filtering while preserving the complete ledger. |
| Local writer, public static reader | Offline draft recovery works but the writer repeatedly loses opportunities on another device. Design identity, conflict and recovery rules before remote editing. |
| Direct links, title lookup and author-controlled membership | Pilot notes show missed connections. Evaluate suggestions privately and require explicit acceptance before any public change. |

Leave autoplay, global graph layout, automatic classification, public accounts, collaboration and remote writing outside the first release. The [delivery chapter](spec/09-delivery.md#5-decisions-to-keep-reversible) explains which evidence could change these priorities.

### How to leave the work for the next session

For each completed item, record the commit, the smallest visible demonstration, commands actually run, any failure still reproducible and the next unchecked dependency. If a rule changes, update the owning chapter and add the smallest contrasting case. Keep implementation progress here and preserve a single definition of the format in the specification.
