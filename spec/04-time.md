[dot](README.md) / 04

# Time and reasoning

**Format 1 · What was true then?** The archive has one order of accepted states. Readers can ask for any of them. A question that includes “then” must be answered from the records available then.

## 1. Four identities that often get confused

| Identity | Example | Equality means |
| --- | --- | --- |
| Dot | `taste` | The same continuing piece of writing |
| Version | `(taste, tree-or-blob)` | Exactly the same stored document and assets |
| Occurrence | `(taste, commit)` | That piece as it stood at that commit |
| Moment | Commit OID of an editorial act | One shared act, regardless of the number of pieces |

Write A, revise to B, revisit B and restore A. That is one dot, two distinct versions, four editorial occurrences and four moments. With body changes the stack has three writing layers. The last layer and the first show identical text. Selecting either must yield the right date, reason and surrounding collection. A URL with only the content hash cannot make that distinction.

A dot also has a state at every intervening commit. A moment about some other piece leaves its version alone. Its *backlinks* or *review state* may still have changed.

## 2. The reference semantics

**T01 · Prefix.** Let `H = (c₀, …, cₙ)` be the accepted chain, with `c₀` the activation commit. Let `Dᵢ` be the complete map of IDs to paths, versions and parsed content in the tree at `cᵢ`. A reference implementation reads the tree itself. An optimised implementation may apply changes if its answer is equivalent.

```text
at(i)       = read the prefix H[0..i] under its declared formats
documents   = Dᵢ
connections = declarations and links in Dᵢ, plus their inverses
collections = declarations and explicit membership in Dᵢ
history     = editorial events in H[0..i]
reviews     = decisions and relevant state through i
```

Reconstruct the earlier words by opening the recorded blob or the bundle's index at that occurrence. Derive the diff from two actual endpoints. Never regenerate historical content by patching today's words backwards or carrying the last visible diff forwards. When an object is missing, report incomplete history. An empty document is an unacceptable substitute.

**T02 · No future leakage.** Titles, confidence, status, investigation names, membership, edges, neighbours, quotes, source metadata, covers, search matches, counts and historical comparison baselines all use the selected prefix. A current-only list filtered by birth date cannot satisfy this. No fallbacks to a current title, asset or finding. An explicit “Back to present” control may live outside that snapshot. An explicit comparison identifies both endpoints.

**T03 · Clock.** Parentage determines causality. Record each commit's committer instant and numeric UTC offset from the commit object. Derive its recorded civil date from those two values. Git author time, machine locale, `born` and file timestamps never order events. Display actual recorded dates. Same-day events remain individually selectable in chain order.

A day scrubber needs a monotone position when clocks disagree. For editorial moments in chain order define `displayDay(j) = max(recordedDay(j), displayDay(j−1))`, starting at the first editorial day. A day selects the last editorial moment with display day at most the chosen day. Before the first, show the empty collection. Where a clock goes backwards, show both the recorded day and the “shown after” explanation. Never silently move a predecessor behind its successor. A day is a navigation aid. The permalink pins the resolved commit.

The present position always means the actual accepted tip, including maintenance after the last moment. Exact commit navigation also covers maintenance, including path moves. The time axis ends on the last editorial display day and offers Present separately. A date selection on that day may therefore differ from Present in organisational paths. No moments yet means no scrubber. The static page does not need a nightly rebuild.

## 3. A connection also has a history

**T04 · Declaration intervals.** For a typed pair present at i, find the start of its current uninterrupted run. A continuation is identified by its endpoints. An assumption includes its scope. A removed link followed by an identical re-addition begins a new run. Store start inclusive and end exclusive in a derived index. History is authoritative if the index is deleted.

The origin of a continuation points to the target version in the **resulting** tree when the link was declared. If both pieces change together, that is the new target. Preserve a way to inspect the preceding state too. A new relationship observed in November between two April dots is dated in November. Never backdate the declaration to April.

When a predecessor later changes, offer “Read as connected” and “Read at this point”. A small context indicator may compare the pertinent text, evidence and withdrawal flag across those states. It has no due date or check obligation. References supply backlinks. Only assumptions enter the review calculation.

**T05 · Graph queries.** Direct predecessors and successors are one step. A branch is a chosen simple path. A fork has multiple successors. A convergence has multiple predecessors. Preserve all parents even when the layout draws fewer lines. Compute reachability on demand with visited IDs. Never compute investigation membership by reachability. The same membership rule applies to every view, including commands.

## 4. Dependency reviews

Imagine a margin estimate assuming a supply forecast. Your forecast changes. You reread the estimate and decide it remains sound. That is a real event. Merely changing punctuation in the estimate would be weak evidence that you performed the review.

### Relevant state

**R01 · Scope.** A dependency is `e = (dependent, premise, scope)`. Scope is either whole or a passage. For passage comparison, replace each nonempty run of ASCII spaces, tabs and line feeds by one ASCII space and trim those characters at the ends. Keep case, punctuation, Markdown syntax and Unicode code points exact. Compare the normalised quote to the normalised source body as a contiguous substring. Use this same normalisation for the scope key. A quote matching several places remains present until the last match disappears.

**R02 · What matters.** Determine the relevant state of the premise in a snapshot as follows.

| Scope | Relevant value |
| --- | --- |
| Whole | Exact body bytes, sorted ordinary asset names and blob OIDs, and whether the premise is abandoned |
| Passage | Boolean presence of the normalised quote and whether the premise is abandoned |

