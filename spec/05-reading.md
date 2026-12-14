[dot](README.md) / 05

# Reading

**Experience contract.** A stranger should be able to enter through one sentence. Someone who cares about the evolution of a thought should be able to spend an hour following it. Both people start on the same page.

## 1. The first screen

A small wordmark, two quiet controls for Stacks and Timeline, an indication of the selected time and a way to find a title. Give most of the space to a few stacks and the words under them. Use the same titles wherever the reader meets a piece.

Lead with the recently developed writing. Treat the page as a collection someone has left open at the place they last worked. Choose a few short labels, leave deliberate space between investigations and give the titles as much visual care as the drawings. Keep statistics, review management and administrative controls out of the opening composition. A reader who ignores the drawings must still be able to find and read a piece.

### Recommended arrangement

1. **In view.** A small field of recently written or substantively changed dots, each appearing once. Initial target six on a wide screen and three on a phone. A shared moment can illuminate several stacks. Show the short reason on selection, with a link to the entire moment.
2. **Investigations.** A sequence of named entries with a few representative stacks. The name opens the complete inquiry. An investigation started today can contain older writing. Do not promote every member as new.
3. **All writing.** A compact index with a stable title search and access to standalone pieces. A reader never has to know which investigation owns a thought.
4. **Latest activity.** A short list of moments, including reconsiderations and organisational changes, leading into the full timeline. This may move below the index or into the timeline during prototyping.

Use descending chain position of the last writing layer for In view, then ID in ASCII order. Order investigations by the last moment changing their label, roster or a member's writing layer, then starting ID. Break a same-commit tie deterministically. A revisit alone should not reshuffle the entire home page. Hold the layout steady while an item has focus. When returning, restore the prior view, date, selection and scroll anchor.

A new collection can start with one stack. No artificial empty grid, suggested categories or invitation to publish more. An empty collection gets a short empty state. An active time filter with no matches gets an explicit return to Present.

## 2. Stack grammar

A physical stack represents **one dot**. Its top says “what you can read here”. Its layers provide handles into the past. It never stands for an investigation, a folder or several dots changed together.

| S01 · Event or state | What to draw | What remains accessible |
| --- | --- | --- |
| Creation | First solid layer | Initial words, facts, reason if any |
| Writing, reasoning, position or evidence | One new layer for this dot, regardless of facet count | Exact change and the other pieces in the moment |
| Revisit, check or deferral alone | A fine dated mark beside the relevant layer | Decision, reason and baseline |
| Organisation, presentation or source-only change alone | Update the visible state at its own date, add a small history mark | Before and after, historical cover and membership |
| Return to an earlier version | A new layer if the transition qualifies | Same content, distinct occurrence and explanation |
| Abandoned | Quiet outline and a written status | Earlier solid states and the reason for retirement |
| Open question | An understated word beside the title | Resolution history, if any |
| Changed assumption | A small readable indication on demand | The premise, difference and last review |

**S02 · Counting.** A visible layer count is one for creation plus one for each later moment touching a layer-producing facet. One event can add one layer to each of several stacks, never several to the same stack. Layer count, total moments and distinct content versions may all differ. Label them accurately. In compact mode cap the physical height and retain the true number as text. Never draw a hundred overlapping hit targets.

**S03 · The top face.** A pure cover change updates the face at that snapshot without adding a slab. At rest the face always reflects the selected snapshot. Opening a named layer resolves to its own moment, including its cover then. The adjoining history marks let someone select a later presentation-only occurrence. Make the date visible so the change is intelligible.

### Interaction sequence

| State | Visible behaviour | Exit |
| --- | --- | --- |
| Rest | Dithered top face, crisp edges, slight hatch on one side, title below | Open the title or focus the stack |
| Focus | Separate the top layers slightly. Show first and latest dates and immediately connected titles. | Leave focus to settle, activate to open |
| Reading | Current prose, the stack in the margin and brief surrounding context | Follow a connection or open History |
| History open | A dated sequence of layers and marks. Gaps suggest elapsed time. Every entry has a short headline. | Choose an occurrence, or close without changing the page |
| Earlier occurrence | Selected layer draws forward, later layers recede only in the explicitly retrospective inspector. Text and context move to the chosen state. | Return to the enclosing reading position |
| Comparison | Two labelled dates, readable changes, a reason for each endpoint and links to intervening moments | Close to the previous selection |

