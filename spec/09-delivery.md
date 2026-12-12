[dot](README.md) / 09

# Building dot

Start from a clean checkout of `kevinnhou/dot`. Preserve the small baseline until a concrete case requires a change. Bring over this proposal and the fictional cases separately from the sandbox's working tree. No force push, reinitialisation, migration of the sample Git history or production deployment is part of drafting this spec.

## 1. System boundaries

Start with internal modules in one repository. A sensible initial implementation uses TypeScript, Bun, Git, the existing React/Next.js baseline and a narrow MDX reader. Each choice except the declared Git and document formats can change behind the following boundaries.

```mermaid
flowchart TD
    A["Git objects and messages"] --> B["Object reader"]
    B --> C["Document and message decoders"]
    C --> D["Checked transition model"]
    D --> E["Snapshots and intervals"]
    E --> F["Reader projections"]
    E --> G["Authoring preview"]
    F --> H["Static edition"]
    G --> I["Local editor and CLI"]
    I --> J["Candidate builder"]
    J --> B
```

The cycle is a human-driven proposal and verification loop. A read never writes a candidate. The editor asks for one explicitly. To produce historical state, decode the records at a pinned commit. Never check out and execute the application code from that commit. Publication is a separate authorised step.

| Boundary | Input and output | Keep outside |
| --- | --- | --- |
| Object reader | Full object names → exact bytes, mode, parents, offset, paths | React, gesture state, inferred changes |
| Content | Bytes and known format → typed fields, source ranges, links, assets, diagnostics | Git subprocesses, network, live execution |
| Protocol | Actual old and new states plus stored message → classified transition or failures | Browser state, working-tree assumptions |
| Core | Prior state and transition → next state, event and review intervals | Real-time clock, layout, mutable global state |
| Reading | Pinned state and selection → page data, comparisons, graph and counts | Ad hoc history replay in a component |
| Authoring | Intent and explicit base → candidate, checked summary, record result | Alternative validation rules in CLI and UI |
| Publication | Verified identity and release evidence → static edition | Drafts, write credentials in client bundles |

A typed internal interface might look like this. These are behavioural seams. Keep storage choices replaceable.

```ts
interface Collection {
  at(commit: CommitId): Snapshot
  atDay(day: CivilDay): Snapshot
  occurrence(dot: DotId, commit: CommitId): Occurrence | Missing
  compare(dot: DotId, from: CommitId, to: CommitId): Comparison | Missing
  moment(commit: CommitId): Moment | Missing
}

interface Snapshot {
  readonly tip: CommitId
  dot(id: DotId): Dot | Missing
  neighbours(id: DotId): Relationships | Missing
  investigation(start: DotId): Investigation | Missing
  findings(): readonly Finding[]
  agenda(day: CivilDay): Agenda
  search(query: string): readonly Match[]
}

interface Authoring {
  propose(base: CommitId, intent: Intent): Promise<Proposal | Refusal>
  verify(proposal: Proposal): Promise<Receipt | Refusal>
  record(receipt: Receipt): Promise<Recorded | Stale | Refusal | RecoveryRequired>
}
```

Define Missing, Invalid and Unavailable distinctly. A dot absent at this date is a legitimate answer. Invalid protocol is a rejection. An unreadable object prevents knowing the answer. Returning an empty list for the latter two hides defects.

## 2. Build and derived data

1. Resolve and pin the exact selected object. Check clone completeness and protocol selection. Record the toolchain and decoder identities.
2. Read raw objects in batches. Start with a simple, cache-free implementation and compare it with independent full-tree inspection in tests. Avoid parsing human-formatted `git log` output.
3. Validate every historical transition, collecting immutable version references, event descriptors, memberships, edges, review changes and paths. Stop before publishing any output on an invalid prefix. Order diagnostics by position, rule, ID and path.
4. Derive intervals, current navigation, search and comparisons from verified state. Compile supported document nodes into safe reading data. Render requested covers from versioned sources.
5. Assemble the static edition in a fresh output directory. Validate all manifest references, historical anchors, metadata and supported direct URLs. Test with the network disabled after pinned dependencies are installed.
6. Record an edition manifest with the accepted tip, format, compiler and renderer identities, semantic digests and output hashes. Publish atomically through [the release gate](08-verification.md). During a failed build retain the last complete edition.

