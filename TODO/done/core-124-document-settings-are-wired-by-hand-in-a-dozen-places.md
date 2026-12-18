---
title: Document settings are wired by hand in a dozen places, and batch rollback misses them
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-18):** one table, `DOCUMENT_SETTINGS` in `src/core/documentSettings.js`, which the document's captured state, transaction stamping, legacy derivation, merge overlay, load, merge and the merge section's writer and reader all walk. A failed batch, merge or `apply_records` now puts back every setting, the view hides and the prompts; Undo and Redo still leave them alone. Nine golden saves captured from the untouched tree (and re-derived from HEAD afterwards) are byte-identical. Not fixed: user parts adopted by a failed batch (`core-127`); three lists still outside the table (`core-126`).

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`document.batch` (`src/core/document.js:4937`) promises that a throw puts everything back. `captureState` and
`restoreState` (`:2101-2140`) leave out the standing instructions, build volume, gist, snippet, description, AI step
limit, name, gist extras, view hides and prompts. `mergeFrom` has its own second list that covers them.

Confirmed in Node: a batch that set the name and description and then threw left both set, with new merge stamps. Through
the real `apply_records` tool, a `group.merge` of a hidden body followed by a bad step returned an error but left a
`viewHidden` switch for a body that no longer exists.

The effect today is small: that view-hide leak is the only production path found, and it is filtered on read and on save.
The larger cost is the next setting. Each one is wired by hand at about `:2006`, `:2174`, `:2280`, `:2380`, `:2430`,
`:2500`, `:5473`, `:7191` and `:7282`, and again in `src/core/merge/section.js`, `state.js` and `validate.js`. Adding the
snippet (`39efca53`) touched 16 hunks of `document.js` and four merge files. A missed place loses data without an error.

## Affected files

- `src/core/document.js`, `src/core/merge/section.js`, `src/core/merge/state.js`, `src/core/merge/validate.js`

## Proposed fix

One table of settings: default, equality, copy, normalise, register name. `captureState`, `mergeMark`, `stampSince`,
`deriveLegacy`, `applyMergeOverlay`, `loadEntries` and `mergeFrom` walk it. Keep the file format byte-identical. Undo must
go on leaving settings alone, so a batch rollback restores them and `undo` does not.

## Interaction model

n/a: no control is added or changed.

## Documentation

None.

## Effort

M

## Testing

- Unit: a spec that loops over every setting for batch rollback, a failed merge, and undo; a refused `apply_records`
  leaves `mergeState()` identical; a saved file is byte-identical before and after the refactor. The merge fuzz and
  section specs stay unchanged.
- No new e2e.
- **Acceptance scenarios:** 10, 22, 25, 32. **Closed findings to re-run:** `data-010`, `core-030`, `io-045`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
