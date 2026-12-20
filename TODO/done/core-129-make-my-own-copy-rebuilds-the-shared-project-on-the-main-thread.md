---
title: "Make my own copy to edit" rebuilds the shared project on the main thread
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped (2026-12-20):** as proposed. The Shared view keeps the worker's answer as fold seeds and the File menu
> passes them to the copy's load or merge. One addition: `seededFoldCache` keeps each offer it hands out in the base cache,
> or the first suppress or Undo after the copy rebuilt everything. Not covered: the no-worker fallback, a merge's new rows
> whose operand the browser already holds, and the owner's own link (`core-133`). Numbers: `docs/decisions/kernel-evaluation-worker.md`.

## Problem

`core-123` moved the build of a shared project into a worker with a 20 s limit and Cancel, because a short link can
stand for seconds of kernel work. The step after it was not moved. **Make my own copy to edit → Replace** (and the
merge offered for the same project re-sent) hands the project text to `persistence.openText`, which calls `loadText`:
`parseProject` makes new record objects, the live document's fold cache is keyed by record object, so nothing hits and
every record is built again on the main thread (`persistence.js:562-579`). The values the worker built are in memory at
that moment, in the shared document that is on screen.

- **Cost:** a project the worker took N seconds to build freezes the tab for about N seconds when the person makes a
  copy. The decision record measured 5.7 to 6.5 s for the 60-sphere link (`docs/decisions/kernel-evaluation-worker.md`,
  "Slice 5"); anything up to the 20 s limit is possible. No Cancel, no limit.
- **Attacker:** a link sender. **Entry point:** the recipient views the link (now safe) and taps Make my own copy.
  **Impact:** the freeze `core-123` removed, one tap later. A large honest project behaves the same.

Slice 4 of the decision record keeps Open on the main thread for the person's own files, on measured folds of 70 to
214 ms. That reasoning does not cover text that came from a link. Slice 5's "Not covered" list names formula variables
only.

Confirmed by reading the path; not timed in a browser. To confirm: drive `e2e/share-link-heavy.e2e.js`'s generated link,
tap Make my own copy → Replace, and measure the longest task.

## Affected files

- `src/stores/share.js:264-274` (`makeCopy`: new project id, then the File menu's open flow)
- `src/stores/persistence.js:562-579`, `:862-883`
- `src/core/sharedBuild.js:181-200` (`foldProjectTextWithBuild`), `src/core/kernel/index.js:253-299` (`seededFoldCache`)
- `docs/decisions/kernel-evaluation-worker.md`

## Proposed fix

Seed the copy's load from the shared document instead of building again. `withProjectId` changes the state line, not
the records, so each record's id and JSON match what the shared view built.

- Keep the worker's `SharedBuildResult` (or a recording of the shared document's builds) in `stores/share.js` beside
  `shared`, non-reactive.
- Give `documentStore.load` an optional seeded cache for one load, built with `seededFoldCache` over the live fold
  cache, and pass it from the shared-copy path only. A record that differs misses and builds as today, so a seed can
  make the load faster but never different (the property `sharedBuild.spec.js` already asserts).
- Merge of a re-sent project: the same seeds for the incoming side, if `mergeStateOfProject` folds it.
- Amend "Slice 5" with the result and the numbers.

## Effort

M

## Testing

- Unit: `share.spec.js` / `persistence.spec.js`: with a fake build worker, the copy's load calls no kernel build for a
  seeded record (count builds through a recording fold cache); a record changed between view and copy builds here; the
  copied document equals a plain `loadText` of the same text.
- E2E at `/`: extend `e2e/share-link-heavy.e2e.js`: after the heavy link shows, Make my own copy → Replace keeps the
  page responsive (the same long-task bound the spec uses for the view). All three engines and viewports.
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** 29, 30. **Closed findings to re-run:** `core-123`, `core-031`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