### Historical access without a database

A simple implementation may materialise the entire collection at each step during tests. The public delivery format should avoid copying unchanged articles for every commit. Store each body's safe representation once per relevant source and compiler identity, each binary by content ID, and per-dot sorted lists of boundaries when versions, paths and membership changed. Keep decision and relationship intervals separately. A position lookup selects the last boundary at or before that commit. A revisit remains in the event index even if it shares a version.

A static host can serve exact historical links through routes emitted at build time or an explicit host mapping to a read-only history shell. The latter must support direct navigation and reload. Give the current article and material editorial occurrences pre-rendered prose. Use version-addressed files for heavy information. Test every promised URL class on the chosen host before approving the routing design. Do not require each dot at each unrelated code commit to have a separate HTML file.

A build may alternatively generate all static pages for a small pilot. Measure growth before enlarging that design. Avoid shipping the entire raw repository, mutable cache, all historical source files or all graph edges to every client. A public edition still exposes intentional historical writing. A hard-to-discover link is no privacy measure.

### Caches and reproducibility

Keep derived files ignored by Git. An empty cache is a supported configuration. Key immutable input facts by object format, content OID and the relevant decoder identity. Include the effective protocol and dependency versions. Key cross-object projections by all dependencies, including the snapshot for backlinks, and render artifacts by all rendering inputs. Format activation, code changes, branch changes and failed writes need explicit invalidation tests.

Never treat an unverified cache as proof of object availability or prior acceptance. Use a fresh verified source of truth for promotion. Treat invalid, incomplete, incompatible or untrusted cache entries as misses. For a trusted local cache test atomic replacement and digest checking. State the trust assumption instead of claiming equality for maliciously fabricated values.

Sort sets deterministically, use recorded offsets and explicit evaluation days, pin compiler inputs and exclude machine paths, timestamps of generation and ambient locale from semantic digests. If output packaging contains unavoidable host-specific metadata, compare semantic output separately and promote the exact stored artifact that passed tests.

## 3. A vertical first build

Each milestone should leave a demonstrable behaviour and a way to falsify it. Stages 1A and 1B can proceed together using the same examples. Do not wait for a complete Git implementation to discover that a reader cannot see what changed.

| Stage | Build | Demonstrate before proceeding |
| --- | --- | --- |
| 0 · Cases | Read the casebook and run it from a clean environment. Make an editable copy of the fictional history for experiments. | Explain W03, M09, M11 and P05 from the raw messages. Change a declared expectation and watch the test fail. |
| 1A · Reading study | Prototype one home, one dot, one investigation and the date control from fixtures. | A reader finds both parents of a convergence and distinguishes a revisit from a revision. |
| 1B · Correctness study | Parse an actual tiny Git history, implement the slow specification and proof definitions. | A maintenance reversal is blocked. A day before an edge exists cannot show it. |
| 2 · One complete path | Capture, revise, restore and read a single piece through the real checker, static reader and minimal command path. | The words at every stop equal Git. A link returns to the selected occurrence after a fresh load. |
| 3 · Relationships | Add explicit membership, branches, check pairs, intervals, restorations and review desk. | The entire casebook agrees after every prefix. A deferred difference cannot hide a new change. |
| 4 · Safe recording | Implement the isolated candidate, conditional advancement, hooks and recovery. | Exercise a race, invalid message, crash after advancement and stale review. No lost user data. |
| 5 · Reading and design | Finish responsive stacks, calendar, article comparison, activity, local visual editor and cover comparison. | Complete the journeys below with keyboard, touch and reduced motion. Confirm historical assets. |
| 6 · Verification rehearsal | Proof build, adversarial histories, cold replay, host checks, promotion drill, rollback and backups. | Attach evidence for V01–V16. An unverified SHA cannot advance the protected test branch. |
| 7 · Personal pilot | Use a private disposable rehearsal repository with original writing for two weeks. Log friction and deliberate workarounds. | Make a deliberate decision on format 1. Resolve correctness blockers before recording valuable public writing. |
| 8 · First public edition | Activate on a clean target under the tested policy. Record only intended writing. | Rehearse a fresh-clone recovery, check the published identity and read the initial edition from another device. |

