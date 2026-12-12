# Version control

This document specifies how [dot] reads Git: what a dot is in a Git tree, which commits count, what every commit must satisfy, how review decisions are recorded and outstanding reviews derived and what the build guarantees when it succeeds. Every rule is stated so that a program can decide it and every guarantee in §17 follows from the rules and the assumptions in §4.

ARCHITECTURE.md refers here for identity, commit validation, history extraction, reviews, caching, version identity and deployment history requirements. If the two disagree, this document applies.

## 1. In plain terms

- A dot is a file such as `on-attention.mdx` or a folder `on-attention/` holding `index.mdx` and the dot's images. The name is the dot's id and its address: `/on-attention`. Folders above it only organise.
- A commit titled `dot:`, `revise:` or `revisit:` with a `Dot: on-attention` line becomes a moment in the public history. Other commits are maintenance, titled with a code type such as `fix:` or `chore:` or with no `word:` at all. A title starting with any other `word:`, or a `Dot:`, `Checked:` or `Defer:` line in a maintenance commit, is rejected, so nothing meant as writing is silently ignored.
- Every commit that reaches `main` must leave the collection valid. Checks run on real commits: in the CLI before it commits, after committing (a warning), before every push (a block) and in every build (the final word).
- Dots are never deleted or renamed. Retire one by marking it `abandoned`.
- Once a dot continues another, it always does. What it assumes can be dropped.
- A dot can say it `continues` or `assumes` another. When an assumed dot's writing changes, the build reports a finding: "re-check this". A commit carrying `Checked: <id>` clears it. Findings are computed from Git every time, so there is no separate record to keep in sync.
- A bad commit that gets published is never rewritten. An override says how to read it instead.
- History is re-checked in full on every build, so rules can grow but should not tighten.

## 2. Scope

In scope:

- What counts as a dot in a tree and its identity across moves.
- The commit message grammar and the rules every commit must satisfy.
- Correcting published commits without rewriting history.
- Extracting moments and the complete set of dot versions.
- The relationship edges history depends on, how review decisions are recorded and how outstanding reviews are derived.
- Caching, local checks and deployment requirements.

Out of scope: the content schema beyond what history needs (it applies at `HEAD`, in the content build; ARCHITECTURE.md §14.2), rendering, search and discovery.

The deliberate limits this document sets are listed in plain terms, with the rest of the system's, in ARCHITECTURE.md §20.1.

## 3. Principles

These explain why the rules look the way they do. A new problem should be solved at this level before a special case is added.

1. **Check real commits, not predictions of them.** Validation runs on commit objects or, in the CLI, on exactly the tree, parent and message it is about to commit. Nothing guesses what Git will do with a message (§14).
2. **Every published commit is a valid state.** Rules apply to every commit on the chain, not only editorial ones. The only exception is an explicit override (§9).
3. **One name per dot.** The id is the file or folder name, the URL slug and the key used in edges and trailers. Nothing duplicates it (§5).
4. **Dots are permanent.** Ids are never removed, renamed or reused. Retirement is a status (§8.1).
5. **Authored decisions live in Git; everything else is derived.** Relationship edges live in dot frontmatter. Review decisions live in commit trailers. Findings, backlinks and indexes are recomputed from them on every build (§11).
6. **One reader.** `parse` (§5) is the only definition of a dot file's frontmatter and body. Every component that reads dots uses it. Rules compare source text as written, frontmatter and Markdown syntax included, never the rendered page.
7. **Rules grow by addition.** The whole chain is re-checked on every build, so a change that would reject an accepted commit fails at once (§18).

## 4. Assumptions

### 4.1 Git behaviour

- **A1.** Objects are immutable and named by the SHA-1 of their content.
- **A2.** A blob's name depends only on its bytes and a tree's name only on its entries (names, modes and object names). Neither depends on where the object sits or which commit holds it.
- **A3.** A commit object lists its tree and its parents in order. The first parent is the branch the commit was made on.
- **A4.** `git cat-file --batch` reads object names from stdin and writes `<sha> <type> <size>\n<content>\n` for each or `<name> missing\n`. The size prefix makes the framing exact for any content.
- **A5.** In a shallow clone, the boundary commit still lists its parents and `cat-file` reports those parents as missing.
- **A6.** A commit made with `--allow-empty` has the same tree as its parent.
- **A7.** SHA-1 collisions do not occur in this repository. Hardened SHA-1 in Git detects the known attacks; this is the same assumption every Git user makes.
- **A8.** Git runs the `post-commit` hook after `commit`, including `commit --amend`, after `cherry-pick` and `revert` and after each commit `rebase` replays, and cannot be blocked by it. `git merge`, `git am` and `rebase --apply` make commits without it, running other hooks. A rebase, `rebase --apply` included, keeps its state in a `rebase-merge` or `rebase-apply` folder of the repository until it ends, and at the end runs `post-rewrite` once, with the argument `rebase`, while that folder still exists. Git runs `pre-push` before updating any remote ref, passes `<local ref> <local sha> <remote ref> <remote sha>` lines on stdin and aborts the push if the hook exits non-zero.

A1–A6 were checked against Git 2.50.1 and A8 against Git 2.54.0 (§19).

### 4.2 Repository preconditions

These are configured outside the code.

- **P1.** `main` is protected against force pushes and deletion.
- **P2.** `main` requires linear history. Squash merging and merge commits are disabled in the repository settings. A squash merge composes one message from several commits, which turns their trailers into a rejected commit. Work reaches `main` by pushing; a branch is published by rebasing it onto `main` locally and pushing, which keeps the SHAs that `pre-push` checked. GitHub's own rebase merge gives every commit a new SHA and committer, so it is not used.
- **P3.** The repository uses SHA-1 objects (`git rev-parse --show-object-format` prints `sha1`).
- **P4.** `.gitattributes` stops Git guessing which files under `dots/` are text: dot text (`dots/**/*.mdx`) and text assets such as `dots/**/*.svg` are stored with LF line endings, and every other file byte for byte (`dots/** -text`). So what is stored never depends on the author's platform or Git settings, and no binary asset is converted as if it were text.
- **P5.** No tool rewrites files under `dots/` as a side effect of committing. Formatters and `lint-staged` exclude `dots/`. Dot files change only when the author changes them or runs a tool that says it will.

The build checks P3 and G1 enforces the part of P2 it depends on. P1, P2's merge settings, P4 and P5 cannot be checked by the build; §17 states which guarantees depend on them.

## 5. Definitions

**Chain.** For a commit `h`, the chain is `c_0, …, c_n` where `c_n = h`, `c_{i-1}` is the first parent of `c_i` and `c_0` has no parents. The build operates on the chain of `HEAD`. `pre-push` checks the chain of each commit it pushes in the same way (§14.3), so wherever this document says `HEAD`, it means the tip of the chain being checked. Under P2 every commit on it has at most one parent.

**Day.** The calendar day a commit is on is its committer time shifted by the offset from UTC its committer line records, written `YYYY-MM-DD`. It is the committer's own day: a revision made at 09:00 on the 9th at +11:00 is on the 9th, not the 8th. It is read from the commit alone, never from a clock or a local setting, so every machine gives the same day (T11). A time outside the years 0000 to 9999 gives the nearest day in that range. Dates an author types, `born` and a deferral's, are their own day too, and `bun dot` takes today from the local date (§14.1), so every day a page or a command shows means the same thing.

**Parent tree.** `tree(p)` for the first parent `p` of `c` or the empty tree when `c` is a root commit.

**Mode.** A tree entry's mode is read as Git reads it: its digits as an octal number, of which only the file type counts and, for a regular file, the owner's execute bit. A regular file is `100644`, or `100755` if it is executable, a symbolic link `120000`, a directory `40000` and anything else a submodule `160000`. So an entry written `040000` is a directory and one written `100664` an ordinary file, as `git ls-tree` shows them. A mode with a digit that is not octal makes its tree unreadable, and extraction fails.

**Id pattern.** `^(?!index$)[a-z][a-z0-9]*(-[a-z0-9]+)*$`: lowercase letters, digits and single hyphens, starting with a letter, other than `index`. An id is therefore never empty, never equals `-`, never starts with `_` and never contains `.`.

**Reserved name.** `index` names a bundle's text. Vercel also serves anything stored as `<path>/index` at `<path>`: `/index` is the homepage and a bundle file `sub/index` is also served at `sub` (§19). So `index` is never an id (the id pattern) and never an asset's name (W3).

**Cover.** A bundle's asset named `cover.webp`. History knows the name for one reason: a cover is not part of what a dependant relies on (§11.2). In every other way it is an asset: part of the dot's version (§16), a content change (R2) and listed in a moment's `Change.assets`. Whether it is a valid picture is a content rule of the site (ARCHITECTURE.md §13.8, §15.3), not a rule of history, so a commit that adds a bad one is accepted and the build at `HEAD` then fails.

**Bundle.** A directory strictly below `dots/` that contains an entry named `index.mdx`. Its id is the directory's name and its object is the directory's tree. Its text is its `index.mdx`; every other file in it is an asset.

**Dot file.** A file under `dots/` named `<name>.mdx` that is not inside a bundle. Its id is `<name>`. Its object and its text are the file's blob. It has no assets.

**Dot.** A bundle or a dot file. In a tree, each dot has an id, a path, an object, a text blob and assets (a map from path within the bundle to blob).

**Working tree.** What authoring and the development preview read in place of a tree: the files under `dots/` that Git would stage with `git add --all`. These are the files it tracks and the files it does not track and does not ignore (`git ls-files --cached --others --exclude-standard`). Git's own answer decides, by `.gitignore`, `.git/info/exclude` and the author's ignore file, so a file it ignores, such as `.DS_Store`, is not in the working tree and no file name is special. The names are Git's too: the disk is asked only what is at each listed path, never what the files there are called, because a disk may keep an accented name in a Unicode form, or a letter case, that Git does not record. A listed path has no file if nothing is there, or a folder is, or a folder above it is now a file or a link, which Git does not look inside. Its dots, bundles and layout are read with the definitions above. Each file's mode is the one Git would record: a link is `120000` and a regular file is `100644`, or `100755` if it has the execute bit and `core.fileMode` is on. So an executable dot is reported under W1 as soon as it is written. With `core.fileMode` off, as on a file system with no such bit, every regular file is `100644`.

**Other change.** `other(c)` is true when `tree(c)` and its parent tree differ at any path outside `dots/`.

**Parse.** `parse(b)` is a function of a blob's bytes only. It returns `⊥` unless:

1. The bytes are valid UTF-8.
2. After replacing CRLF with LF, the text starts with `---\n` and contains a later line that is exactly `---`.
3. The text between them parses as a YAML 1.2 mapping under the core schema, with no duplicate keys and no collection nested more than 32 deep. The root mapping is level one, and a flow sequence entry such as `[key: value]` counts as both a sequence and a mapping. It is written as data alone: keys, values and the punctuation between them, with no comment, anchor, alias, tag or directive.
4. The mapping means exactly the JSON it becomes: every mapping key is a string, every number is finite, every whole number is within ±(2^53 − 1) and every number written in decimal has the value the JSON shows, so `0.10` and `1e2` pass but `0.1e-400`, which becomes `0`, does not.

Otherwise it returns `{ frontmatter, body }`: the mapping as JSON and the text after the closing `---` line. Under the core schema `2026-10-15` is a string, not a date. Comments and anchors are excluded because YAML reads neither and reports no error, so typed text would be lost: `title: Issue #3` would be `Issue`, and a quote could narrow to its first words. A value that holds `#` or `&` is quoted. Tags are excluded, the core schema's own included, because frontmatter has no need for them, quotes already make a string and YAML libraries read them differently: `yaml` rejects `!!float 1`, which YAML 1.2 reads as a number, and converts YAML 1.1's `!!timestamp` and `!!set` unless told not to (§19). Aliases are excluded because one can expand exponentially and frontmatter has no need for them either. The depth limit is checked before the YAML is composed: YAML libraries compose recursively, so without it the deepest frontmatter that parses would depend on the runtime's call stack, and Bun, which runs the local checks, read nesting that Node, which builds the site, could not (§19). Rule 4 stops parse silently changing a value: without it `.inf` and `.nan` become `null`, a long number loses digits, a tiny one becomes `0` and the keys `1` and `"1"` merge (§19). Parse does not apply the content schema, so schema changes never change how old blobs parse.

