# Kernel evaluation off the main thread: one RPC, and the fold made cheap in three slices

Status: **Decided** (`TODO/core-029`, 2026-09-24). Slice 1 shipped with this record.
Slice 2 (`TODO/core-030`, 2026-09-24) measured its two candidates and shipped **restore,
don't re-fold** for Undo/Redo (see "Slice 2"). Slice 3 (`TODO/core-031`, 2026-09-24)
measured the asynchronous fold for what was left and landed a **fold cache** instead
(see "Slice 3"). Slice 4 (`TODO/core-032`, 2026-09-30) measured what was left: a cold
Open and an edit at the root of a long dependent lineage. It **announces** the Open instead
of moving it, and leaves the lineage edit alone (see "Slice 4"). Slice 5 (`TODO/core-123`,
2026-12-17) builds a **shared project** in a worker of its own, which reverses slice 4's
rejection of a seeded fold cache for that one read-only case (see "Slice 5" at the end).

`CLAUDE.md`'s Architecture section: *"All kernel work happens off the main thread (a Web
Worker, regardless of which geometry library ends up inside it). The main thread must
never block on geometry evaluation."* `perf-001` built the first worker, for export only.
`core-029` was filed to decide how the rest gets there, between two shapes, **with
measurements rather than taste**. The measurements are in
`bench/results/2026-09-24-core-029.md`; this records what they decided.

## What was measured first: where the time actually goes

Before comparing boundaries, `bench/fold-benchmark.mjs` split every interaction's
main-thread cost into the fold itself, the per-body summary the store computes afterwards,
and the cost of shipping bodies across a worker boundary. On `perf-001`'s 24-body scene
(12 Pi boards + 12 bolts) and `data-004`'s 200-record fillet scene, M4 Pro, medians:

| | fillet-50 (200 records) | 24-bodies |
|---|---|---|
| append-type mutation, fold | 0.0-0.4 ms | 0.0-4.2 ms |
| **store summary after any mutation** | ~1 ms | **97-144 ms** |
| **full re-fold (Undo, row edit)** | **70-78 ms** | **157-163 ms** |
| pack + clone + unpack every body | 5 ms | 9-10 ms |
| most expensive single op alone (median) | `boolean.subtract` 3.5 ms | |

Two findings drove the decision:

1. **No single op is expensive.** The priciest median is 3.5 ms. The cost is *aggregate*:
   many cheap ops re-run (the re-fold), or cheap-looking reads that each hide a union.
2. **The biggest block was not evaluation.** `summarizeBody` called `boundsOf` and
   `volumeOf`, each of which ran `toGeom3` — a full `booleans.union` of every composite's
   parts — for **every body on every refresh**, changed or not. The same `boundsOf`
   union also ran over every body at each placement drag's start, on each marquee, and
   on each selection.

## Options compared

