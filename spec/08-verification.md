[dot](README.md) / 08

# Verification

The central safety property is simple to state. **Every accepted state must be explainable from its own Git history, and the reader must tell the truth about that state.** A successful validator that reconstructs “I agree” where Git says “I disagree” has failed the product.

## 1. Boundaries of the claim

Separate five events.

1. A draft may be incomplete.
2. A candidate object exists locally but no branch need point to it.
3. The supported authoring service records the exact candidate on a local branch.
4. A protected remote accepts a verified commit on `main`.
5. A verified static edition becomes public.

All five can differ at a given instant. A green local check cannot imply publication. A failed deployment cannot withdraw a commit already on main. Native Git operations outside the service may create invalid local commits. The supported path must block invalid proposals before advancing its branch and invalid outgoing chains before transmission. The remote independently denies unverified advancement of main, even when local hooks are bypassed.

**Trust assumptions.** Git objects are stable and their identifiers collision-free in the supported repository. The trusted verifier, pinned dependencies, interpreter, operating system, repository host, protected policy and publication identity have the privileges and integrity claimed for them. Draft and recovery files have a single authorised writer. Concurrent branch advancement is possible. Explicitly test this. A compromised host owner can change settings outside the mathematical model. Never advertise a proof stronger than these assumptions.

**Exclusions.** A machine can verify the quote still appears. It cannot verify agreement, writer sincerity, investment correctness, originality, author rights to an image or the artistic quality of a page. Warnings about changed reasoning must remain distinct from hard failures.

## 2. Formal core

Use an immutable state and a partial transition function. The exact notation can be translated into a proof assistant without importing Git or the browser.

```text
History      = finite ordered sequence of commits
Document     = (id, path, version, parsed fields, body, assets)
Snapshot     = finite map Id → Document
Edge         = (dependent, premise, scope)
Review       = (start, baseline, since?, deferral?)
State        = (tip, format, snapshot, reviews, moments)
Step         = State × Candidate → ErrorSet + State
Read         = History → ErrorSet + State
View         = (State, selection, explicit calendar input) → ReadingModel
```

`Read` starts empty at G02 and folds `Step` left to right, stopping at an invalid prefix. A step validates parent and format, decodes the tree, classifies the actual message and effects, applies the simultaneous rules and emits the new state. Publication is a separate protocol over checked object identities. It must never be a side effect of reducing a historical sequence.

Define a slow **reference** reader independently. At position i read the full tree, scan every surviving assumption's history for its current run, last explicit check, last restoration and deferral, then build display facts from actual objects. Define a **production** reader using changed files and incremental state. They must agree after every prefix, including the position just before a failure. The reference may share immutable raw objects and a declared byte format. Independently test parsing so two readers sharing one parser cannot hide the same defect.

## 3. Property register

These are acceptance obligations. Each production check should identify the property it protects, a passing witness, a minimal counterexample and its last observed result.

| ID | Claim | Evidence to require |
| --- | --- | --- |
| V01 | Every accepted prefix has a single complete, format-valid ancestry. | Root, boundary, merge, missing object, partial history, replacement and format-change fixtures. |
| V02 | An ID has exactly one creation and persists through all later normal states. | Induction over D01–D06 and M05. Real Git move, copy, collision, rename and bundle tests. |
| V03 | Every changed author version has exactly one matching editorial effect at that commit. | Set equality proof. Test body, byte-only, metadata, asset and maintenance cases. |
| V04 | Every occurrence's stored bytes and assets match the tree at that commit. | Compare all generated endpoints with independent Git reads, including a revisit after an edit. |
| V05 | Direct links resolve in the resulting state and continuation cycles are impossible. | Check arbitrary DAG edits, concurrent births and full cycles. Include legal mutual assumptions. |
| V06 | Membership equals explicit declarations plus the start, independently of graph closure. | Vary ancestry alone, change labels, remove a start and test overlap. |
| V07 | A review baseline can advance only by a new instance or a check for that exact surviving pair. | Induction and a two-dependent model. Vary a third party's edits and review actions. |
| V08 | An open finding is equivalent to current relevant state differing from the baseline. | Independent prefix oracle, restoration, scope, asset and withdrawal tests. |
| V09 | A deferral never changes the baseline or suppresses a subsequent relevant change. | Explicit dates, expiry, replacement, changed-then-returned values and same-commit actions. |
| V10 | A cover-only or membership-only change affects no existing assumption's relevant value. | Vary a cover, body evidence and membership separately. Include the bundle conversion. |
| V11 | Earlier projections do not gain future titles, text, edges, assets, membership or decisions. | Compare prefix reads with a later full build queried at that prefix. Pin the same renderer and rule set. |
| V12 | A shared event appears once in the feed and once per named dot, with no invented relationship. | Mixed create/revise, two checks, repeated content and unique event identities. |
| V13 | Equivalent verified inputs produce the same semantic result with cold, warm or discarded caches. | Cache-free reference, corruption, reader upgrade, branch divergence and clean-machine replay. |
| V14 | The supported recording path advances only to the exact checked OID from the expected parent. | Compare-and-swap model, rejected candidate, concurrent writer and crash injection. |
| V15 | Only an evidenced candidate can advance main, and only an evidenced build can replace the public site. | Real disposable remote with enforced checks, failed jobs, stale parent, restricted token and deployment drills. |
| V16 | The user sees the right content for a selected occurrence across every surface. | Browser comparison against raw object fixtures, including history marks, calendar and direct links. |