**Edges.** A dot's frontmatter may contain `continues` and `assumes`. Each, when present, is a list whose entries are either an id (a string that matches the id pattern) or a mapping with key `id` (an id) and optional key `quote` (a quote or a non-empty list of quotes) and no other keys. A quote is a string whose normalised text is not empty: one of whitespace alone would match any text. An entry yields the edge `(type, target, quotes)`, where `quotes` is the set of its quote strings, empty for the short form. A dot's edges are well-shaped when both keys have this form and no `(type, target)` pair appears twice. Two edges are the same when their types and targets are equal and their quotes normalise to the same set, `{ norm(q) }`, so rewrapping a quote or changing its spaces changes nothing that history compares.

**Withdrawn.** A dot is withdrawn when its frontmatter has `status` equal to `"abandoned"`.

**Whitespace.** The characters JavaScript's `\s` matched in 2026: U+0009–U+000D, U+0020, U+00A0, U+1680, U+2000–U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 and U+FEFF. The set is listed rather than left to the runtime, so an update to Unicode cannot change how history is read. Wherever a rule says whitespace or a pattern uses `\s`, it means this set.

**Normalised text.** `norm(s)` replaces CRLF with LF, replaces every maximal run of whitespace with one space and trims leading and trailing whitespace.

**Letter case.** Comparing case-insensitively folds only the letters A–Z to a–z, so that, like whitespace, it cannot change with a Unicode update. Patterns written with `/i` ignore case the same way.

**Snapshot.** For a well-formed commit `c` (§6), `S(c)` maps each id to its dot in `tree(c)`. For an overridden commit that is not well-formed, `S(c) = S(p)` (§9.1). The empty tree is well-formed and its snapshot is empty. `edges(x, c)` and "withdrawn at `c`" are read from `S(c)(x)`.

**Ids.** `ids(c) = dom S(c)`. `ever(c_i)` is the union of `ids(c_j)` for `j ≤ i`.

**Versions.** `versions(x)` is the set of objects `S(c)(x).object` over every `c` on the chain with `x ∈ ids(c)`.

**Changed dots.** `Δ(c)` is the set of ids `x` where `S(p)(x)` and `S(c)(x)` differ in path or object, treating an absent id as a distinct value.

**Content change.** A dot's content differs between two commits when `norm` of its text, frontmatter included, differs or its assets differ.

## 6. Well-formedness

A tree is well-formed when:

- **W1.** Every entry under `dots/` is a directory or a regular file with mode `100644`. There are no symlinks, executables or submodules.
- **W2.** Every path under `dots/` is valid UTF-8 and no two are equal when compared case-insensitively.
- **W3.** Every file under `dots/` is a dot file or lies inside a bundle. A bundle contains no `.mdx` file other than its own `index.mdx`, no file named `index` and at least one asset.
- **W4.** Every dot's id matches the id pattern.
- **W5.** No two dots have the same id.
- **W6.** Every dot's text parses (is not `⊥`) and its edges are well-shaped.
- **W7.** Every edge's target is the id of a dot in the same tree and no dot has an edge to itself.
- **W8.** The `continues` edges form no cycle of two or more dots. W7 already rules out a dot that continues itself.

A commit is well-formed when its tree is.

W3's "at least one asset" gives every content a single representation: a dot without assets is always a file, so moving a file into a folder of its own cannot produce a new version without changing content.

## 7. Commit messages

### 7.1 Normalisation

A commit's message is the part of its commit object after the first empty line (A3). Before any rule applies it is normalised: CRLF becomes LF, trailing whitespace is removed from each line and leading and trailing blank lines are removed.

A message that is not valid UTF-8 is non-editorial if `near` (§7.4) does not hold for its lossy decoding and rejected otherwise.

### 7.2 Grammar

```text
message    = subject [ LF LF body ]
subject    = kind ": " text           ; text starts with a character that is not whitespace
kind       = "dot" | "revise" | "revisit"
body       = [ reason LF LF ] trailers
reason     = every paragraph before the final one
trailers   = trailer *( LF trailer )  ; the final paragraph
trailer    = key ": " value
key        = 1*( ALPHA | DIGIT | "-" )
value      = one or more characters, starting with one that is not whitespace
```

Paragraphs are separated by exactly one empty line, so a message with two empty lines in a row does not match. The reason is the text between the subject's blank line and the trailer block or the empty string.

This grammar is the definition. Git's own trailer parser is not used, because it accepts forms such as `Dot:id` without a space (§19).

### 7.3 Trailers

| Key | Value | Meaning |
| --- | --- | --- |
| `Dot` | An id | The commit concerns this dot. |
| `Checked` | An id | The named dots' edges to this target were reviewed against its current state (§11). |
| `Defer` | An id, one space, a date `YYYY-MM-DD` | Review of the named dots' edges to this target is postponed until the date (§11). |
| `Co-authored-by`, `Signed-off-by` | Any | Accepted and ignored. |

Keys are case-sensitive. `T(c)` is the list of `Dot` values in order, `Checked(c)` the list of `Checked` values and `Defer(c)` the list of `Defer` values. `type(c)` is the subject's kind.

### 7.4 Classification

`CodeTypes` is `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`.

A message's subject word is the lowercased `w` when the subject matches `/^\s*([A-Za-z]+)\s*:/`; otherwise it has none. Subjects such as `feat(ui): …`, `feat!: …` and `Update on-attention.mdx` have no subject word.

`near(c)` holds when one of these is true:

- The subject word exists and is outside `CodeTypes`.
- The subject matches `/^\s*(dot|revise|revisit)(?:\([^()\r\n]*\))?!?\s*:/i`. Each of these three kinds with a scope, a breaking-change marker or both is still a near miss, even without trailers. Scoped or marked code subjects such as `feat(ui)!:` remain maintenance.
- Any line matches `/^\s*(dot|checked|defer)\s*:/i`.

`editorial(c)` holds when all of these hold:

- The message matches the grammar in §7.2.
- The trailer block contains at least one `Dot` trailer and every key in it is listed in §7.3.
- Every line after the subject matching `/^\s*(dot|checked|defer)\s*:/i` is a trailer of that exact key inside the trailer block, with a value of the form in §7.3. The subject is left out because a `dot:` subject always matches.

Each commit is classified as exactly one of:

| Class | Condition |
| --- | --- |
| Editorial | `editorial(c)` |
| Non-editorial | `¬near(c)` |
| Rejected | `near(c) ∧ ¬editorial(c)` |

`editorial(c)` implies `near(c)`, because no kind is in `CodeTypes`, so the classes are exhaustive and disjoint. A commit that looks editorial, such as `Revise: x`, `revise: x` without a trailer, one containing `Dot:on-attention` or a `chore:` carrying `Checked: on-attention`, is never silently dropped.

Every subject word outside `CodeTypes` is either a kind or rejected. Words for future kinds are therefore already reserved: no accepted commit can use one (§18). Site code commits use the conventional types or a subject without a leading `word:`.

## 8. Commit rules

Rules are evaluated for every commit on the chain, with overrides applied (§9.1): an override with a message replaces the message the rules read, and one without exempts its commit. A violation fails the build and names the commit, the rule and the ids involved; a commit that breaks G3 is reported through the W rules it breaks, and an overrides file that breaks H1 through the O rules. `p` is the first parent of `c`.

### 8.1 All commits

*In plain words:* every commit has one parent, a title that is not rejected and a valid tree. It never deletes or renames a dot, a new dot appears only in a `dot:` commit, a quote added to an edge must appear in the body of the dot it quotes, and no dot stops continuing another while both are there.

- **G1.** `c` has at most one parent.
- **G2.** `c` is not rejected (§7.4).
- **G3.** `c` is well-formed (§6).
- **G4.** No dot disappears: `ids(p) ⊆ ids(c)`. Renaming a dot's file or folder removes one id and adds another.
- **G5.** A dot appears only in its `dot` commit: if `ids(c) ⊄ ids(p)`, then `c` is editorial with type `dot`.
- **G6.** Quotes match when written: for each dot `x` and each edge `e ∈ edges(x, c)` with quotes, unless `x` has the same edge at `p` (§5), every quote `q` has `norm(q)` as a substring of `norm` of the target's body at `c`.
- **G7.** A `continues` edge stays while the dot it names does: for each dot `x ∈ ids(p) ∩ ids(c)` and each `y ∈ ids(c)` that `x` continues at `p`, `x` continues `y` at `c`.

G7 makes a line of thought permanent. `continues` says what a dot grew out of, which no later change of mind alters, so lines, and the investigations that name them (ARCHITECTURE.md §4.2), only grow. `assumes` says what a dot relies on now, so it can be dropped. Adding a `continues` edge, and changing or removing its quotes, are allowed. A link written by mistake is amended out before it is pushed. After that, the commit that removes it is exempted by an override without a message (§9.1). A dot that is taken off the site (§9.2) leaves `ids(c)`, so the edges naming it can go.

G4 and G5 make ids permanent and give each dot exactly one birth. A dot is retired by setting `status: abandoned`. §9.2 covers the rare case of taking one off the site.

### 8.2 Editorial commits

*In plain words:* a writing commit changes nothing outside `dots/` and only the dots its `Dot:` lines name. A `dot:` adds dots that never existed before, a `revise:` changes dots that exist and says why, and a `revisit:` changes nothing at all.

- **E1.** `T(c)` has no duplicates.
- **E2.** `other(c)` is false. An editorial commit changes only files under `dots/` and by D2, R3 and V1 only the dots it names. Site code, including a new MDX component, goes in an earlier non-editorial commit.

Then by type:

**`dot`**

- **D1.** For each `x` in `T(c)`: `x ∉ ever(p)` and `x ∈ ids(c)`.
- **D2.** `Δ(c) = set(T(c))`.

**`revise`**

- **R1.** For each `x` in `T(c)`: `x ∈ ids(p)`.
- **R2.** For each `x` in `T(c)`: `x`'s content differs between `p` and `c`.
- **R3.** `Δ(c) = set(T(c))`.
- **R4.** The reason is not empty.

A revise may move a dot as long as its content also changes. A move with no content change belongs in a non-editorial commit.

**`revisit`**

- **V1.** `tree(c) = tree(p)`.
- **V2.** For each `x` in `T(c)`: `x ∈ ids(c)`.

The reason is optional for `dot` and `revisit`.

### 8.3 Review trailers

*In plain words:* `Checked:` and `Defer:` lines go only in `revise:` and `revisit:` commits, and each names a dot that a dot in the commit relies on. `Checked:` cannot vouch for a quote that no longer matches, and a `Defer:` gives a real date for a dot not also checked.

- **K1.** `Checked` and `Defer` trailers appear only in `revise` and `revisit` commits.
- **K2.** `Checked(c)` has no duplicates. For each `P` in it, some `x ∈ T(c)` has an edge to `P` at `c`.
- **K3.** For each `P` in `Checked(c)`, every quote on an edge from a dot in `T(c)` to `P` matches `P`'s body at `c`, as in G6. A quote that no longer matches is updated by revising the dependant, not acknowledged.
- **K4.** For each `Defer` value `P d`: `d` is a valid calendar date, `P ∉ Checked(c)`, no other `Defer` in `c` names `P` and some `x ∈ T(c)` has an edge to `P` at `c`.

### 8.4 HEAD

*In plain words:* at the tip, the overrides file is valid, and nothing the site serves, besides dot pages and their assets, sits at an address a dot could ever have.