Use hover as a preview, click or key activation as commitment. Moving the pointer away cannot undo an explicit choice. Arrow keys move within an open history control. Enter selects, Escape steps back one level. Do not hijack page scrolling, browser search or browser back. Touch gets visible controls for the same actions. The first tap on a title opens the article.

In the stack, a long gap should look longer than a short one without a year-long gap pushing later entries off screen. Try a capped logarithmic scale with exact elapsed time in text. The timeline's labelled calendar axis remains proportional. Avoid implying that stack thickness is a unit of time, confidence or quality.

## 3. The dot page

Start with the writing. Put the title, any meaningful status and current date in the same visual hierarchy as an essay. Display the source prominently for a note. Give the text a comfortable line length, approximately 60–72 characters at reading size. Keep technical metadata behind Details.

On a wide screen try a stable three-part spread. The left margin holds the stack, the centre the writing and the right margin nearby material. Give the centre priority over perfect symmetry. At intermediate widths move the context below the essay. On a phone present title, compact history trigger, prose, relationships and history in reading order. A sticky control must never cover focused text.

### The context of a piece

Use reciprocal labels with distinct meanings.

- **Grew out of / Developed into** shows direct continuation links. A convergence lists every predecessor and when it was connected.
- **Relies on / Used by** shows explicit assumptions, with the scoped passage where supplied. An open finding can show what changed since the relevant baseline.
- **Mentions / Mentioned by** shows ordinary references. Avoid duplicating inline prose as a long list unless requested.
- **Part of** lists every investigation with the date of inclusion. A starting dot can have a different title from the investigation.

A neighbouring preview never permanently replaces the selected writing. A reader following a link within an earlier snapshot retains that snapshot. The precise old passage and the then-current target are separate choices when a relationship spans several revisions.

### Reading a revision

Keep two separate modes, **Read** and **Changes**. Opening an earlier layer should first yield readable text. A change view can underline additions, strike through removals and present frontmatter or evidence changes in a concise list. Provide a plain text equivalent. Never rely on red and green.

Compare consecutive occurrences by default, using their actual object contents. Allow selecting any two occurrences of the same dot, including equal versions. For an unchanged revisit give the reason and decisions without an empty diff. For identical endpoints with intervening changes say “Same wording at both dates” and offer the intervening history. If a historical component cannot be reproduced, show its stored source and label it as such. Never replace it with today's asset or evaluate arbitrary historical code.

## 4. Investigations and branches

An investigation opens with its authored name, the starting piece and all explicit members. An investigation is a curated stream. Offer members in order of first admission in their current uninterrupted membership, with ties broken by creation then ID, as a linear alternative to the spatial view. A member's revision does not change its admission date. A separate activity filter lists moments involving members at the time, including admission and departure. For a departure consider membership immediately before the change as well.

The initial spatial arrangement can use a small graph of continuations **restricted to those members**. Keep disconnected members visible. Order the graph by topological readiness, using creation position and then ID for ties. A relationship to a non-member gets a quiet outward link with its title. Following that link does not add it to this investigation.

Within one view give a dot one full appearance. The same dot can be fully present in another investigation page. No global owner, smallest-group tie-breaker or automatic nesting. Where two parents meet at a child, reveal both routes on focus even if the compact layout draws only one. A single drawn parent is a layout convenience. It cannot win precedence in the data or hide the others behind a review warning.

An optional “Follow this line” interaction exposes direct next steps from the selected dot. At a fork, choose a path. At a convergence, show the alternatives left behind. Keep a reversible path through the selection. A branch has no permanent identifier. A later reader can take another path.

## 5. Three ways to see time

### Activity

One row per editorial moment, newest accepted first. Show actual dates, headline, kind and affected titles as they were at the event. Use a common reason once. A shared revision is one story. A moment page can expand each dot's exact changes and review decisions.

### Timeline

