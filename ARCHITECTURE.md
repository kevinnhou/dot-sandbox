# [dot] Architecture

[dot] is a personal writing system for thoughts, questions and notes that can stand alone or develop into connected investigations. It preserves what the writing says, how it develops and what its reasoning relies on. Its authoring tools help recover relevant material and keep unresolved questions and dependency reviews visible.

This document specifies the application’s intended architecture. The body states what is decided. Everything still open is listed once, in §19, and every deliberate limit once, in §20.1. [VERSION_CONTROL.md](VERSION_CONTROL.md) specifies everything that reads Git: dot identity, commit rules, history and reviews. Where the two disagree, VERSION_CONTROL.md applies.

## In short

- A **dot** is one piece of writing: a file such as `on-attention.mdx` or a folder `on-attention/` holding `index.mdx` and its images. The name is the dot’s id and its address: `/on-attention`. Folders above it only organise.
- Writing is saved with Git. Commits titled `dot:`, `revise:` or `revisit:` with a `Dot: <id>` line become **moments** in the public history. Everything else is maintenance, titled with a code type such as `fix:` or `chore:`. A title starting with any other `word:`, or a `Dot:`, `Checked:` or `Defer:` line in a maintenance commit, is rejected, so nothing meant as writing is silently ignored.
- A dot’s frontmatter can say it **continues** another dot (develops it) or **assumes** one (relies on it). An ordinary link means it **references** one.
- When something a dot assumes changes, the dot gets a **finding**: “re-check this”. The author answers with a commit carrying `Checked: <id>`, revises the dot or defers with `Defer: <id> <date>`. Findings are recomputed from Git on every build, so they are never lost, duplicated or silently cleared.
- Dots are never deleted or renamed. They are marked `abandoned`.
- The site is static and rebuilt on every push. Site pages live under `/-/` and no site address starts with something that could be an id, so pages can never clash with a dot’s address.
- The CLI (`bun dot …`) is where writing, reviewing and seeing what needs attention happen. `bun dot status` is the to-do list.

## Contents