- **H1.** The overrides file satisfies O1–O4 (§9.1).
- **H2.** No URL the site serves, other than dot pages and their assets, has a first path segment that matches the id pattern, and nothing that could serve one goes unread. Like every rule, it reads Git objects as `HEAD` holds them. The homepage `/` has no first segment, pages live under `/-/`, files such as `/feed.xml` and `/favicon.ico` contain `.` and Next.js serves its own files under `/_next/`; none of these can be an id.

  The site's addresses come from `src/app/` and `public/`, which the check reads as Next.js serves them (§19):

  - An entry of `public/` serves its own name.
  - A folder in `src/app/` serves its own name. A route group `(name)/` or a slot `@name/` adds no segment, so its entries are read in its place, and a private folder `_name/` serves nothing.
  - A metadata file serves its own name, except that a generated image such as `icon.tsx`, `apple-icon.tsx` or `opengraph-image.tsx` drops its extension (`/icon`; in a route group or slot Next.js adds a suffix, `/icon-<hash>`, which is just as id-like) and a generated `sitemap.ts` can also serve the folder `/sitemap/`. Which files are metadata files, numbered ones such as `icon1.png` included, follows Next.js's own list with its default page extensions (`.js`, `.jsx`, `.ts`, `.tsx`). Robots, the manifest and the favicon are metadata only directly in `src/app/`, not in a route group or slot. A test compares each file's address with the one Next.js's own functions give it, at the top and in route groups and slots, and which files are metadata inside the dot route.
  - A route handler, `route` with any extension, serves its folder's address. Other files, such as `layout.tsx` or `globals.css`, serve nothing.

  The check fails if a top-level entry serves a name that matches the id pattern, if a top-level folder is a dynamic segment other than the dot route, such as `[slug]/`, `[...rest]/` or `[[...maybe]]/`, because it would serve every dot's address, or if anything in the dot route `[id]/` other than its page and its asset route `[...path]/` serves a URL, because that URL would sit among the dot's assets. A dynamic segment deeper down, such as `-/moment/[sha]/`, follows a name that is not an id and is fine. It also fails on anything that could serve addresses it does not read: an `app/`, `pages/` or `api/` folder at the top of the repository, a `pages/` folder in `src/`, a `proxy` or `middleware` file in either place, a Vercel configuration file at the top (any `vercel.*`, such as `vercel.json`, `vercel.ts` or `vercel.toml`), an intercepting route such as `(.)name/` in `src/app/` and a symbolic link or submodule standing for `src/app/`, `public/` or anything in `src/app/`. Next.js options that change addresses, such as `basePath`, `rewrites` or `pageExtensions`, are set in `next.config.ts`, which is code the check cannot read, so a test allows only options known to leave addresses alone. Next.js reports none of these collisions itself: it silently serves one of the two or fails with an internal error (§19). No dot can therefore collide with a site route, now or later.

`HEAD` needs no rule of its own to be well-formed: no override can name it (§9.1), so G3 applies to it like any other commit.

The content schema is checked against `HEAD` in the content build (ARCHITECTURE.md §14.2, C1 in §15.3), not here.

## 9. Overrides

### 9.1 Correcting a published commit

Published commits are never rewritten (P1). A commit that breaks a rule after it is pushed, for example through a web edit that skipped the local checks, is corrected with an override.

Overrides live in `vcs/overrides.json` and are read only from the tip of the chain being checked, `HEAD` in the build, never from earlier commits. A missing file means there are no overrides, so the file exists only once one is needed:

```json
[
  {
    "commit": "3316f78b04a0099fa568e1df3fb7172502f8edc4",
    "note": "Pushed from the web editor without a reason.",
    "message": "revise: attention isn't the problem\n\nA month mostly off my phone.\n\nDot: on-attention"
  }
]
```

*In plain words:* the overrides file is a plain list of entries, each naming a commit on the chain once and saying why in a note, with nothing ambiguous about how it reads.

- **O1.** The file is UTF-8 JSON in which no object repeats a key and nothing nests more deeply than parse allows (§5). It is a list of entries, each an object with the keys `commit` and `note`, an optional `message` and no others. Every value is a string of Unicode text, which rules out an escape such as `\ud800` that stands for half a character.
- **O2.** `commit` is 40 lowercase hex characters and names a commit on the chain.
- **O3.** No two entries name the same commit.
- **O4.** `note` contains a character that is not whitespace.

Semantics:

- With `message`, the commit is classified and validated using that message, normalised as in §7.1, instead of its own. All rules apply.
- Without `message`, the commit is non-editorial and exempt from every rule in §8.1–8.3. Its file changes still apply to the fold (§12.4).
- Either way, an overridden commit that is not well-formed keeps its parent's snapshot (`S(c) = S(p)`), so the next well-formed commit is compared with the last valid state. A dot that first becomes valid after such a commit is born in that next commit, which must therefore be its `dot` commit.

Use a replacement message if the same changes can pass with a different message. For a maintenance correction, remove the `Dot:`, `Checked:` and `Defer:` lines as well. If the committed changes cannot pass with any message, a note-only override exempts them and records no moment. Run `bun dot check` after committing the override to verify the whole chain.

No override can name the commit whose tree holds it. A commit's name is the SHA-1 of an object that names its tree (A1, A3), so the file would have to contain a hash of itself. The tip being checked is therefore never overridden, and a mistake is always corrected by a later commit.

O1 applies the principle behind parse (§5): each value means exactly what it says. JSON itself would keep the last of two equal keys without a word, and an unknown key would be ignored. A file that cannot be read as a list of entries, because it is not UTF-8 JSON, nests too deeply, repeats a key or is not a list, applies no entry: with a key repeated, one of its two values is unknown. Otherwise, when the file breaks O1–O4, every entry that names a commit on the chain still applies, the first if several name it, unless its message is not text, so that one build reports every problem.

O2 makes a stale override fail the build rather than do nothing, so a typo in a SHA or a rewrite that P1 failed to prevent, is reported.

Editing the overrides file is a non-editorial commit. It may be pushed together with the commit it overrides, because every check reads overrides from the tip it is checking.

### 9.2 Taking a dot off the site

Dots are retired with `status: abandoned`, not deleted. When one must come off the site anyway, for example because it was published by mistake:

1. In one non-editorial commit `c`, remove every edge and body link to it and delete its file or folder. G4 rejects `c`.
2. In a following commit, add an override for `c` whose note gives the reason.

The id stays in `ever`, so it can never be reborn (D1). Its moments stay in history and pages show its id as plain text (ARCHITECTURE.md §13.4). The repository is public, so earlier versions remain readable in Git.

## 10. Moments

*In plain words:* every accepted writing commit becomes one entry in the public history, recording for each dot it names what changed: fields, words and assets.

Each commit on the chain that is editorial (after overrides) and passes its rules produces one moment.

Moments, findings (§11.3) and `history.json` are produced only when no rule in §6–9 fails. On any other chain a snapshot can be undefined (§5), so nothing is derived from a state the build rejects, and a report lists its problems alone.

```ts
type Id = string;
type Version = string; // object SHA-1 (§16): a blob for a dot file, a tree for a bundle
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

type FieldChange = { from?: Json; to?: Json }; // an omitted side means the field was absent

type Change = {
  from: Version | null; // null for type "dot"
  path?: { from: string; to: string }; // present when the dot moved
  fields: Record<string, FieldChange>;
  assets: Array<{ path: string; op: "add" | "del" | "mod" }>;
};

type Diff = Array<{ op: "same" | "del" | "ins"; text: string }>; // kept apart from history.json (below)

type Moment = {
  sha: string;
  at: number; // committer time, Unix seconds
  day: string; // the day the commit is on (§5), YYYY-MM-DD: the committer's own
  type: "dot" | "revise" | "revisit";
  ids: Id[]; // T(c), in trailer order
  reason: string | null; // null when empty
  versions: Record<Id, Version>; // S(c)(x).object for each x in ids
  changes: Record<Id, Change>; // keyed by id; empty for "revisit"
  checked: Id[]; // Checked(c)
  deferred: Array<{ id: Id; until: string }>; // Defer(c)
};

type History = {
  parser: number; // PARSER_VERSION
  head: string;
  moments: Moment[]; // chain order, oldest first
  dots: Record<Id, { path: string; version: Version }>; // S(HEAD)
  versions: Record<Id, Array<{ version: Version; commit: string }>>; // each object, with the first chain commit holding it
  removed: Id[]; // ever(HEAD) \ ids(HEAD); non-empty only through §9.2
  findings: Finding[]; // §11.3
};
```

Construction for `x` in `T(c)`, with `old = S(p)(x)` and `new = S(c)(x)`:

- `fields` contains every frontmatter key whose value differs between `old` and `new` under JSON deep equality. A key missing on one side has that side omitted, so adding confidence is `{ to: 60 }` and removing it is `{ from: 60 }`. Edges are frontmatter, so relationship changes appear here. For `dot`, `old` is empty, so every field appears with only `to`.
- `assets` lists the asset paths added, deleted or modified.
- The word diff of `old.body` and `new.body` uses `diffWordsWithSpace` from the `diff` package, pinned to an exact version. For `dot`, `old` is empty, so it is one `ins` of the whole body, or nothing when the body is empty.

Word diffs are kept out of the fold, every check and `history.json`. A diff depends only on two text blobs, so the step that writes `history.json` computes each moment's diffs from them and writes them beside it, in a file of the moment's own, `.generated/diffs/<sha>.json`, mapping each id in its `changes` to its `Diff`. So `history.json` stays small, a page reads only the diffs it shows and the reports after a commit never compute one. For a chain that breaks a rule the step removes both, so `.generated/` holds the history of the chain it last wrote, or nothing, never one the build rejects.

Order is chain order: moments oldest first, and findings as §11.3 says. `at` is for display only, as `day` is for showing a date; committer times need not increase along the chain.

A dot's "last revisited" moment is the last in chain order whose `ids` include it, and pages show its `at`. It need not be the moment with the latest `at`. Pages look it up by id in `history.json`. Nothing maps file paths to ids through history, because the id is the name.

This section and §11.3 fix what moments and findings hold and their order. The rest of `History`, and how it is split into files for pages, is settled when pages first read it.

## 11. Reviews

A review answers: since this dot started relying on that one, has the part it relies on changed and has the author looked? Everything here is derived from the chain, so it needs no state beyond dot files and commit messages.

### 11.1 Baselines

*In plain words:* a dependant's baseline is the last time it looked at what it relies on: when the edge was added or its quotes last changed, or a later commit that checked the target, whichever is latest.

An edge instance `e = (B, type, P, quotes)`, where `quotes` is the set its quotes normalise to, is present at `c` when `B` has that edge at `c`, as §5 compares edges.

`start(e)` is the first commit of `e`'s current unbroken presence: the smallest `k` such that `e` is present at every `c_j` with `k ≤ j ≤ n`. Changing an edge's quotes, other than in whitespace, ends one instance and starts another. So does removing an edge and adding it back: each says afresh what the dependant relies on.

`checks(e)` are the commits `c` after `start(e)` that are editorial (after overrides) with `B ∈ T(c)` and `P ∈ Checked(c)`.

`baseline(e)` is the latest commit in `{ start(e) } ∪ checks(e)`.

### 11.2 Relevant state

*In plain words:* what counts as a change to the target is a change to its body and assets (its cover aside), or only to the quoted passages if the edge quotes it, and whether it has been abandoned.

What a dependant cares about in its target `P` at commit `c`, written `rel(e, c)`:

- For an edge without quotes: `P`'s `norm(body)`, its assets other than its cover (§5) and whether it is withdrawn.
- For an edge with quotes: the set of its normalised quotes that occur in `P`'s normalised body and whether `P` is withdrawn.

Frontmatter other than `status` is excluded. Retitling `P`, changing its confidence or editing its own edges never raises a finding for its dependants.

`P`'s cover is excluded too. It is a picture the site draws on `P`'s block (ARCHITECTURE.md §13.8) and says nothing about the argument a dependant relies on, so adding, changing or removing one never raises a finding. Without the exclusion, every new cover would raise one on each dot that assumes `P`. `rel` is derived (§18), so the exclusion needs a new reading and nothing of what is accepted changes.

### 11.3 Findings

*In plain words:* a finding says "what you rely on has changed since you last looked". It lasts until a commit checks it, the edge goes or changes, or the target returns to how it was. A deferral hides it until a date, unless the target changes again.

For each edge instance `e` present at `c_n`, a finding exists exactly when `rel(e, c_n) ≠ rel(e, baseline(e))`.

`since(e)` is the first commit of the current unbroken run in which `rel` differs from its value at the baseline: the smallest `k` such that `rel(e, c_j) ≠ rel(e, baseline(e))` for every `c_j` with `k ≤ j ≤ n`. Like `start(e)`, it looks only at the current run, so a change that is reverted and later made again dates from the second time.

```ts
type At = { sha: string; moment: boolean; at: number; day: string }; // a commit, whether it made a moment (§10), and its committer time and day (§5), so that a maintenance commit, which has no moment, is as datable as any

type Finding = {
  dependent: Id; // B
  type: "continues" | "assumes";
  target: Id; // P
  baseline: At; // baseline(e)
  since: At; // since(e)
  from: Version; // P at the baseline
  to: Version; // P at HEAD
  withdrawn: boolean; // P is withdrawn at HEAD but was not at the baseline
  dependentWithdrawn: boolean; // B is withdrawn at HEAD
  deferredUntil: string | null;
};
```