The second visual mode gives each dot a row over dates. Start at creation, tick each writing layer and mark the other editorial occurrences more lightly. Show where different rows share a single moment when someone focuses its tick. Expand one row into short dated excerpts. A line between two rows starts at the **declaration** of the relationship. A removed declaration ends its interval. Show coincident events as a count with an ordered popover or list. Multiple events on the same day must remain reachable.

Default to a short useful interval on large collections, with a clear fit-to-history control. Keep the selected dot and investigation on switching between Stacks and Timeline. In a mixed investigation a member may predate its admission. Distinguish the writing's life from time spent in the inquiry. Label a retrospective view of today's members explicitly.

### Historical collection

The time control changes the data supplied to **both** modes. Pin a commit and follow the collection there. Earlier labels, cover choices, findings and membership must all agree. No silhouettes of unborn dots inside a historical collection. The retrospective inspector can expose later events only after an explicit action to compare with a later endpoint or return to a later view. Keep a persistent date and a way back to Present.

For a first release, stepping from moment to moment and choosing a day is sufficient. Autoplay can wait. Where a time change removes the current selection, explain its absence at that date and offer the enclosing collection. Never switch silently to the latest article.

## 6. Addresses and retrieval

| Address | Contract |
| --- | --- |
| `/` | Current Stacks home |
| `/?view=timeline` | Current calendar view |
| `/<id>` | Current dot |
| `/-/investigation/<start>` | Investigation by starting ID |
| `/-/timeline` | Chronological activity |
| `/-/moment/<oid>` | One editorial event with its historical context |
| `/-/at/<oid>` | Collection at an exact accepted position |
| `/-/at/<oid>/<id>` | Exact historical occurrence of a dot |
| `/-/at/<oid>/-/investigation/<start>` | Investigation as it stood then |
| `/-/at/<oid>/<id>/<asset>` | Asset in that dot's bundle at that position |
| `/-/find` | Title and ID lookup with a stable empty-result state |
| `/feed.xml` | Latest editorial moments, one entry per commit |

Use full OIDs in persisted links. Pin the timeline with `/-/at/<oid>?view=timeline`, historical activity with `/-/at/<oid>/-/timeline` and search with `/-/at/<oid>/-/find`. Short forms are display-only. Encode a comparison on a dot route with `?compare=<older-oid>` and resolve both sides explicitly. A stored historical prose link must resolve an earlier accepted dot occurrence. An ordinary dot link in historical prose resolves within that same snapshot. Unknown IDs or missing intervals receive a clear missing state and a way back. Never send a reader to a similarly named dot. No hidden fallback to Present.

Search within a pinned collection stays within that prefix. The initial reader lookup covers ID and title. An author also needs body search. Feed entries use stable commit identities, historical titles, event reasons, escaped text and links to the event. Keep a bounded recent window, initially 50. No duplicate entries for multi-dot edits.

## 7. Visual direction and tests

Keep a monochrome ground. Start with white paper, near-black ink, fine rules, a literary serif for reading and a small monospace for precise labels. Newsreader and Geist Mono are candidates. Serve licensed files locally and test mixed Latin and Chinese titles with suitable fallbacks. The only optional chromatic accent belongs to an image. Avoid a dashboard of pills, connection counts and category colours.

Movement should explain an action someone just took. A layer slides out, a gap opens, a passage changes. Try immediate response and settling within 180–350 ms. Avoid permanent motion. With reduced motion, show the same state without travel. Keep focused and selectable text at a contrast target of at least 4.5 to 1 against the ground. Preserve visible keyboard focus, distinguish essential lines without colour alone and offer a linear text alternative to every drawing.

Prototype at 360, 768 and 1440 CSS pixels plus 200% zoom. Try long titles, a one-line thought, a thousand-word argument, a hundred revisions, no investigation, two overlapping investigations, a six-way fork and two incoming links with a simultaneous finding. No whole-page horizontal scroll, clipped controls, mandatory hover or unreadably tiny drawn labels. Verify reading and following ordinary links with scripting unavailable. Enhanced scrubbing may require a script.

[Next · Covers](06-covers.md)