### Proof sketches and required counterexamples

**Persistence and coverage, V02–V03.** Base case is empty. For each accepted transition the disappearing set X is empty. New IDs are absent from the parent, hence by persistence absent from all prior states. D01 forbids duplicates. M05 and M06 make changed version IDs exactly the named affected IDs for a write. Maintenance requires no version changes and a revisit uses the same tree. Therefore every changed version is recorded once. A pure move exercises why path changes cannot be substituted for version changes.

**Review equivalence, V07–V09.** At instance start the reference and incremental baselines equal the resulting premise. For a surviving edge with no check both retain the same baseline. A check sets both to the resulting point. On equality both drop the first-divergence marker. Otherwise both retain its prior start or start at the current step. Removing the instance removes its state. A deferral is valid only in the uninterrupted relevant run containing the decision. Clearing it on a change preserves that property. Forgetting to clear it makes B → C → B a counterexample. The casebook exercises this reasoning over a finite domain.

**Historical isolation, V11.** Two histories with the same prefix induce equal states through that position by determinism of Step. A projection that consumes only that state and fixed presentation inputs is equal in both histories. Reading current frontmatter when looking up an earlier ID breaks the premise. Retrospective comparisons have two explicit endpoints and are outside the single-prefix claim.

**Conditional advancement, V14.** A valid receipt binds the candidate, its expected parent and rules. No branch-changing path in the service may omit the receipt check. A conditional ref update either changes the expected old value to the receipt's exact candidate or changes nothing. Separate proof obligations cover integrity of the receipt, branch selection, the operation's actual Git behaviour and recovery of worktree files. A second invocation of `git commit` after checking a predicted object is outside this proof.

## 4. Formal verification programme

Distinguish an assertion, an informal argument, an exhaustive finite check, a machine-checked theorem and a production integration test. Record each status separately. The draft contains definitions, proof sketches and a small executable model. It makes **no claim of machine-checked production correctness**.

**Before format freeze** write a small proof project for the pure state transition, using Lean as the working choice. Keep bytes, I/O, clocks and rendering outside it. Represent IDs and OIDs abstractly with decidable equality. Provide finite snapshots, declarative validity predicates and an executable step. Prove at least the following or explicitly record the gap as a decision before promotion.

- For a valid starting state and accepted step, the next state satisfies identity persistence, named-effect coverage and well-formed references.
- For any legal finite history, incremental edge state agrees with the mathematical prefix definition, including first difference, restoration and deferral invalidation.
- Two accepted histories with the same prefix have equal authored state and review state there.
- One successful conditional advancement from a given parent excludes a second distinct success from that same parent, under the stated monotonicity assumptions.

Compile proofs in CI with a pinned toolchain, fail on unfinished proof placeholders and list any trusted axioms. Check extraction and message parsing separately against real Git. Until there is a checked refinement or a shared extracted implementation, state plainly that the TypeScript implementation is compared to the model by tests. The parser remains a separate verification obligation.

**Release standard.** For the proposed first public edition treat V01–V16 as blocking outcomes. Require a passing executable witness and an independent check appropriate to each claim. Track the separate status of the four proof targets above. A missing proof remains open even after a passing model run. The default is to hold format freeze until the proof targets are met. Any deliberate change of proof scope belongs in a dated decision identifying the outstanding theorem, risk and compensating evidence.

**Bounded exploration.** Enumerate small histories of two or three dots, two premise values and an absent edge. Add a third value for changes that remain divergent. Include simultaneous edits, one checked dependant among two, malformed messages and restoration. Compare after every step. Preserve the shortest disagreeing history and random seed. A passing finite search gives evidence over its declared bounds only.

**Mutation testing.** Change the checker in a throwaway run so that it accepts a maintenance edit, checks all dependencies at once, backdates a new edge, keeps a stale deferral, sorts by author timestamp or trusts a warm cache after corruption. Require a named test to fail for each mutation. Counting test files or rule names is insufficient.

## 5. Local gates and remote publication