A finding is identified by `(dependent, type, target, baseline.sha)`. Its age runs from `since`. Findings are listed in the chain order of their `since`, then by dependant, type and target. A baseline or `since` can be a maintenance commit, which has no moment page, so each says whether it made a moment.

`withdrawn` applies to both types of edge: a `continues` finding whose target is abandoned is marked like an `assumes` one. A dependant that is itself withdrawn keeps its findings, marked `dependentWithdrawn`. Tools leave them out of every count and list them only when asked for everything (ARCHITECTURE.md §8.6): an abandoned dot is no longer maintained, but if it is taken up again its findings return with their ages.

**Deferrals.** Let `d` be the latest editorial commit (after overrides) after `baseline(e)` with `B ∈ T(d)` and a `Defer` value naming `P`. `deferredUntil` is that value's date if `rel(e, d) = rel(e, c_n)` and `null` otherwise. The test is `P`'s relevant state: a further change to `P` sets the deferral aside, and a return to the state it was deferred in brings it back. Deferral never removes a finding; tools hide it until the date (ARCHITECTURE.md §8.6).

**Dates.** The fold and the build never read the clock: they count a finding with a deferral on record as deferred, whatever its date. Only tools that report to the author compare the date with today (§14), hiding the finding while today is before it. So the same chain gives the same findings on every build (T11).

**New findings.** A report about a window of commits, such as the commit just made, calls a finding new when its `since` lies in that window (§14).

**Recording outcomes.** Each outcome has a test named after it (ARCHITECTURE.md §18.4).

- **F1. Still holds, or the change does not matter.** A `revisit` naming `B` with `Checked: P`, its reason optional. The baseline advances. A quote that no longer matches cannot be checked (K3): `B` is requoted instead (F4).
- **F2. Revised in response.** A `revise` of `B` with `Checked: P`. The baseline advances.
- **F3. No longer depends.** Any commit that removes the edge, usually a `revise` of `B`. G7 keeps a `continues` edge, so this is how an `assumes` edge ends. The edge and its finding are gone.
- **F4. Reliance narrowed or moved.** Any commit that changes the edge's quotes other than in whitespace, usually a `revise` of `B`. A new instance starts, with a new baseline.
- **F5. Deferred.** A `revisit` or `revise` naming `B` with `Defer: P <date>`. The finding is hidden until the date, while `P` stays as it was deferred.
- **F6. Left unresolved.** Nothing. The finding remains.
- **F7. Condition disappeared.** `P` returns to its state at the baseline. The finding is gone.
- **F8. Dependant retired.** Any commit that withdraws `B`, usually a `revise` of it. Its findings stay, marked, and leave the counts.

## 12. Extraction

*In plain words:* the build reads history straight from Git objects with a fixed number of Git processes, notes what each commit changed under `dots/`, then goes through the commits oldest first, checking every rule and re-checking only what each change can affect.

### 12.1 Processes

Extraction uses a constant number of Git processes:

1. `git rev-parse --show-object-format --is-shallow-repository --verify --quiet HEAD` answers three questions at once. The object format must be `sha1` (P3), the repository must not be shallow, and the third line is the starting commit. For a commit that `pre-push` is given, `<sha>^{commit}` takes the place of `HEAD`, so a pushed tag gives the commit it names, and a name that gives no commit fails.
2. If `HEAD` does not resolve, `rev-parse` exits 1, which it also does when `HEAD`'s branch exists but is damaged. `git symbolic-ref --quiet --no-recurse HEAD` names the branch and `git show-ref --exists <branch>` (Git 2.43) must exit 2, meaning the branch does not exist: `HEAD` is unborn and the chain is empty. Anything else fails, so a damaged repository never reads as an empty one.
3. One `git cat-file --batch` process serves every object read. `--batch-command --buffer`, which flushes only when asked, was timed against it on a history of the author's expected size and gave no gain (§19).

No other Git command runs during extraction: no `git log`, no text diff output to parse and no process per file or per commit. Every process reads only what this clone holds, as stored. `GIT_NO_REPLACE_OBJECTS=1` ignores replace refs, which exist only in the clone that made them and would make its verdict differ from the build's (T9). `GIT_NO_LAZY_FETCH=1` (Git 2.45) stops a partial clone fetching each object it lacks with processes of its own, so the object counts as missing (§12.2).

### 12.2 Walk

Starting at `HEAD`, follow first parents until reaching a root commit. A commit in the fact cache (§13) supplies its parent and tree from there; any other commit's object is read and its facts computed (§12.3). Then one pass over the whole chain asks the object reader for every commit on it, so a commit the repository lacks fails extraction whatever the caches hold.

If `cat-file` reports any object extraction reads as missing, extraction fails with "incomplete history", whatever the cause. By A5 this catches a shallow clone even if the shallow check in §12.1 were skipped, and with lazy fetching off it catches a partial clone. `cat-file` also answers `missing` for a loose object it cannot read, so the message says the object is "missing or unreadable" and names no one cause, with `git cat-file -t <sha>` for Git's reason and `git fsck` for the rest.

The object reader never leaves a read waiting. When `cat-file` stops, is killed (the message names the signal), answers in a shape or an order it should not, or announces an object larger than a buffer can hold (4 GiB in Bun), every read still waiting is rejected in Git's or the reader's own words, and the process is stopped.

### 12.3 Facts

For each commit `c` not in the fact cache, compute its facts from the commit object and the two trees:

```ts
type Entry = { mode: string; sha: string };

type Facts = {
  parents: string[];
  tree: string; // so that a child's facts can be computed when this commit's come from the cache
  committedAt: number; // committer time, in seconds since the Unix epoch
  committedOffset: number; // the committer line's offset from UTC, in minutes east
  message: string; // normalised (§7.1); its lossy decoding if not valid UTF-8
  messageIsUtf8: boolean;
  sameTree: boolean; // tree(c) = parent tree
  changes: Array<{ path: string; from: Entry | null; to: Entry | null }>; // every differing entry under dots/, trees included
  otherChanged: boolean;
};
```

The tree comparison descends only into subtrees whose SHAs differ. Outside `dots/`, any differing entry sets `otherChanged` without descending further. Inside `dots/`, every differing entry is recorded, directories included, so a bundle's new tree SHA is known without another read. Entries whose bytes are identical in both trees are skipped without being decoded.

Each path appears at most once in `changes`. A path whose entry changes type, such as a file replaced by a folder of the same name, is one change with both sides. A name that is not valid UTF-8 is kept as U+0000 followed by its bytes read as Latin-1: no tree entry name contains U+0000, so it cannot collide with a valid name and W2 can find it. A file named `dots` lies outside `dots/`.

Rename detection is not used. Identity comes from names, not from matching content.

Every blob that appears as a `to` entry with a `.mdx` name is parsed once and the result, with its edges, a digest of its normalised text for comparing content (§5), a digest of its normalised body for comparing relevant state (§11.2) and whether it is withdrawn, is stored in the blob cache. By induction along the chain, every text blob in `tree(c_j)` was parsed at or before `c_j`.

### 12.4 Fold

Process the chain from `c_0` to `c_n`, keeping:

- `entries`: path → entry under `dots/`, equal to `tree(c)` restricted to `dots/` after each step.
- The dots derived from it, the snapshot and the W1–W8 violations, each kept with the entry, dot, id or edge it is about and re-checked only when a change can affect it.
- `ever`, `versions` and the first commit for each `(id, version)` pair.
- For each edge instance: its start, its latest check, its latest deferral, `rel` at those commits and the changes to its target's relevant state after its baseline, from which `since` follows.

For each commit: record the state before, apply `changes`, record the state after, classify the message (§7.4) with overrides applied (§9), evaluate the rules (§8), emit a moment if one is due and update the review state (§11).

The fold applies every commit's changes, including non-editorial, rejected and overridden ones, so `entries` always equals the real tree.

A commit that is neither well-formed nor overridden fails the build, and its snapshot is undefined (§5). The fold carries on regardless, letting the dot with the first path stand for an id that more than one dot has, so that one build reports every problem.

The snapshot is kept apart from the dots in the tree. It follows them except where §9.1 holds it at `S(p)`, and an id whose dot changes while it is held is brought up to date when it next follows them. Δ, `ever` and `versions` are all read from the snapshot, so a held stretch hides no change from them.

The fold is pure: its output depends only on the chain's objects, the overrides at its tip (`HEAD` in the build), `PARSER_VERSION` and the rule code.

### 12.5 Cost

Object reads are bounded by the number of commits on the chain, for the pass that confirms each is present, plus the differing tree entries of the commits not in the fact cache, plus the folders of `src/app/` and the top of `public/` at `HEAD` (H2). Each blob is parsed at most once per `PARSER_VERSION`. The fold is linear in the number of commits plus dot changes plus edge changes. Findings add, for each edge instance, work in the number of changes to its target after its baseline: a target with `d` dependants that changes `k` times costs at most `d · k` comparisons of relevant state, each a comparison of digests or, for a quoted edge, a search for its quotes in the target's body. Word diffs are not part of the fold (§10).

Extraction has been measured on a history of 12,000 commits and 3,650 dots (§19). With the caches full, a check of all of it takes about a quarter of a second and the report after one more commit about a third; with no cache it takes between 1.6 and 4.3 seconds, the more the more dots share one folder, because Git then hands over that folder's tree for every commit.

## 13. Caching

`PARSER_VERSION` is an integer in `src/lib/history/`. It is incremented whenever parse, normalisation, edge extraction, fact extraction or diff output changes, including a change to the pinned `yaml` or `diff` version. It counts those changes: each adds a reading that names the pinned versions of both packages and the readers' fingerprint, and a test fails if an installed version or the fingerprint differs from the newest reading. The count is the record of changes made on purpose. What keeps a stale value from loading is the readers' identity, below.

There are two caches of history, and a third for the content rules, one file each in `.next/cache/dot/` at the root of the working tree being checked:

| Cache | File | Key | Value |
| --- | --- | --- | --- |
| Blob | `blobs.json` | blob sha | `parse(b)`, its edges, the digests of its normalised text and body and whether it is withdrawn |
| Fact | `facts.json` | commit sha | `Facts` |
| Body | `bodies.json` | blob sha | What the body was found to use: its links, the components it names and the content rules it breaks whatever else the site holds (ARCHITECTURE.md §15.3) |

The body cache is the content layer's, not history's: it is opened beside the other two and is not read by the fold. Whether a link goes anywhere, and whether a component is registered, depend on the rest of the site at `HEAD`, so they are decided on every run from what the cache holds. Its file records `PARSER_VERSION`, because a body is what `parse` gives, and an identity of its own: the history readers' identity and a digest of the source of `src/lib/content/`, with the installed versions of `yaml`, `diff` and `@mdx-js/mdx` and of every package those depend on, which is where a body is parsed. Changing the reader or any of those packages changes it, with no reading added, because what the content rules find may change in either direction without changing what history means (§18).

Every value is a function of its key and of how history is read, so a key needs no more than the object's SHA; `PARSER_VERSION` and the readers' identity below are recorded once, in the file's header, which also holds a digest of its entries.

Rules, overrides and review state are not cached. The fold runs in full on every build, so changing a rule or an override never requires invalidating a cache.

The readers' identity is a digest of the source of every `.ts` file in `src/lib/history/`, by name and bytes, and of the installed versions of `yaml` and `diff` and of every package they depend on (none, today). Versions are read from what is installed, not from the lockfile, because that is what runs. A file whose `PARSER_VERSION` or identity differs from the running code's, or whose entries do not match its digest, is discarded like one that fails to load: whole, as if it were empty. So no edit to a reader goes unseen, whatever inputs a test holds, and damage that still reads as JSON, such as one changed character, is found as truncation is. Any edit to the engine, a comment included, empties the caches once, which costs time and nothing else: 4.7 s at the planned size (§19). Where the source is not on disk, as in a bundle for another runtime, or a package is not installed, there is no identity, and the caches start empty and write nothing.

A test also fingerprints what parse, normalisation, edge extraction and fact extraction return on fixed inputs that use every field of the values cached, and compares it with the newest reading. It no longer guards the caches, which the identity does. It asks for a new reading when a change to a reader changes what it returns, so that the change is recorded.

A run writes a file only when it added a value to it, and only once extraction has succeeded. The file keeps every entry it held and gains the run's, so rewritten history costs nothing but the room its commits took and a branch switch loses nothing; deleting `.next/cache/dot/` is always safe. A file is written under a name of its own and then renamed into place, so a reader finds the old file or the new one and no file is ever half-written. A cache that cannot be written, because its folder or the permission to write there is missing, costs time and nothing else.

