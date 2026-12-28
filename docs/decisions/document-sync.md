# Document model / sync: a hand-rolled, state-based merge over the NDJSON project file

Status: **Committed** (`TODO/docs-022`, written and accepted 2026-10-12).

Accepted by the user: 2026-10-12, including the version-rule correction below.

This replaces the 2026-09 deferral ("no CRDT for v1"), which is kept unchanged under
[History](#history-the-2026-09-deferral-superseded) below as the record of what
single-writer cost and why it was the answer at the time. `data-008` does not start until
this document is accepted, as `ai-001` gated `ai-002`.

## Why this row is being decided now

On 2026-10-12 the user reversed "no merge": **the AI partner is a second user of the same
file**, and its edits should merge with the human's instead of either side being paused or
thrown away. Every earlier answer kept the log single-writer by construction, and each one
discards work:

- an in-app AI turn pauses the human (`ai-partner.md` Decision 5);
- a file the MCP server changed on disk asks **Reload / Overwrite the file / Cancel**
  (Decision 6, `ai-009`);
- a stale hosted save asks Overwrite / Load / Cancel (`io-002`).

The user asked for this **without a CRDT library and without leaving the NDJSON format**.

## The decision

### Shape

A **state-based merge**: `merge(a, b) → state`, commutative, associative and idempotent, over
the existing snapshot file. It is **not an operation log**. The file stays "ordered record
lines plus one trailing `project-state` line", and **record lines stay byte-identical** to what
the command layer appended. All merge metadata lives in the state line (`data-011` owns the
encoding).

### Mechanism

- **Replica id and Lamport clock.** Every writer instance has a replica id: one per open tab,
  per AI fork, per MCP server process. A stamp is `[counter, replica]`; stamps are totally
  ordered by counter, then replica (`data-008`).
- **Record ids are replica-scoped**, so two writers cannot both mint `op-12`. Ids already in a
  file are never rewritten (`data-008`).
- **Per-entry merge metadata, beside the record, never inside it:**
  - a **position key** (a fractional index);
  - last-writer-wins stamps for the **record**, its **position**, its `suppressed` flag, its
    `leftBroken` flag, and its **presence**;
  - a **tombstone** for a removed row is its id plus a stamp. The record itself is not kept.
- **Order** is `(position key, born stamp)`. A reorder is last-writer-wins on the position key,
  so concurrent moves converge and cannot duplicate a row (the failure that list-move in a CRDT
  array has; see the comparison below).
- **Document-level values** are last-writer-wins registers: the rollback marker, the
  resolution, the standing instructions, the build volume, and each user-part definition.
  A fifth, the **gist** the project is published as (`io-017`), is the one register whose value and
  stamp both live in the file's `merge.gist` key rather than the state line plus
  `merge.registers`: a released build refuses a name it does not know in `merge.registers`, but
  ignores an unknown key in the merge section, so an older tab still opens a published project.
- A **project id** in the state line says two files are copies of one project. Two files with
  different project ids are not merged; that case is a separate, reserved task (`io-012`).
- **Undo** stays remove-and-rebuild (`data-003`), and a removal now leaves a tombstone so the
  removal survives a merge with a copy that still has the row.

### The user's answers (2026-10-12)

Each of these is **decided**; later M15 tasks build against them, not around them.

| Question | Answer |
|---|---|
| A merged row that no longer builds | **Flagged broken**, never re-parented. The row that folds second is the one flagged; for rows inserted at the same place that is the later-stamped one. It is folded as identity and marked `leftBroken`, the `ui-052` mechanism. |
| Rollback marker | **Shared, last writer wins**, re-expressed as "after row X" instead of a count. |
| Format compatibility | **State-line version 2** once a file carries merge metadata, so an older build refuses it instead of stripping it. See the correction below. |
| Concurrent edits to one row | **Whole record** wins, one stamp per row. |
| Viewport during an AI chat turn | **The live document**, editable; a status chip with a **Watch** toggle shows the AI's fork. |
| File changed on disk (MCP) | **Merged automatically**, then a toast with **Undo merge**. |
| Conflicted rows | The existing **broken chip** with a "conflicts with …" reason, plus a one-line banner. No review dialog. |
| Scope | AI chat turn, MCP project file, hosted git backend, and a **Merge file…** menu action. |

### Correction to the version answer — confirmed by the user, 2026-10-12

The user was offered, and accepted, "a file that has never been merged keeps version 1".
**That rule cannot hold, and this document does not implement it.** A row removed by Undo needs
a tombstone the moment any other copy of the file might still hold that row, and a writer
cannot know whether such a copy exists (a download, a gist, the MCP server's view, another
device). Without the tombstone, the next merge with that copy brings the removed row back.

The rule recorded here instead:

> **A file a merge-capable build has edited is version 2. A legacy file opened and saved
> unchanged stays byte-identical at version 1.**

So in practice almost every file this build touches becomes version 2, and an older build
refuses it with a clear sentence rather than silently dropping the merge metadata. **The user
confirmed this on 2026-10-12 when the document was presented**; it is the one place
the recorded design differs from an answer the user gave.

### What this does not fix: convergence is not replayability

The merged **list** converges: every replica that has seen the same changes holds the same
ordered entries. That list can still **fail to fold**. One writer fillets an edge the other
writer's change removed; one writer `consumes` a body the other just superseded. The
flag-it-broken answer above is the whole response to that: the second row to fold is folded
as identity, marked `leftBroken`, and chipped with why. This **removes no work** from
`ReplayRejection` handling (`data-004`, `ui-052`); every merge path still goes through it.

### Origin-scoped undo, still satisfied

`CLAUDE.md` requires that undo/redo is scoped by transaction origin (the requirement carried
forward from the History section below). The merge does not touch the local undo stack: rows a
merge brings in land with a non-`local` origin, so header **Undo** never reaches them, and
**Undo merge** (`ui-062`) and **Undo AI turn** take a merge back as one step on their own
stacks. Stamps and tombstones are metadata the command layer writes; they add no new way to
mutate the document outside it.

### As built: corrections from `data-009` (the merge core)

`src/core/merge/` implements the mechanism above. Where it had to be more specific, or differ:

- **A position key carries the insert's whole stamp, not just the replica id.**
  `keyBetween(before, after, stamp)` takes a stamp: same-gap order can follow the stamp only if
  the key holds the counter too. A key is a path of `(digit, counter, replica)` segments in a
  prefix-free, order-preserving base-62 encoding, so it still ends with the replica id and plain
  string comparison orders it. A replica's first insert at a gap is a *head*; its next inserts
  after its own rows stay inside that head's subtree, as *members* only that replica mints. That
  is what keeps runs from interleaving.
- **Same-gap order follows the stamp, with one exception.** It holds when the left neighbour of
  the gap is a row neither writer minted. When it is a row the inserting replica minted itself,
  that replica's insert continues its own run in place and sorts **before** another replica's
  insert at the same gap, whatever the stamps. So "the later-stamped row is the one flagged" holds
  in that common case but not this one. The alternative, making every insert a child of its left
  neighbour, grows a key by one segment per sequential insert. Runs never interleave in either case
  (fuzzed).
- **Presence is decided by the born-or-revival stamp only.** A param edit or a move racing a
  delete does not revive the row: the delete wins in both stamp orders. A Redo writes a new
  `born`. Copies of a row with different `born` stamps are different **lives** of it: the newer
  life wins whole, and an edit made to an older life is dropped. Without this rule, dropping the
  record at the tombstone would make the merge non-associative.
- **The rollback register stores the marker row's position with its id**
  (`{ row, key, born }`, or `{ row: null }` for "before the first row"; `null` is no marker).
  A tombstone keeps only an id and a stamp, so this is the only way a marker on a dead row can
  resolve deterministically to the nearest earlier live row. If the row moved after the marker
  was set, it resolves against the position recorded with the marker.
- **`relatedness`'s "unstamped"** means a record stamp with counter `0`, the stamp `data-011`
  is to give a record read from a version-1 file. As specified, two states with no project id
  and no shared unstamped row count as `legacy-same`.
- **Measured** (longest key after 1 000 inserts, characters): 43 for a run at one gap, 33 for
  inserts each right after one row, 12 for alternating front inserts by two replicas, and 33 for
  two replicas alternating at one gap. All four are constant: digits step by one from 1 922
  before a gap needs a new segment. The worst case, always halving the newest gap, is linear:
  537 characters after 1 000 inserts. Merging and ordering two 5 000-entry states takes about
  2 ms (Node, M-series laptop).

### As built: `io-035` (2026-11-16), the project file is `name.warpcad`

The format above is unchanged; only the file's name is. `.ndjson` is a general format that
WarpCad does not own, so the native app could not claim it as its own file type
(`warpcad-native`'s `io-030` and `io-036`).

- **The extension.** Save writes `name.warpcad`. The bytes inside are the NDJSON this record
  describes. `src/core/projectFile.js` holds the extension (`PROJECT_EXTENSION`), the legacy list
  (`LEGACY_PROJECT_EXTENSIONS = ['.ndjson']`) and the two tests on a name
  (`isProjectFileName`, `stripProjectExtension`). Every path that names a project file reads
  them: Save and Save As in the browser and the native app, the native Documents list, a
  published gist (`gistFileName`), **Send the file** (`shareFileName`), and a new hosted
  connection's default path (`DEFAULT_HOSTED_PATH`).
- **The legacy-read rule.** Open reads `.warpcad` and `.ndjson` alike, in every path: the file
  picker and `<input accept>`, the native Open list, a file tapped in Files or Mail, and a gist.
  Nothing renames a user's file. A project opened from `bracket.ndjson` and saved in place stays
  `bracket.ndjson`; Save As… suggests `bracket.warpcad`. A gist published as `<slug>.ndjson`
  keeps that file on Update under the same name, and a stored hosted connection keeps the path
  it was made with. A gist holding several project files is read by this precedence: the single
  project file of either extension, else `project.warpcad`, else `project.ndjson`, else refused
  as ambiguous.
- **The MIME type stays `application/x-ndjson`** for downloads and the File System Access
  picker. The native app's exported `com.warpcad.project` type has no MIME tag of its own
  (`io-036`), so there is no second string to keep in step.
- **Unchanged on purpose: the native app's internal copies.** `src/storage/nativeMirror.js`
  writes `autosave.ndjson` and `library/<id>.ndjson` under Application Support. They are app
  data, never shown in the Files app and never opened by a person, so they keep `.ndjson`. Do
  not "fix" them to `.warpcad`: a later restore reads those exact names.
- **MCP.** The server takes any path and never checks the extension, so `npm run mcp:add --
  bracket.ndjson` keeps working; usage text and examples say `.warpcad`.

## Adding a document setting (`TODO/core-124`)

A project setting that lives outside the fold (the standing instructions, build volume, gist, description, AI step limit, name, staged gist files and snippet) is one last-writer-wins register, and **one row** of the table in `src/core/documentSettings.js`. The document's captured state, the transaction stamping, a load, a merge and the merge section's writer and reader all walk that table, so a failed batch or merge puts every setting back (an Undo does not), and the saved file stays byte-identical. To add one: append a row (a new row is always `file: 'section'`, because a released build refuses an unknown name under `merge.registers`); add its name to `REGISTER_NAMES` and `MergeRegisters` in `merge/state.js`, its field to `DocumentSettingValues`, its getter and setter to the document (the setter ends in `writeSetting` and is listed in `STAMPED_MUTATORS`), and its field to `MergeOverlay` in `merge/validate.js`. `src/core/documentSettings.spec.js` enforces the list (every `set...` method must be a row's setter) and loops each row through batch rollback, a failed merge, Undo and Redo. The `settings-*-written.ndjson` fixtures next to it pin the saved bytes; recapture them only for a deliberate format change.

## Options compared

Library numbers re-checked on **2026-10-12** (npm registry and GitHub API, same method as
the 2026-10-06 comparison in `ai-partner.md`), per `CLAUDE.md`'s "re-run the health check
when it's actually about to be pulled in". The four approaches:

| | **1. Hand-rolled state-based merge (chosen)** | 2. Three-way merge by record id against a shared base | 3. A CRDT library (Yjs / Automerge / Loro) | 4. Stay single-writer (the previous answer) |
|---|---|---|---|---|
| Dependency | None | None | One library (numbers below) | None |
| Fits a file transport (no server: disk, gist, git, download) | Yes: the state travels in the file | Only where a common ancestor is on hand | Yes, via each library's binary or JSON snapshot | n/a |
| Needs a shared base | **No** | **Yes** | No | n/a |
| Associative past two copies (laptop, phone, AI fork) | Yes, by construction | **No** | Yes | n/a |
| Storage format | NDJSON kept; record lines byte-identical; metadata in the state line (version 2) | Unchanged | A document-model rewrite around shared types; the library's own encoding | Unchanged |
| Reorder | LWW position key: concurrent moves converge, no duplicates | Per-copy; concurrent moves need a rule | Yjs/Automerge: move is delete + insert, concurrent moves duplicate. Loro: a movable list | n/a |
| Shared rollback marker | LWW register, anchored "after row X" | Needs a rule | No natural type in any of the three | n/a |
| Merged log still **replays** | **No** — flagged broken (above) | No | **No** | Yes (one writer) |
| Origin-scoped undo | Existing `document.js` stacks, unchanged | Existing stacks | Yjs `UndoManager` `trackedOrigins`; Automerge manual; Loro per-peer | Existing stacks |
| Cost | `src/core/merge/` plus state-line encoding and a fuzzed property suite (`data-009`..`data-011`) | Small: `forkChange` in `src/ai/agent.js` is most of it | Dependency, rewrite, merge test matrix | **Every concurrent case throws one side's work away** |

### CRDT library health, re-checked 2026-10-12

| | Yjs (`yjs`) | Automerge (`@automerge/automerge`) | Loro (`loro-crdt`) |
|---|---|---|---|
| npm version (published) | 13.6.33 (2026-09-23) | 3.5.0 (2026-09-16) | 1.16.4 (2026-09-30) |
| GitHub stars | 22,925 | 6,656 | 6,212 |
| Open / closed issues (open share) | 114 / 407 (21.9%) | 71 / 254 (21.8%) | 47 / 204 (18.7%) |
| Last push to the repo | 2026-10-07 | 2026-10-09 | 2026-10-09 |
| npm maintainers | **1** | 6 | 2 |
| GitHub contributors | 100+ (first API page full; not paged further) | 60 | 42 |
| Unpacked size | 2.31 MB | 47.53 MB (WASM) | 20.76 MB (WASM) |
| Licence | MIT (npm) / `NOASSERTION` (GitHub) | MIT | MIT |
| Archived | No | No | No |

All three are healthy and active; health is **not** why they lose. Since 2026-10-06 the
movement is small: stars up by 27 / 11 / 17, open issues 114→114, 68→71, 42→47. Unpacked size
is the npm tarball (several builds per package), **not** the bytes a browser would download;
the shipped WASM was not measured for this decision because no library is being adopted.

### Rejection table

| Rejected | Specific reason |
|---|---|
| **2. Three-way merge against a shared base** | Cheaper, no format change, and `forkChange` in `src/ai/agent.js` already computes most of it for an AI turn. Loses because two of the four required paths have **no reliable shared base**: the hosted git backend (a device's last-fetched copy is not a common ancestor of another device's edits) and **Merge file…** (any two downloaded copies). A three-way merge is also **not associative past two copies**: merging laptop, phone and an AI fork in different orders can give different results, which the state-based merge rules out by construction. |
| **3a. Yjs** | Same convergence-versus-replay gap as every option (a converged array that does not fold). Its `Y.Array` move is delete-plus-insert, so concurrent reorders duplicate rows; no type for the shared rollback marker. A document-model rewrite around shared types. A **single npm maintainer**. Its one real advantage, origin-tracked undo, already exists in `document.js`. Explicitly not a carried-forward default (`CLAUDE.md`). |
| **3b. Automerge** | Same convergence-versus-replay gap and list-move semantics. A 47.5 MB unpacked WASM package for a static PWA. Same rewrite. |
| **3c. Loro** | The closest fit of the three (a movable list handles reorder), but the same convergence-versus-replay gap, no shared-marker semantics, a 20.8 MB unpacked WASM package, and the same rewrite. |
| **3. Any CRDT library (all three)** | Also **the user's stated preference** (2026-10-12): merge without a CRDT library and without leaving NDJSON. |
| **4. Stay single-writer** | **Rejected by the user.** Its reasoning (History, below) was sound for one writer, and it is kept as the record of what that answer costs: the human paused during every AI turn, and every disk or hosted conflict resolved by discarding one side. |
| OT | Unchanged from the History section: needs a sequencing server this static-hosted app does not have. |

## Open risks the later tasks must measure

None of these is solved by this document. Each names the task that has to put a number on it.

| Risk | Why it matters | Who measures |
|---|---|---|
| **Position-key growth** under repeated inserts at one place | Fractional keys between two neighbours grow by roughly a character per insert at the same gap; a long session inserting "after row X" could produce long keys in the state line | `data-009` (bound and test it), `data-011` (measure in real files) |
| **File growth from tombstones** | Every removal leaves an id plus a stamp, forever. **No compaction in M15**; it is the reserved `data-012`, to be scheduled once `data-011` has measured real growth | `data-011`, then `data-012` |
| **Duplicate display names** | Two writers can each create "Cube 3"; the merge keeps both rows with distinct ids and the same name | `data-010` / `ui-062` (decide whether to rename on merge or only show it) |
| **Hostile stamps in an untrusted file** | A file is untrusted input (`ACCEPTANCE.md` scenario 8). A stamp with a huge counter would win every future merge; a tombstone could name a live row; a million tombstones could stall a load | `data-011` (caps enforced in code, one test per hostile shape) |
| **Convergence is not replayability** | Restated: the merge does not reduce `ReplayRejection` work | every merge path (`data-010`, `ui-062`, `io-010`, `io-011`, `ai-017`) |

## Out of scope for M15

Live multi-person editing over a network (there is still no server), tombstone compaction
(`data-012`), importing a *different* project's bodies (`io-012`), and any change to
`ai-012`'s relay (`ai-partner.md` Decision 11 is left as written; its own "Compatibility with
the M15 merge" section is the bridge's side of the contract). As built (`ai-012`, dev host
only), the bridge is a **single-replica client of the merge**: Claude Code's calls run in the open
tab and land as that tab's own stamped `mcp`-origin writes under the tab's replica id; the bridge
holds no document and no replica of its own, and is refused (never landed) when the tab's Lamport
clock moved under a call.

## Sources (2026-10-12)

- **npm registry**: `npm view <pkg> version time.modified license maintainers dist.unpackedSize`
  for `yjs`, `@automerge/automerge`, `loro-crdt`.
- **GitHub API** (`gh api`): `repos/<r>`, `repos/<r>/releases/latest`,
  `repos/<r>/contributors?per_page=100`, and
  `search/issues?q=repo:<r>+type:issue+state:{open,closed}` for `yjs/yjs`,
  `automerge/automerge`, `loro-dev/loro`.
- **This repository**: `src/core/document.js` (`nextId`, `ReplayRejection`, the rollback
  marker as a count, `data-003` remove-and-rebuild undo); `src/ai/agent.js` (`forkChange`);
  `docs/decisions/ai-partner.md` (Decisions 5, 6, 11 and the CRDT section);
  `docs/decisions/persistence-export.md` (the hosted 409 path); `TODO/docs-022`,
  `data-008`..`data-011`, `ui-062`, `io-010`, `io-011`, `ai-017`.

---

## History: the 2026-09 deferral (superseded)

Kept unchanged below except that its headings moved one level down. Its original header
read:

> # Document model / sync: no CRDT for v1 (deferred, not resolved)
>
> Status: **Deferred**. `CLAUDE.md`'s Stack table "Document model / sync" row stays
> **Open** after this document — this is not a Library-decision closing that row, it's
> the stated-deferral record `CLAUDE.md` requires instead of leaving the gap silent.
> Follows `Initial design.md` §1/§3.

### Why there's no concurrent-write problem to solve today

The document is the NDJSON action-log described in `Initial design.md` §3: an ordered
array of plain-JSON action records, replayed in full on every edit via a pure fold —
`actions.reduce((scene, action) => applyAction(scene, action, registry), emptyScene())`.
There is exactly one array, and today exactly one thing ever appends to it: the local
user's own UI, through the command layer `CLAUDE.md`'s Architecture section requires
for every document mutation. Nothing else writes to the log concurrently, so there is
no divergent state to reconcile and nothing for a merge algorithm to resolve — CRDT
semantics exist to answer a question this document doesn't currently ask.

### Options considered

| Approach | Merge model | Cost | Fit here |
|---|---|---|---|
| **No CRDT — single-writer append log (this decision)** | None needed; one writer, linear append | Zero added dependency or complexity | Matches the actual current write pattern exactly: local UI is the only writer |
| CRDT (Yjs + y-indexeddb, previous attempt's pick) | Automatic conflict-free merge across concurrent writers | A real dependency, a document-model rewrite around `Y.Array`/`Y.Map`, and merge-semantics edge cases to design and test | Solves a problem — concurrent writers — that doesn't exist yet in this attempt; `CLAUDE.md` explicitly does not carry this forward as a default (see "What's actually decided this time") |
| Operational Transform (OT) | Server-mediated transform-and-rebase | Requires a server component to sequence operations; this project is static-hosting-first (`CLAUDE.md` Stack: GitHub Pages, no backend) | Wrong shape for a project with no backend by default |

### Rejection table

| Rejected option | Specific reason |
|---|---|
| CRDT (Yjs) | No second writer exists to merge against yet. Adopting it now means carrying a dependency, a `Y.Array`-shaped document model, and merge-conflict test cases for a scenario (concurrent edits) that hasn't been built into the app at all — solving a problem before it exists, which also happens to be the exact library `CLAUDE.md` singles out as explicitly not a carried-forward default. |
| OT | Assumes a server to sequence and rebase operations against; this project's default hosting (GitHub Pages) is static with no backend, so OT would force a backend decision that nothing else in the roadmap currently requires. |

### The revival condition — what would reopen this

The one concrete case identified so far that would turn this from a non-problem into
a real one: **a remote MCP session editing the same project concurrently with a human
who has it open**, per `CLAUDE.md`'s AI Partner section ("If the document/sync
decision above ends up supporting concurrent merge, that makes concurrent human
editing safe; if it doesn't, say so explicitly rather than assuming it"). That's a
second writer appending to the same action log from a different process at the same
time as the local UI — the exact condition a single-writer replay log has no answer
for. Until an MCP server is actually built and actually supports live concurrent
editing of an open project (both currently unbuilt), this condition doesn't exist, and
this document exists specifically so that isn't a silent gap when it eventually does.

No other candidate trigger is identified at this time. If one turns up before the MCP
live-editing bridge is built, add it here rather than treating this list as closed.

#### Update, 2026-10-06 (`TODO/ai-001`, `docs/decisions/ai-partner.md`)

The AI partner's design was settled with this condition in view, and **none of what M9
ships triggers it**. This row stays **Deferred**, and the reasoning above still holds:

- **The in-browser assistant is not a second concurrent writer.** It writes through the
  same command layer, in the same tab, with origin `ai`. Each turn builds on a forked
  throwaway document while the human's edits are paused (the existing History-preview
  mode), then lands as **one atomic `appendAll`**. At every moment exactly one thing
  writes the log. **Undo AI turn** removes a turn through the same remove-and-rebuild
  `data-003` built, so origin scoping is unchanged.
- **The MCP server (`ai-009`) edits a closed project file only in v1.** The file is
  written atomically (temp file plus rename, with a lock file). If the app has the same
  file open, the app detects the change on focus and offers Reload with the hosted path's
  Overwrite / Load / Cancel semantics. That's a **file-level** conflict, with no merge,
  the same answer `io-002` gave for a stale `sha`.
- **The live bridge is the reserved `ai-012`**, and the condition above is now scoped to
  it. Its planned answer is **one writer, the AI as its client**: Claude Code's MCP
  server forwards tool calls over a localhost link to the open tab, which runs them
  through the same tool registry and the same branch-per-turn. Built that way, `ai-012`
  **resolves this condition without a merge algorithm**.
- `docs/decisions/ai-partner.md`'s CRDT section asked whether a CRDT would help the AI
  co-editor and answered **no**, with a rejection table (Yjs, Automerge, Loro). A CRDT
  guarantees the merged *array* converges, not that the merged parametric log still
  replays, so `ReplayRejection` handling would be needed anyway. The timeline's reorder
  and shared rollback marker also fit CRDT types poorly.

**The remaining revival condition** is therefore **multi-person real-time editing**: a
second *human*, in a second browser, editing the same open project live. That's the one
scenario where "one writer" can't be kept by design. If it becomes a goal, reopen this
row then. Until then, an AI writer alone is not a reason to.

### Requirement to carry forward regardless of what eventually fills this row

Whatever backs this row when it's finally resolved — CRDT, OT, or something else —
must still satisfy `CLAUDE.md`'s Architecture requirement that **undo/redo is scoped
by transaction origin**, so a remote or programmatic edit (an MCP session, a future
sync peer) never lands in the local user's own undo stack. This is a requirement on
the eventual decision, not an afterthought to retrofit once a library is picked — a
library that can't express transaction-origin scoping is disqualified by that alone,
regardless of its merge-semantics quality.

### As built — `data-010` (2026-10-12)

`document.js` carries the merge metadata in a side table keyed by record id (never on the
entry objects, so `entries` and every reader are unchanged); every mutator is wrapped once and
the before/after diff of the whole transaction is stamped with one Lamport tick. Two places
differ from the plan above, both on purpose:

- **The conflict flag is derived, not a stamped write.** A row a merge cannot build is flagged
  `leftBroken` on the entry (so the fold tolerates it, a save writes it and a reload keeps
  it), but the flag is not part of `mergeState` and every `mergeFrom` re-derives it from the
  merged log. Stamping it as a write made the result depend on merge order: A←B can break a
  row that merging C later repairs, leaving a stale flag on one path only. The `merge` origin
  labels the transaction, not a write.
- **Conflict reason** is `conflicts with step N (<label>, <origin chip>)`, built with
  `originChipText` so file text never appears in it; a missing reference keeps `needs <name>`.

Measured cost: `bench/results/2026-10-12-data-010.md`.

### As built: `data-013` (2026-10-15), the project id is minted

Found by hand-driving `ui-062`: nothing minted a project id, so two projects each started from
**New** fell to the legacy test, which since `data-008` (replica-scoped ids) found no shared row
and called them related. They merged silently.

- **Minted on a document's first change**: a random 16-character id (`createProjectId`, 80
  bits) set in the stamped-transaction path, so every mutator mints. New clears it, and an
  untouched empty document still saves as `''`. `ensureProjectId()` mints immediately; the AI
  fork calls it on the live document so a turn and the user's edits during it share one id.
  Undo never puts the `null` back.
- **An id-less file with content is legacy and never gets an id.** This covers version 1,
  version 2 from before `data-013`, seeds, and documents that merged id-less rows in. Two
  devices editing copies of one old file would otherwise mint two ids and refuse each other.
- **The legacy rule now needs a shared row id** (live or tombstoned) unless one side holds
  nothing. This is what refuses a fresh project merged with an unrelated legacy file, and two
  pre-`data-013` projects that share nothing.
- **No version 3.** `merge.project` was reserved and validated by `data-011`. Only a change
  mints, and a change already writes version 2, so an untouched save keeps its bytes and record
  lines never change.
- **Conflict wording is the same on every copy**: `conflicts with step N (<label>)` for a
  `local` winner, `…, via <origin>)` otherwise. "By you" was wrong for a step made on another
  copy, and any wording that depends on the viewer ("by you" here, "on another copy" there,
  or a per-device replica list in IndexedDB) breaks the invariant that every replica and a
  fresh load show the same reason. Correction to the section above: rows a merge brings in
  keep the origin they were written with (often `local`). Header **Undo** still never reaches
  them because the undo stack holds steps, not origins.

### As built: `data-014` (2026-10-20), a same-clock tie prefers the step a person made

When two concurrent rows conflict (a move and a fillet of one body), the flagged row is the one
that folds second. For two rows inserted at one gap, that is the one whose position key sorts
second. When the two inserts' stamps tied on the counter, only the replica id ordered them, and a
replica id is random per tab, AI fork and MCP process. So which step lost changed from run to run.
The user chose, on 2026-10-17, that the step a person made should win the tie.

- **The rule is by origin, not by viewer.** A row with origin `local` (made by hand, on some copy
  of the project) beats a row of any other origin (`ai`, `mcp`, `webmcp`, `remote`,
  `programmatic`, anything a file declares). Two rows of the same rank still fall back to the
  replica id. "Prefer *this device's* step" was rejected: it would make replicas flag different
  rows and break convergence, for the same reason a conflict reason never says "by you"
  (`data-013`).
- **It lives in the key, at mint time.** A document tags an insert's key with
  `insertTag(stamp, origin)`: the counter doubled, plus one unless the run's first row is
  `local`. Every non-tie keeps stamp order (`2a + 1 < 2b` whenever `a < b`), and on a tie the
  `local` key sorts first. The origin never changes, so the rank baked into a key never needs to
  be re-read. The order is still plain key comparison: total, a function of the merged keys
  alone, and the same on every replica in every merge order. The merge core reads no origin, and
  merge stays commutative, associative and idempotent (`fuzz.spec.js`, now minting through
  `insertTag`).
- **Why not rank at compare time.** The document keeps its log in plain key order. Every
  transaction treats an out-of-order pair as a move and re-keys it (`movedRows`), Redo after a
  merge lands by key (`indexForKey`), and `keyBetween` refuses neighbours out of order. A
  comparator that ranked by origin would put the log out of key order after a merge, so the next
  local edit would write phantom moves. It would also need the origin of a run's head, which a
  tombstone does not keep. Deciding the winner inside the fold was rejected too. The losing row
  would be an earlier row that builds fine. A fresh load, the export worker's re-fold and the
  tail shadow check fold the entries without their stamps, so they would fold it differently.
- **No format change.** Key grammar, the `merge` section and record lines are unchanged. A tag
  was never read as a stamp (`keysBetween` already mints `counter + i`). Derived (legacy) keys
  keep the raw legacy stamp, because a file omits every key equal to the derived one.
- **Limits.** The tie rule covers fresh inserts at one gap. The member exception above is
  unchanged: an insert right after the inserting replica's own row continues that run and sorts
  first whatever the stamps or origins. Keys minted before this build carry undoubled tags. Order
  against them is still deterministic, but "the earlier stamp sorts first" holds only between
  keys minted the same way.
- The merge banner and the conflict reason are worded as before. They name the step that lost
  and the one it lost to.

### As built: `ui-092` part 4 (2026-11-03), prompts can be edited and removed

- **The text register.** A prompt's `text`, its `textAt` stamp and its `edited` flag are merged as one
  unit: the latest `textAt` wins under `compareStamps`. A missing `textAt` means the words as recorded,
  which count as older than any stamp. Undo back to the original wording writes a newer stamp, so the
  **Edited** label clears and the merge keeps it.
- **Removal is a tombstone with a stamp.** `removed: { at }` is kept at the later stamp and never
  dropped. A prompt is live unless it was removed at or after its text's stamp. Merging an older copy
  holds only older stamps, so it cannot bring back a removed request or old wording.
- **Undo and Redo write newer stamps,** never the old values. A merge before Save therefore cannot
  undo them.
- **Why a register, not the old `edit` field.** Each field is its own simple join, so the merge stays
  commutative, associative and idempotent (the merge-law tests cover every order).

### Compatibility plan: `ai-073` (2026-12-17), an opacity with no colour

Written before the code, as the owner asked. A colour override (`style.recolor`) may now carry an
opacity and **no colour**, so a body with no colour of its own draws in the theme's colour and follows
a theme switch.

- **The record.** `colorOverride` is left out and `colorAlpha` is written, **1 included**. A record
  with neither field changes nothing and is skipped, as before. A colour still writes `colorOverride`,
  and drops an alpha of 1, as before. `keepPartColors` always goes with a colour. A whole-body opacity
  with no colour already keeps each part's recipe colour, so new records do not write that flag.
- **Who writes it.** `set_color` with opacity alone, and the Inspector's Opacity slider or
  See-through chip, on a key with no user colour in force. A key whose user colour is in force (its
  own, or the whole body's inherited by a part) still writes that colour beside the opacity.
- **Reading it.** The newest record per key still wins whole. The colour comes from the key's own
  entry, else the whole body's entry, else the part's recipe colour, else the theme. The opacity
  comes from the key's own entry, else the whole body's.
- **What an older build does with one.** Its fold skips a `style.recolor` record with no
  `colorOverride` (checked at `58c1da47`). It draws that body or part **opaque, in the theme or
  recipe colour**, and loses only the see-through look. It opens the file, because `parseProject`
  does not check a record's colour fields. Its merge takes whole records and record lines stay
  byte-identical, so it **keeps the record** and saves it back unchanged. Its History row reads
  `Color ? at 50 %`. Its library check already allows a recolour record with no `colorOverride`.
- **No format version change.** A version bump makes an older build refuse the whole file. That is
  for data an older build would strip or misread. This record is kept intact and only its look is
  lost, which is the same choice `merge.gist` made (`io-017`) and the same reasoning as "No
  version 3" (`data-013`).
- **Existing files are unchanged.** A colour saved by `ui-174`'s slider, or by `set_color` before
  this, was the theme's colour then. It cannot be told apart from a colour the user chose, so it
  stays and is drawn as saved. Reset clears it. There is no migration.
- **Not carried into a merged group.** Group bakes each part's override into the new group's recipe
  colours, and a recipe colour must carry a colour (`assertRecordColor`; an older build refuses one
  without). A part with no colour of its own keeps its recipe colour at the override's opacity. A
  part with no recipe colour either is baked as nothing, so it draws opaque after Group. That is an
  owner question, not a format change.

### As built: `core-204` (2026-12-27), a step this build can't build is excused, not flagged

A kernel check can get stricter, so a file saved by one release can hold a step the next one refuses
(`core-187` did this to Fillet and Chamfer). A load used to refuse the whole file. It now opens it.

- **Excused.** A step its op refuses folds as a left-broken row does: the body stays as it was before the
  step, and anything needing a body never made is broken too. `unbuiltSteps()` names them.
- **Derived, never written.** Nothing goes into the entry, the file or the merge state, so the file saved is
  byte for byte the file opened, every load decides afresh and two copies never differ by it.
- **It ends when the row builds.** Breaking that row afterwards is refused by name as usual. Undo and Redo
  may return to the broken state, since it was on screen once.
- **Why not `leftBroken`.** The flag stays in the file after the step heals, would hide later breakage of the
  row, and changes what two copies merge to.
- **Still refused whole:** an unknown op, a missing or later reference, a forked lineage, a duplicate id,
  malformed operands, a creation step with no params, a kernel crash (a native JavaScript error), and
  anything `parseProject` rejects.
- **The over-limit load of `core-128` and `core-132`** (`segments`, helical slices, label length) is this rule
  now. Those rows are no longer written back flagged `leftBroken`, and such a file no longer lets an unknown
  op through with them.
- **Merge.** A row that could not be built before the merge is not a conflict. A row that only the merge
  breaks is still flagged `leftBroken` and reported.
- **Other readers.** An export at another resolution may miss only the steps already missing on screen. The
  Assistant's fork starts with the same rows excused. Switches for hidden parts are kept while any step is
  unbuilt.
- **Limits.** Suppressing an excused step is refused while a later step changes the same body (the existing
  rule). A copy whose last session is already in `autosave-unreadable` stays there: nothing in the app reads
  that key.

### Sources

`Initial design.md` §1 ("Document model / sync — proposed as deferred, not resolved")
and §3 (the action/object array, replay-fold model); `CLAUDE.md`'s Architecture
section (transaction-origin undo scoping) and AI Partner section (the MCP
concurrent-editing case).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