| Stage | Blocking checks | Failure result |
| --- | --- | --- |
| Draft | None required for saving private text | Keep diagnostics and preserve work |
| Before recording in the service | Exact candidate, format, chain, graph, content, decision and projection checks | Do not advance the branch |
| Native pre-commit | Staged source policy, project lint and fast document diagnostics | Refuse obvious mistakes, preserve the index |
| Native commit-msg | Parse candidate intent with the same grammar where available. Commitlint can lint application subjects. | Explain malformed intent. Never claim final-object verification. |
| After commit or rewrite | Inspect actual resulting history and report drift | Flag an invalid local branch. No automatic rewrite. |
| Before push | Verify every outgoing tip and newly reachable commit against trusted rules with complete objects. Check destinations. | Abort the outgoing operation on any failure or uncertainty |
| Candidate CI | Clean clone, locked dependencies, full chain, independent oracle, proofs, application checks, build and reader smoke tests | Candidate stays outside main |
| Main promotion | Require trusted success for the exact candidate, correct base, policy revision and protected settings | Stale or missing evidence blocks promotion |
| Release | Check the accepted OID, artifact identity and successful smoke checks again | Keep prior healthy deployment |

Use one hook installation mechanism. Retaining Husky from the clean baseline is reasonable. A tracked hooks directory is also viable. Never make two mechanisms compete for the same hook. Format application code separately from authored documents. Local checks use pinned trusted rules or stop if their provenance is unclear. A dirty copy of the validator cannot excuse an outgoing commit. Reject unparseable push input, unverified tags and protected ref deletion. Handle scratch-ref cleanup as a separate scoped operation.

[Git hooks](https://git-scm.com/docs/githooks) provide fast feedback. Enforce remote acceptance independently. Test direct Git, amend, rebase, cherry-pick, a changed commit message and intentional local hook bypass in a disposable repository. A command that has already created a local commit must say so accurately.

### Promotion of an exact object

1. Take the current accepted tip P. Construct a local linear chain ending at C, with P as its accepted base. Validate every intermediate commit. Run the local push gate even for the verification ref.
2. Send C to a designated candidate ref. Treat this as external publication of its bytes if the repository is public. Keep private drafts out of it. Do not expose this ref as the production site.
3. A trusted workflow reads C itself with complete history. Run the check policy from a trusted, controlled revision. A candidate changing its own checker or workflow cannot self-certify. Verify application code in an isolated, read-only, secret-free job. Version changes to verification policy require a separate reviewed transition and compatibility evidence.
4. Record P, C, the trusted policy identity, toolchain and lockfile digest, exact required-job results and artifact digest. Require an explicit successful result. Reject skipped, neutral, cancelled, stale or ambiguously named checks. A separate promotion identity must validate this record without executing candidate code with write credentials.
5. Restrict main to the promotion path. Require linear history, no deletion or force push, required checks from the expected source and no routine bypass. Advance only from P to already-checked C. A changed P invalidates the request even if Git would allow a fast-forward. Serialize promotion and re-read the base. Rebuild and recheck stale work. Never squash, merge or rebase the verified object on the server.
6. Publish the checked artifact for C or reproduce and compare it under the pinned build environment. Prevent a slower old deployment from replacing a newer one. Verify representative public routes after release. Record separately which commit is accepted and which is live.

GitHub's [protected branch controls](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) are one implementation option. Required statuses alone can include neutral or skipped outcomes. Test the complete arrangement on the actual hosting plan, including administrator bypass and whether only the promotion identity can advance the ref. If enforcement is unavailable, hold production promotion and report the gap. Never describe an after-push workflow as a barrier before main.

## 6. Failures, recovery and audit

**Missing or corrupted data.** Fail closed on incomplete required ancestry. Try a complete, trusted clone outside the pure reader. Discard invalid caches. Do not treat a shallow root as the beginning of someone's thinking. Verification CI runs a cold pass. Optimisation is permitted only after measured agreement.

**Wrong writing.** Use a later revision. Preserve the original occurrence. An incorrect review is corrected prospectively. Never edit a generated index to “fix” history.

**Verifier defect.** Freeze publication. Preserve the last healthy build, offending objects, prior rules and a tiny reproducer. Determine whether a new reader misinterprets a valid old commit or an invalid state actually entered main. Repair the reader in the former case. In the latter require an explicit, narrow recovery decision tied to the affected OID, observable consequences, corrective commit and regression tests. Version the recovery semantics. No blanket rule suppression, silently fabricated moment or ordinary override mechanism.

**Exposure of private material.** Stop distribution, revoke exposed credentials if relevant, restrict access and assess all published artifacts and clones. Retirement or a new commit does not erase old objects. Follow the host's [sensitive data removal procedure](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) with explicit owner authorisation. An emergency rewrite breaks the normal identity guarantees. Record impacted links, caches, backups and outstanding copies. Restore from a new verified baseline only after review. Never promise erasure from third-party clones.

**Recovery drill.** From a second complete clone with no generated files, recreate current and historical views and compare selected semantic digests to the live edition. Restore a prior verified deployment without rolling back main. Demonstrate the next good commit can go live. Perform this before relying on the archive for irreplaceable writing.

[Next · Building dot](09-delivery.md)
