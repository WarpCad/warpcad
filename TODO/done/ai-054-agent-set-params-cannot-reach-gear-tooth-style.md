---
title: Let set_params change every setting a placed gear's Inspector offers
category: ai
kind: finding
priority: medium
model: sonnet
depends: []
status: done
---

**What shipped (2026-11-28), wider than proposed.** `set_params` counts every op's described settings, not only a gear's, so a
thread's pitch and a cube's corner radius work too. Recipes now go through `compositeParamEditRecord`, the Inspector's path, so
a recipe's own rules run (herringbone off removes the groove; a custom pitch makes the thread size **Custom**). `create` and
`list_ops` offer `grooveMm` as well: with `set_params` alone, a real Claude Code client concluded there was no groove setting
and cut one with a tube. A screw's carried `clearLength` is now described, so the new path (and the Inspector) can change it.
Shaft & hub features are still out of reach (`ai-055`). Filed on the way: `core-093`, `testing-049`.

## Problem

`set_params` accepts only the names in a body's own record and its Library row's defaults (`parameterNamesOf`,
`src/ai/tools/params.js`). A gear's Inspector offers more: settings the recipe defaults when the record omits them. Seen
2026-11-28 (`core-062`) on a spur gear placed from the Library: `herringbone`, `handedness` and `grooveMm` are each refused with
*Spur gear 24T 1 has no parameter "…". Its parameters are: boreMm, helixAngleDeg, moduleMm, pressureAngleDeg, teeth,
thicknessMm.* So the Assistant and an MCP client can create a herringbone gear but cannot turn a placed one into one. Neither
`create` nor `set_params` can add a relief groove.

## Affected files

- `src/ai/tools/params.js` (`parameterNamesOf`), `src/core/paramEdit.js` (`paramEditRecord`), and their specs
- `src/ai/tools/schema.js` if `create` is to take `grooveMm`; then the fingerprints in `e2e/fixtures/ai/`
  (`npm run ai:stamp`) and `docs/agent-prompting.md` (`npm run docs:agent`)
- `docs/gears.md`: add the Assistant route to the relief groove

## Proposed fix

Count the op's own parameter schema (`paramOptions`) among a gear's parameter names. Accept `grooveMm` on a herringbone spur
gear, and drop it when `herringbone` is switched off, as the Inspector does (`reconcileGearEdit`).

## Effort

S

## Testing

- Unit: on a dropped spur gear, `set_params` sets `herringbone`, then `handedness`, then `grooveMm`; switching `herringbone` off
  removes the groove; a ring gear still refuses `grooveMm`.
- `ai-scripted` (`E2E_DEV=1`) if a schema changes. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
