[dot](README.md) / 03

# Commits

**Format 1 · How the collection may change.** A commit is an atomic transition. A moment is the editorial account of that transition. The tree says what changed. The message gives the act a name, a reason, an intended scope and any review decisions the tree cannot reveal.

## 1. Three messages worth knowing

Create one or several new dots.

```text
dot: Phone in the other room

Dot: phone-away
```

Revise an existing dot and add a new one for the same reason. Here `phone-away` exists and `waiting` is new.

```text
revise: Separate distance from waiting

Moving the phone buys time. What I do with that time
deserves its own argument.

Dot: phone-away
Dot: waiting
```

Revisit two existing pieces without changing files. Only one dependency is checked. The other has a date to return to.

```text
revisit: Reread the two arguments about capacity

The pricing argument still holds. I need shipment figures
before I can revisit the margin estimate properly.

Dot: margins
Dot: pricing
Checked: pricing supply
Defer: margins supply 2027-02-15
```

A `revise` can include review decisions as well. A plain `revisit` can simply say the author returned to a piece. The absence of `Checked` never clears a finding by itself.

## 2. Which history counts?

**G01 · Chain.** Read the actual object graph from a specified full commit OID to the root. Accepted history is linear. The first commit has zero parents, all others exactly one. Reject merges, gaps, shallow boundaries, missing required objects, substituted objects and ambiguous revisions. Ignore local replacement refs and grafts. Do not infer identity from renames, working-tree content, author names or dates. Use a declared repository object format. Initial support is SHA-1 Git repositories with full 40-character lowercase hexadecimal OIDs. Content identity assumes no object collision. Treat changes of object format as an explicit migration.

**G02 · Activation.** A clean application baseline may predate dot. A single isolated commit adds `protocol/version` with exactly `1` followed by LF, subject `chore: activate dot format 1` and no body. No other path changes in it. All earlier commits including the root must be linear and contain neither `dots/` nor `protocol/`. Pre-activation messages are opaque. The collection starts empty. Bootstrap checks may recognise an uninitialised baseline. Publishing a collection requires activation.

After activation keep `protocol/version` present. Reject unrecognised protocol paths, implicit changes of version, removal and downgrade. Git records the marker and its exact activation point. Future formats need an explicit transition specification, compatibility reader and new activation tests. A reader that cannot understand the next format must stop at the boundary with the last supported commit identified. Never reinterpret the earlier prefix with a newer grammar by accident.

**G03 · Complete state.** Validate every transition and the resulting document collection using the rules in effect there. Validate all typed edges and memberships against the **post-commit** state. Documents may be born and refer to one another in one transaction if all rules hold. Recheck current site assembly separately. Historic documents must remain decodable without running old versions of the website.

## 3. Message protocol

**M01 · Bytes.** Parse the stored message bytes from the commit object. Format 1 uses valid UTF-8 without BOM, LF, no CR or NUL. One terminal LF is optional, removed exactly once for parsing. No leading or trailing empty line, trailing spaces or tabs on any line, or invisible-only paragraph. The raw message remains inspectable. Check the bytes that would be accepted, including any signing or tool-generated text.

**M02 · Editorial grammar.** Literal case, colon, ASCII space and blank lines matter. EBNF below uses `NL` for one LF. A label is a visible line under D09. A paragraph consists of one or more nonblank text lines. Text lines cannot begin with a reserved trailer key followed by a colon, ignoring leading whitespace and case. A reason may contain multiple paragraphs with one empty line between each. The last paragraph is the entire trailer block.

```ebnf
message   = kind, ": ", label, NL, NL, [reason, NL, NL], trailers ;
kind      = "dot" | "revise" | "revisit" ;
reason    = paragraph, {NL, NL, paragraph} ;
trailers  = dot, {NL, dot}, {NL, check}, {NL, defer} ;
dot       = "Dot: ", id ;
check     = "Checked: ", id, " ", id ;
defer     = "Defer: ", id, " ", id, " ", date ;
```

The first ID in a review pair is the **dependent**, the second its **premise**. No implicit cross-product. One space between values. No continuation lines. Reject duplicate named dots, a repeated pair across any review decisions, an empty value, an unknown trailer, a trailer out of section order or a malformed date. Within a section order has no meaning. Writers produce ASCII-sorted IDs or pairs. Readers accept any order within each section. No additional message trailers in editorial commits in format 1. Git object signatures do not live in this block.

**M03 · Intent.** Preserve the subject text after the prefix as the short headline. Preserve the complete reason separately. A `revise` requires a reason, even for a small correction. A short sentence is enough. A `dot` or `revisit` may omit it. Never discard the subject, substitute the first paragraph, infer reversal from `revise` or silently manufacture a justification.

**M04 · Maintenance.** After activation, maintenance commits, including pure relocations, use one of `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style` or `test`, optionally followed by `(<scope>)` with a scope matching the ID pattern, then `: ` and a label. Optional prose follows one blank line. No reserved `Dot:`, `Checked:` or `Defer:` lines anywhere in that body. Other subjects fail closed. No generic fallback for an unknown prefix, misspelling, autogenerated merge or unknown editorial trailer.

## 4. Determine the effects first

Let `p` be the parent snapshot and `q` the proposed snapshot. Define these sets by full identity and stored objects.

| Symbol | Definition |
| --- | --- |
| N | IDs in q and absent from p |
| X | IDs in p and absent from q |
| U | IDs present in both whose version OID changed |
| L | IDs present in both whose organising path or file/bundle location changed, even if also in U |
| T | IDs named by `Dot:` lines |
| O | Paths changed outside `dots/` |

