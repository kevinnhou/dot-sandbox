[dot](README.md) / 02

# Documents

**Format 1 · What is true at a snapshot.** A checkout holds the writing, its declared relationships, its organised collections and its assets. Earlier checkouts hold their earlier values. [Commits](03-commits.md) record editorial intent and review decisions. [Time and reasoning](04-time.md) defines what can be reconstructed.

## 1. A complete small dot

File `dots/phone-away.mdx`

```mdx
---
title: Phone in the other room
born: 2026-04-03
---

Willpower is for emergencies. Distance is for every day.
```

File `dots/habits/phone-away/index.mdx`, after moving it, giving it an image and noticing a connection

```mdx
---
title: Phone in the other room
born: 2026-04-03
kind: thought
confidence: 70
continues: [boredom]
investigations: [attention]
cover:
  renderer: 1
  look: dither-8
  accent: "#ad5938"
---

Willpower is for emergencies. Distance is for every day.

I used to think the distance was the whole trick. Now I wonder
what [boredom](/boredom) does with the minutes I have given it.
```

The second example requires a sibling `cover.webp`, a dot named `boredom` and a dot named `attention` declaring `investigates`. It references and continues boredom. It makes no assumption. The first and second examples have the same ID and different versions. Both resolve at `/phone-away` in their respective snapshots.

## 2. Identity and files

| Rule | Requirement |
| --- | --- |
| D01 · Identity | The filename stem or bundle directory is the ID. Match `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`, at most 80 ASCII characters. Reserve `index`. No separate ID field. IDs are unique across the collection. |
| D02 · Persistence | An accepted ID stays present in every later normal snapshot. Title, kind and organising path can change. Reject deletion, renaming to another ID and reuse. Retire through status. |
| D03 · Shape | A dot is either `dots/.../<id>.mdx` or `dots/.../<id>/index.mdx` plus at least one asset in that directory. Single file when asset-free. A bundle has one level of assets and no children. Moving from one representation to the other is atomic. |
| D04 · Paths | Organising components follow the ID grammar. A bundle contains only its index and named assets. Ordinary non-executable Git files only, mode `100644`. Reject symlinks, submodules, stray files and ambiguous ownership. Reject a path component whose stem is `con`, `prn`, `aux`, `nul`, `com1`–`com9` or `lpt1`–`lpt9`. |
| D05 · Address | Reserve `/<id>` for a dot and `/<id>/<asset>` for its current assets. Product routes occupy `/-/`. Test collisions against emitted routes, public files, host rewrites and framework defaults. Folder moves do not redirect or change an address. |
| D06 · Version | A single file uses its blob OID. A bundle uses its tree OID, including every asset. Identify a version by repository format, dot ID and full object ID. Compare bytes and asset names through the stored objects. A pure organising move keeps the version. |

For initial capture the editor can suggest a short ASCII slug, check collisions and accept a manual alternative. Allow titles in any supported language. A suggested name never locks someone into writing an ASCII title. Before acceptance a draft is free to change its ID.

Folder names are a browsing aid. They establish neither ownership nor relationships. A byte-identical copy with a new ID is a new dot. Do not guess a rename using similarity or Git's diff heuristics.

## 3. Text and frontmatter

**D07 · Encoding.** Store author text as UTF-8 without a BOM, LF line endings and a final LF. Reject invalid bytes, NUL and CR. The first line is exactly `---`. The next line equal to `---` ends the header. The body is all subsequent bytes including any leading blank lines and final LF. A body needs visible content, including a valid image with alt text. Keep the original source. Do not trim whitespace or normalise Unicode on storage.

**D08 · Data.** One YAML 1.2 mapping with JSON-compatible values. Use a restricted schema with only strings, decimal integers, lists and maps. No implicit date conversion. Plain `true`, `false`, `null`, numeric scalars and null shorthand are never a substitute for a string. Quote ambiguous strings. Reject duplicate keys, non-string keys, aliases, tags, directives, anchors, merge keys, comments, custom types, multi-document input and unknown fields at every level. Parse tokens before discarding comments. `title: Issue #3` must produce a diagnostic suggesting `title: "Issue #3"`. Accept a JSON object as a whole header under the same restrictions. A single reader serves history, tooling and rendering.