| | 1. One evaluation RPC for the whole fold | 2. "Expensive ops only" boundary |
|---|---|---|
| What moves | the fold, every derived read the UI needs, cancellation by generation | booleans, fillets, composite `combine()` above a measured cost threshold |
| API shape | one `request(job)` per channel; results land by generation | the kernel API split in two: sync for cheap ops, async for expensive ones |
| Cancellation | natural: generation per channel, the worker drops overtaken requests unrun | needed per op, across a fold that is half sync and half async |
| Against the measurements | moves the re-fold (70-163 ms) and the summary (97-144 ms) — the two costs that exist | **moves almost nothing**: no op clears any sensible threshold (max median 3.5 ms); the summary's unions are not "ops" at all |
| Correctness risk | one implementation, reused on both sides (`perf-001`'s rule) | two call paths per op, where a threshold decides which one runs |
| Transport cost | 5-10 ms per full scene, measured | per op, smaller, but paid mid-fold |

## Decision

**Option 1: one evaluation RPC, `src/core/kernel/evaluation.worker.js`**, entered through
`src/core/kernel/evaluationClient.js`, with a `kind`-dispatched job function
(`evaluationJob.js`) so every piece of kernel work that moves shares one worker, one
protocol and one cancellation rule.

- **Channels and generations.** Each independent stream (the live scene, a timeline
  preview) is a channel. Every request gets the next generation; an answer lands only if
  its generation is newer than the last that landed. So answers arriving in order all
  land (the newest known state shows while newer work runs), an answer arriving after a
  newer one has landed is dropped, and the worker's latest-only queue answers overtaken
  requests `superseded` without running them.
- **Previous result retained.** Nothing is cleared while work is in flight: the store
  keeps showing what it knows, and a not-yet-measured value is `null`, never a guess.
- **Fallback is the old path.** No worker (Node, a blocked module worker, a worker that
  dies) runs the same job function on the main thread — slower, never failing.
- **One implementation.** The worker runs `measureGeometry` — the same function the
  fallback runs. `evaluationJob.spec.js` and `e2e/evaluation-worker.e2e.js` assert the
  answers are identical, not close.

### Landed in two slices, because the fold is a contract change

Moving the *fold* makes every document mutation asynchronous: `append`, `undo`,
`replaceRecord` and `loadEntries` all refuse synchronously today (a `ReplayRejection`
naming the step, a toolbar message, an atomic Open), and about a dozen components,
composables and their specs rely on that. That is a different, larger change from moving
a measurement, and it deserves its own task, measurements and acceptance re-drive.

- **Slice 1 (`core-029`, shipped):** the RPC, its client and worker, and the largest
  measured block — the summary's unions. Bounds need no union at all (the box of a union
  is the box of its parts' boxes, exact to 7e-15 mm on every library composite), so
  `boundsOf` stopped unioning, which also removed the union from snap neighbours,
  marquee, Inspector and transform reads. Volume does need the union, so it is the first
  job the worker runs, cached per geometry object so an unchanged body is never measured
  twice.
- **Slice 2 (`TODO/core-030`):** the fold itself behind the same RPC — Undo/Redo, row
  edits, suppress/move/rollback and Open — with async refusal semantics designed rather
  than retrofitted. It also has to weigh a measured non-worker alternative for the most
  common case: undoing the *most recent* step can restore the derived state captured
  before it, with no re-fold at all.

## Rejection table

| Rejected | Specific reason |
|---|---|
| Option 2, "expensive ops only" | Its premise — a few ops cost most of the time — is false on this codebase: the most expensive op alone is 3.5 ms (median). The measured costs are the re-fold (many cheap ops) and derived reads that hide a union, neither of which a per-op threshold catches. It would also split the kernel API into sync and async halves with a threshold choosing between two call paths per op — the two-implementations drift `io-004`/`io-005` were about. |
| Moving the whole fold in one task | Measured and not rejected on merit — deferred. It changes the command layer's synchronous refusal contract (append, undo, row edits, Open) and every caller of it at once; landing that half-done is worse than landing it next. Filed as `TODO/core-030` with its numbers (70-78 ms / 157-163 ms re-fold). |
| Main-thread memoization of `combine()` alone | Cheaper for an *unchanged* body, but a changed or re-folded body (every Undo) still pays the union on the main thread — 50-68 ms cold on the 24-body scene. The cache is kept; it just is not sufficient on its own. |
| Sending bounds to the worker as well as volume | Unnecessary: a hole-free group's bounds need no union, and synchronous exact bounds keep every consumer (framing, snap, Objects list) free of an async edge. Groups with holes still take the exact union on the main thread; nothing in the app builds one today. |

## Consequences

- `BodySummary.volumeMm3` is `number | null`; the scene list omits `data-body-volume`
  until it lands, and e2e helpers that read it wait for the attribute.
- `boundsOf` of a hole-free group can differ from the old union-measured value by a few
  ulps (≤ 7e-15 mm) and in the sign of a zero; `restingOffsetMm` negates with `0 - z` so
  no `-0` reaches a record.
- The production build emits `assets/evaluation.worker-*.js` (161.5 kB), precached by
  the service worker. Verified running in Chromium and WebKit; Firefox cannot launch in
  this sandbox (`TROUBLESHOOTING.md`).

## Addendum (`TODO/core-086`): the worker keeps the operands it has seen

A whole-model cut sent both models to the worker again though the worker had unpacked them, and built their unions,
to measure them when they were placed. The worker now keeps what a measure or boolean job unpacks in a bounded
least-recently-used cache (`createGeometryCache`, 8 entries) under a key the page mints **per geometry object**
(`workerGeometryKey`), and a cut names an operand the worker holds as `{ cached: key }`. Measured on the 25-part
3MF pair: the click-to-result wait fell from a median 6.4 s to 60 ms (`bench/results/2026-11-22-core-086.md`).

- **Invalidation is by identity, not by revision.** The fold builds a new object for every body an edit, Undo or a
  different document touches, so the key of a changed body is one the worker has never seen. Nothing to keep in step.
  Opening a document sends `{ forget: true }`; a replaced or dead worker clears the main thread's ledger.
- **A miss is repaired, never an error.** The worker answers `missing: [keys]` for a named operand it dropped, and the
  store sends the cut again with every operand whole. The main-thread fallback has no cache and is only ever sent
  whole jobs.
- **Trust.** Keys are counters minted on the main thread for geometry the page produced. The cache holds solids and
  groups unpacked from typed arrays, never text from a loaded file.
- Only the live scene's measure jobs ask the worker to keep bodies; a timeline preview's are never cut.

## Slice 2 (`TODO/core-030`): Undo/Redo restore instead of re-folding

`core-030` had to choose between two measured candidates for the fold that `core-029` left on
the main thread (70-78 ms on the 200-record `fillet-50` scene, 124-163 ms on 24 bodies,
per press of Undo):

1. **The fold as an evaluation job.** The worker re-folds and the main thread commits on
   arrival. Every refusal (`ReplayRejection`, an atomic Open, a refused Undo) becomes late,
   and every caller gets a pending state.
2. **No fold for the common Undo.** The fold is deterministic. When nothing has been written
   since a step, the derived state from just before the step is exactly what re-folding the
   log without it would produce, so it can be put back.

### Measured first: how much real use does option 2 cover?

Counted at the registry boundary: a `Proxy` over the real registry counts op lookups, so a
press with zero lookups did no kernel work. This is `bench/fold-benchmark.mjs`'s coverage
section; the numbers are in `bench/results/2026-09-24-core-030.md`.

| session | restored / re-folded |
|---|---|
| scenario 12's edit, suppress, roll back, insert and move, with their Undo/Redo | 3 / 0 |
| build 10 steps, Undo ×10, Redo ×5, Undo ×5 | 20 / 0 |
| an MCP write between two local steps, then Undo ×2, Redo ×2 | 3 / 1 |

Every Undo/Redo press in a single-user session is covered. The single re-fold is the one
that has to reach behind someone else's write, where restoring would delete it.

### Decision: option 2 now; option 1 only for what still re-folds

- **Mechanism** (`src/core/document.js`, "Restore, don't re-fold").
  - Every change to entries, the rollback marker or derived state gets a fresh integer
    **state token**.
  - Each local undoable step keeps the state from before it (captured with `rebuildFrom`'s
    prior state or `appendAll`'s pre-ingest copy) together with the token of the state it
    produced.
  - Undo restores only when the document's token still equals that token. Anything else
    re-folds exactly as before, refusals included. Redo is the mirror.
  - A fold-path Undo still captures the state it replaced, so the Redo after it is a
    restore.
- **Exact by construction.** Scenes and groups are immutable values. `applyAction` returns a
  new scene and `evaluate` copies `byId`, so a captured scene is the scene. One subtlety was
  found by the differential spec: jscad applies a geom3's lazy `transforms` **in place**
  (and caches `plane`) the first time anything reads its polygons. A restored object can
  therefore be *normalised* where a fresh fold's is still lazy. They are the same solid, and
  the spec compares geometry as `toPolygons` vertices, exactly. The render layer rebuilds
  its BufferGeometry from `recordId`, never from a geometry object's identity, so a restored
  object is always drawn fresh.
- **Bounded.** `restorableSteps` defaults to 50. Each kept step holds O(records) shallow
  map copies. Geometry is shared, not copied. A step older than that re-folds.
- **No contract change.** `undo()`/`redo()` stay synchronous and keep every refusal. No
  caller changed. That was the reason to land option 2 alone: it takes the path users hit
  most, at **0.0-0.1 ms** instead of 74-142 ms in Node, and **18.5 / 22.0 ms** instead of
  **474 / 296 ms** worst frame gap at 4× CPU in the browser, without making a dozen
  synchronous refusal readers asynchronous.

### Rejection table (slice 2)

| Rejected | Specific reason |
|---|---|
| Option 1 now, for everything | It changes the refusal contract of every row action, Open and Undo at once. Option 2 already covers every Undo/Redo press in single-user use, at no contract change. What option 1 would add is the **row action itself** (74 / 157 ms) and Open. That is a deliberate History-panel gesture rather than a per-frame one, so whether it justifies an asynchronous contract is its own measured question: `TODO/core-031`. |
| Option 2 keyed on "is this step the log's tail" | Too weak. A remote write *after* the step, or a batch that failed half-way, still leaves the step at a position from which restoring would drop someone else's record. The whole-state token catches every such case with one comparison, and `historyRestore.spec.js` asserts each one. |
| Storing the snapshot on the `HistoryStep` itself | Steps are handed to the store (`pendingUndo()` for the button label). A `WeakMap` keyed by step keeps a whole document snapshot out of what a label reader holds. |
| Unbounded restore history | A long session on a large document would grow memory with no limit. After 50 presses of Undo in a row, one re-fold is the least of the waits. |

## Slice 3 (`TODO/core-031`): row actions, the Undo fallback and the preview — a fold cache, not a worker fold

`core-031` was filed to move the re-fold that `core-030` left behind into the evaluation
worker (option 1): a timeline **row action** itself (edit, suppress, move, roll back, roll
forward, insert while rolled back), **Undo after a non-local write**, a step older than
`restorableSteps`, and **Open**. Its own instruction was to *measure first* whether row
actions justify making every refusal asynchronous, and to record the answer rather than
assume it.

### Measured first

Node, M4 Pro, medians, `bench/fold-benchmark.mjs` (extended with every row action, Open, a
single-lineage `chain-40` scene and option 1's true return cost). Full numbers:
`bench/results/2026-09-24-core-031.md`.

1. **Where a row action's time went.** On `fillet-50` it was the builds: 200 records
   rebuilt when one lineage of four changed. On the 24-body scene it was mostly *not* the
   builds. `evaluate`'s scene-group `add` `combine()`s (a real union) every named
   Group-valued record, on every fold. A CPU profile of a cached suppress showed 0 builds
   and ~95 ms in `add → combine → union`.
2. **What option 1 would still cost on the main thread.** A worker fold has to hand back
   `scene.byId`, every record's value, not just the terminal bodies. A later synchronous
   `append` resolves operands against it. Pack + structuredClone + unpack of the whole map
   is **10.3 / 18.9 / 30.3 ms** (fillet-50 / 24-bodies / chain-40). That is one to two
   frames on the main thread on every row action, plus a pending state for every caller
   and late refusals for `ui-032`, the stores and Open.
3. **How often the work is really new.** A row action changes one row. On every measured
   scene except a single long lineage, almost every record's inputs are unchanged.

In the production build (Chromium, worst frame gap, 4× CPU as the phone stand-in), the
row action measured 284 ms (fillet-50, Edit) and 458 ms (24-bodies, Suppress). Selecting
the row first, which previews it by folding the prefix, cost another 168 / 232 ms.

### Options compared

| | 1. Fold as a worker job | 2. Pending indicator on the sync fold | 3. **Fold cache** (landed) |
|---|---|---|---|
| Row action, fillet-50 (Node) | ~10 ms transport left on main | 72-74 ms, announced | **0.7-2.1 ms** |
| Row action, 24-bodies (Node) | ~19 ms transport left on main | 118-158 ms, announced | **0.1-6.5 ms** |
| Undo behind an MCP write | as above | 73 / 131 ms | **0.9 / 0.1 ms** |
| History preview (row click) | a second job | unchanged | cache hits (one line: share the live cache) |
| chain-40, edit at the root | moved off-thread (~30 ms transport) | 202 ms, announced | 202 ms, unchanged |
| Open (cold records) | moved off-thread | announced | unchanged (70 / 127 / 196 ms) |
| Refusal contract | every refusal late; every caller pending | unchanged | **unchanged** |
| Correctness risk | a second copy of state across a boundary | none | a cache that must never serve stale — keyed on record identity **and** JSON, identical operand objects, registry and tables; failures never cached; differential-tested against `foldCache: null` |

### Decision: option 3 now; option 1 only for what is genuinely new work

- **Mechanism.** `evaluate` takes an optional `cache` (`FoldCache`, a `WeakMap` keyed by the
  record object). A record's build is reused when the cached entry has the same JSON, the
  **identical** resolved operand objects and `pieces`, and the same registry and tables.
  Otherwise it builds and caches. Operand resolution runs first, so a missing reference
  throws exactly as before. A throw is never cached. A Group value's `combine()`d scene
  part is kept on the same entry, so the scene group is not re-unioned either.
  `createDocument` owns one cache per document, shares it with its tail shadow check, and
  exposes it as `document.foldCache` for the History preview (`stores/timeline.js`,
  through `toRaw`, because Pinia hands `raw` back as a reactive proxy). `foldCache: null`
  is the uncached fold.
- **Exact by construction.** Geometry values are immutable and builds are pure. A record
  downstream of a changed one sees a new operand object and rebuilds. The one known
  in-place mutation, jscad applying a lazy transform, is the same solid, as slice 2
  already established. `historyRestore.spec.js`'s differential now runs its twin and its
  fresh fold uncached, so every real-kernel script compares cached against uncached after
  every action, including new ones over dependency chains, composites and sub-part
  operands. In the app, a reload (a cold autosave-restore fold) reproduces the warm
  document's volumes and bounds byte for byte.
- **Measured after** (`bench/results/2026-09-24-core-031.md`). Browser, 4× CPU:
  row action **284 → 30 ms** (fillet-50) and **458 → 20 ms** (24-bodies); row select
  **168 → 19 ms** and **232 → 18 ms**. Node row actions are 0.1-6.5 ms, except chain-40's
  root edit. Drag-place, boolean, Inspector and Undo are unchanged.
- **No contract change.** `replaceRecord`, `setSuppressed`, `moveStep`, `rollBackTo`,
  `rollForward`, `insertAt`, `loadEntries` and the fallback `undo`/`redo` are still
  synchronous and still refuse by name, atomically. No caller changed.

### Rejection table (slice 3)

| Rejected | Specific reason |
|---|---|
| Option 1 for row actions | Measured: the cache takes every measured row action to at most one frame of Node work, which is less than option 1's own main-thread return cost (10-30 ms of `byId` transport). And option 1 would make every refusal late. It still wins for genuinely new work (cold Open, a long dependent lineage's root edit), which is filed as `TODO/core-032` with these numbers. |
| A pending indicator alone | It announces a 280-430 ms block at 4-6× CPU instead of removing it. It would also need a painted frame before the fold, which makes the call asynchronous anyway. It stays a candidate for Open in `core-032`. |
| Caching by record JSON alone (content-addressed) | It would also hit for a freshly parsed Open of the same document. But it needs a strongly held, bounded map, and a new object with equal JSON is exactly the case where "is this the same record" deserves a second look. Identity plus a JSON check is cheaper and cannot leak. |
| Caching only builds, not the scene-group part | The profile showed the 24-body re-fold was ~95 % `combine()` in `add`, so a build-only cache moved it from 150 to 125 ms. Keeping the combined part took it to 0.1-6.5 ms. |
| A module-global cache | The differential spec's "fresh fold" twin must share nothing, and documents on different registries must never share entries. So the cache is per document, and shared only on purpose. |

## Slice 4 (`TODO/core-032`): cold Open announced, not moved; the lineage-root edit left alone

`core-031` left two folds on the main thread, because what they fold is new work no cache
holds. The first is **Open**, which also covers autosave restore and hosted Load: records
this page has never built, 70 / 120 / 214 ms on fillet-50 / 24-bodies / chain-40 in Node,
about 3-4× that on a phone. The second is **an edit at the root of one long dependent
lineage**: 248 ms on chain-40's 40-subtract plate. `core-032`'s instruction was to measure
first. Full numbers: `bench/results/2026-09-30-core-032.md`.

### Measured first

1. **How long a lineage does a real session build?** The new section in
   `bench/fold-benchmark.mjs` edits the root of one lineage of N subtracts. At 1, 2, 3 and 5
   subtracts the edit costs 0.2, 0.9, 1.6 and 3.5 ms. It is 14.7 ms at 10, 47.7 ms at 20
   and 282 ms at 40. The growth is super-linear, since each result carries more polygons.
   The acceptance scenarios build at most one or two dependent steps on a body (scenario
   12's cube → chamfer is the longest). A scenario-12-shaped document measured 0.5 ms for its
   root edit. The expensive case is synthetic.
2. **How much of Open's freeze is the fold?** In the browser, in-page, one synchronous
   `store.load` (fold + refresh) is 56-98 % of Open's worst frame gap at 1×, and **88-97 %
   at 4×**. So option 1 would move most of it.
3. **What option 1 would still cost.** It would return the whole `scene.byId`, measured at
   10.5 / 19.2 / 32.4 ms in Node, roughly 40-130 ms at 4×. The estimated worst gap at 4×
   would go from 301 / 431 / 660 ms to about 80 / 110 / 150 ms. And a realistic document
   (0.4-3.5 ms to fold) would open **slower** with option 1 than without it.

### Options compared

| | 1. Open as a worker fold | 2. **Announced, then the same fold** (landed) | 3. Lineage-root edit in the worker |
|---|---|---|---|
| Worst frame gap at 4×, large fixtures | ≈ 80-150 ms (estimated) | 376 / 523 / 731 ms (unchanged) | n/a (row action) |
| Time to first feedback | a pending state, ~1 frame | **6-11 ms** (was 116-676 ms) | — |
| Realistic document (0.4-3.5 ms fold) | slower: round trip + 10-30 ms transport | a frame later, otherwise identical | — |
| Refusal contract | late `ReplayRejection` rebuilt from the worker; the fold cache seeded from transported values (identity-keyed, so every `CachedBuild` entry, `part` included, must be rebuilt consistently) | **unchanged**: the same synchronous, atomic `loadEntries`, one frame later | changes the synchronous row-action contract `core-031` deliberately kept |
| New states | a pending Open, plus a rule for edits made while it is pending (they would be discarded) | a pending Open, which blocks a second Open or Load | a pending state on every History row action |
| Effort | M | S | L |

### Decision: option 2 for Open, restore and hosted Load; nothing for the lineage edit

- **Mechanism** (`src/stores/persistence.js`, "A load is announced before it folds").
  - `persistence.loading` is set: `Opening <name>…`, or `Restoring your last session…` at
    start-up.
  - One frame is painted with it. `afterNextPaint` is a `requestAnimationFrame` whose
    callback queues a task. It is raced with a 100 ms timeout, so a restore in a hidden
    tab, which never paints, still runs.
  - Then the unchanged `loadText` → `documentStore.load` → `loadEntries` runs. `loading`
    clears however it ends.
  - `openText` became `async`. Its result shape is unchanged. `hosted.loadFromRemote` now
    awaits it.
  - While a load is pending, `openText`/`openFile` refuse (`Another file is still
    opening`), and `requestOpen`/`requestLoad`/`confirmReplace` are no-ops.
  - An edit made during the announced frame at start-up still wins over the stored session,
    as an edit made during the read always did.
- **What the user sees** (`FileMenu.vue`). The File button goes `aria-busy`, and its label
  names the file. The caret becomes `file-open-pending`: a spinner plus `Opening…` (the
  spinner alone at phone width). The spinner is a CSS `transform` animation, so it keeps
  turning on the compositor while the fold holds the main thread. The chip, via
  `useStatusSurface`, gives a load in progress top precedence with the in-progress tone.
  `Open…` and `Load from` are disabled until the load lands.
- **Exact by construction.** It is the same fold, called later. `stores/openPending.spec.js`
  checks it with `historyRestore.spec.js`'s comparison, now shared as
  `core/__fixtures__/documentObservation.js`. The comparison covers a real-kernel file
  with a lineage, a boolean, a composite, a suppressed row and a rollback marker. What the
  announced Open leaves is compared field by field with an uncached synchronous
  `loadEntries` of the same file. A refused file must name the same step with the same
  message, change nothing, keep the user's Undo, and reach the same chip text, only after
  the pending state.
- **Measured after** (production build, Chromium). The worst frame gap is unchanged within
  noise. The time from handing the file over to the first visible feedback went from
  **116-207 ms at 1× and 379-676 ms at 4×** to **6-11 ms** in every cell.
- **Verified in the app.** `e2e/open-pending.e2e.js` runs against `/` on chromium and webkit
  at phone, tablet and laptop, on the dev server and on the production build. A
  `MutationObserver` records the moment the indicator appears and the next animation frame,
  and the spec asserts the old document was still on screen in both. Firefox cannot launch
  in this sandbox (`TROUBLESHOOTING.md`).

### Rejection table (slice 4)

| Rejected | Specific reason |
|---|---|
| Option 1, Open as a worker fold | On the large fixtures it would take the 4× freeze from 301-660 ms to about 80-150 ms. But an Open replaces the document on screen, so the only thing a free main thread buys is painting, and option 2 gets the feedback on screen in 6-11 ms without it. Option 1 would make every realistic Open slower (the round trip plus 10-30 ms of transport, against a 0.4-3.5 ms fold). It would also make the refusal late and add a second copy of state across the boundary, including seeding an identity-keyed fold cache from transported values, which is the correctness risk `core-031` avoided. Reopen it if real documents grow to where Open's fold is regularly several hundred ms on a laptop. |
| Option 3, the lineage-root edit in the worker | Not needed on the evidence. A root edit fits a 16 ms frame up to about 10 dependent subtracts, and no scenario or fixture builds more than a couple. Taking it on is the L-sized change to the synchronous row-action refusal contract that `core-031` kept on purpose. **Not implemented.** Filed as a follow-up to re-measure if long single lineages appear in real use (a pattern feature, repeated holes), rather than built speculatively. |
| A pending indicator without a painted frame | Setting `loading` and folding in the same task would never paint it: the fold holds the thread before the next frame. The wait for one painted frame is the mechanism, not a detail. |
| A worker fold only above a size threshold | Two load paths chosen by a threshold is the two-implementations drift this record already rejected once (slice 1's option 2). The announced fold covers every size with one path. |

## Slice 5 (`TODO/core-123`): a shared project is built in a worker of its own

A share link is untrusted input that stands for work: sixty chained sphere unions are a link of
2,169 characters and a fold of seconds. The limits in `share-link.md` bound size, not work, and the
Shared view folded the project on the main thread, so the tab froze. Measured in the production
build before the fix: the main thread was blocked **5.7 s** (chromium-laptop) and **6.5 s**
(webkit-phone) after the opening screen painted, with no way to stop it, and a reload repeated it.
The tombstone loop in `project.js` was also quadratic (1.2 s at 40,000 deleted rows).

**Decision: one one-shot worker per build** (`core/sharedBuild.worker.js`, client
`core/sharedBuildClient.js`), with **Cancel** and a time limit.

- **Why its own worker, not a job on the evaluation worker.** A running fold cannot be
  interrupted; `terminate()` is the only way to stop it. Terminating the evaluation worker would
  drop the live scene's queue and its `core-086` operand cache, so a Cancel on a link would cost
  the editor behind it. A worker made for the build and terminated when it ends, whichever way,
  costs nothing else. Its start-up is paid only by someone opening a link.
- **The main thread still folds, from seeds.** The worker parses and folds with the same
  `createDocument` and `loadEntries`, through `recordingFoldCache`, and answers every record's
  value (packed with planes, buffers transferred). The main thread re-parses (linear now) and folds
  the same text through `seededFoldCache` (`core/kernel/index.js`), so no kernel work runs on it. A
  document is more than its geometry (lineages, timeline, broken rows, merge data, user parts), so
  handing back a finished document would be a second implementation of the load.
- **How this differs from slice 4's rejection.** Slice 4 rejected seeding the identity-keyed fold
  cache from transported values for **Open**, because an Open replaces the document the person is
  editing and the cache would have to be right for every edit afterwards. Here the Shared view is
  **read-only and throwaway**, and a seed is offered as an ordinary `CachedBuild` that the
  unchanged `cacheHit` still decides: it is taken only when the record has the same JSON and
  resolves to the identical operand objects, so it is never served stale and at worst unused.
  `user.*` ops are not seeded when the recipient has a different definition of the part.
  `core/sharedBuild.spec.js` proves a seeded fold gives output identical to a plain one.
- **Failure and fallback.** An error before the worker says `ready` means no worker (a blocked
  module worker, Node): the store falls back to the old main-thread fold. An error after it is a
  refusal, never retried on the main thread, since a project that kills a worker would freeze this
  one. Cancel and the time limit (`SHARED_BUILD_TIME_LIMIT_MS`, 20 s) end in a stopped screen that
  says why and offers **Start WarpCad**; nothing of the project is left behind.
- **Measured after** (production build). Longest frame gap while building: **17 / 19 ms** (was
  5.7 / 6.5 s). Cancel to the stopped screen: **38 / 45 ms**. A full 30-union open through the
  worker takes 2.6 / 2.8 s, with a 68-317 ms gap when the answer lands (unpacking, the seeded
  fold, and drawing a dense mesh).
- **Owner-overturnable assumptions** (`TODO/OWNER.md`): the 20 s limit; a file that uses a part
  only the recipient has in their library, without carrying it, is now refused ("looks incomplete")
  where it used to open from the library, because the worker has no library; and the worker sends
  every record's value (about 100 MB of typed arrays for the 60-union case, transferred rather
  than copied).
- **Not covered.** Formula variables that measure bodies (`resolveMeasured`) still run in the
  main-thread fold. The landing frame on a dense result is 68-317 ms, not zero.

### Amendment (`TODO/FIND-core-129`): Make my own copy loads from the same builds

The step after the Shared view was not moved: **Make my own copy to edit → Replace** handed the
copy's text to `persistence.openText`, whose parse makes new record objects, so the identity-keyed
cache missed everywhere and the whole project was built again on the main thread. Measured in the
production build with this spec's 60-union link, from the Replace tap to the editor: longest frame
gap **5.7-5.9 s** (chromium-laptop) and **6.25-6.5 s** (webkit-phone), the same freeze the slice
removed, one tap later.

**Decision: the copy's load takes the worker's builds.** `withProjectId` changes the state line, not
the records, so every record's id and JSON match what the worker built.

- `stores/share.js` keeps the worker's answer, unpacked once (`foldSeedsOf`), beside the shared
  document, non-reactive, and `makeCopy` passes it on the `sharedOpen` request. The File menu hands
  it to `openText` or `mergeText`.
- `loadEntries` takes `foldSeeds` for **one load**: the fold reads a `seededFoldCache` over the
  document's own cache, at the resolution being loaded, and goes back to the plain cache afterwards.
  The user-part rule is the Shared view's (`foldSeedsFor`), read before the load swaps the file's
  parts in.
- The merge offered for the same project re-sent folds the incoming side through the same seeds.
- **What slice 4's rejection asked for.** Slice 4 refused to seed the cache for Open because the
  cache would then have to be right for every edit afterwards. A seed is an ordinary `CachedBuild`,
  and `cacheHit` still checks it against the record's JSON, the registry entry, the tables, the
  resolution policy and the identical operand objects. `seededFoldCache` now also keeps each offer
  it hands out in the base cache. Without that, a seed the fold took left the document's own cache
  empty for that record (the fold writes only after a build), and the first full re-fold after the
  copy (a suppress, an Undo) built the whole project again. `stores/share.spec.js` covers this:
  after the copy, suppressing the last union runs no boolean. A record that differs from what the
  worker built misses and builds as before, and the copied document equals a plain load of the same
  text.
- **Measured after** (production build, same link): longest frame gap from the Replace tap to the
  editor **183 ms** (chromium-laptop) and **24 ms** (webkit-phone), with the copy in the editor
  550 ms and 371 ms after the tap. `e2e/share-link-heavy.e2e.js` holds it to the 400 ms bound the
  view itself uses.
- **Not covered.** With no worker (the main-thread fallback) there are no seeds, and the copy
  builds on the main thread, as the view itself did. In a merge, a new row whose operand is a row
  the browser already holds builds on the main thread, because its operand is the browser's own
  value and not the worker's. The incoming side's fold takes every build.
- **The owner's own link (`TODO/FIND-core-133`).** On the person's own gist or snippet link,
  **Make a copy** and **Open it to edit** (`stores/remoteShare.js`) now pass the same seeds, read from
  `stores/share.js` before the Shared view is left, to the `sharedOpen` request and to `mergeText`.
  `stores/share.spec.js` counts the booleans (none for the copy); neither path was timed.

### Amendment to slices 2 and 3 (`core-030`, `core-031`)

Those records weighed a worker fold for **trusted** projects (the live document and its row
actions) and kept the fold synchronous. That stands. A shared project is untrusted, read-only and
opened once, so none of those costs apply: there is no refusal contract to keep synchronous, no
Undo to preserve, and no edit that could land while it is pending. The "never blocks on geometry"
rule now holds for every path a link can reach.

### Rejection table (slice 5)

| Rejected | Specific reason |
|---|---|
| A build job on the evaluation worker | Cancel would have to terminate it, dropping the live scene's queue and `core-086` cache. Without Cancel there is no way out of a seconds-long fold. |
| Counting the operations first and asking | Offered at the audit and not chosen (owner, 2026-12-17). A count says nothing of how heavy one operation is. |
| Returning the finished document from the worker | A second implementation of the load; see above. |
| A time limit with no Cancel | A person who sees the page is alive should not have to wait 20 s to leave. The limit is a backstop. |
| Retrying on the main thread after a worker error | That is the freeze again. |

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
