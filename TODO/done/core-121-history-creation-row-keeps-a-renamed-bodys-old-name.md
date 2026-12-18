---
title: Name a renamed body by its current name on its History creation row
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found while closing core-116
depends: []
status: done
---

> **Shipped as proposed.** The creation branch of `describeRow` takes its noun from the name index first, then `record.name ?? record.id ?? record.op`. `get_timeline`, the History store, repeat labels and the undo label all call `describeRow` with the same index, so they agree with no further change.

## Problem

After a body is renamed, the History row that placed it still reads the name it was created with: `Cube 2 — placed`
after renaming `Cube 2` to `Lid`. Every other row of that body reads `Lid` (`Rename Lid`, `Move Lid`), so the list names
one body two ways. `core-038` says History rows follow the new name, and `ui-056` says the timeline row shows it.

**Cause.** `buildNameIndex` (`src/core/timelineLabel.js`) applies the `style.rename` override to the whole lineage, but
`describeRow`'s creation branch builds its label from `record.name ?? record.id ?? record.op` and never reads the index.

This is about a body or group. Renaming a part **inside** a group is different: `docs/selection-and-inspector.md`
("Naming a part of a group") says earlier steps keep the old part name, on purpose.

## Repro

1. Drag two Cubes into the view. Select the second, tap its name in the Inspector, type `Lid`, press **Enter**.
2. Open **History**. The second row reads `Cube 2 — placed`; the rename row reads `Rename Lid`.

Confirmed 2026-12-14 by calling `buildNameIndex` and `describeRow` in Node on a `Cube 2` creation record followed by a
rename: the index gave `Lid` for the creation record and `describeRow` returned `Cube 2 — placed`.

## Affected files

- `src/core/timelineLabel.js`
- `src/core/timelineLabel.spec.js`
- `e2e/rename-part.e2e.js`

## Proposed fix

In the creation branch, take the noun from the name index first (`nameOf(record.id, index)`), then fall back to
`record.name ?? record.id ?? record.op`. The size suffix for threads and hinges stays. Check the other readers of the
row text (`get_timeline`, the History's own search or repair messages) still agree.

## Effort

S

## Interaction model

- **Precondition**: a placed body or group has been renamed.
- **Trigger**: opening **History**.
- **Feedback**: its creation row reads the new name; **Undo** of the rename puts the old name back on that row.
- **Placement**: n/a. **Selection response**: unchanged. **Selection count**: n/a.
- **Small-screen behavior**: same as desktop.

## Documentation

- **Page**: `docs/selection-and-inspector.md`, the body-naming section. **Example**: the repro above. **Media**: none,
  unless a History still changes.

## Testing

Unit (`timelineLabel.spec.js`): a renamed body's creation row reads the new name; blank rename reads the generated name;
a thread row keeps its size suffix. E2E (`e2e/rename-part.e2e.js`, navigating to `/`): rename, open History, read the
creation row, Undo, read it again. All three viewports; no WebGL, canvas, touch or persistence path changes, so the
rotating pair suffices.

**Acceptance**: none. **Regression surface**: `core-038` and `ui-056` (rename), `core-116` (reads the same index).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
