---
title: Evaluate a condition on a choice when another field of that body is measured
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, found while fixing core-112
depends: []
status: done
---

**Shipped as proposed**, with two details. The registry now says which params a choice follows
(`choiceDependencies`: a bolt's Size and Fit, a thread's Series, a hinge's conditional fields), and
`conditionContextOf` leaves an unresolved param out of what it hands the schema, so the schema reads it at
its default. The same repro was driven in the built app on three engines, binding the Length from the
Inspector.

## Problem

A condition that reads one field of a body stops working when **any other** field of that body is bound to a formula that
measures a part. The dependent step becomes a broken History row and its body is gone from the view:

> condition can't be evaluated: Bolt's length is bound to "len": which measures parts, so it only has a value at the step
> that uses it

The condition reads the bolt's **Spec**, which is a literal and did not change.

**Cause (read from the code).** `conditionContextOf(...).lookup` in `src/core/condition.js` resolves **all** of the
target's current params with `resolveParams` against the variable table, which has no value for a measuring formula, and
reports the target as `unresolved` on the first error, whichever param it is.

## Repro

Plain Node on `src/core` (run 2026-12-06 on the `core-112` tree; not driven in the app):

1. A new document. Append a cuboid `Base` `size [20,20,20]`, and `{ id: 'bolt', op: 'hardware.bolt', name: 'Bolt',
   params: { spec: 'm3 socket', length: 8 } }`.
2. Append a cuboid `C` with `when: { ref: 'bolt', param: 'spec', in: ['m3 socket'] }`. `bodies()` lists `base`, `bolt`, `c`.
3. `defineFormula` `len` = `Base.width`, then `bindParam(document, 'bolt', 'length', 'len')`.
4. `bodies()` now lists `base` and `bolt`, and `brokenSteps()` names `C` with the message above.

## Affected files

- `src/core/condition.js` (`conditionContextOf`, `lookup`)
- `src/core/condition.spec.js`

## Proposed fix

Report a target as `unresolved` only when the param the condition **reads** (or one its choices depend on, such as a
bolt's Type and Size) cannot be resolved. A condition on the measured field itself should stay a named refusal: a measured
number has no value outside its own row, and conditions read choices.

## Effort

S

## Testing

Unit: the repro keeps `C`; the same with the measuring binding added before the condition; a condition on a param whose own
binding cannot resolve is still broken, by name; a load of the saved file gives the same bodies.

No UI surface changes, so no new e2e spec. Rotating pair.

**Acceptance**: scenarios 15 and 33.
**Regression surface**: `core-050` (conditions read a bound param as the variable's value) and `core-078`; re-run the Pi
model example in `docs/variables.md`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
