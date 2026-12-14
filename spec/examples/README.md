[dot](../README.md) / Casebook

# A collection you can walk through

The quickest way to critique the spec is to take a position in this collection and ask what you should be able to see. If an answer feels wrong, the example identifies the rule to change.

The writing and dates are invented. The phone example recreates the timing of a sandbox problem. The short research pieces illustrate dependency mechanics. They make no claims about a particular company. No private writing or sandbox objects are needed.

## 1. Where did this idea come from?

**W02 · 3 April.** Read *Phone in the other room*.

> Willpower is for emergencies. Distance is for every day.

There is a second dot, *What is boredom for?* It has no declared relationship to the phone observation. Two stacks, neither in an investigation. Even a perfect similarity system has no authority to connect them.

**W03 · 20 November.** Read the phone piece again. It has acquired a sentence and a continuation. Its new ending asks what boredom does with the minute distance buys. The short headline names the discovery. The reason explains why a link between old pieces appears today.

**W04 · 22 November.** *Waiting for the second thought* grows out of both the phone piece and a photograph of a departing ferry. Both routes are visible. Waiting belongs to neither investigation through ancestry.

**W05 · 1 December.** A new starting piece names *Attention*. The author includes two older pieces while introducing the new start. One mixed commit, one reason, three affected dots. The phone stack has two writing layers and an additional history mark.

**W06–W08.** Waiting joins both Attention and Last light. The author later realises the ferry came to mind after the fact. The comparison stays as a link. Both memberships survive. The inquiry changes its label to *Choosing what to notice*. Return to W05 and confirm the label is still *Attention*. Return to W04 and confirm the older second parent reappears.

Try removing the `investigations` choice from W06. Which later memberships should change? The answer is confined to Waiting. No descendant or predecessor joins by implication.

## 2. Which arguments need another look?

The author starts two inquiries. Their names are *The cost of intelligence* and *Memory economics*. Several pieces contribute to both lines of reasoning.

```mermaid
flowchart TD
    I["Inference cost"] --> A["Adoption"]
    I --> S["Supply"]
    S --> P["Pricing"]
    P --> C["Capture"]
    A --> C
    C --> M["Measurement"]
    P --> X["Conversion"]
```

Only continuations appear above. Margins is intentionally missing from that drawing. Margins is a member of Memory economics and assumes a sentence in Supply. It has no continuation. Measurement and Conversion have predecessors but no investigation.

| Position | Occurrence | Outstanding after the event |
| --- | --- | --- |
| M01–M05 | Two lines diverge, then meet. Pricing assumes the whole Supply piece. Margins relies on “New capacity takes time.” Capture assumes Pricing. | None |
| M06 | The author changes the second sentence in Supply. | Pricing alone |
| M07 | The author defers reviewing Pricing until 1 May. | Pricing remains open but hidden from the ordinary agenda before 1 May |
| M08 | The quoted sentence disappears. | Both. The earlier deferral no longer suppresses Pricing |
| M09 | A single revisit names both dependants. Only Pricing is checked. | Margins alone |
| M10 | The sentence returns amid changed surrounding words. | Margins is quiet by restoration. Pricing differs from its new baseline |
| M11 | Pricing changes and checks Supply. The same reason introduces Conversion. | Capture alone, because Pricing itself changed |
| M12 | Capture becomes a question. It retains the assumption. | Capture still needs review |
| M13 | Explicitly acknowledge the reliance of Capture on Pricing. | None |

M10 and M11 are both on 24 April. Selecting the day resolves to M11. Selecting the earlier moment recovers M10. Looking back from M13 must recover both intermediate findings even though the latest list is empty.

### Inspect one real message shape

```text
revise: Make room for a counterexample

A conversion could arrive before the contract rolls over. I want to keep that possibility visible.

Dot: conversion
Dot: pricing
Checked: pricing supply
```

A history view should be able to tell you that Conversion was new, Pricing changed, Supply's wording stayed put, and Capture was affected even though the author never edited it in this moment. Capture gains a review finding and keeps its existing writing layers.

## 3. Did the author change their mind?

Go to *The last ferry* under *Last light*.

| Position | Wording or act | Visible writing layers | Distinct versions so far |
| --- | --- | ---: | ---: |
| P02 | “The reflection disappeared before the boat did.” | 1 | 1 |
| P03 | “The ferry erased its own reflection.” | 2 | 2 |
| P04 | Revisit. Leave it overnight. | 2 | 2 |
| P05 | Restore P02. The frame cannot establish the cause. | 3 | 2 |
| P06 | File the piece under photography. | 3 | 2 |

P05 and P02 use the same stored bytes. The reader should understand why they are different moments. P06 has no editorial moment at all. The file's location changes. Its address stays put.

P07 adds a thought dated November 2025, recorded in June 2026. It belongs to no investigation and has no parents. Its early `born` date does not put it into the February collection.

## 4. Run the witnesses

From the repository root, with Python 3.9+ and a modern Git supporting SHA-1 fast-import, run

```sh
python3 spec/examples/check.py
```

To see exactly how the same dot changes across the three dates in the opening example, or which premise is open after each review, select a few positions.

```sh
python3 spec/examples/check.py --show W02 W03 W05
python3 spec/examples/check.py --show M07 M08 M09 M10 M11
```