1. [System model](#1-system-model)
2. [Dots and content](#2-dots-and-content)
3. [Relationships](#3-relationships)
4. [Branches and investigations](#4-branches-and-investigations)
5. [Branch, merge, squash and rebase](#5-branch-merge-squash-and-rebase)
6. [Git and meaningful history](#6-git-and-meaningful-history)
7. [Review obligations](#7-review-obligations)
8. [Proactive analysis and CI](#8-proactive-analysis-and-ci)
9. [Index and search](#9-index-and-search)
10. [Classification and discovery](#10-classification-and-discovery)
11. [The authoring network](#11-the-authoring-network)
12. [Visual navigation](#12-visual-navigation)
13. [Pages and feeds](#13-pages-and-feeds)
14. [Engine and compilation](#14-engine-and-compilation)
15. [Build pipeline](#15-build-pipeline)
16. [Deployment and refresh](#16-deployment-and-refresh)
17. [Performance](#17-performance)
18. [Repository and authoring tools](#18-repository-and-authoring-tools)
19. [Open decisions](#19-open-decisions)
20. [Limits and excluded approaches](#20-limits-and-excluded-approaches)

## 1. System model

### 1.1 Purpose

The smallest unit is a dot: a piece of writing with a stable identity. A dot can be one sentence, an open question, a source response or a longer explanation. Capturing it does not require assigning a topic, completing an argument, naming a branch or deciding how it connects.

Related dots acquire structure through authored relationships. Those relationships support visual tracing, search, classification and targeted reviews.

The system serves two connected experiences:

- **Reading:** understand the current writing and explore its development.
- **Authoring:** extend investigations, recover forgotten connections, consolidate fragments and review reasoning affected by change.

The interface is text-first, calm and readable. Typography and spacing carry the presentation. Motion communicates a change or relationship. Small, rough and unfinished writing is allowed. There is no required publishing schedule.

### 1.2 Core concepts

| Concept | Role |
| --- | --- |
| Dot | Independently addressable writing, named by its file or folder |
| References | Relevant context or association: an ordinary link in the body |
| Continues | Development of another dot’s line of thought |
| Assumes | A premise or condition the reasoning relies on |
| Branch | A developing line formed through continuations |
| Investigation | An inquiry that may span several branches |
| Moment | A meaningful change, with a time and reason |
| Obligation | An explicit open question (a question dot) or a review need (a finding) |
| Finding | A relevant change to something a dot continues or assumes, not yet reviewed; derived from history |
| Review decision | The author’s response to a finding, recorded as a commit trailer |
| Topic | A subject grouping that aids discovery |

Topics, relationships, chronology and investigations provide different information. A topic does not establish ancestry. A shared moment does not establish dependence. A path through generic references is not necessarily a coherent argument.

### 1.3 Inputs and derived artifacts

The content foundation is:

1. Dots under `dots/`: MDX text, frontmatter (including relationships) and assets.
2. Their Git history, including commit messages, which carry moments and review decisions.
3. `vcs/overrides.json`, which corrects published commits without rewriting them.

There is no database. Everything else is derived and can be rebuilt:

| Artifact | Contains | Used by |
| --- | --- | --- |
| `history.json` | Moments, reasons, field, word and asset changes, the identity of every dot version, findings (VERSION_CONTROL.md §10–11) | Dot histories, timeline, moment pages, RSS, review indicators, `bun dot status` |
| `index.json` | Searchable content, metadata, relationships, neighbours, historical wording | Search, discovery, authoring tools |
| History caches | Parsed blobs and per-commit facts (VERSION_CONTROL.md §13) | History extraction and historical text |

The text of earlier versions is read by object SHA through the history module’s object reader. `history.json` records which versions exist, not their text.

Generated analysis, such as semantic suggestions and topic groups, is cached separately and can always be regenerated. Its format is open (§19).

### 1.4 Authored information and generated information

| Information | Authority |
| --- | --- |
| Current prose | MDX body |
| Title, kind, born date, confidence, status, note source | Frontmatter |
| Name of an investigation | `investigates` in the starting dot’s frontmatter (§4.2) |
| Continues and Assumes, with any quoted passages | Frontmatter of the dot making the statement |
| References | Links in the body |
| Earlier versions | Git |
| Inclusion in editorial history | Commit kind and `Dot:` trailers |
| Reason for a meaningful change | Commit body |
| Review of a dependency and deferrals | `Checked:` and `Defer:` trailers on commits naming the dependent dot |
| Corrections to published commits | `vcs/overrides.json` |
| Backlinks, search indexes, findings, investigation membership | Derived |
| Similarity scores, candidate groups, suggestions | Generated |
| Dismissals of suggestions, accepted curation of groups | Author’s decisions; storage open (§19) |

Information that can be derived is never maintained twice. A review decision, deferral or chosen relationship is new authored information that cannot be reconstructed from prose, so each has exactly one home in Git. Generated analysis can be cached or rebuilt; it never becomes authored information without the author writing it.

## 2. Dots and content

### 2.1 Files and identity

A dot is either a file `<id>.mdx` or a folder `<id>/` containing `index.mdx` and at least one asset (a bundle), anywhere under `dots/`.

The name is the id. It is the dot’s URL (`/<id>`), the key used in relationships and commit trailers and unique across the collection. Ids use lowercase letters, digits and single hyphens, start with a letter and are never `index`, a name reserved for a bundle’s text (VERSION_CONTROL.md §5).

Folders above a dot organise writing without affecting its id or URL. Moving a dot between folders keeps its identity, links and history. Renaming its file or folder would change its id, which is not allowed: ids are permanent (VERSION_CONTROL.md G4). Titles change freely. `bun dot new` proposes an id from the first title and the id does not follow later title changes.

`born` records when the thought began and may predate the repository.

A dot in `dots/attention/on-attention.mdx`:

```mdx
---
title: On attention
kind: thought
born: 2026-10-15
confidence: 40
continues: [on-scarcity]
---

I used to think attention was the scarce thing.
Now I think it is [direction](/on-direction).
```

Its URL is `/on-attention`. It continues `on-scarcity` and references `on-direction`.

### 2.2 Frontmatter

| Field | Applies to | Required | Meaning |
| --- | --- | --- | --- |
| `title` | All dots | Yes | Current title |
| `kind` | All dots | Yes | `thought`, `question` or `note` |
| `born` | All dots | Yes | Date `YYYY-MM-DD` the thought began |
| `confidence` | Thoughts and notes | No | Integer from 0 to 100 |
| `status` | Thoughts and notes | No | `held` by default or `abandoned` |
| `status` | Questions | No | `open` by default, `resolved` or `abandoned` |
| `source` | Notes | Yes | Source title and optional URL |
| `investigates` | All dots | No | The name of an investigation this dot starts (§4.2) |
| `continues` | All dots | No | Dots this one develops (§3.3) |
| `assumes` | All dots | No | Dots this one relies on, optionally with quoted passages (§3.4) |
| `cover` | All dots | Only with a `cover.webp` | How the dot's cover picture is drawn: a `look`, an optional `accent` and an optional `from` (§13.8) |

No other keys are allowed. There is no `id` key: the name is the id.

A dot's `cover` says how its cover picture is drawn (§13.8) and holds no picture. It is a mapping of `look`, one of `dither-8`, `dither-4`, `halftone`, `hatching` and `threshold`; an optional `accent`, a second ink written as `#` and six lowercase hexadecimal digits; and an optional `from`, the web address the picture came from, for credit. The picture is the bundle's file `cover.webp` (§2.6). A dot has `cover` exactly when it has that file, so a dot with a cover can be written one way only.

Text that a page shows, which is `title`, `investigates` and a source's title, is one line with something in it to see: at least one letter, number, punctuation mark or symbol, and no control character, line break or other character that is drawn as nothing, apart from the joiners, variation selectors and tags that emoji and some scripts are spelt with (§14.2). A source's URL has no space and no such character at all, since a copied link can pick one up.

Frontmatter holds data alone: keys, values and the punctuation between them. YAML takes a `#` after a space as the start of a comment and a word that starts `&` as an anchor, and leaves either out without an error, so `title: Issue #3` would read as `Issue`. `parse` refuses both, with tags, aliases and directives (VERSION_CONTROL.md §5). A value that holds one is written in quotes: `title: "Issue #3"`.

Every kind can be `abandoned`, because dots are retired rather than deleted (§2.7).

Confidence is optional. Adding or removing it appears accurately in history, including transitions such as `none → 60`.

Content status, confidence, review state and classifier scores are separate concepts. A reviewed argument is not necessarily certain. An open question is not defective. A high similarity score is not evidence that two claims agree.

“Revised” is derived from history rather than stored as a status.

Changes to a dot’s confidence, title or other metadata never create findings for dots that depend on it. Only its body, its assets other than its cover (§2.6) and its withdrawal (`status: abandoned`) do (VERSION_CONTROL.md §11.2). Its `cover` key, like the rest of its frontmatter, never does.

### 2.3 Folders

Folders organise writing without changing dot URLs:

```text
dots/
  attention/
    on-attention.mdx
    on-direction/
      index.mdx
      sketch.png
  work/
    on-craft.mdx
  on-time.mdx
```

Here `on-direction` is a bundle: its URL is `/on-direction` and its sketch is served at `/on-direction/sketch.png`.

The folder is indexed for scoped search and discovery, in public search as well as authoring tools (`in:attention`), since the repository is public anyway. It is a proximity signal, not a semantic boundary: a connection across folders may be more relevant than a neighbouring file.

A move preserves identity but can change folder-scoped results.

### 2.4 Sources

A note responds to a source such as an article, book, video or other material. Its source record has a title and optional URL.

Source metadata supports:

- Displaying a response beside its context.
- Source search.
- Finding notes responding to the same material.
- Recovering related observations even when their vocabulary differs.

“External” discovery means note sources recorded by the author. It does not require live web search at commit time.

### 2.5 Questions

Questions are dots. A question that needs its own discussion, connections or status becomes a question dot, even if it is one sentence and can continue the dot that raised it. `bun dot new --question --continues <id>` makes this quick.

There is no inline question syntax. One representation means every question has an id, a URL, a status and a history and none has to be extracted later.

A leaf node or orphan is not automatically unfinished. It can be a complete observation, intentionally independent, dormant or forgotten. Explicit unfinished intent is an open question dot or a finding. Inferred opportunities to continue are suggestions (§8.2).

### 2.6 MDX components and assets

Dots use Markdown prose with globally registered components for richer content, including marginalia, sourced quotations, sketches, charts and interactive material.

```mdx
I keep coming back to how small the first step is.

<Margin>Written on the train, half asleep.</Margin>

<Plot points={[3, 5, 2, 8]} label="how often I thought about it" />

<Sketch src="sketch.png" alt="Two paths diverging" />
```

Content rules:

- Components are registered in `src/mdx/`.
- Dot files do not use imports or exports.
- Props contain plain data: strings, numbers, booleans, arrays or objects composed of those values.
- Variables, function calls and arrow functions in props are disallowed.
- Inline computation such as `{new Date().getFullYear()}` is disallowed.
- Logic lives in components; content supplies data.
- A body is Markdown and registered components. It has no HTML elements, the tags with lowercase names: what an element or its attributes do is decided when the page is rendered, which no check reaches, so what Markdown cannot say is a component.
- A comment in braces, `{/* … */}`, is allowed because it computes nothing.
- Syntax-tree validation enforces these restrictions (C3, §15.3).
- Relationships are not encoded in MDX. Typed relationships are frontmatter; links in the body are References.

Assets live in the dot’s bundle and are referenced by a relative path, from Markdown or from the `src` or `href` of a component: `![A sketch](sketch.svg)` in `two-paths` names `sketch.svg` beside its `index.mdx`. The build serves them at `/<id>/<path>` and turns each relative address into that one, because a browser would resolve `sketch.svg` on the page `/two-paths` to `/sketch.svg`. A relative address that names no file in the bundle fails the build (C2). Plain Markdown is how images are written; a component is for what Markdown cannot say. No asset is named `index` (VERSION_CONTROL.md §5). They are part of the dot’s version (VERSION_CONTROL.md §16) and an editorial commit for the dot can add, change or remove them. A component is site code: it is committed before the first dot that uses it.

One asset has a meaning of its own: `cover.webp`, the bundle's cover picture (§13.8). Like any asset it is served at `/<id>/cover.webp`, but pages draw a cover from it and do not show it. It belongs to the dot's version as any asset does, so adding, changing or removing it is an editorial commit, a `revise:` with a reason, and a dot written as a single file becomes a bundle, `<id>/index.mdx` with `cover.webp` beside it, when it first gets one. It is the one asset a dependant does not rely on: changing it never raises a finding (VERSION_CONTROL.md §11.2).

The component set grows when actual content needs it. Existing component meanings are part of the content format; removal or incompatible changes require migrating current dots.

Historical content is shown as source diffs and lists of changed assets, not recompiled using past component implementations.

### 2.7 Retiring a dot

Dots are permanent. To retire one, set `status: abandoned` in a `revise:` commit whose reason says why, so the retirement appears in its history. It keeps its URL, history and incoming links and pages show it as abandoned. Dots that assume it get a finding marked as withdrawn (§7).

Taking a dot off the site entirely is possible only through an override (VERSION_CONTROL.md §9.2), for material that should not be shown. Its URL then returns 404, its moments remain and pages show its id as plain text. Because the repository is public, removal from the site does not remove it from Git.

## 3. Relationships

### 3.1 Three meanings

| Type | Statement | Role | Encoded as |
| --- | --- | --- | --- |
| **References** | “This is relevant here.” | Association, context, analogy, background | A link to `/<id>` in the body |
| **Continues** | “This develops the earlier idea.” | Progression and branching | `continues:` in the developing dot |
| **Assumes** | “This reasoning relies on this premise.” | Dependency and review consequences | `assumes:` in the dependent dot |

Continues and Assumes are specialised forms of referencing. The types carry different information rather than forming one strength ranking. A dot can Continue an earlier argument while rejecting its conclusion. Another can Assume a definition without Continuing its discussion.

Typed relationships live in frontmatter because history already reads it. Relationship changes appear in each moment’s field changes, target existence is checked on every commit and the prose stays ordinary Markdown.

### 3.2 References

References identifies relevant material without asserting dependence or intellectual progression.

It can point to:

- Background.
- A related subject.
- An analogy.
- A source response.
- Context from another investigation.

Several links to the same dot count as one reference. A reference across branches does not merge them. Changes to a referenced dot never create findings.

### 3.3 Continues

Continues identifies development of an earlier line of thought. Development includes:

- Extending an implication.
- Adding evidence or an example.
- Qualifying or narrowing a claim.
- Raising another question.
- Exploring an alternative.
- Criticising or reversing an earlier position.

Continues does not imply endorsement. It records how an investigation develops even when its current conclusion changes.

Multiple continuations of one dot create forks. A dot that Continues several dots forms a convergence. Continues cannot form a cycle (VERSION_CONTROL.md W8).

A Continues entry is permanent: it can be added to a dot at any time and never removed while both dots exist (VERSION_CONTROL.md G7). It says what the dot grew out of, which a later change of mind does not alter. Assumes says what a dot relies on now, so it can be dropped.

When a continued dot’s body changes, the continuation gets a low-priority finding: its context has moved (§8.1).

### 3.4 Assumes

Assumes identifies a premise, definition, condition or claim used in reasoning.

Changing that premise creates a reason to review affected reasoning. It does not establish that the dependent conclusion is false.

A target edit may:

- Only improve wording.
- Change an unrelated passage.
- Strengthen a premise without affecting the argument.
- Withdraw the specific premise used.
- Leave the conclusion supported by another argument.

An assumption can concern only part of its target. An entry can quote the passages it relies on:

```yaml
assumes:
  - latency-requirement
  - id: on-attention
    quote: "attention was the scarce thing"
```

With quotes, review attention follows those passages. A finding appears when a quoted passage no longer appears in the target or the target is abandoned. Edits elsewhere stay quiet and moving the passage within the target is not a change. A quote must match the target when it is written (VERSION_CONTROL.md G6). It is copied from the target’s source, Markdown syntax included, because rules compare source text rather than the rendered page. Quotes can narrow a Continues entry in the same way.

### 3.5 Multiple meanings and direction

B can both Continue and Assume A: A is listed under both keys. The progression and dependency stay separate, with no primary type.

A relationship is stored on the dot making the statement and points at its target: “B continues A” lives in B’s frontmatter. Pages show the inverse as “continued by”, “assumed by” and “referenced by”.

Mutual Assumes is allowed, because a writer may want to record circular reasoning. A dot cannot relate to itself.

### 3.6 Versions

A relationship can rely on an earlier meaning of a dot. Current text alone cannot explain that dependency after the target changes.

Each relationship therefore has a baseline: the commit it was written or last reviewed at and so the target’s version then (VERSION_CONTROL.md §11.1). The baseline is the commit that added the relationship, advanced by commits carrying `Checked:`. Authors never type hashes.

Editing the dependent dot does not move the baseline. Revising B is not evidence that B’s reliance on A was checked (VERSION_CONTROL.md T12).

A version of a dot is its Git object SHA: the file’s blob or the bundle’s tree (VERSION_CONTROL.md §16). It does not change when the dot moves, survives commit rewrites that keep the content and can be checked against the dot’s recorded versions.

### 3.7 Propagation

If B Assumes P and C Continues B, the system does not infer that C Assumes P.

C may reject P, explore its failure or develop a part of B that does not need it.

Findings come only from direct relationships. When P changes, B gets a finding; C gets one only if B’s body then changes, because C continues B.

Shared sources, semantic similarity, topic groups and shared revisions never create Continues or Assumes relationships.

### 3.8 Validation boundaries

Every commit is checked structurally (VERSION_CONTROL.md §6, §8): targets exist, no dot relates to itself, Continues has no cycles, each type lists a target at most once and quotes match when written. Body links must point to existing dots at `HEAD` (§15.3).

These checks cannot establish the truth of informal reasoning.

## 4. Branches and investigations

### 4.1 Developing structure

A branch is a developing line of thought. Continues relationships provide its progression without requiring each dot to be placed in a named container before writing.

For example:

| Dot | Connection |
| --- | --- |
| A — What makes inference economical? | Starting question |
| B — Memory capacity | Continues A |
| C — Memory bandwidth | Continues A |
| D — Batching and bandwidth | Continues C |
| E — Comparing workloads | Continues B and D |

B and C diverge. D develops C. E brings the two directions together.

References and Assumes can cross this structure. A shared premise can support otherwise separate branches.

### 4.2 Investigations

An investigation is the inquiry being pursued across relevant dots and branches.

Topics answer what writing is about. Investigations answer what the author is trying to understand. A topic cluster is therefore not sufficient to define an investigation.

An investigation is declared on its starting dot, by one frontmatter field holding its name. A name is often the question being pursued, but need not be a question:

```yaml
title: Taste can be learned
investigates: How taste is learned
```

Its members are the starting dot and every dot that continues it, at any depth. Only Continues adds a member: a dot that Assumes or references a member may be using it to pursue a different question. Each continuation is a dot of its own, with its own page and history, and never a further version of the dot it continues. Membership is worked out from the dots at `HEAD` and never written down, in a file or a commit message. One function works out every group of dots, investigations among them (`src/lib/content/groups.ts`), which every page and command reads. It also reads a working tree, which can hold what no commit can, so it ends on a cycle or a missing target and leaves the check of the dots to report them.

| Case | Result |
| --- | --- |
| A dot continues members of two investigations | It is in both, and so is every dot that continues it |
| A member has an `investigates` of its own | It starts a second investigation inside the first, and the dots below it are in both |
| A dot with no name at or before it | It is in none, and needs none |
| A dot higher up gains a `continues` | Every dot below it joins with no change of its own |
| The starting dot or a member is abandoned | Membership is unchanged |
| A dot in the middle is taken off the site (§2.7) | The dots that continued it must drop that entry (VERSION_CONTROL.md §9.2), so those with no other route to the start leave, with whatever only they joined |

Writing, rewording or removing the name is an ordinary revision of the starting dot. History records it as a field change and it never raises a finding (§2.2). The name is text a page shows, held to the same rule as a title (§2.2, C1). That check applies to the dots at `HEAD` only, so the field can still change without breaking old commits. A dot starts at most one investigation, and a dot can take part in several. Folder membership does not define exclusive ownership.

On the homepage an investigation is the name of a group, which `continues` makes with or without one (§13.2). No page shows an investigation yet (ROADMAP.md, Phase 8). A stopping point, a lifecycle and a purpose beyond the name are open (§19).

### 4.3 Alternatives and hypotheticals

Branches can explore counterarguments, alternative explanations and consequences under provisional assumptions.

Exploring an assumption should not make every resulting position appear to be a settled belief. Several alternatives can remain active; there is no single intellectual main branch.

### 4.4 Unfinished investigations

Open question dots and findings identify concrete places to continue.

Statuses describe dots: `held`, `open`, `resolved`, `abandoned`. Other situations are not statuses. Consolidation is expressed by continuation (§5.3), review state by findings (§7) and dormancy belongs to investigations (§19).

The app does not derive a completion percentage from node counts. Discovering further questions may be useful progress.

“Network” names the authoring discovery feature. “Trail” can describe a path through an investigation, but is not yet a product label.

## 5. Branch, merge, squash and rebase

These operations organise the development of writing. Each maps onto relationships and ordinary editorial commits, so provenance is the relationships plus history and none needs a separate operation record.

| Operation | Purpose | How it is done |
| --- | --- | --- |
| Branch / extend | Explore another direction from an existing dot | A new dot that `continues` it, plus any `assumes` |
| Merge | Combine insights from separate lines | A dot that `continues` dots from each line |
| Squash / consolidate | Express related fragments as one coherent explanation | A new dot that `continues` every fragment |
| Rebase | Reconsider reasoning against a changed foundation | Work through the findings for the changed dot (§7) |

### 5.1 Branch

Branching can extend an implication, develop an example, explore an alternative or test a hypothetical. It does not require naming the investigation.

The source of inspiration and the premises used are separate: a new dot can Continue A while Assuming P.

### 5.2 Merge

A merge brings separate investigations into a joint insight.

For example, a latency investigation and a utilisation investigation may contribute to a workload-based framework: one dot that continues the relevant dots from both.

This differs from consolidating several fragments within one explanation, though both are expressed the same way.

### 5.3 Squash

A squash produces a coherent current explanation from a set of observations, examples, qualifications and corrections.

It is a new dot, with a new id, that continues every source. Sources keep their ids, URLs and statuses; their pages show that they are continued in the consolidation. Assumptions that still apply are listed in the consolidation’s own `assumes`, with fresh baselines.

Its reading experience supports both:

- Reading the consolidated explanation.
- Expanding the original exploration and its source versions.

Consolidated sources are not automatically wrong, abandoned or deleted. Their prominence in views is a presentation choice (§19).

Open questions among the sources stay open until they are resolved, possibly by the consolidation continuing them or explicitly abandoned. Consolidation cannot silently turn them into certainty.

### 5.4 Rebase

A rebase asks:

> Given this changed foundation, which parts of the subsequent reasoning still hold?

It is the review of the findings raised by one changed dot. `bun dot review` groups them by that dot, starting with its Assumes dependants, then its continuations.

Each outcome has one way to be recorded (§7.5): still holds, revised, dependency removed, reliance narrowed, deferred or left unresolved. An unchanged conclusion is still a meaningful result when its justification has been reconsidered; it is recorded with `Checked:`, and the commit's optional reason can say what was reconsidered.

A rebase does not need to finish in one sitting or one commit. Progress is visible as the findings that remain.

### 5.5 Relationship to actual Git

Git records repository snapshots. Commit order does not define intellectual ancestry: an unrelated photography dot committed after an attention dot does not Continue it. That is why branch, merge, squash and rebase are expressed through relationships, not Git’s own operations.

`main` is protected against force pushes and requires linear history (VERSION_CONTROL.md P1–P2). Work reaches `main` by pushing. Git branches can hold drafts; they are checked by `pre-push` and by preview builds and published by rebasing them onto `main` locally and pushing, which keeps the commits that were checked. GitHub’s rebase merge is not used, because it gives every commit a new SHA.

Rewriting published commits would change moment URLs and RSS identities, so it is not done. Version identities survive such a rewrite anyway, because they are object SHAs (VERSION_CONTROL.md T10).

## 6. Git and meaningful history

### 6.1 Raw versions and editorial moments

Git preserves every version. A meaningful editorial moment selects a change that should appear in the public development history.

Maintenance edits remain in Git even when they are omitted from the timeline and feed.

A moment stores one commit identity, time, reason and set of affected dots. It avoids copying the same event into every dot’s history.

### 6.2 Commit conventions

| Subject | Meaning | `Dot:` trailer | Body |
| --- | --- | --- | --- |
| `dot: <title>` | New dot | Required | Optional |
| `revise: <summary>` | Meaningful development of writing or thinking | Required | Reason required |
| `revisit: <summary>` | Reviewed again; with `Checked:` or `Defer:`, a dependency review | Required | Optional |
| A conventional type (`feat:`, `fix:`, `chore:`, …) or no `word:` prefix | Site code, formatting, typo fixes, moves | None | No editorial requirement |

Any other `word:` subject is rejected, which reserves those words for future kinds (VERSION_CONTROL.md §7.4).

A revision may clarify, expand, narrow, add evidence or reverse a position. Public labels should not assume every revision is a reversal.

```text
revise: attention isn't the problem

A month mostly off my phone. I had plenty of attention.
I didn't know where to point it.

Dot: on-attention
```

The message supplies what file diffs cannot: affected dot identities, editorial intent and reason. Confidence, status and relationship changes are extracted from files rather than repeated in trailers.

### 6.3 Revisit and dependency review

A plain revisit is an empty commit (`git commit --allow-empty`) recording that dots were looked at again.

A revisit with `Checked: P` records that the named dots’ reliance on P was reviewed against P as it is in that commit. With `Defer: P <date>`, it records that the review was postponed:

```text
revisit: inference economics still holds

The batch window changes the latency target, but the cost argument
never depended on interactive responses.

Dot: inference-economics
Checked: latency-requirement
```

One mechanism covers both. A general revisit is not evidence that a dependency was checked; a revisit with `Checked:` is. Reviewing an open question does not reaffirm a belief.

### 6.4 Multi-dot moments

One commit can contain several `Dot:` trailers when one coherent development affects several dots.

A multi-dot revise moment can show “changed with” beside each dot’s revision.

This records that the changes happened together and share a stated reason. It does not create a logical dependency or authored link.

Bulk additions and bulk revisits do not carry the same evidence of jointly changed reasoning. The app does not infer relationship strength from co-revision counts.

### 6.5 Commit validation

VERSION_CONTROL.md §6–8 define the rules every commit on `main` satisfies, unless overridden. They are checked on real commits (VERSION_CONTROL.md §14):

- The CLI checks before it commits.
- The `post-commit` hook reports problems right after each commit that `commit`, `cherry-pick`, `revert` or `rebase` makes, and `post-rewrite` once after a rebase.
- The `pre-push` hook blocks a push that would fail the build.
- Every build re-checks all history, including preview builds of branches.

A published commit that breaks a rule is corrected with an override (VERSION_CONTROL.md §9), not by rewriting history.

Editorial commits change only the dots they name, assets included. Site code goes in separate commits.

Untagged edits to dot files get a `post-commit` reminder that they will not appear as moments.

Message validation cannot prove that a stated reason is true.

### 6.6 History extraction

History is read from Git objects through one `git cat-file --batch` process, folding every commit on the first-parent chain of `HEAD`. Dot identity comes from names, so moves in any commit keep a dot’s history. Word diffs are computed in-process. See VERSION_CONTROL.md §12.

### 6.7 History representation

The `Moment`, `History` and `Finding` types are defined in VERSION_CONTROL.md §10–11. Each moment records its commit, time, type, affected dots, reason, the version of each affected dot, its field, word and asset changes and any dependencies checked or deferred.

Relationship changes appear as field changes. Review decisions appear as a moment’s `checked` and `deferred`. Consolidation and merge provenance are Continues relationships. Nothing else needs representing.

A moment’s diff covers its single commit. Untagged maintenance changes between moments are not part of it.

### 6.8 Full historical coverage

Selected moments cannot reconstruct everything a dot said, since text can be added and removed through maintenance commits.

The history build records every version of every dot at every commit on the chain (VERSION_CONTROL.md §16) and any version’s text can be read by its SHA. Historical search and dependency baselines use these versions while public history stays curated.

### 6.9 Incremental processing

Caching is specified in VERSION_CONTROL.md §13. Caches are keyed by object SHA and parser version, and each cache file records the identity of the readers that filled it (a digest of their source and of the packages' versions), so a cache hit always equals recomputation. Rules and findings are recomputed on every build.

The build fails if any commit or tree on the chain is missing, which covers shallow clones (VERSION_CONTROL.md §12.2).

## 7. Review obligations

### 7.1 Principle

Attention follows a specific change, dependency or unfinished intention.

An old dot can remain sound indefinitely. A recent dot can need immediate review when an assumption changes.

The proof-oriented analogy is explicit premises, reasoning and open obligations. Ordinary prose remains subject to human judgement; a review does not certify mathematical or empirical truth.

### 7.2 Obligations on relationships

A dot can have:

- Dependencies already checked against their current premises.
- A changed assumption awaiting review.
- An explicit open question.
- A potential continuation suggested by analysis.

These conditions do not collapse into one health score.

For example, B can be reviewed against current A while still needing review against changed C. Its own prose may remain unchanged.

### 7.3 What a review records

The difference between

> “B was revisited.”

and

> “B’s reliance on this premise in A was reviewed against this version.”

is the difference between a revisit and a revisit with `Checked: A`.

The record is the commit itself: when, the dependent dots (`Dot:`), the target (`Checked:`), the target’s version (the one in that commit’s tree) and the rationale (the commit body). The rationale is optional for a revisit and required for a revise.

### 7.4 Findings and decisions

| Information | Meaning | Where it lives |
| --- | --- | --- |
| Finding | A relevant change to a relationship’s target since its baseline (VERSION_CONTROL.md §11.3) | Derived on every build |
| Review decision | The author checked the dependency, possibly revising in response | `Checked:` on a revise or revisit |
| Deferral | The author will return by a date | `Defer: <id> <date>` on a revisit |
| Dismissal | This change does not affect the reliance | `Checked:` with a reason saying so |

Findings are regenerated; decisions are durable because they are commits. A decision applies to the target as it was in that commit, so a later relevant change raises a new finding rather than being suppressed.

### 7.5 Review outcomes

VERSION_CONTROL.md §11.3 defines each outcome (F1–F8).

| Outcome | How it is recorded |
| --- | --- |
| Still holds against the changed premise | `revisit` with `Checked:` |
| Revised, with the resulting change | `revise` with `Checked:` |
| No longer depends on the source | `revise` removing the `assumes` entry; a Continues entry stays (§3.3) |
| Depends on a different passage | `revise` changing the quote |
| Left unresolved | Nothing; the finding stays and a question dot can continue the dependant if the issue needs discussion |
| Deferred | `revisit` or `revise` with `Defer: <id> <date>` |
| Not relevant to this change | `revisit` with `Checked:`, its optional reason saying why |
| No longer applicable | Automatic: the target returned to its baseline state or the relationship was removed |
| The dependant is retired | Abandoning it keeps its findings, marked and left out of the counts |

### 7.6 Stable outstanding work

Findings are computed from the whole history on every build, so each build knows which are outstanding, deferred or gone. Nothing is duplicated, ages run from the commit that caused the change and decisions are never forgotten (VERSION_CONTROL.md T11). A finding disappears only through a check, a change to the relationship or the target returning to its baseline (T12). A general edit to the dependent dot never acknowledges anything.

New findings are those caused by the commits a report is about: the commit just made, or the commits a rebase rewrote. A report about no particular commits, such as `bun dot check` or the build's, gives totals (VERSION_CONTROL.md §11.3, §14).

History is a single linear chain, so there is no concurrent review state to reconcile.

### 7.7 Actionable findings

A useful finding identifies:

1. The dependent dot and the relationship.
2. What changed in the target since the baseline, as a diff.
3. The quoted passage, when there is one.
4. The baseline commit and the versions involved.
5. Whether the target was withdrawn.
6. The available actions.

For example:

> **Review: Inference economics assumes Latency requirement, which changed.**
> The requirement changed from interactive responses to completion within a batch window.
> Show the change · Still holds · Revise · Defer

One changed foundation affecting many dots is shown as one group: the target, its change and each dependant. Reviewing some dependants leaves the rest of the group outstanding.

## 8. Proactive analysis and CI

### 8.1 Relationship-aware attention

| Condition | Response |
| --- | --- |
| An assumed dot’s body or assets change | Finding: review the dependent reasoning |
| A quoted passage in an assumed dot disappears | Finding, pointing at the passage |
| An assumed or continued dot is abandoned | Finding marked withdrawn, listed first |
| The dependent dot is itself abandoned | Its findings stay, marked, but leave the counts |
| A continued dot’s body changes | Low-priority finding: the continuation’s context moved |
| A referenced dot changes | Nothing |
| A relationship target is missing | Impossible on a valid commit (VERSION_CONTROL.md W7) |
| An explicit question is unresolved | Stays open and listed by `bun dot status` |
| A deferral date arrives | The finding reappears in `bun dot status` |

The system reports what it can establish. A changed version is observable; automatic invalidation of downstream conclusions is not justified.

Typos, metadata changes and withdrawal of a premise get different treatment. Whitespace-only edits are ignored. Metadata never triggers. Withdrawal is flagged. Quotes narrow attention to the passages that matter. Telling a typo fix from a substantive change within the same passage is left to the author, who can clear it with a quick `Checked:`; changes are not classified semantically.

### 8.2 Further proactive triggers

Useful analysis includes:

| Opportunity | Reason to resurface material |
| --- | --- |
| New dot resembles an older open question | Current writing may help answer unfinished work |
| Branch develops beyond its earlier summary | The overview may no longer represent the investigation |
| Fragments converge | A consolidated explanation may now be useful |
| Investigations approach a shared issue | A cross-branch connection or synthesis may be worth exploring |
| New neighbours appear around an isolated dot | An earlier observation has acquired relevant context |
| Shared source connects notes | Related responses may have used different language |
| A dormant investigation becomes relevant | There is a concrete reason to resume it |

These are suggestions, not relationships or obligations. They appear only in authoring tools (§11.4).

### 8.3 Explicit time-based intent

Deferral dates are the supported time intention for reviews. Return dates for dots in general, review intervals and occasional resurfacing of open questions are open (§19).

Age alone does not establish irrelevance. There is no universal expiration period.

Dates are evaluated when tools run, using the current date: `bun dot status` and the `post-commit` report. A flag sets the date for tests. The build never reads the clock, so static pages stay correct between pushes; it counts a finding with a deferral on record as deferred, whatever the date. Reminders during quiet periods, when no tool runs, are open (§19).

### 8.4 Complete state on every build

Each build reports the whole outstanding review picture, by construction: findings are derived from all of history, not from the newest diff (VERSION_CONTROL.md §11). The build summary gives counts of outstanding findings and of those with a deferral on record. Which findings are new is reported after each commit, which knows what it caused (§7.6).

### 8.5 Structural failures and editorial attention

Structural failures fail the build: invalid trees, invalid frontmatter, missing targets, broken commit rules (VERSION_CONTROL.md §6–8) and broken content rules (§15.3).

Findings and open questions never block a build or a push. Unfinished writing stays publishable while attention stays visible.

Optional analysis, such as semantic suggestions, is reported if it fails; it never fails the build.

### 8.6 Attention surfaces

The same findings appear at different points:

- **`bun dot status`:** the complete queue, grouped by changed target, with deferred findings hidden until their date (`--all` shows them), plus open questions.
- **After each commit:** the findings the commit created and the number outstanding, or nothing when there are neither.
- **Build log:** counts of outstanding findings and of those with a deferral on record.
- **Dot pages and the homepage:** a quiet indicator when a dot continues or assumes something that changed after its baseline (§13.2). This is public, because it is derived from public history. Deferrals are not shown, because a static page cannot follow dates.
- **Graph:** the affected relationship in context, once the graph exists (§12).

Every surface says the same of a finding’s target: that it has changed, or that it has been abandoned. A finding holds when the target first differed and not when it was abandoned, so a surface gives a day only as the day the target first differed.

Every surface lists withdrawn targets first and `continues` findings after `assumes` ones. That order is all a finding's priority means: every finding stays outstanding until it is answered. Findings whose dependant is abandoned are left out of every count, and `bun dot status` lists them only with `--all`.

There is no inbox route, notification channel or login.

### 8.7 Local authoring

Commit checks run on real commits (VERSION_CONTROL.md §14), so a partially staged file, an amend or a message typed with `-m` is checked exactly as committed.

Discovery helps most before a commit. `bun dot network <id>` and the CLI’s commit commands show related material and nearby findings first. The `post-commit` hints cover plain `git commit`. Semantic analysis stays out of hooks. Editor integration is open (§19).

## 9. Index and search

### 9.1 Searchable material

Search uses the content and structure of dots, not just current text.

| Source | Indexed material |
| --- | --- |
| Current content | Titles, prose, kind, status, confidence, born, folder |
| History | Earlier wording, reasons, revisits and checks |
| Relationships | Typed relationships with direction, quoted passages, backlinks |
| Moments | Shared developments and their explanations |
| Notes | Source titles and URLs |

Search results identify why they matched and distinguish authored relationships from suggestions and co-revision.

### 9.2 Query language

| Query | Result |
| --- | --- |
| `boredom` | Current titles and text |
| `was:boredom` | Historical wording |
| `why:phone` | Reasons recorded for meaningful changes |
| `kind:question` | Kind filter |
| `status:open` | Status filter |
| `confidence:<40` | Confidence filter |
| `born:2027` | Born-date filter |
| `in:attention` | Folder scope |
| `source:"The Shallows"` | Notes responding to a source |
| `near:on-attention` | Dots one step away through any relationship, in either direction |
| `continues:on-attention` | Dots that continue it |
| `assumes:on-attention` | Dots that assume it |

Queries combine, for example:

```text
near:on-attention was:scarce
```

`near:` labels each result with its relationship type and direction (references, continues, assumes or their inverses). Dots changed in the same moments are listed separately as “changed with”. Suggestions never appear in `near:`.

### 9.3 Historical results

Historical search returns dated wording with context. Removed words do not necessarily represent a rejected belief.

A historical hit shows the relevant version and change, linking to a moment when one exists. Coverage includes versions from maintenance commits (§6.8).

The system does not imply that rephrasing, moving text or correcting a quotation means the author abandoned the underlying position.

### 9.4 Matching and ranking

Lexical matching provides exact terms and named-source matches. Semantic retrieval can recover connections written with different vocabulary.

Matching questions include:

- Case-insensitive whole words and full-title matching.
- Optional aliases.
- Stemming.
- Phrase and query parsing.
- Lexical and semantic combination.
- Folder proximity versus stronger cross-folder relevance.
- Relationship type and provenance.
- Source identity.
- Historical coverage.

Title matching alone misses many natural references, such as “attention” versus “On attention”.

### 9.5 Execution

Public search uses a Vercel function loading a build-generated index. It needs neither a database nor Git at request time.

The CLI and local tools query in process.

The index is built in `src/lib/index/` and written to `index.json`. Historical wording comes from the history module’s object reader.

Building an index ahead of time does not limit the richness of its queries. Server execution is a delivery choice, not evidence of better discovery.

## 10. Classification and discovery

### 10.1 Responsibilities

Automatic organisation has several distinct jobs:

1. Retrieve relevant dots.
2. Group material by subject.
3. Suggest meaningful relationships.
4. Find connections across investigations.
5. Surface potential answers to old questions.
6. Identify convergence or consolidation opportunities.
7. Help assess consequences of a changed premise.

Topic classification does not perform all of these by itself.

### 10.2 Semantic candidates

Embeddings are one way to find related writing with different wording. Lexical matching, source identity, authored relationships and history provide other signals.

Similarity alone does not establish:

- Agreement.
- Contradiction.
- Entailment.
- Dependency.
- Historical influence.
- A coherent continuation.

A suggested relationship needs an explanation and the passages involved. Expanding several graph steps from a poor initial match does not make it relevant.

### 10.3 Topic grouping

The grouping model needs to account for dots spanning several subjects and dots that fit no established group.

Useful behaviour includes overlapping membership, leaving material ungrouped and letting the author rename, combine, split or ignore generated groups.

Folder location can influence discovery without forcing semantic membership or moving files.

Generated topic groups can change as the collection grows. Authored investigation names and deliberate curation do not silently change with them.

### 10.4 Relationship suggestions

A candidate can explain:

> “This passage may challenge the assumption used in this earlier dot.”

The evidence identifies the passages involved and why the specific relationship was suggested.

Suggestions are never written into dot files. Accepting one means the author adds the relationship or link, which then becomes ordinary authored information.

### 10.5 Investigation-level discovery

Two investigations may share a deeper question despite different vocabulary.

Comparing their names and purposes alongside constituent dots can reveal that connection. Averaging all content into one undifferentiated collection may hide a small but important common issue.

### 10.6 Computation and evaluation

Semantic results can be cached and refreshed when relevant material changes. Expensive analysis never runs in a hook or slows a commit.

Useful evaluation asks whether the system:

- Recovers forgotten relevant writing.
- Helps resume open investigations.
- Explains suggestions convincingly.
- Avoids repeatedly surfacing dismissed material.
- Preserves distinctions between subject similarity and reasoning.

An attractive cluster picture alone is not validation. Dimensionality reduction can create misleading apparent separations.

## 11. The authoring network

### 11.1 Local discovery

The network is the author-facing discovery use of the index. It helps the writer notice related dots and inspect their context.

The lexical workflow starts with an edited dot:

1. Look for unlinked mentions in newly added text.
2. For a new dot, also look for older dots that mention it.
3. Inspect neighbours of caught dots: relationships, backlinks and co-revisions.
4. Show relevant context and findings.
5. Keep a short output during authoring, with fuller exploration on demand.

For example, a dot mentioning attention might surface an unlinked attention dot, then its connection to direction and a shared revision involving phones.

### 11.2 Widening scopes

The network searches:

1. Same folder.
2. All dots.
3. Note sources and other notes responding to the same source.

These scopes prioritise likely context. They do not mean a weak same-folder match outranks every cross-folder connection.

Shared sources can connect notes without shared words.

### 11.3 Depth and repetition

The network uses a two-step neighbourhood. It is shown by `bun dot network`, by the CLI’s commit commands before committing and by the `post-commit` hook after a plain `git commit`.

That is a bounded local exploration design, not a claim that deeper connections are meaningless.

Checking added text reduces repetition but does not guarantee a mention never reappears after another edit. It can also miss older text whose relevance changes later. Remembering dismissed suggestions needs stored feedback (§19).

### 11.4 Authoring versus publishing

Suggestions appear only in authoring tools and are never published. Accepted connections are ordinary relationships and links and are public like everything else in the repository. Review indicators are public (§8.6).

The network can show how long since a dot was revisited as context, but that age does not establish a quality problem.

## 12. Visual navigation

### 12.1 Focused exploration

The main visual task is to open around a dot or question and understand:

- What it develops.
- What developed from it.
- What it assumes.
- What remains unresolved.
- What relevant material is not yet connected.

Selecting a node should allow reading without losing the map context. Expanding a branch should preserve orientation.

Focused navigation benefits from readable titles, excerpts and meaningful state. Small marks can still serve an overview at a different scale.

### 12.2 Overview and focus

| Scale | Purpose |
| --- | --- |
| Overview | Locate a topic or investigation |
| Focus | Understand and continue a line of thought |

An overview can aggregate by subject or inquiry. It need not give every dot equal visual prominence.

An investigation can show branching and convergence rather than forcing a linear list.

### 12.3 Relationship views

Different views answer different questions:

| View | Primary information |
| --- | --- |
| Related material | References and contextual neighbours |
| Development | Continues relationships |
| Dependencies | Assumes relationships |
| Current structure | Present explanations and investigations |
| Development history | Earlier versions and structural changes |
| Attention | Open questions and findings |
| Suggestions | Generated candidates, kept distinguishable from authored relationships, in authoring tools only |

Displaying every relationship identically would discard the information the three types provide.

Shared revision history remains “changed together”, not ancestry or dependency.

### 12.4 Unfinished work

The map can distinguish:

- An open question.
- A changed assumption awaiting review.
- A potentially relevant continuation.
- A dormant investigation.
- A suggested connection.
- A consolidation with expandable sources.

It does not treat every leaf as unfinished or every isolated dot as a task.

There is no single progress percentage for an investigation.

### 12.5 Navigation actions

Useful actions include tracing predecessors, following continuations, inspecting dependencies, expanding a branch, opening a question for writing and comparing a changed foundation.

These describe navigation needs rather than final button names or gestures.

### 12.6 Deferred field view

A field of dots remains an alternative view. Its design constraint is stable positions derived from `born` and id, so adding new dots does not move old ones.

Earlier field controls included revealing links on hover or selection and an all-links toggle. Co-revisions would remain separate from authored relationships.

The field is not the chosen solution for focused tracing. A time-based position does not make line length a measurement of how long ideas took to connect.

## 13. Pages and feeds

### 13.1 Routes

| Route | Content |
| --- | --- |
| `/` | Featured recent revision, the groups of dots and recent moments |
| `/<id>` | Current dot, metadata, development history, relationships |
| `/<id>/<path>` | An asset in the dot’s bundle |
| `/-/timeline` | Meaningful moments, newest first, grouped by month |
| `/-/moment/<sha>` | One moment’s reason and affected dots |
| `/-/search` | Structured search |
| `/feed.xml` | RSS |

No site address other than a dot page starts with something that could be an id: the homepage has no first segment, pages live under `/-/`, files such as `feed.xml` contain a `.` and Next.js serves its own files under `/_next/`. An id is never empty, never `-`, never starts with `_` and never contains `.`, so no dot can ever collide with a page, including pages added later (VERSION_CONTROL.md H2). Generated icons and social images are served without an extension (`/icon`), so site-wide ones are static files such as `icon.svg`, and nothing but a dot’s assets is served under `/<id>/`. GitLab uses `/-/` for the same purpose. Future pages, such as a graph, investigations or a plain index, go under `/-/`.

### 13.2 Homepage

The homepage opens on the groups of dots, and the dots in none on their own, drawn as stacks or as a timeline, under a line saying how many dots there are, how many investigations and how many have a finding. Under them the most recent revise moment is featured in detail, with old and new wording and reason, and recent moments of all editorial kinds follow. The drawings come first because a first visit should meet the writing's shape before any of its words (decided 2026-12-12, from the mock-up the author had seen); what each drawing is made of is in §13.7.

A group is a dot and every dot that continues it, at any depth. One starts at each investigation’s starting dot (§4.2) and at each dot that continues no dot, so every dot is in one. `continues` alone makes a group, and an investigation only names one: its group is headed by its name, and the others have no heading. A group of one with no name is a dot on its own, and those are gathered after the rest. Two lines that share a dot stay two groups, each listing it: joining everything linked would in time put most dots in one.

All dots have one order: each comes after every dot it continues, and of those that could come next, the earliest born, then the first by id. A group lists its dots in that order, so its starting dot is first and two dots stand the same way round wherever both appear. Groups are listed with the most recently changed first: the one holding a dot of the latest moment, by its place in history rather than its date, then by starting dot’s id. Groups inside another, and the dots on their own, are ordered the same way.

A switch chooses how the groups are drawn, and changes nothing else.

- **Stacks**, shown first. A group is its heading, if it has one, over a tree of its dots, each dot a pile of blocks, one for each of its versions (§13.7). A dot hangs from the first, in the order of dots, of the dots it continues in the group, with a line to it, so a fork is a split and the starting dot is the root. Where a dot continues more than one dot, it hangs from one and its caption says the others ("also continues …"). A group inside another hangs, under its name, from the dot its starting dot continues. At phone width a fork of three or more dots, or one with a dot below any of them, stands in a column under its parent, with a line down its left side; other forks stay side by side. A tree wider than the screen scrolls sideways within itself, never the page. From the keyboard each dot is one tab stop, and pointing at or focusing a dot lights what it continues and what continues it and quiets the rest. Pointing at one block of a pile names that version under the dot, and pressing it opens the dot at that version. "To re-check" in the line above is a switch: chosen, it quiets every dot but those with a finding and those whose change caused one.
- **Timeline.** Each dot is a row with its life drawn over true dates, a tick for each version, and a line down to each dot that continues it. A row opens into its versions as flat sheets, each joined to its day. A date on the axis can be dragged or played to see the dots as they stood then; the line ends on the day of the latest moment, never today (§20.1). It is a view of the homepage, not the moments page at `/-/timeline` (§13.4).

A group that is started by a member of another is shown inside it, under the narrowest group holding its starting dot, where the narrowest is the one with the fewest members, and the dots of the inner one are not repeated in the outer. A dot is drawn in full once, under the narrowest group holding it (the first on the page if two are as narrow), and empty wherever else it is listed. So each group still shows exactly its dots, those of one inside it included.

The homepage is one of the surfaces that show findings (§8.6). Under a dot drawn in full, its caption says which dot it relies on has changed, and the page says how many dots have a finding that is counted. A replay of the timeline draws a finding from the day it began and only while it is outstanding: findings are derived at `HEAD`, so one that was put right earlier is not there to draw.

A revise moment can be a clarification or expansion as well as a changed position. Its framing must not claim a reversal the data does not establish.

Alternative entry points remain deferred:

- A field of dots.
- A snapshot of held positions, open questions and abandoned positions.
- A historical-search question.
- An on-this-day view, which would need refreshing as the date changes.

### 13.3 Dot page

A dot page brings together:

- Current content and assets.
- The investigations it is in (§4.2), and the name it gives one if it starts one.
- Kind and status, with abandoned dots clearly marked.
- Optional confidence.
- Born and last-revisited dates.
- Meaningful history and reasons.
- Relationships: what it continues and assumes, with any quoted passages; what continues, assumes and references it; links in its body.
- Review indicators (§8.6).

Historical source is shown as diffs. Rendering older MDX as executable pages is not part of the design.

The page is a stage of fixed places (§13.7): the dot's versions as a pile of blocks on the left, the writing in the middle and the dots around it on the right, so nothing moves when what is in them changes. The writing, the relationships and the history as plain lists are in the page as the build renders them, whatever script does. Drawings and their movement may need JavaScript: readers without it are too few to design for. From the keyboard each version of a dot can be reached on its page, with the arrow keys or by tabbing to its block, and a version can be linked to as `/<id>#at-<first seven of its commit>`.

### 13.4 Timeline and moment pages

A moment is displayed once with its date, shared reason, affected dots, field transitions, source changes, changed assets and any dependencies checked or deferred.

A dot’s history is the subset of moments including it. Multi-dot changes can show what changed together without implying an unrecorded relationship.

Changes such as confidence removal keep their actual meaning rather than disappearing.

Ids of dots taken off the site (§2.7) are shown as plain text, without links. A moment's page shows nothing else of such a dot, neither its fields nor its words: the site no longer says what it said. The timeline lists moments by the time each was committed, newest first, a month at a time, because the chain's order is not always the clock's.

### 13.5 RSS

RSS carries every moment: new dots, revisions (including relationship changes) and revisits (including dependency checks). Consolidations and merges are new dots, so they appear too.

| Item part | Value |
| --- | --- |
| GUID | Commit SHA |
| Link | `/-/moment/<sha>` |
| Publication date | Commit time |
| Title | New, Revised or Revisited with the relevant dot titles, as they are at `HEAD`: a moment holds no titles, and a reader meets the dot under the title it has now |
| Content | Reason, field changes and diff using `<del>` / `<ins>` |

The feed holds the latest 50 moments; the timeline keeps the rest. This limit is not final.

Feed generation uses build-time history. Rewriting published commits could make old developments appear new to readers; branch protection prevents this and existing moments do not change as commits are added (VERSION_CONTROL.md T8).

### 13.6 Look

Decided 2026-12-12, from the mock-ups the author reacted to (all kept in `~/Documents/dot-design/`, outside the repository). The site is white and has no dark theme: the page declares `color-scheme: light` and reads no `prefers-color-scheme`, so one look is designed and checked. Monochrome, drafting-sharp, hairlines, serif headings with small monospace labels; no dot or circle motif.

| Token | Value | Use |
| --- | --- | --- |
| Ground | `#fff` | Every page |
| Ink | `#000` | Headings, a dot's title, what is pointed at |
| Mid | `#5c5c5c` | Running secondary text |
| Soft | `#6b6b6b` | Connectors of a group's tree, unsettled edges |
| Line | `#bdbdbd` | Hairlines under stacks, outlines of what is not drawn in full |
| Faint | `#767676` | Captions, dates, what is quiet |
| Rule | `#e4e4e4` | Separators |

Ink, Mid, Soft and Faint are the colours of text, and each is at least 4.5:1 on Ground (WCAG AA); Faint is the lowest at 4.54:1, so nothing lighter is ever text. Line and Rule are for hairlines and outlines, which carry no words. A test reads the tokens from `src/app/globals.css`, checks the ratios, and checks this table says the same.

Type is two families served from the repository (`src/fonts/`, latin only, beside their licences), so no build fetches them: Newsreader (400 and italic 400) for writing, titles and captions, and Geist Mono (400, 500) for labels, dates and controls. Mono labels are 12px with 0.02em tracking, the small caps kind at 10.5px with 0.08em. Titles of dots in a group are 17px serif (15px at phone width), an investigation's name 27px (19px when nested, 20px at phone width) and a dot page's title 38px. Lines are 1px. The page is at most 1120px wide, with a gutter of at least 20px, except a dot's own page, which is at most 1280px because its stage holds three columns, and a stack in a group's tree is 176px wide (100px at phone width). Motion is mostly for what shows a dot changing, with a few soft touches besides (see Motion below), and is off under `prefers-reduced-motion`.

### 13.7 The drawings

Decided 2026-12-12, from the mock-ups the author reacted to (`~/Documents/dot-design/`, outside the repository). Every drawing is monochrome, in the tokens of §13.6, and says something that words could not say as quickly: how long a dot's history is, what it changed and when.

- **A version is a block, a dot a pile.** One block for each moment that names the dot, the newest on top, its right side hatched. A dot let go has dashed outlines. The top of a block is a one-bit picture of the version's words: each phrase is a tile as large as the phrase is long, holding one solid, in an ordered dither whose pixels stay square on the tilted face. A phrase added, cut or rewritten changes the picture where it stands. The picture is a pure function of the dot's id and the version's words (`src/lib/site/cover.ts`), so the server draws it into the page as a PNG and the browser draws the same one again where it needs the pixels. A dot may instead give a picture for any of its versions, and that version's block then carries the picture, dithered by the same rules (§13.8).
- **A version's name is the first paragraph of its reason**, and the paragraphs after it are its note. A moment keeps the reason and not its commit's subject line (VERSION_CONTROL.md §10), so the subject is not on the site. A first version with no reason is "First written", and a revisit with none "Looked at again". The words of each version are rebuilt from the diffs of the moments that name the dot: those that changed no words leave the words before them, and the last version's words are the dot's words at `HEAD`.
- **A dot's own page.** The pile rests closed. Resting on a block opens it by the time between its versions, with the stretches named; with an older version in hand it stays open, and reaching back into it gathers it up again, so it is easy to leaf through (the wheel and the arrow keys step through it, `Escape` goes back to the newest). The version in hand is read in the middle: its words with what it changed marked, struck for what was cut and underlined for what was added, and the new words come off the block into place. Newer versions than the one in hand are outlines. The writing is the build's own rendering until a version is chosen; a chosen version, the newest included, is read as the source it was written in, because only the current writing is ever drawn as it was built (§13.3). A dot that assumes or is assumed by another shows it on the right as a block with how the link stands; resting on one reads that dot's words in the middle, with what changed in it since this dot last looked marked. Where a dot continues, is continued by, or is mentioned by another, the plain lists under the stage say so, with any passages quoted.
- **Motion** shows a dot changing: a block sliding out, a pile opening, words arriving, a link that has moved settling once. It is paced for response first: everything starts at once and lands softly (a slow start reads as lag), a hover is answered within a frame or two and settles in under half a second, a page comes up in 320 ms, and a thing coming back is a little slower than the same thing going out. Every duration is a token in `globals.css` (`--t-fast`, `--t-fade`, `--t-move`, `--t-leave`, `--t-page`, `--t-nudge`) and every scripted timing is in `moving/pace.ts`; `tests/site/pace.test.ts` keeps the two equal, keeps drawings from setting a duration of their own, and checks the flight is home before the old words close up. Only `transform` and `opacity` move things (and the two layout exceptions, a sheet opening and a struck word closing up, whose cost is a few boxes); colours, lines and strokes ease by default from one rule in `globals.css`. A page enters by a sheet of its own white lifting away (`.page::before`), not by fading or lifting the page and not by a view transition: measured in WebKit, a view transition froze the front page for about 100 ms at each click and animating the page itself cost 30 ms, where the flat sheet costs nothing. Nothing animates a crowd (no stagger over the 40 dots). It is all off under `prefers-reduced-motion`, and the words are on the page whether or not the animation ran.
- **Size.** A cover is about a kilobyte, and Next.js sends the server's markup twice, once as HTML and once to hydrate from, so a homepage grows by a few kilobytes for each version of each dot (about 164 kB compressed for 39 dots and 111 versions). If it becomes heavy, the covers can be served as files under `/-/`. A cover made from a picture weighs the same, 0.6 to 1.1 kB by look, because the stored file is read by the build and never sent to the browser (§13.8).

### 13.8 Covers from pictures

Decided 2026-12-12, from trials on one photograph, a dusk skyline, drawn on the tilted face of §13.7 and measured; the trial pictures are in Claude's scratch folder, outside the repository. Which parts are the author's choice and which were taken by default is in REVIEW.md, "Decided on 2026-12-12, covers from pictures". It is built in ROADMAP.md Step 8.4; until then every cover is drawn from words.

**What a cover is.** The top of a version's block (§13.7) is by default a picture of the version's words. A dot may give a picture instead, and that version's block then carries it, dithered by the same rules as the words' picture: in the ink token, on the tilted face, with pixels that stay square on the screen. Each version has its own cover, because the cover is a file in that version's own tree: a dot can start with the picture of its words, gain a photograph in its third version, change it in its fifth and give it up in its seventh, and its pile shows each as it was. A version with no picture is drawn from its words, so the cover every dot has today is the default. A photograph does not follow the writing as the words' picture does, where a phrase added, cut or rewritten changes the picture where it stands (§13.7): a dot with one trades that for the photograph. The picture is shown only on the block, tilted. It is not shown flat anywhere, which the author decided against.

**Where it lives.** In the repository and nowhere else. The picture is the bundle's `cover.webp` (§2.6), served as any asset is, and how to draw it is the `cover` key (§2.2). There is no image host, storage bucket or CDN, no service the site depends on, and the build makes no request: it reads files, as it does for the fonts (§13.6). The only time anything reaches out is when the author runs the command that brings a picture in.

**What is stored.** One small file, never the original. It is a WebP, which the author chose for its size; square, 160 by 160 pixels; in colour; and lossy at quality 80, which was 2.6 kB on the trial (1.9 kB in grey). The largest cover is 116 pixels across, so 160 leaves pixels to spare. The original is not kept: a full photograph would stay in the public history for ever and may not be the author's to republish. Colour is kept although the default looks are monochrome, so that a later look can use it, because a picture brought in from a path on the author's machine cannot be fetched again. `from` records an address for credit and never a path, which would name the author's folders, and the build never fetches it.

**Looks.** A look is a pure function of the stored picture's pixels, the size, the look and the accent, and of nothing else, so a cover is the same on every machine and in every build. Tones are stretched before any look is applied: the 2nd to the 98th percentile of the picture becomes the full range, then contrast is raised by a fifth, so that a flat picture does not come out grey. Both numbers are fixed.

| Look | What it is | A cover's weight, and where it holds |
| --- | --- | --- |
| `dither-8` | Ordered dither with the 8×8 pattern the words' picture already uses. The default the command offers. | 0.8 kB; holds at every size |
| `dither-4` | The same with a 4×4 pattern: coarser and more graphic. | 0.8 kB; holds at every size |
| `halftone` | Round dots on a grid that follows the edges of the block, each dot's area equal to the darkness there: a printed photograph. About 14 dots across, so a cell of the block's side over 14 pixels. Where the cell would be under 6 pixels, which is any cover narrower than 84, it is drawn as `dither-8`, because at 34 pixels a dot is two or three pixels and only noise. It suits pictures with many mid-tones: a dark one comes out black with white holes. | 0.7 kB; falls back below 84 pixels |
| `hatching` | Lines along one edge of the face, thick where dark: an engraving, like the hatched sides of the blocks. | 0.9 kB; holds at 34 pixels |
| `threshold` | Black or white with no dither: a posterised silhouette, for pictures of strong light and dark. | 0.6 kB; holds at every size |

Left out, each tried on the trial picture: random grain, which is noisy beside the other covers; error diffusion, which is the finest but chaotic, since a change in the stored picture too small to see moved 13% of a cover's pixels where the other looks move under 1%, so any re-encoding would change it; and a colour for each pixel or colour channel, which came out dark and dull at nearly six times the weight (5.1 kB against 0.9), or garish.

**The accent.** A cover is monochrome unless it has an `accent`, which adds a second ink: the darkest tones stay in the ink token and the middle tones take the accent, so the cover prints in two colours, on the trial black and the sky's orange, for 1.1 kB. Colour is for the few pictures it suits. The command suggests an accent taken from the picture and the author may type another. It is the one colour on the site that is data and not a token (§13.6): that is allowed because it sets no text, as Line and Rule do not, and a faint accent on white is decoration, never something to read. An abandoned dot's cover is paler as now, the accent included.

**Bringing a picture in.** One command, `bun dot revise <id> --cover <path-or-address>` (§18.2), run when the author is writing and before the push. Nothing of it happens in a build.

1. It reads the picture from a path on the machine or from an `http` or `https` address, and from nothing else. It refuses what is over 25 MB or is not an image.
2. It turns the picture upright by its own orientation, crops it to a square about its middle (`--focus` moves the middle) and shrinks it to 160 pixels. `--invert` and `--contrast` change its tones, and what they change is stored, not asked for again.
3. It draws every look and shows the author a menu to choose from before anything is saved: in the terminal, a table of each look's weight (the bytes one cover adds to a page, at 116 pixels), with and without the suggested accent, and the size of the stored file; and a contact sheet, one picture with every look drawn on the real tilted face at each of the three sizes the site uses, which it opens in the system's viewer. The author chooses. With `--look`, and `--accent` if wanted, it does not ask; without a terminal `--look` is required.
4. It writes `cover.webp` into the bundle, turning a dot written as a file into a folder in the same commit, sets `cover` in the frontmatter with `from` when the picture came from an address, and checks the result with the check `bun dot check` runs.
5. It commits a `revise:` with the author's reason, asked for as always (R4). A cover change is a revision, so it is a moment and a version like any other.

`bun dot revise <id> --look <look>` alone changes only how the stored picture is drawn, with the same menu, and `--cover none` gives a cover up by removing the file and the key. Nothing is committed if the check fails. A picture address or a path typed into the frontmatter by hand has nowhere to go: the schema's only address is `from`, for credit, and `cover` holds no picture, so the check refuses anything else and the picture can come in only by this command.

**What the build does.** For every version of every dot whose tree has `cover.webp`, it reads the blob by its SHA through the object reader (VERSION_CONTROL.md §16), decodes it with `sharp`, which becomes a dependency of the build pinned in `bun.lock`, draws it at each size the pages use and puts the result in the page as a PNG (§13.7). Results are cached under `.next/cache/dot/` by the blob's SHA, the look, the accent, the size and whether the dot is abandoned, with the version of the drawing code in the key (§15.4). In development the newest version's file is read from the working tree. The browser never decodes a picture: where the stage redraws a cover from the words (§13.7), a picture cover reaches it as the pixels the server drew.

**Why lossy is safe here.** Two decoders can turn the same lossy WebP into pixels that differ by a little, and a cover must be the same in every build. So the picture is decoded only in the build, with `sharp` pinned, and a test decodes a small fixed WebP and expects fixed pixels, which makes a new decoder fail a test instead of moving a page's pixels. Lossless is the fallback if a decoder ever disagrees: at 160 pixels it is 10.6 kB in grey and 26.6 kB in colour, about half a PNG, and five to ten times a lossy file. Measured on the trial picture, a lossy file moves under 1% of a cover's pixels from what the original gives, single dots sitting at a threshold that no one can see, and the encoder gave the same bytes twice on one machine.

**Findings.** Changing a cover never raises a finding (VERSION_CONTROL.md §11.2). A dependant relies on an argument, and a new picture says nothing about it. Without this, every `revise --cover` would raise a finding on each dot that assumes the one it was run on, asking its author to re-check an argument that had not changed.

**The content rule.** `cover` and `cover.webp` go together: a dot has the key exactly when its bundle has the file. The file is a valid WebP, square, at most 256 pixels across and at most 16 kB. It is judged from its header and not by decoding it, so the check stays fast. It will be a numbered content rule when it is built (§15.3).

**What it weighs, measured on the trial picture.** The stored file at 160 pixels, in colour and then in grey:

| Format | Size |
| --- | --- |
| WebP, lossy, quality 70 | 1.9 kB, 1.4 kB |
| WebP, lossy, quality 80 (chosen) | 2.6 kB, 1.9 kB |
| WebP, lossy, quality 90 | 4.1 kB, 3.2 kB |
| WebP, lossless | 26.6 kB, 10.6 kB |
| PNG | 51 kB, 21 kB |

The weight of each cover in the page is in the table of looks. The words' picture is about 1 kB, so a picture cover does not change what a homepage weighs.

**Not yet decided.** A picture has no tile for a phrase, so where the words come off the block on a dot's page (§13.7), they leave from the whole face: to be tried when it is built. Halftone and hatching have been seen on one dark picture only, so a picture with more mid-tones, the direction hatching runs in and how it looks at the smallest size are to be looked at when it is built. These and the rest are in §19.

## 14. Engine and compilation

### 14.1 Stack

| Layer | Design |
| --- | --- |
| Framework | Next.js 16 on Vercel |
| Rendering | Every page prerendered at build time, and only the search function runs on request (§16.1); Cache Components off |
| Content | `@mdx-js/mdx` 3, compiling bodies that `parse` has split from their frontmatter |
| UI | Custom |
| Validation | Zod 4 |
| Frontmatter | `yaml` 2 with the YAML 1.2 core schema, only through `parse` (VERSION_CONTROL.md §5) |
| Content format | MDX with restricted computation |

Cache Components is off. With it on, Next.js 16.4 required every dynamic route to prerender at least one page, so a site with no dots could not build, and an unknown id was rendered on request and answered `200` before it answered `404`; 16.5 refuses `dynamicParams` outright (VERSION_CONTROL.md §19). Pages here come from history at build time and never from the request (§16.2), so no page needs request-time rendering. Dynamic routes set `dynamicParams = false`, so an unknown address is a `404` without running any code.

Whatever compiles MDX must meet three requirements:

1. Frontmatter comes from `parse` and is validated with the schema in §14.2. Nothing else parses or reinterprets it.
2. A dot’s id is its file or bundle name and its URL is `/<id>` whatever folder it is in.
3. Dates such as “last revisited” come from `history.json` by id. No hook in the MDX layer, such as a last-modified plugin, is used. Pages read `history.json` and each moment’s diffs only through `site().history()` and `site().diffs(sha)`, which are `readHistory` and `readDiffs` beside the writer, so the shape is the one type the writer uses and no page spells a file name. A reading by other readers than the running code’s is refused plainly.

Bodies are therefore compiled with `@mdx-js/mdx` directly. `parse` splits off the frontmatter, and the dot page finds the dot by id and compiles its body at build time. fumadocs-mdx was the first choice but fails requirement 1: its loader reads every file’s frontmatter with its own parser before any setting applies, and that parser accepts files `parse` rejects, such as one with a custom YAML tag or a leading byte-order mark (VERSION_CONTROL.md §19). The content rules in §2.6 are checked by reading each body once, apart from compiling it (C2, C3 in §15.3), so that the check finds what the compiler would, quickly, and keeps the result by the text’s SHA (VERSION_CONTROL.md §13). A remark plugin on the compiler’s syntax tree does the one thing the rules only check, and resolves a bundle’s relative asset paths to `/<id>/<path>`.

### 14.2 Content schema

```ts
import { z } from "zod";

import { ID } from "@/lib/history/text";

const MARK = /[\p{L}\p{N}\p{P}\p{S}]/u; // something to see
const UNSEEN = /[\p{Cc}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u; // drawn as nothing, or breaks a line
const SPELLING = /[\p{Join_Control}\p{Variation_Selector}\p{Emoji_Component}]/gu; // what text may hold of those
const SPACE = /\s/u;

const seen = (value: string) => [...value].some((c) => MARK.test(c) && !UNSEEN.test(c));
const hides = (value: string) => UNSEEN.test(value.replace(SPELLING, ""));

const id = z.string().regex(ID); // the id pattern (VERSION_CONTROL.md §5)
const date = z.iso.date(); // "YYYY-MM-DD"; a string under YAML 1.2 core
// Text a page shows: one line with something in it to see.
const text = z
  .string()
  .refine(seen, { abort: true, params: { says: "is blank" } })
  .refine((value) => !hides(value), { params: { says: "has a line break or a character that does not show" } });
// Looked at as written first: `z.url` trims before it judges.
const address = z
  .string()
  .refine((value) => !(SPACE.test(value) || UNSEEN.test(value)), { abort: true, params: { says: "has a space or a character that does not show" } })
  .pipe(z.url({ protocol: /^https?$/u }));
const confidence = z.number().int().min(0).max(100).optional();
const hex = z.string().regex(/^#[0-9a-f]{6}$/u); // one spelling for each colour
// How a dot's cover picture is drawn (§13.8). The picture is its `cover.webp`.
const cover = z
  .strictObject({
    look: z.enum(["dither-8", "dither-4", "halftone", "hatching", "threshold"]),
    accent: hex.optional(),
    from: address.optional(), // where the picture came from, for credit: never fetched
  })
  .optional();
const quote = z.string().min(1);
const edge = z.union([
  id,
  z.strictObject({ id, quote: z.union([quote, z.array(quote).min(1)]).optional() }),
]);

const base = {
  title: text,
  born: date,
  investigates: text.optional(), // the name of an investigation (§4.2)
  continues: z.array(edge).optional(),
  assumes: z.array(edge).optional(),
  cover,
};

export const frontmatter = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("thought"),
    confidence,
    status: z.enum(["held", "abandoned"]).default("held"),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("question"),
    status: z.enum(["open", "resolved", "abandoned"]).default("open"),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("note"),
    confidence,
    status: z.enum(["held", "abandoned"]).default("held"),
    source: z.strictObject({ title: text, url: address.optional() }),
  }),
]);
```

The schema validates `parse(b).frontmatter` for every dot at `HEAD` (C1, §15.3) and in the working tree during development. Text a page shows is one visible line (§2.2), and the id pattern is the one history uses, so the two can never disagree. A source's URL is a web address, `http` or `https`, because the page links to it: Zod's `z.url()` alone accepts `javascript:`, which would run code (VERSION_CONTROL.md §19), and it trims the text it is given, so the address is looked at as written first. History depends only on `parse`, relationships and `status` (VERSION_CONTROL.md §18), so the rest of the schema can change, with current dots migrated in the same commit. Relationship shapes must stay as VERSION_CONTROL.md §5 defines them.

The `cover` key is read only by the pages and the content check. History depends on `parse`, relationships and `status` alone, so adding the key changes no reading of history. That a dot has `cover` exactly when it has `cover.webp` is a content rule on the bundle (§15.3), since the schema sees frontmatter and not files.

### 14.3 Compiler and historical content

`@mdx-js/mdx` is the compiler. A faster one, such as satteri, is considered only if compilation is measured to be a bottleneck.

Preserving historical source does not require recompiling historical components. Current component compatibility still needs deliberate maintenance.

## 15. Build pipeline

### 15.1 Content build

1. **Guard:** require complete, SHA-1 Git history (VERSION_CONTROL.md §12.1).
2. **History:** fold every commit, check every rule and extract moments, versions and findings (VERSION_CONTROL.md §8, §10–12).
3. **Content:** validate frontmatter at `HEAD` with the schema, check every body for broken addresses and disallowed MDX (C2, C3) and write what pages read: each dot as `parse` read it and each file of a bundle as committed. Bodies are compiled when their pages are built, from that.
4. **Index:** resolve links, backlinks, relationships and searchable and historical content. For pages it is `content/index.json`: each dot's frontmatter, files and the dots its body links to, from which a page reads the relations in both directions.
5. **Render:** build pages, assets, RSS and the search function and print the findings summary.

Local development checks committed history and previews working-tree dots as described in VERSION_CONTROL.md §15.3. Preview and the CLI read the working tree the same way (VERSION_CONTROL.md §5): the files Git would stage, laid out by the same file and bundle definitions as the history check. Layout errors are reported before any draft page is resolved.

### 15.2 Relationship and review analysis

Relationship resolution and review analysis are part of the history step. They are deterministic and need no separate job, cache or reconciliation.

Generated suggestions are a separate, optional step with their own cache. If it fails, the build reports the failure and carries on.

### 15.3 Integrity checks

The content build rejects:

- Incomplete Git history.
- Any commit that breaks VERSION_CONTROL.md §6–8 after overrides are applied: invalid trees, rejected or invalid editorial messages, dots appearing outside `dot` commits or disappearing, editorial commits touching other files and invalid review trailers.
- An invalid overrides file (VERSION_CONTROL.md H1).
- Site routes whose first path segment could be an id (VERSION_CONTROL.md H2).
- A dot at `HEAD` that breaks a content rule.

The content rules apply to the dots at `HEAD`. Like the rules in VERSION_CONTROL.md, each failure is a record naming its rule:

- **C1.** Every dot's frontmatter satisfies the schema (§14.2).
- **C2.** Every address in a body that could be a dot's names something that exists at `HEAD`. One whose first path segment is an id names a dot at `HEAD`, and when a path follows, a file in that dot's bundle other than `index.mdx`. A relative address names a file in the bundle of the dot it is written in, so a dot that is a single file has none. By H2 no other address can look like that, so a link to another site, to a page under `/-/`, to a file such as `/feed.xml` or to a place in the same page is not checked. Addresses are those of Markdown links, images and definitions, and the `src` and `href` of an element or component, written in quotes or in braces as a string or a template with nothing computed in it. An `src` or `href` that holds anything else breaks C3, because nothing could check or rewrite it.
- **C3.** Every body is MDX that keeps the content rules in §2.6: no imports, exports or computation, props that are plain data, no HTML elements and only the components the site has. A body that is not valid MDX breaks it too, so that the check finds what the compiler would.

A cover will be a further content rule, numbered when it is built (ROADMAP.md Step 8.4): a dot's frontmatter has `cover` exactly when its bundle has `cover.webp`, and that file is a WebP, square, at most 256 pixels across and at most 16 kB, read from its header (§13.8).

Findings never fail the build (§8.5).

### 15.4 Cache correctness

Incremental processing must give the result of a complete analysis.

The history caches are keyed by object SHA and parser version (VERSION_CONTROL.md §13). Findings are not cached; they are recomputed from history on every build. Cache keys for generated analysis must cover its inputs, detection rules and model versions (§19).

## 16. Deployment and refresh

### 16.1 Hosting

The repository is public. Pushed content and commit history are accessible whatever the site displays.

Vercel builds and serves the site on pushes to `main` and builds previews of other branches with the same checks. Pages are prerendered except for the search function.

Everything the site shows is in the repository. Fonts (§13.6), a dot's images and its cover picture (§13.8) are files, so there is no image host, storage bucket or CDN to set up, and a build makes no request to any other service.

The deployment configuration provides:

- Complete Git history (VERSION_CONTROL.md §15).
- History caching under `.next/cache/dot/`.
- A search index bundled with the function.
- No request-time Git access.

The build fails if history is incomplete. Getting full history on Vercel and its fallback are described in VERSION_CONTROL.md §15.2; both were confirmed on preview deployments (VERSION_CONTROL.md §19).

### 16.2 Refresh between pushes

Pages never depend on the current date (§8.3, §8.6), so they stay correct until the next push.

Time-based attention, such as deferral dates, is evaluated by local tools when they run. A scheduled job would only be needed for reminders during quiet periods when no tool runs, which is open (§19). GitHub Actions supports schedules, but its restrictions, including inactivity behaviour for public repositories, need checking if it is used.

### 16.3 Audience

Writer-only display does not mean private storage. Anything committed to a public repository can be read even if the website omits it.

Everything derived from the repository, including relationships, review decisions and findings, is therefore public and the site may show it. Generated suggestions are produced by authoring tools and are not published.

There is no authentication, private storage or access control.

## 17. Performance

### 17.1 History processing

The main scaling constraint is how Git is read: one repository-wide pass and incremental ranges, never a process per file or commit.

Synthetic measurements of the earlier `git log` approach, with about 3,650 dots and 12,000 commits:

| Approach | Reported time |
| --- | --- |
| One Git log per file | About 27 minutes, extrapolated from 221 seconds over 500 files |
| One repository pass with diffs | 2.0 seconds |
| Filtered pass before word-diff processing | 0.8 seconds |
| Dot-tagged pass with word diffs | 3.3 seconds |
| Incremental last 20 commits | 0.04 seconds |

They show what to avoid, not what the current design costs.

The object reads of the current design were measured on the same scale (VERSION_CONTROL.md §19). Git is not the bottleneck: a full walk took about 1.4 s with dots in folders, and the last 20 commits took 45–70 ms. With every dot directly in `dots/`, the full walk took about 7 s, most of it spent decoding that 160 KB tree in JavaScript at every commit. That harness decoded every tree entry; the reader compares trees on their raw bytes and never decodes an entry that has not changed. Full extraction, with parsing, the fold and caches, was timed in Phase 5 on a synthetic history of the same size (VERSION_CONTROL.md §19): 4.2 s with no caches and every dot in `dots/`, 1.6 s with the dots in folders, and 0.28 s for the whole check with the caches full. The first is paid once, by the first build after the readers change.

### 17.2 Performance constraints

- Do not invoke Git per dot or per commit.
- Compare trees without decoding unchanged entries, so a large `dots/` folder stays cheap.
- Cache history, with a full pass as a valid fallback.
- Do not recompile historical MDX versions.
- Keep commit-time feedback fast: the `post-commit` report should take under a second with warm caches. It gets there by making the check cheaper, never by checking less (VERSION_CONTROL.md §14.2). It takes about a third of a second on that history.
- Keep semantic analysis out of hooks.
- Measure index size before deciding its delivery boundary.
- Measure compilation before changing compilers.

MDX compilation is an expected possible bottleneck, not a measured one.

### 17.3 Scale and persistence

Static delivery fits read-oriented content. File-based storage does not remove the cost of full-history analysis, semantic processing or large graphs.

Binary assets can dominate repository size. Reader-written state such as comments, reactions and view counts would need persistence beyond this design and is not part of it.

## 18. Repository and authoring tools

### 18.1 Layout

| Path | Responsibility |
| --- | --- |
| `dots/` | Dots: `<id>.mdx` files and `<id>/` bundles, in any folders |
| `src/app/` | The homepage, the dot route `[id]/` with its file route `[...path]/`, and `feed.xml` at the top level; every other route under `src/app/-/` |
| `src/components/` | Site UI |
| `src/mdx/` | Components available within content, registered by the name a dot writes them with |
| `src/lib/history/` | `parse`, Git reading, rules, overrides, moments, findings (VERSION_CONTROL.md) |
| `src/lib/content/` | The content schema, the content rules checked at `HEAD` (§14.2, §15.3), the reading of a body they share, the compiler (§14.1) and the groups of dots, investigations among them (§4.2, §13.2) |
| `src/lib/site/` | What pages read: the dots the build exported, or the working tree in development (§15.1), the media type of a bundle's file, and the drawing of a cover from words or from a picture (§13.7, §13.8) |
| `src/lib/authoring/` | What the CLI needs to write: an id proposed from a title, the text of a new dot's file, the checked commit (VERSION_CONTROL.md §14.1) and the picture a cover is made from: reading, cropping and encoding it (§13.8) |
| `src/lib/working-tree.ts` | The working tree, as the CLI and the development preview both read it: the files Git would stage, laid out by the history's own definition of a dot and a bundle (VERSION_CONTROL.md §5) |
| `src/lib/check.ts` | Everything the build rejects, history and content rules together: the one verdict for `bun dot check`, the hooks and the build |
| `src/lib/build.ts`, `src/lib/unshallow.ts` | What the build and the development server do before Next.js starts: complete the history, reach the verdict, write what pages read (VERSION_CONTROL.md §15) |
| `src/lib/index/` | Index construction and query language |
| `scripts/dot.ts`, `scripts/commands/` | Authoring CLI: `dot.ts` reads the command line, opens the repository and gives each command what it works with; one file per command, `check` for the hooks included |
| `scripts/synthetic.ts`, `scripts/timings.ts` | A synthetic repository of the size the author expects, every commit keeping every rule, and the timings taken on it |
| `scripts/network.ts` | Authoring discovery |
| `scripts/build.ts`, `scripts/dev.ts`, `scripts/next.ts` | `build` and `dev` run the history step, then Next.js on the Node `package.json` names; `dev` runs it again whenever `HEAD` moves |
| `.githooks/pre-commit` | Formatting for site code; never touches `dots/` (VERSION_CONTROL.md P5) |
| `.githooks/post-commit` | Rule problems, new findings and hints after each commit; quiet during a rebase |
| `.githooks/post-rewrite` | The same report, once after a rebase |
| `.githooks/pre-push` | Blocks pushes that would fail the build |
| `tests/` | `bun test`: a test for every rule and guarantee, and the test-repository helpers |
| `.github/workflows/check.yml` | CI: `bun run check` on every push |
| `vcs/overrides.json` | Corrections for published commits; absent when there are none |
| `.generated/` | `history.json`, each moment's word diffs and `content/`, the dots as pages read them, written by the build and never committed (VERSION_CONTROL.md §10, §15.3) |
| `.next/cache/dot/` | The history caches, never committed and always safe to delete (VERSION_CONTROL.md §13) |
| `.gitattributes` | LF line endings for dot files |

Paths for graph positions, suggestion feedback and semantic caches are open (§19).

### 18.2 CLI

| Command | Responsibility |
| --- | --- |
| `bun dot new [<title>] [--question \| --note --source <title>] [--continues <id>]` | Create a dot and commit it as `dot:`. It proposes the id from the title, refuses any id ever used and opens the author's editor on the file unless `--body` gives the text. A dot already written but not committed is committed as it is with `--id` |
| `bun dot revise <id>…` | Commit a meaningful revision with a reason, offering `Checked:` for the dot’s findings. It stages the named dots as they are in the working tree, bundles included, and takes `--summary`, `--reason`, `--checked` and `--defer`. For one dot, `--cover <path-or-address>` brings in a cover picture, with `--look`, `--accent`, `--focus`, `--invert` and `--contrast`, and `--cover none` takes it away (§13.8) |
| `bun dot revisit <id>…` | Record an empty revisit, with the same `--checked` and `--defer` |
| `bun dot review [<id>]` | Work through findings, grouped by changed dot or for one dependant: show the change as a word diff since the baseline, then record still holds (`revisit:` with `Checked:`), defer (`Defer:`) or open the dot to revise (`revise:` with `Checked:`), each as a commit of its own. Without a terminal it only shows the changes; `review <id> --checked <target>` records a decision for a finding the dot has |
| `bun dot status [--all]` | Outstanding findings by changed dot, due deferrals, open questions; `--all` also lists findings deferred to a later date and those of abandoned dots |
| `bun dot find <word>…` | Search ids, titles and current text for every word and print ready-to-paste links, with a passage when only the text matches |
| `bun dot network <id>` | Inspect the discovery network |
| `bun dot check [--debug]` | Run the build’s checks locally: the history rules on every commit and the content rules at `HEAD`. `bun run check` runs it, and the hooks run it with `--hook <name>`. `--debug` prints each Git process, what the caches spared and how long each stage took |

Every committing command validates the exact commit before making it (VERSION_CONTROL.md §14.1). Every command takes `--help`, `--debug` and `--today`, and says plainly when it is run outside a Git repository.

The id proposed from a title is its words in lowercase letters and digits, joined by hyphens, without accents or apostrophes, and ends at the last whole word that fits in 40 characters, so that an address stays short. The author may always choose another.

`bun dot status` replaces the earlier `stale` command: it lists what needs attention for a reason, not by age. Last-revisited age remains available as context rather than evidence: each dot page shows it (§13.3), and the full query language of `bun dot find`, after the MVP, can browse by it. An orphan listing can support exploration, but an orphan is not an error.

### 18.3 Authoring flow

The author captures a dot freely, sees relevant material while writing, adds relationships and questions where useful and commits developments with their reasons. Later work extends a branch, consolidates fragments or reviews a changed foundation. Organisation accumulates where useful rather than being mandatory for every dot.

Companion philosophy and introductory material should describe the same model: optional confidence, explicit dependencies, open questions and logical review rather than fading or time-gated content.

### 18.4 Engineering rules

These turn the principles into checks that fail loudly rather than habits that fade.

- **Exact versions.** `bunfig.toml` sets `[install] exact = true` and CI installs with `--frozen-lockfile`. The YAML parser and the `diff` package affect history: they change only deliberately, with `PARSER_VERSION` incremented (VERSION_CONTROL.md §13). ROADMAP.md gives the routine for updates.
- **The history engine stands alone.** Code in `src/lib/history/` imports only its own files and the packages it reads history with: never Next.js, React or anything else in the project. A lint rule enforces it. The CLI, the hooks and the build all use the engine the same way. It also runs on Node, because the site calls `parse` inside Next.js, so `src/lib/history/tsconfig.json` type-checks it against Node's types alone, without Bun's or the browser's, and a test runs `bun dot check`, built for Node, beside Bun on the same history. Importing the `bun` module would bring Bun's types back, so the lint rule rejects it too.
- **Tests repeat anywhere.** The helper that builds test repositories ignores personal and system Git settings and sets its own identity, dates and branch name, with signing and hooks off. Nor does a result depend on a fast machine: the `test` script gives every test 30 s in place of Bun's 5 s, and a test that needs longer says so itself. Tests use `bun test`: plain tests for pure functions and small fixture repositories for anything that reads Git. Seeded random histories, checked commit by commit against what Git itself reports, cover the combinations no one thought to write. No property-testing library.
- **Tests say what they test.** Every rule has a test named after it that rejects, expecting that rule's problem, and one that accepts. Every guarantee and every review outcome (VERSION_CONTROL.md §17, §11.3) has a test named after it that expects something; a guarantee about every history is also checked on seeded random histories. The coverage test reads the ids from the documents and the tests with TypeScript's parser, and checks each.
- **One shape for errors.** Every rule failure is one record: the rule, the commit, the dots involved and the likely fix. One function turns it into text for the CLI, the hooks and the build alike, so their messages cannot drift apart.
- **No prompt without a flag.** Every question the CLI asks can also be answered with a flag, so every command can be tested without a person.
- **A debug switch.** A flag prints how many Git processes ran and how long each stage took.

## 19. Open decisions

The body states what is decided. These areas remain open. None blocks a first E2E implementation.

| Area | Decisions still required | See |
| --- | --- | --- |
| Investigations | Stopping point, lifecycle and dormancy, authored or generated purpose, comparison across investigations | §4.2, §4.4, §10.5 |
| Hypotheticals | Recording provisional acceptance and presenting it | §4.3 |
| Consolidation views | Whether consolidated sources are collapsed or de-emphasised | §5.3 |
| Visual interface | Layout, arrow direction and styles, stability, pinning, zoom and expansion, cycle display, node design, editing from the graph | §12 |
| Further pages | Graph, investigation and index pages under `/-/` | §13.1 |
| Homepage | Featured-revision wording and selection, fallback with no revisions or groups, replaying the timeline to a past date, relation to the graph | §13.2 |
| Alternative entries | Field of dots, belief snapshot, search-led entry, on-this-day view | §12.6, §13.2 |
| Sources | Identity, equivalent URLs, editions, sources without URLs, indexing source text | §2.4 |
| Diff display | Readable diffs of component-heavy content and changed assets | §2.6, §13.4 |
| Bundle images | Plain Markdown images or a component, decided before pages exist; either way relative paths resolve to `/<id>/<path>` | §2.6 |
| Historical search | Indexing every version, duplicate matches, phrase handling, interface wording | §6.8, §9.3 |
| Query language | Phrase grammar, aliases, stemming, any review operators | §9.2 |
| Retrieval and ranking | Lexical and semantic combination, cross-folder relevance, thresholds, evidence, uncertainty | §9.4 |
| Index delivery | Browser or server boundary, after measuring index size | §9.5 |
| Groups | Overlap, hierarchy, naming, ungrouped dots, stable identity, author overrides and where they are stored | §10.3 |
| Suggestions | Acceptance flow, where dismissals are stored, repeat suppression, reopening after changes, thresholds | §10.4, §11.3 |
| Analysis execution | Model, library and provider; local or hosted; cost; cache keys; cadence; evaluation examples | §10.6, §15.4 |
| Network | Depth beyond two steps, ongoing resurfacing, shared engine with the graph | §11.3 |
| Time intentions | Return dates for dots, review intervals, resurfacing open questions, reminders during quiet periods | §8.3, §16.2 |
| Feed | Final item limit | §13.5 |
| Cover pictures | Looks beyond the five, and a colour for each pixel if it is ever wanted; halftone and hatching on pictures other than the trial's; which way hatching runs; where the words come off a picture cover; a lossless setting if a decoder ever disagrees | §13.8 |
| Editor integration | Hints while writing, in an editor or watch mode | §8.7 |
| Performance | Real content, index and graph sizes; compilation and semantic costs; platform limits | §17 |

The build order up to a first release is in [ROADMAP.md](ROADMAP.md). The areas above are better decided with real writing in the repository.

## 20. Limits and excluded approaches

### 20.1 Deliberate limits

Every deliberate limit is listed here once, with the section that defines it. Where that section is in VERSION_CONTROL.md, its rule applies. A gap in what is built so far is not a limit: it is work in the ROADMAP.md phase that closes it.

**Repository and Git**

| Limit | Why | Defined in |
| --- | --- | --- |
| Only SHA-1 repositories. | A version is an object's SHA-1 name. | VERSION_CONTROL.md P3, §16 |
| Only full clones: a shallow clone fails with "incomplete history", and so does any clone that lacks a commit on the chain or an object the build must read. The cache can spare a read, never change a verdict. | Every build re-checks the whole chain, and a missing object cannot be guessed. | VERSION_CONTROL.md §12.1–12.2, §15, T7 |
| Git 2.43 or later to read an empty repository, and 2.45 or later to refuse a partial clone. Older Git fetches what a partial clone lacks: slower, with the same verdict. | `show-ref --exists` and `GIT_NO_LAZY_FETCH` arrived in those versions. | VERSION_CONTROL.md §12.1 |
| Only the first-parent chain counts. A merge commit fails the build, and work reaches `main` by rebasing locally and pushing, never by a squash merge or GitHub's rebase merge. | Squash merges turn editorial messages into rejected ones; GitHub's rebase merge changes every SHA after it was checked. | VERSION_CONTROL.md P2, G1 |
| Published commits are never rewritten. A mistake is corrected with an override, always in a later commit: no commit can override itself. | Rewriting changes identities and obscures provenance. A commit's SHA depends on its files, so the file cannot name its own commit. | VERSION_CONTROL.md P1, §9 |
| The overrides file is UTF-8 JSON with only the keys `commit`, `note` and `message`, no key repeated, nothing nested more deeply than parse allows and every value text. A file that cannot be read as a list applies no entry. | Each entry means exactly what it says: JSON would silently keep the last of two equal keys and ignore an unknown one. | VERSION_CONTROL.md O1 |
| Replace refs are ignored. | They exist only in the clone that made them. | VERSION_CONTROL.md §12.1 |
| Rules are checked on commits. A plain `git commit` is checked just after it is made, and `pre-push` stops it leaving the clone; only the CLI checks a commit before making it, because it makes the commit itself. | A check before `git commit` would have to predict what Git stores, and such predictions were wrong. | VERSION_CONTROL.md principle 1, §14 |
| The report after a commit follows `commit`, `cherry-pick`, `revert` and `rebase`, `rebase --apply` included. A commit made by `git merge` or `git am` is reported after the next commit, or by `pre-push`. | Those commands run other hooks. G1 rejects merge commits anyway, and none of them is part of the workflow. | VERSION_CONTROL.md A8, §14.2 |
| The build cannot check branch protection, merge settings, LF line endings or that no tool rewrites `dots/`. The guarantees that depend on them say so. | They are repository settings and habits, outside any commit. | VERSION_CONTROL.md §4.2, §17 |

**Dots and files**

| Limit | Why | Defined in |
| --- | --- | --- |
| Ids use lowercase ASCII letters, digits and single hyphens, start with a letter and are never `index`. | An id is a URL and must never read as a number, a date, a file or the homepage. | VERSION_CONTROL.md §5 |
| Dots are never renamed or deleted. Renaming removes one id and adds another, which the rules reject. A dot is retired with `status: abandoned`; taking one off the site needs an override, and its id is never reused. | Ids are URLs and relationship targets. | §2.7; VERSION_CONTROL.md G4, G5 and §9.2 |
| A dot is its name, never its content. Moving it keeps the dot; copying its text to a new name makes a new dot. | Names are exact, and nothing guesses identity from matching content. | VERSION_CONTROL.md §12.3 |
| Under `dots/`, only folders and ordinary files: no symlinks, executables or submodules. Paths are UTF-8 and differ by more than the case of the letters A–Z. Names that differ only in the case of other letters, such as `É` and `é`, or in how an accented letter is encoded, are not caught and can still clash on macOS and Windows. | Every checkout on every system sees the same files. Case is compared for A–Z alone so that a Unicode update cannot change a verdict. | VERSION_CONTROL.md W1, W2, §5 |
| A bundle holds at least one asset, no `.mdx` file but its `index.mdx` and nothing named `index`. | Each content has one form, and Vercel also serves `<path>/index` at `<path>`. | VERSION_CONTROL.md W3, §5 |
| Every file under `dots/` is a dot or inside a bundle, so a stray file such as `.DS_Store` fails the build. | Everything there is writing, and has an address. | VERSION_CONTROL.md W3 |

**Content**

| Limit | Why | Defined in |
| --- | --- | --- |
| A dot file is UTF-8 with no byte-order mark. It opens with a line `---`, and its frontmatter ends at the next line that is exactly `---`. | One reader, `parse`, defines a dot file. | VERSION_CONTROL.md §5 |
| Frontmatter uses the YAML 1.2 core schema and holds only keys, values and their punctuation. Comments, anchors, aliases, tags, directives, repeated keys and keys other than strings are rejected. The ordinary key `<<` is allowed. | Each value means exactly what was written and the JSON it becomes: a comment or an anchor leaves typed text out without an error, and YAML libraries read tags differently. | VERSION_CONTROL.md §5 |
| Lists and mappings in frontmatter nest at most 32 deep, including the mappings that flow sequence pairs compose. | YAML libraries read nesting recursively, so without a limit Bun and Node would accept different files. | VERSION_CONTROL.md §5 |
| Numbers are finite, whole numbers lie within ±(2^53 − 1), and every number keeps the value it is written with: `0.1e-400`, which would become `0`, fails. | JSON would turn the rest into `null`, lose digits or change the value. | VERSION_CONTROL.md §5 |
| Typed relationships live only in frontmatter. A link in the body is a reference. | One place to read relationships from. | §3, VERSION_CONTROL.md §5 |
| A Continues entry is never removed while both dots exist. | It records where a dot came from, so lines of thought and investigations only grow. A wrong one that is already pushed takes an override. | §3.3, VERSION_CONTROL.md G7 |
| A dot starts at most one investigation, and its members are only what continues it. | One field says where an inquiry starts and links already written say the rest. Assumes means a dot uses another, not that it pursues the same question. | §4.2 |
| A title, an investigation's name and a source's title are each one line with something to see and nothing hidden, and a note's source URL starts `http://` or `https://` with no space and nothing hidden. | A blank title shows nothing, a hidden character shows something other than what was written, and the page links to the source, where another scheme such as `javascript:` would run code. | §2.2, §14.2 |
| Bodies use registered components with plain-data props and no imports, exports or computation. A component is committed before any dot uses it. | Content supplies data; logic lives in site code. | §2.6 |
| Rules compare source text as written, so a quote includes any Markdown syntax in the passage. A quote of whitespace alone is not a quote. | The source is what was committed; rendering can change. A quote that normalises to nothing would match any text. | VERSION_CONTROL.md principle 6, §5 |
| Whitespace is a fixed list of characters. | A Unicode update must not change how history is read. | VERSION_CONTROL.md §5 |

**Commits and history**

| Limit | Why | Defined in |
| --- | --- | --- |
| A writing commit's subject starts `dot:`, `revise:` or `revisit:` and it names dots with `Dot:` trailers. A scope or breaking-change marker on a writing kind is rejected, as is any other bare `word:` outside the conventional code types. | Words for future kinds stay free, and these writing near misses cannot drop an intended moment. | VERSION_CONTROL.md §7 |
| Trailer keys are case-sensitive. A writing commit may use only `Dot`, `Checked`, `Defer`, `Co-authored-by` and `Signed-off-by`. | The grammar is exact; Git's own trailer parser accepts forms it should not. | VERSION_CONTROL.md §7.2–7.3 |
| A message that is not valid UTF-8 can never be editorial. | Its text cannot be shown exactly. | VERSION_CONTROL.md §7.1 |
| A writing commit changes only the dots it names. Site code, including a new component, comes in an earlier commit, and a move with no change of content is maintenance. | Each moment shows exactly what changed. | VERSION_CONTROL.md E2, R2 |
| Rules can grow but not tighten. A new requirement means a new kind. | Every build re-checks all of history. | VERSION_CONTROL.md §18 |
| Commit times are whole seconds without a time zone and are for display only. Order is chain order. | Clocks can disagree; the chain cannot. | VERSION_CONTROL.md §10, §12.3 |
| Changing a dot's title or any frontmatter but `status` never raises a finding for the dots that rely on it. | A dependant relies on the body, the assets other than the cover, its quotes and whether the dot is withdrawn. | VERSION_CONTROL.md §11.2 |
| Findings can change when commits are added. | A new commit can change what a dot relies on. | VERSION_CONTROL.md §17 |
| Removing an edge and adding it back, or changing its quotes other than in whitespace, starts its review afresh, and any finding on it is gone. | Each says anew what the dependant relies on. | VERSION_CONTROL.md §11.1, T12 |
| Moments and findings come only from a chain that keeps every rule. While one is broken, the reports list only the problems. | On a rejected chain a snapshot can be undefined. | VERSION_CONTROL.md §10 |
| Only the report after a commit says which findings are new. `bun dot check` and the build give totals. | Only a report about particular commits knows which findings they caused. | VERSION_CONTROL.md §11.3, §14 |

**Site and tools**

| Limit | Why | Defined in |
| --- | --- | --- |
| Everything committed is public. There is no authentication, private content or access control. | The repository is public. | §16.3 |
| The site is static and rebuilt on every push. Pages never depend on the current date; tools evaluate dates when they run. | Static pages could not stay correct between builds. | §16, VERSION_CONTROL.md §11.3 |
| A drawing never says how long ago anything was: the timeline ends on the latest moment's day and a pile names the stretch between two versions, not the one since the last. | "Three months ago" would be wrong as soon as the next day began. | §13.2, §13.7 |
| A version is named by the first paragraph of its reason, and a commit's subject line is not on the site. | A moment keeps the reason and not the subject. Keeping it would be a new field on a moment in `history.json`, a change to what the build reads, which is cheapest before go-live. | §13.7, VERSION_CONTROL.md §10 |
| A cover picture is a WebP of at most 256 pixels a side and 16 kB, made when the author runs `revise --cover`. The original is never kept and the build never fetches one. | A photograph would stay in the public history for ever and may not be the author's to republish, and a build that fetched would depend on a host that may be gone. | §13.8 |
| A cover is drawn in one ink or two, never in a colour for each pixel. | On the trial it came out dark and dull at nearly six times the weight, or garish. | §13.8 |
| Replaying the timeline draws a finding only while it is outstanding. | Findings are derived at `HEAD`, so one put right earlier is not kept. | §13.2 |
| Site pages live under `/-/`, and no other site route can look like an id. | No page can ever take a dot's address. | §13.1, VERSION_CONTROL.md H2 |
| Site routes come only from `src/app/` and `public/`, with Next.js's default page extensions. The route check fails on anything else that could serve an address: a top-level `app/`, `pages/` or `api/`, `src/pages/`, a proxy or middleware, any `vercel.*` configuration, an intercepting route or a link or submodule among the site's files. `next.config.ts` may set only options a test lists as leaving addresses alone. | Those are code or configuration, which a check of names cannot read. | VERSION_CONTROL.md H2 |
| Past versions are shown as source diffs and changed assets, never recompiled. | History must not depend on past component code. | §2.6 |
| Readers cannot write anything: no comments, reactions or view counts. | That would need storage beyond the design. | §17.3 |
| History code runs on Node as well as Bun, and is type-checked with Node's types alone. | The site calls `parse` inside Next.js. | §18.4 |
| The local checks need Bun and a POSIX `sh`. | The hooks are shell scripts that run `bun dot`. | §18.4 |
| The hooks run only once `bun install` has switched them on, and `--no-verify` skips them. | They are a convenience. CI and every build check everything again. | VERSION_CONTROL.md §14 |
| The history caches only grow. They keep the commits and texts of rewritten history until `.next/cache/dot/` is deleted, which is always safe and costs only time. | A run on another chain, such as a branch or a pushed commit, must not cost the first its work, and what a run used is not known when it saves. | VERSION_CONTROL.md §13 |

### 20.2 Excluded and deferred approaches

| Approach | Standing and reason |
| --- | --- |
| Temporal fading | Excluded as the attention model. Age alone does not establish relevance, correctness or unfinished intent. |
| Mandatory confidence | Excluded. A dot can be captured without a meaningful numeric assessment; review state is separate. |
| Night-only and sealed content | Excluded. They add access-timing behaviour without solving tracing or review. In a public repository they cannot provide secrecy. |
| Read-count disappearance | Not part of the design. It requires reader-state tracking and does not support durable reasoning. |
| Decorative global graph | Excluded as the primary visual goal. The graph must help trace, inspect and resume specific work. |
| Field of dots | Deferred alternative. Stable placement may support an overview, but it does not solve focused branch navigation. |
| Automatic relationships from similarity | Excluded. Similarity does not establish dependency or development. |
| Automatic transitive invalidation | Excluded. A changed premise needs scoped review, not a blanket declaration that every continuation is false. |
| Universal stale-age rule | Excluded. Time-based attention expresses a chosen intention, such as a deferral date. |
| Investigation completion percentages | Excluded. New questions can represent progress. |
| Stateless “never ask twice” matching | Insufficient. Added-line matching cannot remember decisions; review decisions live in history instead. |
| Raw commit order as thought ancestry | Insufficient. Repository snapshots include unrelated writing. |
| Other YAML parsers (`js-yaml`, `Bun.YAML`) | Not used. Each accepted frontmatter that `parse` must reject (VERSION_CONTROL.md §19). |
| fumadocs-mdx for compiling dots | Excluded. Its loader reads frontmatter with its own parser, so `parse` would not be the only reader (§14.1). |
| fumadocs-core helpers and fumadocs-ui | Not used. Nothing needed them once fumadocs-mdx was excluded; one can be added when a phase finds a use for it. |
| Per-file or per-commit Git processes | Excluded. Repeated history traversal scales poorly. |
| Parsing `git log -p` output | Replaced by reading Git objects directly (VERSION_CONTROL.md §12). It missed moves in untagged commits and had no reliable framing. |
| An `id` field separate from the filename | Replaced. Two names for one thing drift and YAML can read ids as numbers or dates. The name is the id. |
| A separate store for review records or findings | Excluded. Decisions are commit trailers and findings are derived, so nothing needs keeping in sync. |
| Separate records for branch, merge, squash and rebase | Excluded. Relationships and ordinary moments carry the provenance. |
| Inline question syntax | Excluded. Questions are dots. |
| Investigation membership written down, as a list of dots or an `Investigation:` trailer | Not used. The `continues` links already say it, and two records could disagree (§1.4). A list is reconsidered if real writing often has members that continue nothing. |
| Hooks that predict a commit (`commit-msg`) | Excluded. Git’s message clean-up and amend parents cannot be predicted reliably; checks run on real commits. |
| Formatters rewriting dot files on commit | Excluded. Committed text is what the author wrote. |
| Semantic classification of changes for review relevance | Not used. Whitespace normalisation, quotes and withdrawal are the signals; the author judges the rest. |
| AI twin chat, portfolio or showcase-first presentation | Outside the purpose of a system centred on writing and its development. |