The duration of the pilot is a suggestion. The evidence matters more than elapsed time. A rehearsal on disposable history allows changing the format while the cost is still small. Never merge a fixture branch into the archive.

### Four acceptance journeys

**Capture on the train.** Write a one-line observation without a network connection, return from another screen, restore an interrupted draft and record it locally without classification work. Publish later. Confirm the author understands what crossed the network.

**Follow an argument.** Start at M11. Find the reason for a mixed revision, follow both parents of Capture, then travel back before Capture existed. Return to the exact earlier selection. A reader can describe why the price argument changed.

**Find a changed premise.** Compare M06–M10. See the scoped passage survive the unrelated edit, disappear, and return. Acknowledge only Pricing. Confirm the writer can predict which finding remains without reading a commit message.

**Recognise an old piece.** Find the jetty by its face. Compare its restored wording with its first occurrence, change its cover in a private proposal and cancel. Confirm an earlier position shows the original cover even after an eventual replacement.

## 4. Quality targets

These initial engineering targets are experiments. Measure on named devices and fixtures, record cold and warm figures, then revise the budgets using evidence. Do not trade away checks for a faster benchmark.

| Workload | Target and measurement |
| --- | --- |
| 16-dot casebook | Every article and link reachable, no hidden connection, no ambiguous date. Use as the fixed regression story. |
| 250 dots, 2,500 commits | Warm preview under one second at p95 on the writer's laptop. Report generation, Git I/O and checking separately. |
| 3,000 dots, 30,000 commits | Measure cold build, peak memory, historical lookup, asset duplication, total files and export size. Identify quadratic work before committing to hosting. |
| 100-layer stack and six-way fork | Initial interaction responds within 100 ms on the test phone. Visible labels remain readable. No unbounded layout or hydration. |
| Initial article | Prose usable before client hydration. No request per historical version or image shader instance. |
| Home | Start with a 250 KiB compressed budget for initial page markup and view data, measuring JS, fonts and images separately. Compare ordinary and image-heavy collections. |

Record accessibility, offline capture, interrupted saves, rebuild fidelity and ease of writing alongside performance. A faster UI that makes a routine thought harder to record is a regression.

## 5. Decisions to keep reversible

| Question | Start with | Evidence that warrants revisiting |
| --- | --- | --- |
| Does an investigation need its own document? | Name on a starting dot, explicit participation. | Independent introductions, curated sequences or a change of start become common. |
| Do corrections need a distinct act? | All changed versions use editorial commits. | Repeated tiny edits drown out the reading view. Try a view filter before changing the grammar. |
| Is one quotation enough? | One passage or a whole piece. | Real arguments repeatedly depend on disjoint passages needing separate acknowledgement. |
| Is a local writer enough? | Local drafts, browser and CLI. | Repeated loss of useful writing opportunities away from the laptop. Design remote trust separately. |
| Should historical visuals be exact replicas? | Preserve authored settings and versioned cover recipes. Use today's safe reading layout. | Original rendering itself becomes meaningful research material. |
| Do suggestions earn their place? | Direct search, backlinks and authored links first. | Repeated examples of missed connections that a measured retrieval experiment can recover. |
| Is the home arrangement right? | A small recent field and named entry points. | A reader can locate an attractive face yet cannot explain what changed. |

Defer machine-generated relationships, recommendation scores, automated reminders, social features and a global graph. If experiments return suggestions, keep them in authoring, label their source and require an explicit authored change before public inclusion.

## 6. Change discipline

For a material decision write one short record with the date, the exact ambiguity, two competing examples, the choice, cost and a test that would make you reconsider. Link to the owning rule. Avoid copying the old prose into every chapter. A proposal becomes a frozen format only when its accepted witnesses, rejected cases, proof status and migration policy are recorded together.

A UI experiment can change without rewriting the grammar. A format change after activation must preserve the interpretation of all earlier prefixes. Run old examples through new readers and retain their expected results. Revisit the product purpose whenever the number of concepts required to capture one sentence begins to grow.

[Return to the proposal](README.md) · [Open the casebook](examples/README.md)