The IDs printed by this command belong to the disposable history. The short case labels remain stable when edits change those IDs. No project packages, network, credentials or existing Git history are required. The check creates a bare repository in a temporary directory, materialises the positive history and discards it after inspection. It leaves the working tree, current branch and index alone.

| File | Purpose |
| --- | --- |
| [collection.json](collection.json) | 28 ordered transitions following an implicit activation. Each step describes the minimum edit and selected expectations. |
| [reject.json](reject.json) | 18 proposed invalid transitions, each evaluated in isolation after the named valid prefix. |
| [check.py](check.py) | A small executable witness for the cases, real Git round-trip and finite review comparison. |

**Observed for this edition.** 29 commits including activation, 27 editorial moments, one pure move, 16 dots, four investigations, 71 explicit expectations and 18 expected rejections. The single-assumption exploration compares 177,155 nonempty prefixes of up to five transitions to a scan of each prefix.

### How to change a case

The short keys W, M and P are test labels for the three stories. They are never Git IDs or stored format fields. File order is chain order. `day` is recorded in UTC. New documents default `born` to that day. `edit` patches fields. A string body fully replaces the old body. A JSON null inside an edit deletes a key before serialising the document. `moves` changes an organising folder. `why` becomes the reason, `dots` the named scope, `checked` a list of pairs, and `defer` a list of pairs with a date.

`expect` looks up facts after the event. IDs in a set appear in ASCII order. `members.x` names the roster of x. `joined.x` names the investigations x belongs to. `parents.x` lists direct continuations. `open` contains dependent/premise pairs, regardless of deferral. `since`, `baseline` and `deferred` expose the relevant positions or dates. `same.x` asks for source equality with a previous named step. A negative case gives the name of a valid prior position, the proposed event and the expected rule. Its evaluation day is 12 December 2026.

For a useful experiment, change M09 to check Margins instead. The quotation no longer exists. The model must reject the proposed acknowledgement. Restoring the correct pair should make the original history valid again.

### What is and isn't measured

The model checks selected scope, membership, cycle, review, layer and message-shape cases over trusted fixture data. It compares stored tree paths, modes, bytes, parentage and raw messages after import. It computes expectations before importing. It does not independently parse arbitrary Git messages or implement the complete YAML, MDX, date, path, permission, binary, renderer or hook rules. It does not create application commits in the target repository.

The finite exploration starts with one baseline A. At each step choose a value A, B or C and retain the edge, check it, redeclare it as a fresh instance, or defer an actual difference. Each step compares the incremental result to the latest declaration/check, last equality and unbroken deferral computed from the full trace. It covers restoration and changes between two nonbaseline values. Pair isolation is illustrated by the collection rather than exhaustively proved. This is bounded evidence. No proof assistant or production implementation is exercised.

## 5. Additional cases required of the implementation

These are named engineering tests to write beyond the fixture runner. Their expected outcomes are part of the proposal.

| Case | Trigger | Expected observation |
| --- | --- | --- |
| H01 · Maintenance regression | Create “I agree.” Attempt `fix: wording` changing it to “I disagree.” Then try a revisit. | Block the fix. A proper revision followed by a revisit must read “I disagree.” on every surface. |
| H02 · Expiry | Hold M07 fixed. Evaluate on 30 April, 1 May and 2 May. | Hidden, due, due. All three have identical historical findings. |
| H03 · Clock reversal | Accept dated events on 10 May, 8 May and 12 May in that order. | Day 9 contains none of these. Day 10 contains the first two in order. Original dates visible. |
| H04 · Removal | Remove a reliance, change the premise and add the same reliance again. | A fresh baseline. The old review cannot acknowledge the new relationship. |
| H05 · Withdrawal | Abandon a quoted target without editing its words. Abandon the dependent too. | First a withdrawal finding, then excluded from active counts and still historically queryable. |
| H06 · Mutuality | A assumes B and B assumes A. Then try the same pair of continuations. | Assumptions accepted with advisory. Continuations rejected. |
| H07 · Evidence | Replace a chart, then change only the cover. | Whole reliance notices the chart. The cover has no additional effect. |
| H08 · Presentation | Import, accent, restyle and remove an image. | Exact historical faces, no invented writing layers, no review churn. |
| H09 · Cold replay | Drop all generated output, corrupt a cache, repeat from a clean full clone. | Identical semantic results. Missing authoritative objects fail clearly. |
| H10 · Concurrent writers | Preview two different candidates with the same parent. Record both. | One succeeds, one reports stale. No overwritten draft. |
| H11 · Interrupted recording | Stop between successful ref update and worktree reconciliation. | Recovery detects the recorded candidate. Resuming cannot create an extra commit. |
| H12 · Policy | Skip local checks in an isolated rehearsal and submit an invalid candidate or a changed verification workflow. | No unverified advancement of main or public deployment. |
| H13 · Historical link | Rename a dot's title, replace its image and change a neighbour after sharing a pinned link. | Following the link still shows the selected earlier title, bytes and neighbour. |
| H14 · Misleading comment | Set a title to unquoted `Issue #3`, then quote the same text. | First rejected with a correction. Second preserved exactly. |
| H15 · Two meanings | A piece both continues and assumes the same target. Check the assumption, then remove it. | The origin and its declaration date remain intact. |
| H16 · Joint change | Edit a premise and a dependent in the same commit with an explicit check. | Post-state baseline and no transient public finding. A stale quote still rejects the check. |

[Back to the decisions](../README.md) · [Verification register](../08-verification.md)
