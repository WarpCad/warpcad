---
title: A failed batch that placed a user part keeps the part definition it adopted
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from `core-124`
depends: []
status: done
---

> **What shipped (2026-12-19).** The reproduction below does not happen through `apply_records`: its `create` step offers
> no `user.*` op, so no tool call places a My parts part. It does happen through `document.batch` itself and through a
> re-fold that throws (`insertAt`), where the rows before the bad one had already adopted their part. Both are fixed: the
> definitions are now replaced rather than mutated, the captured state holds them with the published layer, and a failed
> batch, merge, composite step or re-fold puts them back. An Undo still keeps a placed part's copy. The specs in
> `src/ai/tools/batch.spec.js` drive the document directly.
>
> Filed 2026-12-18 by `core-124`, which made a failed batch put the document settings back. User parts are not settings.

## Problem

`document.batch` puts the settings, view hides and prompts back when a step throws (`core-124`), but not the user-part
layer. Reproduction: `apply_records` with a step that places a library part (adopting its definition into the project),
then a step that fails (an operand `ghost-9`). The call returns `batchStep` and the History and saved file are unchanged,
but `canonicalJSON(document.mergeState())` now holds a stamp under `parts` for the adopted definition, and the definition
stays in the project's parts. The saved file is unaffected because only parts in use are written, so the visible effect is
small: a stray stamp in the merge state, and a part definition that a later merge could treat as this project's.

## Affected files

- `src/core/document.js` (`captureState`, `restoreState`, `batch`, the `userParts` map and `partStamps`)

## Proposed fix

Capture the user-part definitions with the state and put them back with the settings, in the same `restoreState` branch
that an Undo skips. Keep `restoreProjectParts` (the published layer) in step with it. Add the reproduction as a spec in
`src/ai/tools/batch.spec.js` beside the `core-124` one.

## Interaction model

n/a: no control is added or changed.

## Documentation

None.

## Effort

S

## Testing

Unit: the reproduction above leaves `mergeState()` identical. The merge fuzz and the part specs stay unchanged. No e2e.

**Acceptance scenarios:** 10, 25. **Closed findings to re-run:** `data-010`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