**M05 · Scope.** Reject any nonempty X. Validate all changes, including assets, headers, byte-only edits, mode changes and untracked additions the proposal includes. For an editorial commit O must be empty. For `dot` and `revise`, T must equal `N ∪ U` and L must be a subset of U. If a changed dot also moves, include both paths in its moment. A pure move goes separately. No unnamed fixups or unrelated pre-staged files.

| M06 · Kind | Necessary and sufficient shape, subject to all other rules |
| --- | --- |
| `dot` | N nonempty, U empty, no review trailers. Initial assumptions get their own baselines. |
| `revise` | U nonempty and a reason present. N may be nonempty. Each existing named dot changes its own version. |
| `revisit` | Commit tree equals parent tree exactly. T is a nonempty subset of existing IDs. No content edits, moves or code. |
| Maintenance | No N, X or U. Either application changes and no changes under `dots/`, or nonempty L only and no application changes. No other maintenance case, including an empty commit, is accepted. |

For a move-only commit, reconstruct the ownership of every changed path at both endpoints. Account for exactly the relocated files and the directories implied by them. Reject an empty tree entry or unowned path even if no document version changed. The special activation commit precedes these classification rules. Reverting document content is another `revise`. An automatically generated `revert:` subject has no special rights over authored material.

**M07 · Decisions.** Each review pair must name a dependent in T and an assumption present with the same scope before and after the commit. Initial or changed scopes start at the post-state automatically and reject a redundant review line. A check requires a matching quote when scoped. A deferral requires an outstanding difference at the candidate before applying that decision, and a real day strictly after the commit's recorded civil day. Previously written deferrals never become invalid just because time passes. Use a separate `revisit` for an unchanged dependent when also editing a different dot. [Time and reasoning](04-time.md) defines exactly what moves.

**M08 · No editorial bypass.** Maintenance may change folders only with unchanged version objects and IDs. A typo, one space, changed confidence, a cover replacement and a complete reversal all require an editorial record. Format 1 deliberately avoids an author-controlled “minor” escape hatch. Make a small correction cheap with a short reason and a compact display. All source bytes remain accessible.

## 5. Derive one event and many effects

For each editorial commit produce one moment indexed by the full commit OID. Record its chain position, committer instant, recorded offset and civil date, kind, headline, optional reason, named IDs, decisions and an effect for each named ID. Each effect records the parent and resulting paths and version IDs when present, changed fields with absent values distinguished from zero or false, body and asset differences and any changes in relationships. New content has no previous version. An unchanged revisit still points to the actual version at that commit.

Per dot, compare **both** versions. Emit a set of facets when several apply. Facets are derived descriptions and can be combined in one moment.

| Facet | Trigger |
| --- | --- |
| Created | In N |
| Writing | Body bytes changed |
| Reasoning | `continues` or `assumes` changed in meaning |
| Position | Title, kind, status, confidence or source changed in meaning |
| Evidence | A non-cover asset name or bytes changed |
| Organisation | `born`, investigation label or explicit memberships changed |
| Presentation | Cover settings or image changed |
| Source only | Changed version without any preceding facet, such as YAML layout alone |
| Revisited | `revisit` includes the ID |
| Reviewed or deferred | Explicit decision on the pair, attached to the dependent |

Creation supplies the initial values once. Do not present all its initial metadata as individual revisions. A relocation alongside a revision is an additional path annotation. A maintenance relocation has no editorial moment but updates the path for historical retrieval.

Suppose one commit revises the supply thesis, adds a counterargument and checks a premise of the existing thesis. It appears once in the collection feed, once in the history of each named dot, and as a baseline change only on the explicitly checked pair. A shared event creates no new relationship by itself.

Compute semantic differences after applying kind and status defaults. Compare typed relationships as sets using normalised assumption scopes. Reordering them alone is source-only. Inspect body bytes independently. Editing a link in the body therefore changes the writing even when the resolved target set stays the same.

## 6. Rejection is part of the format

Diagnostics identify the rule, commit or candidate, relevant paths/IDs, observed and expected values and a reversible next step. Return all independent errors in a stable order. Suppress dependent noise after a parse failure.

| Candidate | Outcome and useful response |
| --- | --- |
| `fix: wording` changes “I agree” to “I disagree” | M08. Show the changed dot and propose a revision. Never reconstruct the new version from a missing editorial diff. |
| `dot: …` also edits an older piece | M06. Use `revise` with both IDs and the common reason. |
| A change to A and B names only A | M05. Show the missing B. Offer to split or include it. |
| `Checked: supply` for two named dependants | M02. Show the two possible pairs. Select explicitly. |
| Retitle plus unrelated CSS | M05. Split the writing from the application work. |
| Remove the last link in a cycle and add another | Evaluate the final graph. A valid simultaneous repair can pass. |
| A named review changes one byte | M06. Show the diff. The author can restore it or record a revision. |

## 7. Corrections and compatibility

An unpublished mistake may be amended or rebuilt. Revalidate every resulting commit. Published mistakes get forward corrections. An incorrect relationship is removed in a revision whose reason explains why. A mistaken review can be followed by a fresh honest review or an explicit change to the reliance. The original claim stays visible. Format 1 has no way to secretly retract a prior review.

There is no general-purpose override file that exempts arbitrary history from validation. If the verifier ever accepts an invalid prefix, freeze promotion and follow [the incident procedure](08-verification.md). A later repair needs a narrow, versioned rule with an explicit test. Removing sensitive material is a separate emergency and cannot be accomplished by marking a dot abandoned.

[Next · Time and reasoning](04-time.md)
