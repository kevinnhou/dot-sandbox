[dot](README.md) / 07

# Authoring

**One writer, several ways to write.** The terminal, a local editing page and a later native client should be able to express the same editorial intention. They use one planner, one checker and one commit operation. A change made by hand must be legible to the same reader.

## 1. An ordinary session

Start with a title and a sentence. The editor suggests an ID, today's date and the thought kind. It shows a live rendering. It doesn't ask for a category, an image, confidence or a plan for where the piece will go.

Save a draft as often as needed. **Save draft** keeps local material. **Record** creates one local editorial commit. **Publish** requests verification and acceptance on the remote. These are separate choices with separate outcomes. Autosave never commits or pushes. A publication failure cannot erase a successful local recording.

Open an older dot to revise it. A small comparison shows the text you started from and what you've changed. Write a short headline and, for a revision, why the change matters. If another piece needs changing for the same reason, bring it into the same proposal. A shared reason should make sense on every affected page.

From the reading layout, **Continue** opens a new draft with the predecessor already visible. A link launched from an investigation offers a checked membership for that investigation, clearly shown before recording. Other memberships start empty. **Rely on this passage** captures the actual source selection, previews it in context and tells you if the same text appears elsewhere. Adding a reference is simply inserting a link.

## 2. The review desk

List direct findings by changed premise, then show the dependent pieces beneath it. Give abandoned premises prominence. Keep changed context, open questions and suggested connections in distinct sections. A single count must state what it counts. For example, two premises changing in one dependent is two findings in one piece.

For each assumption present:

- The dependent's words and the premise it uses.
- The reviewed version, its date, the change that began the current divergence and the selected comparison endpoint.
- A passage-level or whole-piece diff, including any relevant illustration and withdrawal.
- The exact pair that will be checked, re-scoped, removed or deferred.

“Still holds” proposes a check, even if the body stays untouched. “Revise” opens the writing and leaves a separate, initially unselected check control. “Defer” proposes a return date. “Leave open” changes nothing. If the premise changes in another draft, invalidate the previous preview. Force a fresh decision against what would actually be recorded.

A batch lets the author tick individual pairs. Never check all dependencies merely because they are visible together. If some dependants are unchanged and others revised, present the two commits required by M06–M07 before proceeding. Each candidate is separately validated against its actual parent. If the second fails, show the first commit's real status and retain the remaining draft. Do not imply cross-commit atomicity.

### What the writer sees before recording

| Section | Example |
| --- | --- |
| Reason | “The deployment date moved. My cash flow estimate used the old date.” |
| Changed pieces | One new, one revised. Display each title, ID, path and exact text/asset changes. |
| Structure | Added a continuation. Joined one investigation. Left another unchanged. |
| Reviews | Checked `margins → supply`. `pricing → supply` stays open. |
| Consequences | Two new findings, one resolved by restoration, one deferral cancelled. |
| Public record | Show the final message, author metadata, selected files, origin URLs and asset previews. |
| Gate | Blocking errors, warnings, expected parent and whether the candidate is ready to record. |

Every “will” is computed from the current proposal. Changing the scope, file, author, message or parent makes the preview stale. On an empty draft offer Revisit only as an explicit choice.

## 3. Proposed command surface

This table describes the commands to implement in the rebuild.

| Command | Behaviour |
| --- | --- |
| `bun dot new` | Draft a piece. Accept title, ID, kind, source, predecessors and memberships. No automatic publication. |
| `bun dot revise <id>` | Start a proposal from this dot. Allow related existing pieces and new files in the same draft. |
| `bun dot continue <id>` | Shortcut for a new draft with one continuation. No new Git branch. |
| `bun dot revisit <id>` | Prepare an unchanged-tree moment. Allow additional IDs and explicit pairs. |
| `bun dot review [premise]` | Inspect related differences and prepare decisions. |
| `bun dot cover <id>` | Import, compare, replace, restyle or remove through the same draft. |
| `bun dot find <text>` | Locate a title, ID or phrase. Show matching text with context. |
| `bun dot status [--today YYYY-MM-DD]` | List local drafts, unrecorded changes, pending publication, active and deferred work. |
| `bun dot preview` | Show candidate scope, exact message, public diff, checks and resulting findings. |
| `bun dot record` | Accept the exact previewed candidate locally if it is still current. |
| `bun dot check [--at <oid>]` | Read committed state, explicitly excluding draft and unstaged content. Separate proposal check via Preview. |
| `bun dot publish` | Validate the chosen local chain and request promotion. Never force an update. |
| `bun dot edit` | Launch the private local writing interface against a selected repository. |

A command may combine draft, preview and record when all inputs are supplied deliberately. Non-interactive mode needs an explicit scope, expected parent and intent. Return structured outcomes and stable rule IDs. Initial exit classes are 0 for success including findings, 1 for invalid proposals, 2 for invalid invocation, 3 for stale or conflicting state, 4 for an incomplete or unavailable environment. Report an already-created commit even if a subsequent operation fails.