## 14. Local checks and CLI

Every local check runs the same fold and rules as the build, on real objects (Principle 1), and reaches its verdict through the same function. `bun dot check` checks what the build checks: every commit on the chain against §6–9, then the dots at its tip against the content rules (ARCHITECTURE.md §15.3). `bun run check`, and so CI, runs it on `HEAD`. The hooks run `bun dot check --hook <name>`, passing on the arguments and input Git gives them. They live in the tracked folder `.githooks/`, which `bun install` makes Git's `core.hooksPath`, so every clone and worktree runs the same ones.

**Which rules reached the verdict.** The fold and the history rules are read from Git, but the content rules are code: the components the site has (`src/mdx/components.ts`), the frontmatter schema and the body reader. The build runs the commit's own copy. The local checks run the working tree's, so a verdict is about a commit and also about the rules it was reached with, and the two are the same only where the working tree's rule code (`src/lib/`, `src/mdx/`, `package.json` and `bun.lock`) is the commit's. Every verdict is therefore given with one more fact: which of those files differ from the commit checked, staged or not. Each door that gives a verdict says so beside it, passing or not: `bun dot check`, the CLI's commit and its refusal, `post-commit` and `pre-push`. `pre-push` says so and lets the push through, since refusing would stop a push whenever unrelated site code is half edited; the build is still the gate (T9). One more Git process, `git diff --name-only <commit>` over those paths, finds them.

Findings are never problems, so they never change an exit code, and they are reported only when there is no problem to report (§10). Only a report about particular commits knows which findings they caused, so only the reports after a commit (§14.2) name new findings. `bun dot check` and the build give totals after their verdict: the findings outstanding, leaving out those whose dependant is withdrawn, and how many of them have a deferral on record. They print nothing about findings when there are none. `pre-push` prints nothing about them, because they never stop a push.

Tools that compare a deferral's date with today, `bun dot status` and the reports after a commit, take today as the local date where they run. `--today <date>` sets it, and so does the environment variable `DOT_TODAY`, which reaches the hooks Git starts, so tests can fix it.

### 14.1 CLI

`bun dot new`, `bun dot revise`, `bun dot revisit` and `bun dot review` compose messages that satisfy §7 and check the exact commit before making it:

- A summary is a non-empty single line. Additional paragraphs belong in the reason. Each `--checked` names one id, and each `--defer` supplies one id and one date in `YYYY-MM-DD` form. Files and relationships are checked on the candidate, including whether the date exists on the calendar.
- Authoring resolves ids in the working tree (§5). If more than one current path claims an id, it names the paths and stops. A revision stages the current file or bundle and any indexed files from its previous location when the dot moves or changes form.
- The message is written to a file. `p` is `HEAD` and `tree(c)` is `git write-tree` of the index, which is what `git commit` without paths commits. The CLI first stages the dots it was asked about, as `git add --all` would; anything else already staged is committed too, and the rules then reject it (E2).
- Git makes that commit as an object that no branch names, with `git commit-tree`, and the check reads it as the tip of its chain, as the build and `pre-push` read a commit, with the overrides it holds.
- If every rule holds, `git commit --cleanup=verbatim -F <file>` makes the commit for real. Git, and not the CLI, decides what it makes: a merge in progress gives it a second parent, and a hook can change its message or its tree. So the CLI reads the commit back and compares its tree, parents and message with the candidate's. Where they agree, the two commits differ only in their dates, and in a signature when signing is on, which no rule reads. Where they differ, it says which, gives the verdict on the commit Git made and fails if that verdict has problems.
- If a rule fails, or Git refuses, as when a hook fails, the CLI commits nothing and puts the index back as it found it. So does anything else that stops it before the commit is made: Git having no name to give the candidate, or the check finding the history incomplete. Writing the author made, a new dot's file included, stays in the working tree.

Under P5 nothing changes the index between the check and the commit, so the CLI's verdict equals the build's (T9).

### 14.2 post-commit and post-rewrite

`.githooks/post-commit` runs after each commit that `commit`, `cherry-pick`, `revert` or `rebase` makes (A8). It runs the fold on `HEAD` and reports:

- Every problem the build would report, wherever it is on the chain, with how to correct it. Each problem has a fix, which says what to change. A commit not yet pushed is amended, or rebased if it is further back. Each commit also says what to do if it is already pushed, since it is never rewritten: an earlier commit gets an override (§9), with the corrected `message` when only the message is wrong and without one, which exempts it, when what it changed is wrong (G1, G4, G6 and the W rules); the tip, which no override can name yet, is corrected by a new commit, which may carry the override. A problem with what is read from `HEAD` alone (O1–O4, H2 and the content rules) needs only a new commit, and the report mentions no override: one could not answer it, and a note-only override of the commit it is reported on would take that commit's moment away for nothing. A problem in a published commit fails the build and stops every push until it is corrected, so it is reported as soon as it is known. The CLI's refusal of a commit it has not made says only what to fix.
- The commits in its window that change dots without being editorial (after overrides), which will not appear as moments: those whose `Δ` is not empty.
- The findings new in its window (§11.3), then the number outstanding and the number hidden by a deferral whose date is still to come, leaving out findings whose dependant is withdrawn. It prints nothing about findings when none is new and none is outstanding.
- Discovery hints for dots changed in its window (ARCHITECTURE.md §11).

Its window is the commit just made. For `post-rewrite` after a rebase, it is the new commits that Git lists on its input.

It never blocks. While a rebase is in progress, which its `rebase-merge` or `rebase-apply` folder shows, it stays quiet; `.githooks/post-rewrite` reports once when its argument is `rebase`. After `commit --amend` post-commit has already reported, so `post-rewrite` with `amend` does nothing. `rebase --apply` replays commits without `post-commit` but ends with `post-rewrite`, so it reports once, like any rebase. A commit made by `git merge` or `git am` is first reported after a later commit or by `pre-push`.

The report aims to finish in under a second with warm caches (ARCHITECTURE.md §17.2). It meets that by making the check cheaper, never by checking less: it reaches its verdict through the same function as the build, over the whole chain, so it cannot disagree with it. A time over the target is recorded in §19 and becomes work on the cost; the report still runs in full.

### 14.3 pre-push

`.githooks/pre-push` reads the pushed refs from stdin (A8). For each ref with a non-zero local SHA, it checks that commit's chain as the build would, with overrides read from that commit and the content rules applied to it, and exits non-zero on any problem. A tag is checked as the commit it names, and a deletion pushes nothing to check. A line it cannot read stops the push: a gate that guessed would let it through. This is the local gate: what it accepts, the build accepts (T9). The one thing it cannot see is a component refusing what a dot gives it, which shows only when the page is rendered.

`git push --no-verify` skips it. The build then fails and §9 applies.

### 14.4 No commit-msg hook

There is no `commit-msg` or `prepare-commit-msg` hook. Such a hook has to predict the commit. Git keeps or strips `#` lines depending on how `git commit` was invoked and for `--amend` the new commit's parent is not `HEAD`, which the hook cannot reliably detect (§19). A check that predicts wrongly approves commits the build rejects.

## 15. Deployment

### 15.1 Requirement

The build needs every commit and tree on the chain of the deployed commit. §12.1–12.2 enforce this: a missing object fails the build. Nothing else in this section is needed for correctness.

### 15.2 Mechanism

Vercel clones about ten commits by default. Two ways to get full history, in order of preference:

1. Set `VERCEL_DEEP_CLONE=true` for production and preview deployments. It is documented by third parties, not by Vercel, so the build does not rely on it alone: step 2 still runs whenever the clone is shallow.
2. If the clone is still shallow, run `git fetch --unshallow https://github.com/<owner>/<repo>.git` before extraction. This works without credentials because the repository is public. The owner and repository come from the build environment (`VERCEL_GIT_REPO_OWNER` and `VERCEL_GIT_REPO_SLUG`), never from the code, so the same code builds any copy of the repository. Where they are not set, or `DOT_NO_UNSHALLOW` is, nothing is fetched and the guard of §12.1 fails the build, saying the clone is shallow and to fetch the rest; setting it on a preview shows that failure there.

Preview deployments of other branches run the same checks on those branches' chains.

### 15.3 Order

`history.json` and what pages read are written to `.generated/` (gitignored). Extraction runs before `next build` and `next dev`, because pages read it:

```text
bun scripts/build.ts  →  history  →  next build
bun scripts/dev.ts    →  history  →  next dev, re-running history whenever HEAD moves
```

The history step is the one function the rest of `bun dot check` uses (§14): make the history complete (§15.2), reach the verdict, and only if it holds no problem write `.generated/`. A history or a dot that breaks a rule stops the build in plain words before Next.js starts. `.generated/` is one run's work or nothing: a run that does not finish, whether a rule is broken or a step fails, such as a file of a bundle that the clone cannot read, removes what is there, so nothing is ever built from half a history. What is written is `history.json` with each moment's diffs, and `content/`: each dot's frontmatter and body as `parse` reads them and each file of a bundle as the commit holds it. Pages read only `content/`, so the site shows exactly what was checked, however the working tree has changed since.

Next.js runs on the Node that `package.json` names in `engines`, which is the line Vercel and CI use, and not on whichever `node` the shell finds first; a different one stops the build, saying which.

The dev script watches `.git/logs/HEAD`, which Git appends to whenever `HEAD` moves: commits, checkouts, resets and rebases. A history that breaks a rule is reported and the server stays up. In development pages read the working tree (§5), so a dot being written shows before it is committed, and a file Git ignores does not count. Preview checks the draft path layout, reports ambiguous ids, and checks the opened dot's parse, edge shape and content. The history check still validates relationships across Git snapshots when the candidate is made. A dot added or removed makes the script ask the server for two addresses no dot can have, which is what makes it rebuild its list of addresses (§19).

The `.next/cache/dot/` directory is kept between builds by Vercel's build cache. Losing it costs time, not correctness (T7).

## 16. Version identity

A version of dot `x` is an object `v ∈ versions(x)`: the blob of a dot file or the tree of a bundle. Anything that needs "the dot as it was" can store `(x, v)`. Reviews store nothing: their baselines are commits, from which versions follow (§11).

Properties:

- It does not depend on path (A2). Moving a dot does not create a new version.
- It survives commit rewrites, because rewriting changes commit SHAs but not the objects of unchanged content.
- Equal content means equal version (A2, A7) and W3 gives each content a single representation. Reverting a dot to earlier content returns it to the earlier version.
- It covers frontmatter and assets, so a metadata or image change produces a new version. `Change.fields`, `Change.diff` and `Change.assets` keep these apart and reviews consider only what matters to them (§11.2).
- It can be checked: `(x, v)` is valid exactly when `v ∈ versions(x)`, which the fold computes.
- It covers every state of `x` at every commit on the chain, including maintenance commits. The text of any version is read by object SHA through the same object reader (§12), which is how historical search reaches wording no moment shows.

Tools write versions; authors never type them.

## 17. Guarantees

Each statement holds whenever the build succeeds.

**T1. Totality.** Every commit on the chain, read with its override if it has one, is exactly one of: editorial and keeping every rule for its kind, non-editorial and keeping every rule in §8.1, or overridden without a message and so exempt.

*Proof.* An override without a message makes its commit exempt (§9.1). Every other commit is classified by the message the rules read, its own or its override's, into exactly one class (§7.4). A rejected commit violates G2. An editorial commit violating G1–G6, E1–E2, D1–D2, R1–R4, V1–V2 or K1–K4, or a non-editorial one violating G1–G6, fails the build. ∎

**T2. Complete history.** Every commit on the chain is present, and every fact the fold uses was computed from the chain's own objects, in this run or an earlier one.

*Proof.* §12.2 asks for every commit on the chain and fails on any that is missing, as it does on any object it reads. A fact not computed in this run comes from the cache, whose values were computed from the objects they are keyed by (T7). ∎

**T3. Every commit is a valid state.** Every commit on the chain that is not overridden is well-formed. `HEAD`, which the site is built from, is always well-formed. The content rules apply only at `HEAD` (ARCHITECTURE.md §15.3), so of an older commit this promises only that it is well-formed, not that checking it out gives a site that builds.

*Proof.* G3 for non-overridden commits. §9.1 defines `S` for overridden ones, so the snapshot is always defined. No override can name `HEAD` (§9.1), so G3 applies to it. ∎