**D09 · Values.** A label is a nonblank single line, without leading or trailing whitespace, control characters or line separators. Require at least one letter, number, punctuation mark or symbol. Dates are actual Gregorian days `YYYY-MM-DD`, years 0001–9999. An omitted optional key means absent. Avoid `null`. Lists of IDs are sets in meaning, written without duplicates. Prefer omissions to empty lists. An empty list has the same meaning as omission. Preserve list order in the source diff.

| Key | Values | Meaning when omitted |
| --- | --- | --- |
| `title` | Label, required | Reject |
| `born` | Date the thought began, required | Editor proposes the writing day before save |
| `kind` | `thought`, `question`, `note` | `thought` |
| `status` | See below | `held` for thought or note, `open` for question |
| `confidence` | Integer 0 through 100, thoughts and notes only | Unspecified. Distinguish from zero. |
| `source` | Required for a note only. Mapping with `title` label and optional `url` | Absent on other kinds |
| `continues` | List of IDs | No declared ancestry |
| `assumes` | List of IDs or scoped assumption records | No declared reliance |
| `investigates` | Label naming the investigation this dot starts | Starts none |
| `investigations` | List of other starting dot IDs | No additional memberships |
| `cover` | Mapping in [Covers](06-covers.md), required exactly with `cover.webp` | Draw the words |

**D10 · Lifecycle.** A thought or note is `held` or `abandoned`. A question is `open`, `resolved` or `abandoned`. Any legal transition including reopening is explicit in a revision. A kind change must leave all fields legal in the new kind. Show changed defaults in the semantic diff. A note records an engagement with a source. Holding a note does not imply agreement with that source. Confidence is authored judgement, never a calculated probability. No inferred resolution, automatic confidence decay or automatic retirement.

`born` can predate the repository. It may be corrected. It never makes a dot appear before its creation commit. A future value relative to the writer's indicated day merits a warning. The validator never consults the wall clock to invalidate a historical document.

## 4. Relationships

The direction of a declaration is from the writer of the relationship to its target. B stores `continues: [a]`. Read this as “B continues A.” Development diagrams draw A to B. Dependency labels must make direction explicit in words.

```yaml
continues: [inference-cost]
assumes:
  - adoption
  - id: supply
    quote: "New capacity takes time."
```

| Rule | Requirement |
| --- | --- |
| D11 · References | Ordinary internal Markdown links yield references. Repeated links count once for backlinks. A link can coexist with either or both typed relationships. A same-page fragment is navigation only. |
| D12 · Typed edges | Each target must exist in the resulting snapshot, differ from the authoring ID and occur at most once **per type**. No implied edge from membership, chronology, similarity, a shared asset or a shared commit. |
| D13 · Development | `continues` is a directed acyclic graph. Check the entire resulting graph, including edges added to old dots. A link can be corrected or removed in a reasoned revision. A later birth date does not disqualify a predecessor. |
| D14 · Reliance | `assumes` allows direct reliance in either direction, including mutual reliance between distinct dots. Surface cycles as an advisory to the writer. Do not recursively propagate findings. |
| D15 · Passage | An assumption is either an ID, meaning the whole piece, or exactly `{id, quote}`. A quote is one nonblank string of source text. On addition or scope change it must occur in the target body under [the comparison rule](04-time.md). Later disappearance raises a finding. It does not invalidate the document. |

For a continuation, the commit that recorded it identifies the target version available at the time. This is evidence of the recorded context. It cannot prove what the author had in mind months earlier. A deliberate claim about an older passage can be made in prose with a historical link.

One passage per target is the initial compromise. Use the whole document for several disjoint passages. A future change to multiple passage scopes must specify whether checks can cover some but leave others outstanding.

## 5. Investigations

**D16 · Start.** The dot with `investigates: The cost of intelligence` starts one investigation. The ID of this dot is its stable key. Its own title can be different. The investigation automatically includes the starting dot. Never repeat its own ID under `investigations`.

