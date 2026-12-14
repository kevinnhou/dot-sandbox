# dot

**A collection of thoughts, with the history of how they came to be.**

Design proposal · Edition 1 · 12 December 2026 · Target repository `kevinnhou/dot`

Start with a sentence. It should be possible to leave it alone for five years. It should also be possible to discover, five years later, that it was the beginning of three quite different lines of thought.

The sentence keeps its address. Its earlier wording stays readable. The point at which you noticed a connection is part of the story.

## Start here

Read [Writing and thinking](01-writing.md) first. Then follow [one collection through time](examples/README.md). To judge the experience before the machinery, jump to [Reading](05-reading.md) and [Covers](06-covers.md). To challenge the guarantees, start with [Verification](08-verification.md).

This is an editable proposal for a clean checkout. It contains its own fictional examples and depends on no sandbox history or generated output. The application and production checks are future work.

### A two-minute example

In April you write *Phone in the other room*. In November you realise it follows from *What is boredom for?* You add the relationship and a paragraph explaining why. On 1 December you start collecting pieces under *Attention*.

| Reading position | What someone can discover |
| --- | --- |
| April | Two independent pieces. The phone piece has one layer. |
| November | The connection appears. Selecting it opens the November reason and the version of the earlier piece available that day. |
| 1 December | Both pieces are in Attention because you included them. They retain separate addresses and histories. |
| Back in April | No connecting line, no Attention heading, no hint in the results count that either is coming. |

The important event here might be the moment you **noticed the connection**. A chronological list of posts can't express that on its own. A diagram drawn from today's links erases when it happened. The same archive needs both time and relationships.

## Decisions worth reviewing first

Start with membership, reviews and the meaning of a layer. The first two affect what you write down. The last one can change as you experiment with the reader.

| Decision | Recommended default | Cost of choosing it |
| --- | --- | --- |
| [What gets a permanent address?](01-writing.md) | One dot, however long or unfinished. Keep the ID after retitling. | The original slug can age badly. |
| [What joins an investigation?](02-documents.md) | The starting dot and explicit members. Offer contextual defaults in the editor. | A new member needs one deliberate choice. An investigation shares the identity of its start. |
| [What is a branch?](01-writing.md) | A path through continuations. A fork and a synthesis emerge from links. | No named intellectual branches or merge commands. |
| [Can ancestry be corrected?](04-time.md) | Yes, by a recorded revision. Earlier assertions remain discoverable. | The current graph alone cannot tell the whole story. |
| [What requires review?](04-time.md) | Direct assumptions. Continuations preserve their context and have a quiet change indicator. | The author must declare real dependencies. |
| [What does a commit mean?](03-commits.md) | One editorial reason, exact named scope, per-dot effects derived from Git. A revision may include new dots. | Unrelated changes require separate commits. |
| [What makes a layer?](05-reading.md) | Creation and changes to writing, reasoning, position or evidence. Pure presentation and membership edits are recorded alongside. | Stack height is a reading aid. The complete ledger remains one action away. |
| [What does time travel promise?](04-time.md) | Every authored fact and review at the selected commit. Render historical prose safely with today's reader. | More work than filtering current data by date. |
| [Where can I write?](07-authoring.md) | One authoring service, local CLI and local visual editor. Public site stays static. | Remote writing needs a separate trust decision. |
| [What can enter main?](08-verification.md) | Only the exact verified commit, through a protected update. | An extra verification step before publication. |

## Where information lives

**Git is the archive.** An MDX file holds the current prose and declarations. Its own folder can hold pictures. The commit message gives the change a headline, reason, affected IDs and any review decisions. The Git tree at each commit preserves the exact files. There is no application database.

| Question | Read from | Derive |
| --- | --- | --- |
| What did I write? | The dot's version in the selected tree | Prose, facts, evidence and cover |
| What did I change and why? | The commit, its parent and its message | One moment and each affected dot's changes |
| Which ideas developed from this? | Other dots' `continues` declarations | Successors, forks and paths |
| Which arguments need my attention? | `assumes`, earlier premise versions and scoped decisions | Findings and the agenda for a chosen day |
| What belongs together? | The starting dot's `investigates` and participants' `investigations` | An overlapping roster at that time |

The collection remains understandable in a text editor. Removing the application, search index, image cache and static build must leave enough information to reproduce every accepted state.

## Contents and authority

| Chapter | Owns | Primary reader |
| --- | --- | --- |
| [01 · Writing and thinking](01-writing.md) | Purpose, vocabulary, examples, boundaries | Everyone |
| [02 · Documents](02-documents.md) | Files, IDs, frontmatter, content, links and participation | Author and parser developer |
| [03 · Commits](03-commits.md) | Format activation, message grammar, transaction scope, classification and rejection | History developer |
| [04 · Time and reasoning](04-time.md) | Snapshot semantics, relationships, findings, deferrals and projections | Engine and interface developers |
| [05 · Reading](05-reading.md) | Stacks, reading a dot, connecting thoughts, history and navigation | Designer and reader |
| [06 · Covers](06-covers.md) | Image import, preview, storage, reproducibility and rendering | Designer and author |
| [07 · Authoring](07-authoring.md) | Local editing, CLI, draft safety, change previews and commit transaction | Author and tool developer |
| [08 · Verification](08-verification.md) | Safety properties, proof obligations, tests, gates, release and recovery | Verifier and maintainer |
| [09 · Building dot](09-delivery.md) | System boundaries, build, experiments, milestones and evidence | Implementer |
| [Casebook](examples/README.md) | Human walkthrough, machine-readable examples, negative cases and model checks | Everyone |

**How to read the rules.** Chapters 02–04 define proposed format 1. Chapter 06 owns the image subformat. “Must” and “reject” specify required behaviour. A default can change without invalidating old writing unless it changes the decoding of stored bytes. A target is a measurement goal. An experiment or later feature carries no release obligation. The numbered rule and property IDs are stable references for failures and tests.

A disagreement is a spec defect. Resolve it in the chapter that owns the fact, update the affected examples and record the consequence. A mock-up has no authority over authored data. Examples demonstrate rules, and passing the examples alone cannot establish compliance.

## What to edit

- **I want to change what a word means.** Edit the concept in 01, then its owning rule and one contrasting case. Ask whether old history would be read differently.
- **I want it to feel different.** Change 05 or 06 and compare the same examples. Keep placement, animation and selection out of the writing format.
- **I found an exception.** Write the smallest history that demonstrates it. Specify which step succeeds, which fails and what a reader sees. Put the example beside the casebook.
- **I want to introduce a new stored field.** First try deriving it. If the author has to supply information, choose one permanent home, define how it changes, and test its absence in older material.

Run the examples from the repository root with `python3 spec/examples/check.py`. They use the Python standard library and local Git, work in a temporary repository and never publish. See the [casebook](examples/README.md) for scope and limitations.

## First release

A single author can capture a thought, return to it, connect it, review a changed premise, see an earlier collection, and publish a verified static edition. A stranger can read the writing without knowing Git or operating a graph. The local editor can stay small. The rules that keep history honest cannot be postponed.

Automatic classification, public accounts, remote writing, collaboration, a global force-directed graph, branch management in the reader, and a universal query language can all wait.