**T4. Faithful moments.** For a moment at `c` with first parent `p`: every `x` in `ids` changed between `p` and `c` (for `dot` and `revise`); no other dot changed; no path outside `dots/` changed; and `changes[x]` is computed from `S(p)(x)` and `S(c)(x)` alone.

*Proof.* E2 gives `other(c) = false`. D2 or R3 gives `Δ(c) = set(T(c))` and V1 gives an unchanged tree for revisits. §10 computes each change from the two snapshot entries. Changes from earlier maintenance commits are already in `S(p)`. ∎

**T5. One birth per dot.** Each id has at most one `dot` moment and every id in `ever(HEAD)` has exactly one unless the commit that introduced it is overridden without a message.

*Proof.* At most one: a `dot` moment at `c` requires `x ∉ ever(p)` (D1) and `ever` only grows. At least one: the first commit `c` with `x ∈ ids(c)` has `ids(c) ⊄ ids(p)`, so by G5 it is a `dot` commit and `x ∈ Δ(c) = set(T(c))` by D2. ∎

**T6. Permanent ids.** A dot present at a commit is present at every later commit, under the same id, unless a later removal is overridden (§9.2).

*Proof.* G4 at each later commit. Identity is the name, so it cannot change in place. ∎

**T7. Cache soundness.** Whenever extraction succeeds, its output with any cache contents equals its output with empty caches in a complete clone, as JSON: a cache keeps JSON, where `-0` is `0`, and no rule tells the two apart.

*Proof.* Each cache value is a function of an immutable object (A1) and of how history is read, which `PARSER_VERSION` counts and which is part of every key. A commit's facts also depend on its first parent's tree, which its commit object names (A3). A file filled by readers with another identity, or damaged since, is discarded (§13). Rules, overrides and review state are not cached. A file that fails to load is discarded and writes are atomic. A cache can spare reading an object, so a clone that lacks one the cache already describes still gives the output a complete clone gives; it can never change that output. ∎

**T8. Prefix stability.** Appending commits to the chain does not change existing moments, unless the overrides file changes.

*Proof.* The fold runs left to right and the state after `c_i` depends only on `c_0 … c_i`. The moment at `c_i` depends on that state, `c_i`'s message and the override for `c_i`. ∎

Combined with P1, a moment's `sha` never changes, so moment URLs and RSS GUIDs are stable. Findings are not prefix-stable, by design: a new commit can change a target.

**T9. Local agreement.** If `pre-push` (§14.3) accepts a commit `h` or the CLI's check (§14.1) accepts the commit it then makes and that commit's chain is what reaches `main`, the build gives the same verdict for every commit on it, unless an override is added later.

*Proof.* The fold is pure (§12.4). `pre-push` evaluates it on the same objects and the same overrides as the build. The CLI evaluates it on the candidate, then reads back the commit that `git commit` made. Its message is the one committed verbatim, its tree is what `git commit` writes from the same index (P5) and its parent is `HEAD`, unless Git decided otherwise, which the CLI sees by comparing the three. Then it evaluates the commit that exists. ∎

**T10. Durable versions.** A stored `(x, v)` remains valid as long as some commit on the chain contains `v` as dot `x`, including after moves and after commit rewrites that keep that content.

*Proof.* Validity is `v ∈ versions(x)` (§16). A move does not change the object (A2). A rewrite that keeps the content keeps the object and the fold recomputes `versions` from the new chain. ∎

**T11. Stable findings.** The same chain and overrides give the same findings, with the same identities and ages, on every build.

*Proof.* Findings are a function of the fold's output (§11), which is pure (§12.4) and independent of caches (T7). No date is compared with today in the fold (§11.3). ∎

**T12. No silent acknowledgement.** A finding for edge instance `e` disappears only if an editorial commit names `B` with `Checked: P`, the edge is removed, its quotes change other than in whitespace or `P`'s relevant state returns to its state at the baseline.

*Proof.* A finding exists while `e` is present and `rel(e, c_n) ≠ rel(e, baseline(e))`. The baseline moves only through `checks(e)` or a new `start(e)`, which only removing the edge or changing its quotes other than in whitespace makes (§11.1), and `rel(e, c_n)` depends only on `P`. Any other commit, a revise of `B` included, changes neither side. Withdrawing `B` marks its findings but keeps them (§11.3). ∎

**T13. No route collisions.** No site route serves the URL of a dot or of one of its assets.

*Proof.* A dot's URL is `/<id>` and its assets' URLs start with `/<id>/`, where the id matches the id pattern (W4). H2 rejects any other route whose first segment matches it, and anything else that could serve one. ∎

Guarantees that depend on preconditions:

- Moment URL stability (after T8) needs P1. Without it, a force push changes SHAs; O2 then reports affected overrides, but moments without overrides change silently.
- G1 makes a merge commit fail the build. P2 stops one reaching `main` and stops squash merges from composing rejected messages.
- Without P4, the same text with different line endings has different versions. R2 and `rel` still ignore the difference in a dot's text, but not in an asset, which they compare byte for byte.
- T9 for the CLI needs P5.
- T9 needs the rule code in the working tree to be the commit's own. Where it is not, the doors say which files differ (§14), and the verdict they give is about the commit as the working tree's rules read it. A component added to `src/mdx/components.ts` and not yet committed is the likely case: a dot that uses it passes every local door and fails the build, which is why a component is committed before the dot that uses it.
- T13 needs `next.config.ts` to set no option that changes the site's addresses, which a test checks (§8.4).

## 18. Evolving the rules

Every build re-checks the whole chain with the current code. A change to parse, classification or rules that would reject an accepted commit therefore fails its own build and `pre-push` stops it locally. To avoid needing overrides:

- **Add, don't tighten.** New kinds, trailer keys, code types and optional edge fields are additions. Every bare subject word outside `CodeTypes` and every unknown trailer key in an editorial commit is already rejected, so adding one cannot reinterpret an accepted commit. The scoped and marked spellings reserved by §7.4 are fixed to the original three writing kinds, leaving accepted subjects with other scopes or markers as maintenance. A new requirement on an existing kind is a tightening. Introduce a new kind instead.
- **A new kind** is defined here first: its subject word, its trailers, the paths it may change, its rules and the moment it emits. Editorial commits change only the dots they name (E2), so a record kept outside `dots/` needs a kind whose rules allow it.
- **A new record type** must say whether it is read at `HEAD` only or across history. If across history, it becomes part of `Facts` and `PARSER_VERSION` is incremented.
- **The content schema** applies only at `HEAD` and may change in either direction, with current files migrated in the same commit. History depends only on parse, edges and `status`, which is what lets the schema move freely.
- **`PARSER_VERSION` changes** may change moment content (fields, diffs) but not which commits are moments, because classification reads only messages and any rule failure fails the build.

**What go-live fixes.** Once real commits use them, what decides whether a commit is accepted and what it records becomes permanent, changed only as above: the message grammar, kinds and trailers (§7), every rule, K1–K4 included, parse and the edge syntax (§5). What is derived from them is not: `rel`, `since`, how deferrals apply and the shapes of moments, findings and `history.json` can change at any time, because every build recomputes them and nothing stores them. Such a change alters what pages show and which findings are outstanding, never which commits are accepted.

## 19. Verification status

Checked against Git 2.50.1 in a scratch repository:

- `cat-file --batch` framing for commits and trees and `missing` output (A4).
- A shallow clone's boundary commit lists its parent, which `cat-file` reports as missing (A5).
- An empty commit's tree equals its parent's tree (A6).
- `git interpret-trailers --parse` accepts `Dot:on-attention` with no space and ignores a `Dot:` line that shares a paragraph with non-trailer text. This is why §7.2 defines its own grammar.
- `git log -p` with `--grep='^Dot:'` does not show moves made in untagged commits. This is the failure §12 avoids by folding every commit.

Checked against Git 2.54.0 in a scratch repository on 2026-12-03:

- `git commit -m` keeps a `#note` line in the stored message, while `git stripspace --strip-comments` in a `commit-msg` hook removes it. A hook that strips comments approved a message whose stored form the build rejects (§14.4).
- `prepare-commit-msg` receives `commit HEAD` both for `git commit --amend`, whose parent is `HEAD^` and for `git commit -C HEAD`, whose parent is `HEAD` (§14.4).
- For `git commit -a` and `git commit <paths>`, hooks see `GIT_INDEX_FILE` and `git write-tree` in a hook equals the final tree.
- `post-commit` runs after `commit`, `commit --amend`, `cherry-pick`, `revert`, `merge --squash` followed by `commit` and once per commit replayed by `rebase`. During a rebase the `rebase-merge` directory exists. `post-rewrite` runs once after a rebase with argument `rebase` and after an amend with argument `amend` (A8).
- `pre-push` receives the ref lines on stdin and a non-zero exit leaves the remote unchanged (A8).

Checked against Git 2.54.0 in scratch repositories on 2026-12-06, for A8 and §14.2:

- `git merge --no-ff` ran `post-merge` and not `post-commit`. `git am` and `rebase --apply` ran `post-applypatch` for each commit instead.
- During a rebase, `post-commit` ran for each replayed commit with the `rebase-merge` folder present, and `post-rewrite` then ran once with `rebase` while the folder was still there; with `rebase --apply` the folder is `rebase-apply`. The same held for an interactive rebase stopped to amend a commit, a rebase that stopped for a conflict and `pull --rebase`. Amending while a rebase is stopped runs `post-commit` and `post-rewrite` with `amend`, both with the folder present.
- `cherry-pick` of several commits runs `post-commit` after each, with a `sequencer` folder present, and no hook once at the end.
- The hook tests repeat these with this project's hooks: a merge, `rebase --apply`, a rebase that stops for a conflict and is continued, and a commit made from a folder inside the repository.

Checked with Bun 1.4.4 on 2026-12-06, for the hooks: `bun --silent dot` runs the `dot` script without printing the command or a line about its exit code, and passes on its arguments, input and exit code. Bun runs a script from the folder of the nearest `package.json`, which in a hook is the repository's root.

Checked against Git 2.54.0 in scratch repositories on 2026-12-05, for §12.1:

- `git rev-parse --show-object-format --is-shallow-repository --verify --quiet HEAD` prints all three answers. With an unborn `HEAD` it prints the first two and exits 1. With `HEAD` naming a commit that is not in the repository, it prints that SHA and exits 0, so `cat-file` then reports it missing.
- With `HEAD`'s branch file damaged it also prints the first two answers and exits 1, as for an unborn `HEAD`. `git symbolic-ref HEAD` then fails, while `--no-recurse` still names the branch. `git show-ref --exists <branch>` exits 2 for a branch that does not exist, including an orphan branch beside others, and 1 for the damaged one.
- A clone made with `--filter=blob:none` is not shallow, and `cat-file --batch` fetched each blob it lacked from the remote: reading 5 blobs started 20 Git processes besides the reader. With `GIT_NO_LAZY_FETCH=1` it reported them missing.

Checked in this repository on 2026-12-05:

- P4: `.gitattributes` contains `dots/**/*.mdx text eol=lf` and `git check-attr` reports `eol: lf` for dot files at any depth, including a bundle's `index.mdx`. On 2026-12-06 it gained `dots/** -text` and `dots/**/*.svg text eol=lf`: `git check-attr` reports `text: set` and `eol: lf` for SVG assets and `text: unset` for other assets, and a test commits CRLF dot text, an SVG and a binary file with no NUL byte, with `core.autocrlf` on and off, and finds the text stored with LF and the binary file unchanged.
- P5: Biome ignores `dots/` (`biome.json`), whether given a path or walking the tree, and `.lintstagedrc.mjs` drops paths under `dots/` before running any task. With site code and dot files staged together, `pre-commit` formatted the site code and left the dot files byte-for-byte unchanged, including trailing spaces. With only dot files staged, it ran no task.
- P1 and P2 on the `dot-sandbox` repository: GitHub reports `main` as protected, with rules against deletion, non-fast-forward updates and non-linear history, and a force push to `main` was declined ("push declined due to repository rule violations"). The rules target `main` only: deleting another branch succeeded once they were narrowed from all branches. The author turned off squash merging and merge commits; reading those settings needs a signed-in account, so they were not checked independently.

Checked in this repository on 2026-12-06, for §14.2–14.3: an empty `revise:` with no `Dot:` trailer, committed on a throwaway branch, was reported by `post-commit` (G2), and a plain push of it was stopped by `pre-push`. Pushed with `--no-verify`, it failed CI at the `bun run check` step. Its tree was the same as `main`'s, on which every part of that check passed, so only the history check could fail. Deleting the branch passed `pre-push`, which has nothing to check for a deletion.