**D17 · Participate.** Every ID under `investigations` must declare an investigation in the resulting snapshot. A dot may participate in several, including when it starts one of its own. Participation never recurses. Membership uses only the root plus explicit participants. The order of the list confers no precedence.

**D18 · Change.** Rename by revising the label on the starting dot. Add or remove membership by revising the participant. Remove a declaration only if no other participant points to it afterwards. Edit all affected pieces together if necessary. Abandoning a start neither removes the investigation nor abandons its members. Reintroducing a declaration at the same start resumes the same investigation with a gap. Choose a new starting dot for an unrelated inquiry.

Two investigations may share a label. Show the starting title or ID to disambiguate. For version 1 an investigation cannot outlive removal of its declaration as an active collection or move to a different start under the same identity. Earlier states stay readable.

### Small truth table

Given A starts *Attention*, B continues A, C assumes B, D starts *Practice* and E continues both A and D.

| Explicit list on the participant | Result |
| --- | --- |
| None on B | B has a predecessor and belongs to no investigation. |
| `[a]` on C | C joins Attention. B stays outside. |
| `[a]` on D | D belongs to both. Practice's other members are unaffected. |
| `[d]` on E | E participates in Practice only. Both parents still appear in its development view. |
| `[a, d]` on E | E participates in both. Its own children still choose independently. |

## 6. Content and assets

**D19 · Portable prose.** Format 1 uses an MDX file as a container. Support headings, paragraphs, emphasis, strong text, lists, blockquotes, fenced and inline code, thematic breaks, standard links and images. Pin the Markdown dialect and parser against golden examples before format activation. Capture both raw source and a typed document tree. The preview and build use the same dialect. A change in a renderer cannot change what historical links or quotes meant.

For the first edition allow only registered data components. Begin with `<Margin>…</Margin>` containing ordinary prose with no props, and `<Sketch src="diagram.png" alt="A …" />` with exactly those two literal strings. Treat Sketch as an image and Margin as a visible aside. Reject arbitrary JSX, imports, exports, executable expressions, spreads, raw HTML, embedded scripts and unknown components. No evaluation of document code during validation or historical rendering. Later components require a literal data schema, accessible fallback, asset walker and a decoding policy for historical instances.

**D20 · Addresses.** Support canonical internal `/<id>` with optional fragment, same-document `#fragment`, historical links as defined in [Reading](05-reading.md), and absolute HTTPS or HTTP links with a host, no embedded credentials, spaces or control characters. Note sources follow the external rule. Reject other schemes, protocol-relative URLs, path traversal, ambiguous encoded path separators and unresolved internal targets. Resolve references from parsed link nodes, including reference-style links. Do not scan code blocks or citations as URLs. Fragments are best effort, with a warning for a missing heading. A fixed historical link may name only an already accepted ancestor and a dot present then. Keep it distinct from an ordinary current-state reference.

**D21 · Files.** Body images are relative sibling assets. Use a simple `<id>.<extension>` filename with the same restrictions as IDs, excluding `cover.webp` from body use. Accept decoded PNG, JPEG (`jpg` or `jpeg`) and WebP stills. Verify type, dimensions and nonblank alt descriptions. Flag unused ordinary assets. Reject remote embeds and missing files. Explain diagrams in prose or with an accessible equivalent. Keep ordinary assets in the same version as their document. A changed evidence image can matter to an assumption even when the prose stayed still.

**D22 · Representation.** Reject accidental edits by formatters to `dots/`. Preserve source bytes through a read-only pass. Normalise line endings intentionally at input, show the resulting diff and verify the stored bytes. Treat `.gitattributes` and formatter exclusions as tested project settings. A source change that leaves the parsed document unchanged still has a historical record.

## 7. What is derived

Backlinks, branch paths, investigation rosters, last-reviewed values, version dates, search documents, rendered covers, historical diffs and findings can be discarded and rebuilt. Never write those into frontmatter. A suggestion becomes an authored fact only when the writer accepts an explicit edit.

[Next · Commits](03-commits.md)
