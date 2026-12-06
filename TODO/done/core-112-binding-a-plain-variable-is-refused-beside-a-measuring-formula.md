---
title: Bind a plain variable on a step that already reads a measuring formula
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, found converting a JSCAD v1 project over MCP
depends: []
status: done
---

**Closed 2026-12-06 02:44 UTC.** The proposed fix shipped as written, in `bindRevisionOf` (`src/core/variables.js`): the check
now asks `measuringBindingOf` about the record **as it will be written** and passes `document.formulaReadAt(recordId)` when
any binding on it measures; a record with none gets no reader, as before. The Inspector refusal this file had only read
from the code was real: the new e2e test failed with a bind error on **New variable from this value…** before the fix.
Filed from the checks, all older behaviour: `core-115` (a condition on a choice breaks when another field of that body is
measured), `core-116` (bind refusals use a renamed body's old name) and `ui-179` (a refused binding's reason sits under the
**Delete** footer at laptop width).

## Problem

Once one field of a step is bound to a formula that measures a part, binding any **other** field of that step to a plain
variable, or to a formula that measures nothing, is refused:

> Cube 2's size.0 is bound to "meas", whose formula can't be used: #cuboid-….width can’t be read here: nothing measures
> parts

The message names the binding that was already there and working, not the one being added. A user sizing a case from a
board (width measured, wall thickness from a variable) can do it only by binding in the one order that works, which
nothing tells them.

**Cause.** `bindRevisionOf` in `src/core/variables.js` builds the reader from the **new** variable alone:

```js
const read = isFormula(variable) && variable.measuring === true ? document.formulaReadAt(recordId) : undefined
const check = resolveRecord({ ...record, params }, table, { recordName: subject, ...(read !== undefined ? { read } : {}) })
```

`resolveRecord` resolves **every** binding on the record, so when the new variable measures nothing, the measuring
binding already on the step is checked with no reader and reports an error.

## Repro

On an empty project, over MCP (`node mcp/server.js repro.warpcad`):

1. `create` `{ "op": "primitive.cuboid", "name": "Base", "positionMm": [0, 0, 0], "params": { "size": [20, 20, 20] } }`
2. `create` the same again as `"Box"` at `[60, 0, 0]`; note its id.
3. `define_formula` `{ "name": "meas", "formula": "Base.width", "unit": "mm" }`
4. `define_variable` `{ "name": "plain", "kind": "number", "value": 10, "unit": "mm" }`
5. `bind_param` `{ "id": "<Box id>", "path": "size.0", "name": "meas" }` succeeds.
6. `bind_param` `{ "id": "<Box id>", "path": "size.1", "name": "plain" }` is **refused** with the message above.

Run 2026-12-05 on `main` at `e52cf75d`, each case on its own cube:

| First binding | Second binding | Result |
|---|---|---|
| measuring formula | plain variable | refused |
| measuring formula | formula that measures nothing (`plain * 2`) | refused |
| formula measuring through another (`meas + 1`) | plain variable | refused |
| measuring formula | another measuring formula | accepted |
| plain variable | measuring formula | accepted |

Unbinding the plain slot beside a measuring one is accepted.

`bindParamToNewVariable` and `bindParamToNewFormula` go through the same function, so the Inspector's **New variable from
this value…** should refuse in the same way. That is read from the code and was not driven in the app.

## Affected files

- `src/core/variables.js` (`bindRevisionOf`)
- `src/core/variables.spec.js`, or a spec beside it for the binding orders

## Proposed fix

Pass `document.formulaReadAt(recordId)` whenever **any** binding on the resulting params names a measuring formula, not
only when the new one does. Keep the reader off a record that has none, so a plain bind costs what it does today.

## Effort

S

## Testing

Unit: the five rows of the table above all accept, with the resolved size checked to 0.001 mm; the same for
`bindParamToNewVariable` and `bindParamToNewFormula` on a step with a measuring binding. Keep the refusals that are
meant: a formula that reads a body added later in the History, and a body reading itself while it is created, are still
refused by name, including when the step already has another measuring binding.

E2E (`e2e/formula.e2e.js`, navigating to `/`): bind a cube's width to a measuring formula, then use **New variable from
this value…** on its depth. Chromium, Firefox and WebKit are not needed beyond the rotating pair: no WebGL, canvas, touch
or persistence path changes.

**Acceptance**: the Variables scenarios that bind a field (re-drive those `e2e/formula.e2e.js` covers).
**Regression surface**: `FIND-core-078` (formulas measure at the row that reads them); re-run its reproduction.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