Checked on Vercel preview deployments of `dot-sandbox` on 2026-12-05, with a probe that reported what the build saw:

- By default the build's clone is shallow and holds the last 10 commits.
- `git fetch --unshallow https://github.com/<owner>/<repo>.git`, with the owner and repository taken from `VERCEL_GIT_REPO_OWNER` and `VERCEL_GIT_REPO_SLUG`, needed no credentials and made the clone complete: 21 commits back to the root, for a commit on a branch other than `main`.
- With `VERCEL_DEEP_CLONE=true` the clone was complete before any fetch: 22 commits back to the root.
- A file written to `.next/cache/dot/` by one build was present in the next build of the same branch.

Checked against Next.js 16.4.6 on 2026-12-05, with `next build` and `next start` and on Vercel preview deployments of `dot-sandbox`, using a throwaway site with a dot route, an asset route, pages under `/-/`, metadata files and `public/` files:

- A top-level `[id]` route serves dot pages beside the homepage and the pages under `src/app/-/`, and `[id]/[...path]` serves bundle assets beside it, with dots and with none. On Vercel every page and asset was served prerendered, without running code.
- A trailing slash redirects: `/two-paths/` gives a 308 to `/two-paths`. URLs are case-sensitive: `/Two-Paths` is a 404. `/-` is a 404 and `/-/` redirects to it. Files in `public/-/` are served under `/-/` beside the pages there. `/_next/` paths that don't exist are 404s.
- A route group adds no segment: `(group)/-/grouped/page.tsx` serves `/-/grouped`. Nor does a slot: with a `default.tsx` beside it, `@slot/elsewhere/page.tsx` serves `/elsewhere`. A private folder `_private/` serves nothing.
- Static metadata files keep their names: `favicon.ico`, `icon.svg` and `twitter-image.png` are served at `/favicon.ico`, `/icon.svg` and `/twitter-image.png`. Generated images drop the extension: `icon.tsx`, `apple-icon.tsx` and `opengraph-image.tsx` are served at `/icon`, `/apple-icon` and `/opengraph-image`. `sitemap.ts`, `robots.ts` and `manifest.ts` serve `/sitemap.xml`, `/robots.txt` and `/manifest.webmanifest`.
- Every entry of `public/` is served at its own name, including a file without an extension (`/plain`) and the files in a folder (`/files/a.txt`).
- Next.js reports no collision between a dot and a site route. A page in a route group and a file in `public/` with a dot's name each silently replaced the dot's page. A generated `apple-icon.tsx` beside a dot named `apple-icon` failed the build with "Invariant: Expected an HTML size for prerendered app route". `[id]/opengraph-image.tsx` silently replaced a bundle asset named `opengraph-image`. Only a second dynamic folder beside `[id]` fails clearly ("Ambiguous app routes detected"); with no `[id]` there is nothing for it to clash with and it serves every dot's address, so H2 refuses any top-level dynamic folder but `[id]` itself.
- On Vercel, anything stored as `<path>/index` is also served at `<path>`. `/index` served the homepage, and with a dot named `index` both `/` and `/index` served the dot instead. A bundle file `sub/index` was also served at `/<id>/sub`, and a file named `index` at the top of a bundle competed with the dot's page for `/<id>`; the page won. A file named `index.txt` was served only at its own name. Under `next start`, `/index` was a 404 and nothing was served twice. Hence the reserved name (§5).
- With `cacheComponents` on, a build with no dots fails ("When using Cache Components, all `generateStaticParams` functions must return at least one result"). `dynamicParams` is unavailable, so an unknown id is rendered on request: its first request answers 200 with the not-found page and later ones 404. The asset route was rendered on request rather than prerendered. With it off and `dynamicParams = false`, the build passes with no dots, unknown ids and moments are 404s at once and every page and asset is prerendered. A route handler without parameters, such as `feed.xml`, needs `dynamic = "force-static"` to be prerendered (ARCHITECTURE.md §14.1).

Checked again against Next.js 16.5.0 on 2026-12-06, with `next build` and `next start` locally, on a throwaway site shaped like the real one (a top-level `[id]` and `[id]/[...path]` with `dynamicParams = false`, pages under `/-/`, a route group, a slot with its `default.tsx`, a private folder, metadata files and `public/` entries), and on the site itself with the sandbox's seven dots, with none, and with a bundle:

- Everything the 16.4.6 check recorded about addresses held. `[id]` served each dot and `[id]/[...path]` each bundle file, prerendered, and the build with no dots passed. `/two-paths/` gave a 308 to `/two-paths`, `/Two-Paths`, `/-`, an unknown id and an unknown file gave 404, `/-/` gave a 308 to `/-`, and `/_next/` paths that do not exist and `/index` gave 404. A route group and a slot added no segment, a private folder served nothing, static metadata files kept their names (`/favicon.ico`, `/icon.svg`, `/twitter-image.png`), `robots.ts`, `manifest.ts` and `sitemap.ts` served `/robots.txt`, `/manifest.webmanifest` and `/sitemap.xml`, and every entry of `public/` served at its own name, `public/-/note.txt` under `/-/` included.
- Next.js still reports no collision between a dot and a site route. A page in a route group and a file in `public/` with a dot's name each silently replaced the dot's page; a generated `apple-icon.tsx` beside a dot named `apple-icon` failed with "Invariant: Expected an HTML size for prerendered app route"; `[id]/opengraph-image.tsx` silently replaced a bundle file of that name. A second dynamic folder beside `[id]` failed with "Ambiguous app routes detected".
- With `cacheComponents` on, a route that sets `dynamicParams` fails the build outright ("Route segment config \"dynamicParams\" is not compatible with `nextConfig.cacheComponents`"), so the pages could not keep an unknown id a 404 without running code. With it off and `dynamicParams = false`, `.next/prerender-manifest.json` gives both dynamic routes `fallback: false`, lists only the dots' pages and bundle files as routes, and the site with no dots builds.
- `next dev` wrote an `AGENTS.md` to the repository's root, and rewrote `tsconfig.json`, expanding its arrays and adding `.next/dev/types/**/*.ts`, whenever its settings did not already hold what it wanted. `agentRules: false` and `experimental.agentUpgrade: false` stopped the first, and `tsconfig.json` already holding what it adds stopped the second.
- With `dynamicParams = false`, a dev server keeps the list of addresses it made when it compiled a route, and rebuilds it only after a request for an address not on it. A dot written while it ran was therefore a 404 on its first request, and on the second too when it came straight after, and then rendered. Two requests for addresses no dot can have, `/-` and `/-/again`, made it rebuild the list before the first request for the dot, for a single file and for a bundle with its file. Touching the route files did not.

Not checked again, as it needs a Vercel preview, which this session could not push (ROADMAP.md Phase 7): that anything stored as `<path>/index` is served at `<path>` there, and that every page and file is served prerendered, without running code.

Checked against Next.js 16.4.6 on 2026-12-05, locally and on a Vercel preview deployment of `dot-sandbox`:

- fumadocs-mdx 15.6.6 and fumadocs-core 16.19.11 are the current releases and install beside Next.js 16.4.6, React 19.3.0 and Zod 4.
- fumadocs-mdx's loader reads every file's frontmatter with fumadocs-core's own reader, a regular expression and the `yaml` package, before any setting applies; a collection's schema only sees the result. It also merges in an `export const frontmatter` from the MDX and reads a `staticParams` key. That reader accepts files `parse` rejects: a custom tag (with a warning), a leading byte-order mark and frontmatter closed by a line `--- x` or `----`. Principle 6 therefore rules it out (ARCHITECTURE.md §14.1).
- `@mdx-js/mdx` 3.1.1 compiled the body of every sandbox dot in a prerendered `[id]` page, and the build also passed with no dots. A remark plugin on its syntax tree rejected imports, exports, expressions, spread props and props that are not plain data, naming the file, line and column, and let plain-data props through. Another turned `sketch.svg` in `two-paths` into `/two-paths/sketch.svg`.

Checked on 2026-12-05 in a scratch project, comparing `yaml` 2.9.1, `js-yaml` 5.5.0 and Bun 1.4.4's built-in `Bun.YAML` on frontmatter edge cases:

- All three keep `2026-10-15` a string, read `yes` and `no` as strings and reject tab indentation and a `%YAML` directive.
- `Bun.YAML` keeps the last of two duplicate keys, accepts custom tags, merges `<<` keys and expands an alias bomb. It is also unavailable in Next.js, which runs on Node.
- `js-yaml` rejects duplicate keys, custom tags and YAML 1.1 tags, and `maxAliases: 0` rejects every alias. It has no alias limit by default, read `1e400` as a string where YAML 1.2 reads a number, throws exceptions rather than reporting problems as data and gives no way to tell the key `1` from `"1"` without its event API.
- `yaml` has no dependencies, follows YAML 1.2 on `1e400`, returns a document whose errors, warnings and key types can be inspected, rejects duplicate keys and reports custom tags as warnings. Even with `version: "1.2"`, `schema: "core"`, `uniqueKeys: true` and `merge: false` it converts explicit YAML 1.1 tags unless `resolveKnownTags: false` is also set: `!!timestamp` became a date and `!!set` an empty object. With that option and every warning treated as a failure, it rejects every case rule 3 rejects except aliases and the core schema's own tags. `maxAliasCount: 0` rejects aliases by throwing an exception during conversion, so parse instead looks for aliases and tags itself before converting, and checks rule 4 the same way. Parse uses `yaml` with these options, except that it finds repeated keys itself (below).
- All three turn `.inf` and `.nan` into `null` in JSON and lose digits from whole numbers beyond 2^53, and `yaml` and `Bun.YAML` merge the keys `1` and `"1"`. Hence rule 4.
- Checked on 2026-12-06 with `yaml` 2.9.1: `0.1e-400` becomes `0` and `1.00000000000000001` becomes `1`, without a warning, hence rule 4's last clause. `!!float 1` is reported as an unresolved tag, because the library's float tag accepts only text with a `.` or an exponent, where YAML 1.2's core schema also accepts `1`; `!!str 12` and `! 12` become the string `12`. Hence no tags at all in rule 3.
- Parse built this way read all 10 dot texts in the sandbox's history, at about 20 µs each.

Measured on 2026-12-05 on the author's laptop with Bun 1.4.4 and Git 2.54.0, on two throwaway synthetic repositories with the same history of 12,000 commits and 3,650 dots (3,650 `dot:`, 5,344 `revise:`, 1,788 `revisit:` and 1,218 other commits). One kept every dot directly in `dots/`; the other spread them over 30 folders. A harness made the object reads of §12 through one `cat-file --batch` process:

- `cat-file --batch` answered about 65,000 requests a second sent one at a time, about 15 µs each, and about 210,000 a second sent in batches.
- Walking the chain alone took about 0.2 s. The reads for the whole chain, about 12,000 commits, 42,000 trees and 9,000 blobs, took about 1.4 s with folders.
- With every dot directly in `dots/`, that tree is 160 KB at every commit, so the walk read 876 MB of trees and took about 7 s. Git delivered those bytes in under 0.4 s when asked in batches; 4.6 s went on decoding tree entries in JavaScript. The harness decoded every entry. The reader built in Phase 3 compares trees on their raw bytes and never decodes an entry that has not changed, so this figure no longer describes it; the whole of extraction was timed in Phase 5, below.
- The reads for the last 20 commits, including starting the processes and the three `rev-parse` checks, took 45 ms with folders and 70 ms with every dot in `dots/`.

Measured on 2026-12-06 on the same laptop (an Apple M-series chip with 8 cores, 16 GB, Bun 1.4.4, Git 2.54.0) with `bun scripts/timings.ts`, on two repositories that `scripts/synthetic.ts` made with the same mix of 12,000 commits and 3,650 dots, with edges, quotes, `Checked:` and `Defer:` lines, bundles, tidies and moves. Every commit keeps every rule and about 670 findings are outstanding at `HEAD`. One keeps every dot directly in `dots/`, where that tree is 177 KB at every commit; the other spreads them over 30 folders. The caches hold 15 MB for the first and 17 MB for the second. Times are the command's own, process start included unless a row says otherwise:

