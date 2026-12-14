---
title: Name a renamed body by its current name in bind and unbind refusals
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, found while fixing core-112
depends: []
status: done
---

> **What shipped (2026-12-14).** `displayNameOf` now reads `timelineLabel.js`'s `buildNameIndex`, the History's own walk, so there is no
> second name walk. It covers the delete-variable refusal too. History's creation row (`Cube 2 — placed`) still shows the name a body
> was created with; that is `describeRow`, unchanged here.

## Problem

A refusal from binding a field names a renamed body by the name it was created with. A cube the user calls `Box` is
reported as:

> Cube 2's size.2 is bound to "own", whose formula can't be used: reads Box, which is not built until step 2

**Cause (read from the code).** `displayNameOf` in `src/core/variables.js` returns the record's own `name` first and never
looks at `style.rename` records. The same function names the step in the Undo labels of bind and unbind.

## Repro

Run 2026-12-06 on the `core-112` tree, in plain Node and over MCP (where `create` with a `name` writes a rename); not driven
in the app.

1. Append a cuboid `Base`, then a cuboid named `Cube 2`, and `renameBody` it to `Box`.
2. `defineFormula` `own` = `Box.height + 1`.
3. `bindParam(document, <Box's id>, 'size.2', 'own')` is refused with the message above.

## Affected files

- `src/core/variables.js` (`displayNameOf` and its callers)
- `src/core/variables.spec.js`

## Proposed fix

Name the step the way the History and the fold's broken-row reasons do, following the lineage's latest rename. Check whether
the document already exposes that name before adding a second walk.

## Effort

S

## Testing

Unit: after a rename, the `bindParam` and `unbindParam` refusals and their Undo labels use the new name; a body never
renamed is unchanged; a transform row with no name of its own still reads as its body.

No new control. Rotating pair.

**Acceptance**: scenario 33.
**Regression surface**: `ui-059` (bind refusals shown in the bind list) and `core-038` (rename); re-run a bind refusal on a
renamed body in the app.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