The whole-body rule is intentionally conservative. A punctuation correction can provoke a review. Body bytes include meaningful Markdown whitespace. A passage narrows the scope at the cost of losing sensitivity to surrounding context. “I deny that X” can still contain “X”. Never describe a successful literal match as proof of agreement.

A title, confidence, source attribution field, kind, ordinary question resolution, cover, investigation membership or the premise's own relationships alone do not trigger a finding. Record evidence that matters in the actual body or an ordinary asset. A claim about a chart should use the whole scope. Reordering YAML keys cannot by itself change the relevant state. Any change to what counts as relevant requires a versioned decision and compatibility cases.

### Baseline and comparison

Let `P(e,i)` be R02 at i. Use integer chain positions for every maximum and interval.

**R03 · Start and baseline.** Let `s` be the start of the current uninterrupted instance of e. Define

```text
b = latest of s and every later valid Checked for this pair through i
open(e,i) = P(e,i) differs from P(e,b)
```

A check acknowledges the resulting premise at its own commit. The declaration establishes its initial baseline without an extra trailer. Revising the dependent while retaining the pair leaves the baseline untouched. A plain revisit changes nothing about the baseline. A check with no current difference is allowed as a new explicit acknowledgement.

**R04 · First difference.** When open, `since` is the first commit of the current uninterrupted run of values different from the current baseline. For A → B → C, the finding began at B. For A → B → A → C, it began at C. A return to the relevant baseline clears the finding without inventing a review. A change of scope or removal ends the old obligation and records the reason in the revision. The new scope must be valid now. Old checks cannot carry across.

**R05 · Deferral.** A deferral records an intended return date for a specific outstanding difference. It never changes b. It is eligible only after b within the current instance, while no subsequent transition has changed the relevant value since that deferral. Use the latest eligible decision. A second change to a different nonbaseline value cancels the deferral, even if the premise later returns to the deferred value. Expiry leaves the recorded decision intact.

For an explicit evaluation date `today`, hide an eligible open item from the default action list while `today < until`. It becomes due on the date. Use the writer's local day by default in the local tool, allow a supplied date in tests, and use the selected historical day when explaining a historical agenda. The static public edition reports the fact and date of a deferral without a live “overdue” judgement. If the dependent is abandoned, retain the record and exclude it from active counts. Restoring it re-evaluates the same surviving instance.

**R06 · Outcomes.** An open finding names the pair, scope, declaration, baseline, comparison endpoint, first divergence, old/new target versions, withdrawal status and any deferral. Show the relevant difference and a link to the triggering moment. Preserve each historical open interval alongside the final list. Multiple intervals for the same pair are ordinary.

| Author's act | Result |
| --- | --- |
| Reread B without a decision | New moment. No baseline advancement. |
| Edit B retaining its assumption of A | B changes. The finding persists if the premise still differs. |
| Check B against A | Only B → A advances. C → A is untouched. |
| Drop the reliance | End the instance. History still explains its existence. |
| Narrow the quote | Start a new valid instance. Show the replacement explicitly in the preview. |
| Defer | Keep the finding, hide it conditionally in the agenda. |
| A returns to relevant baseline | Resolve by restoration. Do not label it checked. |
| A is abandoned | The flag changes. Show withdrawal distinctly from wording. A later explicit check can acknowledge it. |

A check of an absent quote is invalid. The writer can change the scope, drop the assumption or defer. A withdrawal with a surviving quote may be acknowledged, while the abandoned status stays visible.

### Order of operations

**R07 · Simultaneous updates.** For one transition use the following order. A checker may optimise but must match this reference.

1. Read both trees and the final message. Reject invalid input before emitting any state.
2. Construct the complete resulting document graph. Validate IDs, cycles, membership and new scopes.
3. End removed or replaced instances. Start new ones against resulting premise values.
4. Compare every surviving instance with its previous baseline. End inapplicable deferrals and detect restoration or a new difference.
5. Apply explicit checks and deferrals to surviving pairs. Check the candidate's resulting quote text. Evaluate deferral eligibility after comparison.
6. Emit the final state, decisions and interval changes together. A premise change acknowledged in the same commit has no separate open snapshot between them. The moment still records both actions.

No recursive invalidation. When C assumes B and B assumes A, changing A alone may flag B. C needs attention only if its own relevant value for B differs. A reader may explore indirect exposure separately with a clear label. Cycles of reliance terminate because the rule is pointwise.

## 5. Reference walkthrough

| Step | Premise | Action on B | What B shows at the end |
| --- | --- | --- | --- |
| 1 | A | Add the assumption | Baseline A, quiet |
| 2 | B | None | Open since 2 |
| 3 | B | Defer | Open since 2, dated deferral |
| 4 | C | None | Open since 2, visible again |
| 5 | B | Revise wording of dependent | Open since 2, no revived deferral |
| 6 | A | None | Quiet by restoration |
| 7 | D | None | Open since 7 |
| 8 | D | Explicit check | Baseline D, quiet |

In this table A through D denote different states of the premise, and B in the action column is the dependent dot. At step 8 a query for step 3 must recover its deferral and step 2's divergence. Looking only at today's unresolved findings cannot answer that query. The [executable examples](examples/README.md) compare an incremental review implementation with a definition over the full prefix.

[Next · Reading](05-reading.md)
