[dot](README.md) / 01

# Writing and thinking

A good first visit might last thirty seconds. Someone finds a title, reads four sentences, follows one link and leaves. The history should repay curiosity without charging an entrance fee.

A good return visit might start with a question the author couldn't answer when they wrote it. They discover a premise has changed, reread the exact passage they were relying on, and decide the argument still holds. That decision deserves a date even when the four sentences stay the same.

## 1. What is worth keeping?

**A dot** is a piece of writing someone might want to return to by name. It can be a question, a response to a source, a passing observation or an essay. Length is a poor test of identity. A one-line question can remain open for years. A long argument can still make sense as one address.

**A version** is the exact stored document and its assets. Return to the same bytes and the same version reappears. **A moment** records an editorial act. Restore old wording and a new moment points to an old version. Reconsider it without changing a byte and a different moment points to that same version.

**A relationship** says how two pieces of writing connect. **An investigation** names a question or theme the author wants to follow across a chosen set of dots. **A stack** is how the reader sees the development of one dot.

Each of these answers a different question. Reading them in concert is what makes the collection useful.

| When I say… | The smallest action that records it |
| --- | --- |
| “I want to keep this sentence.” | Create a dot. Give it a title and write it. |
| “I have a more precise way of saying that.” | Revise the same dot. Keep the address. |
| “I now think the opposite.” | Revise it if you are answering the same question. Give the reason for the reversal. |
| “There is a separate argument here.” | Create a new dot. Add a continuation if the argument grew out of the first. |
| “This conclusion falls apart if that premise changes.” | Declare an assumption, possibly limited to a passage. |
| “The reader may want this comparison.” | Link the relevant words. |
| “These pieces belong in the same inquiry.” | Include them in an investigation. Keep their own connections intact. |
| “I looked again and still agree.” | Revisit. Specify exactly which reliance you checked, if any. |
| “I no longer stand behind this.” | Mark it abandoned. Explain the change. Keep the historical text. |

A useful tie-breaker for the first two editing choices is **what should an old link take the reader to?** If the new piece is the best current answer at that address, revise it. If a reader should still be able to encounter the earlier piece as a separate, living argument, start another. A single commit can do both.

## 2. One inquiry, several lines of thought

Imagine an investigation called *The cost of intelligence*. You start with an observation about falling inference costs. Two subsequent thoughts explore adoption and memory capacity. A fourth asks where value accrues if both are true.

```mermaid
flowchart TD
    A["Cheaper inference"] --> B["New uses become viable"]
    A --> C["Memory per workload"]
    B --> D["Who captures the value?"]
    C --> D
    C --> E["A separate pricing thesis"]
```

The arrows run from earlier material to what developed from it. The declaration lives on the developing dot. E can be outside the investigation. A source note about a pricing methodology can be inside it without any connecting arrow.

A **branch** is a path a reader could follow. B and C make a fork. D is a convergence. There is nothing to name or open before writing B. There is no intellectual main branch, designated winner or requirement to finish an alternative.

Suppose E challenges C's conclusion. Its origin remains C. An assumption would assert something stronger. If E depends on a specific measurement in C while rejecting the interpretation, it can both continue C and assume just that passage. The text should explain the disagreement.

### Synthesis and reconsideration

What a Git user might call a squash is a new explanation that continues several pieces. The source pieces are still readable and keep their statuses. Carry forward only the assumptions the synthesis actually uses. An earlier open question remains open until the author resolves or abandons it.

What a Git user might call a rebase is a session of reconsidering affected reasoning. Open the premise, inspect each dependent argument, check it, change it or defer it. The session can span several days. No historical commit moves.

Actual Git branches remain useful for unpublished work and verification. A branch name never becomes a category, a reading order or an assertion about beliefs.

## 3. Why membership is explicit

A continuation records a connection you can defend in words. Membership records an editorial choice about what belongs together. A research note may contribute to two inquiries without bringing every later piece into both. Equally, a collection of photographs can share a theme with no causal relationship at all.

Start an investigation on an existing dot when a name becomes useful. Include earlier pieces in the same moment if you wish. The investigation first exists at that moment. Its members may be older. Show “Included in November · written in April” when the distinction matters.

The editor should offer “Continue in this investigation” when launched from one. From a general dot page it should offer the relevant options without preselecting every association. No silent inheritance. A newly captured dot can always stand alone.

A name can be a question or a phrase. A question can be resolved while its investigation keeps growing. The project has no investigation completion percentage, automatic dormancy or inferred hierarchy.

## 4. The reader and the writer

A reader needs clear prose, a way into its development, and a way back. The first sentence and the reason a piece changed should be easier to find than its object ID.

An author needs a quick path from noticing to writing. Leave confidence, classification beyond the default kind, connections, cover choice and further work optional. Keep outstanding reviews discoverable without turning each visit into an inbox. Publishing an argument with open questions is legitimate.

The public archive shows deliberate writing and its history. Draft keystrokes, private prompts, previews, diagnostics and rejected commits stay outside that experience. An accepted public commit, including its message, is public material. Write accordingly.

## 5. Design tests

Before adding a concept, try explaining it through these situations.

1. I have one sentence and no plan. Can I save it without organising anything?
2. Someone linked to my argument two years ago. Can they read both what I said then and what I think now?
3. A piece contributes to two investigations. Can I develop it in a third direction without inheriting the first two?
4. I noticed a connection today between two older pieces. Can someone find that discovery on today's timeline?
5. I changed my mind and later changed back. Does the excursion survive?
6. I revisited a premise with no edit. Does the record show the decision without pretending the prose grew?
7. I close the site and open the repository in a text editor. How much of the writing can I still understand?

The [casebook](examples/README.md) makes these questions concrete. [Documents](02-documents.md) defines what the author actually writes.