| | Every dot in `dots/` | Dots in 30 folders |
| --- | --- | --- |
| No caches: reading Git | 4.1–4.2 s | 1.6 s |
| No caches: the fold and the rules | 0.13–0.18 s | 0.12 s |
| Caches filling: reading Git, and writing the caches | 4.2–4.3 s | 1.6 s |
| Caches full: reading Git, opening them included | 0.11 s | 0.12 s |
| Caches full: the whole of `bun dot check` | 0.28 s | 0.28 s |
| `post-commit` after one more commit, of 5 runs: fastest, median, slowest | 0.31, 0.31, 0.36 s | 0.32, 0.32, 0.33 s |

- `post-commit` takes about a third of a second against its target of one (ARCHITECTURE.md §17.2), and the whole check a quarter of one, so the target is met without checking less. Running the hook through `bun --silent dot` adds 0.01 s. On a repository of 8 commits the command takes 0.07–0.09 s, so the rest is the chain: about 0.11 s for the fold and the rules, 0.02–0.03 s to open the caches and 0.02 s to write them again after a commit.
- Without caches the trees take the time. Walking the commits one at a time took 0.2 s and reading and parsing the 9,500 blobs 0.5 s. The rest of reading Git was trees and facts: about 3.3 s with every dot in `dots/`, where Git hands over 2 GB of tree for the chain, and 0.9 s in folders. Only the first build after an edit to a reader, a change to `PARSER_VERSION`, or in a clone with no caches, pays it, because Vercel keeps `.next/cache/dot/` between builds (above).
- Peak memory was about 360 MB without caches and 240–260 MB with them.
- `cat-file --batch-command --buffer` gave no gain over `--batch` through the object reader. Reading Git with no caches took 4.04 s and 4.07 s with every dot in `dots/`, and 1.61–1.66 s and 1.62–1.65 s in folders; 12,000 commits asked for at once took 60 ms and 46 ms, 9,500 blobs 70 ms and 71 ms. The 25% of 2026-12-05 was measured by a harness that did no other work: in the reader, the time goes to moving the trees and to waiting for each commit's reads before the next. So §12.1 keeps `--batch`.

Read in the source and documentation of Next.js 16.5.0 on 2026-12-05, for H2:

- Next.js decides which files are metadata with `isMetadataRouteFile` (`lib/metadata/is-metadata-route.js`): icons, Apple icons, Open Graph and Twitter images, each optionally numbered with one digit (`icon1.png`), anywhere; `robots`, `manifest` and `favicon.ico` only at the top of the app; `sitemap` anywhere. A test compares H2's list with it, and the address each file serves with Next.js's own functions for it (`fillStaticMetadataSegment`, `normalizeMetadataRoute`, `normalizeMetadataPageToRoute`).
- A metadata file in a route group or slot gets a hash suffix, `/opengraph-image-<6 characters>`, except a sitemap (`getMetadataRouteSuffix` in `lib/metadata/get-metadata-route.js`). A generated image or sitemap that exports `generateImageMetadata` or `generateSitemaps` serves a folder of them, such as `/sitemap/1.xml` (`normalizeMetadataPageToRoute`, and the sitemap documentation).

Checked on 2026-12-06 with Bun 1.4.4, for O1 and the content schema:

- `JSON.parse` keeps the last of two equal keys without an error and rejects a leading byte-order mark. It reads the escape `\ud800` as a string holding half a character, which `isWellFormed()` rejects.
- `yaml` 2.9.1 reads the same text with its JSON schema, keeping both of two equal keys, so O1 finds them as parse does (§5).
- Zod 4.6.7's `z.url()` accepts `javascript:alert(1)`, so the content schema limits a source's URL to `http` and `https` (ARCHITECTURE.md §14.2).
- Zod 4.6.7's `z.url()` trims the text it is given and drops its tabs and line breaks before judging it, so `" https://a.com"` passed. The schema looks at a source's URL as written first (ARCHITECTURE.md §14.2).
- `yaml` 2.9.1 reads `title: Issue #3` as `Issue` and `title: &Co and the rest` as `and the rest`, each without an error or a warning (checked on 2026-12-11). Of 38 values tried as a hand might type them, only comments and anchors changed one silently. Its syntax tree holds every character of the source, and the kinds of token it can hold are a type it exports, which parse classifies in full (§5).

Checked on 2026-12-06, in the check-up after Phase 4:

- `yaml` 2.9.1 composes a document recursively and reports running out of stack as an ordinary error. A flow sequence nested 3,000 deep did so on Node 26 but parsed on Bun 1.4.4; inside the whole check, Node failed at 1,000. Its `Parser`, which builds the syntax tree, does not recurse and read 100,000 levels on both. Hence the depth limit in §5, checked on that syntax tree, and a test that runs `bun dot check`, built for Node, beside Bun on the same history.
- `yaml`'s own `uniqueKeys` compares each key with every earlier one: frontmatter with 16,000 keys took 4.3 s to parse, and 32,000 took 17.8 s. Parse instead finds repeated keys with one set per mapping, and 50,000 keys take well under a second.
- Git reads a tree entry's mode as a number: `git ls-tree` shows an entry written `040000` as the folder `40000` and one written `100664` as the file `100644`, and `git fsck` only warns about them. The engine had compared the digits, and saw no `dots/` folder in such a tree (§5).
- Next.js 16.5.0's documentation: `src/app/` is ignored when an `app/` folder sits at the top of the project (`src-folder.md`); `proxy.ts`, formerly middleware, sits at the top or in `src/` and can answer any address (`proxy.md`); `route.go` defines an experimental Go route handler (`route-go.md`). Hence the sources H2 refuses (§8.4).

Not yet verified:

- P1 and P2 on the real repository, applied at go-live (ROADMAP.md Phase 10).

## 20. Design history

### This revision

| Before | Now | Why |
| --- | --- | --- |
| Id in frontmatter; filename conventionally matched | The file or bundle name is the id and the URL slug (§5) | One name; YAML can no longer read an id as a number or date; no rule needed against changing an id in place |
| Ids matched `[a-z0-9-]+` | Ids start with a letter and use single hyphens (§5) | Never numeric; never contain `.` or equal `-`, which H2 relies on |
| Images under `dots/` were "other" changes, forbidden in editorial commits | Bundles: a dot can be a folder with assets and versions cover them (§5, §6) | Images travel with their dot; replacing one is a new version |
| Only editorial commits and `HEAD` had to be well-formed | Every commit (G3) | Every published state is valid; removes the case where a broken parent blocked the commit that fixed it |
| Frontmatter could hold comments and unused anchors | It holds data alone (§5) | Each is left out of what is read without an error, so history could record a title or a quote cut short. No dot in the sandbox's history had either |
| A `continues` edge could be removed by any commit | It stays while both dots do (G7) | A line of thought is a record of what grew out of what, and lines are what the site groups dots by |
| Deletions and births in maintenance commits were silent | G4, G5; retire with `abandoned`; removal through an override (§9.2) | Every dot has one birth moment and a permanent URL |
| Near misses detected only for the current kinds | Every subject word outside the conventional types is a kind or rejected (§7.4) | New kinds can be added without reinterpreting old commits |
| A `commit-msg` hook predicted the commit; amends got grammar-only checks | CLI pre-check, `post-commit` report, `pre-push` gate (§14) | The prediction was wrong for `git commit -m` with `#` lines (§19) |
| Squash merges allowed | Rebase merges only (P2) | Squash messages turn trailers into rejected commits |
| `revisitedAt` resolved paths to ids through `S(HEAD)` | Look-ups by id (§10) | The old look-up failed for uncommitted moves in `next dev` |
| Review records unspecified | Edges in frontmatter; `Checked` and `Defer` trailers; findings derived (§11) | No record store to keep in sync; findings stable by construction |
| H2 compared dot ids with a listing of routes | No site route's first segment can be an id (H2) | Collisions impossible rather than detected; one rule covers `/`, `/-/`, files with `.` and `/_next/` |
| Pull requests were rebase-merged on GitHub | Branches are rebased locally and pushed (P2) | GitHub's rebase merge rewrites every SHA, so the commits checked locally were not the ones published |
| The overrides file always existed | A missing file means no overrides (§9.1) | Nothing to create, and nothing that names one repository's commits to carry into another |
| O1–O4 checked only the values in the overrides file | O1 also fixes its form: UTF-8 JSON, a list of objects with only known keys, no key repeated, every value text (§9.1) | JSON keeps the last of two equal keys silently and an unknown key would be ignored, so an entry could say less than it seems to |
| H1 required an overridden `HEAD` to be well-formed, and H3 checked the overrides file | H1 checks the overrides file; G3 covers `HEAD` (§8.4) | No override can name the commit that holds it (§9.1), so the old H1 could never fail |
| No rule about formatters | P5 | Committed text is what the author wrote; T9 holds for the CLI |
| `post-commit` reported problems only in commits not yet on the remote's `main` | It reports every problem the build would, with how to correct it (§14.2) | A problem anywhere on the chain fails the build and stops every push, so hiding it only delays the news; and the hook needs no idea of which remote is published |
| Guarantees assumed the rule code never changes | §18 | Rule changes are checked against all history and made by addition |
| Ids could be `index` | `index` is reserved: never an id or an asset's name (§5, W3) | Vercel also serves anything stored as `<path>/index` at `<path>`, so a dot named `index` replaced the homepage (§19) |
| H2 read the top level of `src/app/`, looking through route groups | H2 also looks through slots and checks what the dot route's folder serves | Verified against Next.js: a slot can add a URL and a route inside `[id]/` silently replaced a dot's asset (§19) |
| Parse required a core-schema mapping with no duplicate keys or custom tags | Also no tags at all, no aliases and a mapping that means exactly its JSON, every number keeping the value written (§5) | Tested YAML libraries converted YAML 1.1 tags, read the core schema's own tags differently, expanded aliases and changed values on the way to JSON, such as `0.1e-400` becoming `0` (§19) |
| Parse had no limit on nesting | Collections nest at most 32 deep (§5) | YAML libraries compose recursively, so the limit was the runtime's call stack, and Bun read what Node could not (§19) |
| Modes were compared as written | Modes are read as Git reads them (§5) | Git reads `040000` as a folder, and the engine then saw no `dots/` folder at all (§19) |
| `near` looked only for `Dot:` lines | Any `Dot:`, `Checked:` or `Defer:` line makes a commit near (§7.4) | A review line in a maintenance commit, or under a mistyped subject, was silently ignored |
| H2 read `src/app/` and `public/` and trusted everything else | It also fails on anything else that could serve an address (§8.4) | A top-level `app/` or `pages/`, a proxy, `vercel.json` or a link could serve a dot's address unseen |
| A file with a repeated key still applied its entries | A file that cannot be read as a list applies none (§9.1) | With a key repeated, one of its two values is unknown |
| Edges with quotes were told apart by their quotes as written | By the set their quotes normalise to (§5, §11.1) | Rewrapping a quote started a new baseline, silently acknowledging its finding |
| `since` was the first commit after the baseline where `rel` differed | The start of the current run in which it differs (§11.3) | A change that was reverted and made again dated from the first time |
| Any `Defer` line after the baseline counted | Only one in an editorial commit, after overrides (§11.3) | An override without a message exempts its commit, so its trailers should not count |
| A cached commit was not read again | One pass confirms every commit on the chain is present, and facts record the commit's tree (§12.2) | A warm cache would have let a clone that lacks commits pass where a cold one failed |
| T3 said every commit can be checked out and built | Every commit is well-formed (§17) | The content rules apply only at `HEAD` |
| A cache file named its readers, and a file that failed to load was discarded | It also holds a digest of its entries, never drops one it held and is written only after a successful run (§13) | One changed character inside a value still reads as JSON, so only a digest finds it; a run on another chain must not cost the first its work |
| Every asset of a target was part of what a dependant relies on | Its cover, the asset named `cover.webp`, is not (§5, §11.2) | A cover is decoration. A new picture would raise a finding on each dot that assumes the target, asking each to re-check an argument that had not changed |

### Earlier revision (from the first ARCHITECTURE.md design)

| Earlier | Then |
| --- | --- |
| History from `git log -p --word-diff=porcelain --grep='^Dot:'` | One `git cat-file --batch` process; every commit folded; word diffs computed in-process |
| Validator ran on new meaningful commits | Rules run on every commit on every build, cheaply through caches |
| No recovery for published invalid commits | Overrides |
| Merge handling unspecified | Merge commits fail G1; linear history |
| Cache invalidated on parser version or a non-ancestor commit | Caches keyed by object SHA and `PARSER_VERSION` |
| Version identity unspecified | Object SHA |
| `Moment.at` a `Date` | Unix seconds; order is chain order |
