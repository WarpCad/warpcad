---
title: A short share link can freeze the tab, because shared projects are built on the main thread
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

> **What shipped (2026-12-18):** as proposed, in a worker of its own per link rather than a job on the evaluation worker (Cancel must be able to `terminate()` it without dropping the live scene's queue and cache). The main thread re-folds from the worker's values through a seeded fold cache, so no kernel work runs on it. Time limit 20 s; Cancel on the opening screen; the tombstone loop is one pass. Decision record: `docs/decisions/kernel-evaluation-worker.md`, "Slice 5". Not covered: formula variables that measure bodies still fold on the main thread; the landing frame on a dense result is 68-317 ms. Owner questions Q213-Q215.

## Problem

Opening a shared project builds it on the main thread: `foldShared()` in `src/stores/share.js` calls `parseProject` and
`loadEntries`, and `src/composables/useShareLink.js:209` parses it once more. The limits in `docs/decisions/share-link.md`
bound the link's size, not the work it causes. Measured in Node on the owner's Mac with the same calls:

| Link content | Link length | Time |
|---|---|---|
| 10 chained sphere unions | 454 characters | 0.4 s |
| 30 chained sphere unions | 927 characters | 1.3 s |
| 100 chained sphere unions | 2,385 characters | 6.6 s |

Links may be up to 2,000,000 characters. Separately, the tombstone loop in `src/core/project.js:761-766` does a `findIndex`
and `splice` per row, so it is quadratic: 20,000 deleted rows take 0.5 s to parse.

- **Attacker:** anyone who sends a link (`#/share/`, `#/gist/`, `#/snippet/`). **Entry point:** the victim opens it.
- **Impact:** the tab stops responding. No data is exposed. A large honest project freezes the same way, and it breaks the
  rule that the main thread never blocks on geometry.

Not confirmed: browser and phone timings, whether the opening screen paints first, and whether a reload repeats the freeze
(the hash is cleared only after the project shows). Start by driving a generated link in the preview build.

## Affected files

- `src/stores/share.js`, `src/composables/useShareLink.js`, `src/core/project.js`, `src/core/kernel/` (worker RPC)
- `docs/decisions/kernel-evaluation-worker.md`

## Proposed fix

Build a shared project in the evaluation worker, with a time limit and a **Cancel** button, then fall back to the existing
"could not be opened" screen. `core-030` and `core-031` weighed this for trusted projects, so amend that decision record.
Replace the tombstone loop with one filtering pass over an id set.

**Decided 2026-12-17 (owner, asked at the end of the audit):** build in the worker, with a time limit and Cancel. Counting
the operations first and asking was offered and not chosen.

## Interaction model

- **Precondition:** a shared link is opening. **Trigger:** **Cancel** on the opening screen.
- **Feedback:** the opening screen keeps moving; Cancel or the time limit shows why it stopped and offers the editor.
- **Placement / Selection response / Selection count:** n/a.
- **Small-screen behavior:** same screen, button at tap size.

## Documentation

`docs/sharing.md`: what the recipient sees for a heavy project, with the steps to cancel. One still of the opening screen
from an `e2e/docs/` shot.

## Effort

L

## Testing

- Unit: tombstone load is linear; the limit refuses; a cancelled build leaves no state behind.
- E2E at `/`: a new `share-link-heavy.e2e.js` opens a generated heavy link, sees Cancel respond, and returns to the editor.
  All three engines and viewports, with a snapshot.
- **Acceptance scenarios:** 29, 30. **Closed findings to re-run:** `core-030`, `core-031`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