## 4. Local transaction

**A01 · Isolation.** Prefer a dedicated authoring checkout with its own attached local writing branch and no concurrent Git operations. A local browser service edits an isolated draft, never the user's arbitrary staged index. The CLI may also import selected unstaged files from a chosen checkout. Reject an unmerged, detached, rebasing or otherwise ambiguous target. For version 1 refuse recording with an already staged index or unrelated dirty tracked files. Report them and leave them intact. A clean dedicated checkout avoids disturbing application work.

**A02 · Base.** Record the concrete branch name, parent OID, draft revision number, base versions of every affected dot and the bytes of each selected path. Treat any parent change as stale, including unrelated fast-forwards. Recompute after an explicit refresh. A changed premise needs a new review even where a text merge looks trivial. Never use last-writer-wins for prose or decisions.

**A03 · Prepare.** Use a private temporary index initialised from the parent tree. Apply precisely the proposed paths, including the old representation removed by a bundle conversion, with literal path handling. Protect paths outside the collection. Compare final staged bytes, permissions and attributes with what the preview shows. Do not run a formatter over writing. Create the final commit object with its real tree, parent, message, dates, identity and any signature. The object is unreferenced while under review. A candidate written locally to Git is potentially recoverable even after rejection. Keep private imports out of the object store entirely.

**A04 · Validate.** Run the trusted checker on that exact object, including the chain, message, content and affected projections. Show the checked message and change summary. The record operation must refer to that immutable candidate. Validate again or invalidate the receipt if the checked inputs, rules, selected bytes or expected branch changed. A failure leaves the branch and ordinary index untouched and the user's draft recoverable.

**A05 · Advance.** Acquire the repository writer lock, recheck the concrete branch, worktree and draft, persist a small local recovery record and conditionally advance the named ref from the expected parent to the checked OID. The target ref is the commit point. A failed comparison means no advancement. Do not create a second commit or automatically retry against another parent. Git's [commit-tree](https://git-scm.com/docs/git-commit-tree) and [conditional update-ref](https://git-scm.com/docs/git-update-ref) supply the relevant object and comparison operations. Run required checks explicitly. This path cannot rely on ordinary commit hooks to perform them.

**A06 · Reconcile.** Ref advancement does not atomically update the worktree and index. Synchronise only the isolated checkout's affected paths, and only if the bytes still match the recorded base or selected proposal. Preserve any unexpected bytes and stop with recovery instructions. Never reset a shared tree to make a success report look clean. Verify the actual resulting OID and projection before clearing the recovery record. Keep the resulting commit link visible. Repeated submission of the same recorded candidate returns its existing result.

| Recovery record on restart | Action |
| --- | --- |
| Branch still at expected parent | No commit accepted by this attempt. Recover the draft and invalidate stale approval. |
| Branch at candidate or candidate already an ancestor | Recorded. Inspect reconciliation separately. Never create a duplicate. |
| Different history, checkout changed or uncertain | Freeze writes, preserve both copies, show base, candidate and actual IDs and require reconciliation. |

The recovery record, unsaved drafts and writer lock are local operational state. Losing them may lose unpublished work. It must never change the interpretation of accepted history. Use private files outside the tracked repository, atomic writes and a clear export option. Define and test draft recovery after a crash before calling autosave reliable.

## 5. Trust and access

The public site is static and contains no mutation route, repository write credential, draft data or local authoring service code. The editor is launched deliberately on the writer's machine. It can reuse local Git credentials for a deliberate publish action. There is no application user database.

Treat a browser on the same machine as a client that still needs authorisation. Bind only to loopback, use a per-launch secret with a short lifetime, require the expected host and origin, protect state-changing requests against cross-site submission, reject mutations via GET and avoid permissive CORS. No secrets in a public bundle, query string, history, logs or commit message. Give the editor named operations over one selected collection. Never send a draft to an external preview service or carry local write tokens into compiled output. Never expose an arbitrary shell, arbitrary file path reader or general Git command endpoint. Keep preview content inert and isolated.

For URL cover import allow only intentional public HTTP(S) retrieval in the local importer. Enforce byte, time and decode limits, forbid embedded credentials, restrict destinations and redirect handling, and never forward ambient cookies. If safe destination enforcement is unavailable, disable URL import and retain local files. Do not fetch external links in CI. Test against controlled fixtures.

Relevant design references include the OWASP guidance for [cross-site request protection](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [server-side resource fetching](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html). Treat local write access as a real trust boundary.

A later mobile editor can authenticate through the repository host, keep remote drafts private and submit the same format to protected verification. Public write access without authorisation is excluded. Remote identity, token lifecycle, conflicts and device recovery deserve a separate design before any such endpoint is deployed.

[Next · Verification](08-verification.md)
