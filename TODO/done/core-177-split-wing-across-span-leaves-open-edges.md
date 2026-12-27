---
title: Splitting a 64-slice wing across its span leaves 10 open edges on piece B
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: []
status: done
---

**Shipped 2026-12-27.** Split and Bisect leave both pieces closed. The fault was not in the files listed below, and
`watertight.js` did not change: `@jscad/modeling` 2.13.0's merge of flat faces after a boolean loses parts of them, in
two ways (one side of its sweep stops moving when three corners are within about 2 µm in height; a corner that bends
the outline by up to about 0.25° is dropped). On the filed cut a 4.2 × 14 mm strip of piece B's cut face was covered a
second time by a face pointing the wrong way, so it added up to nothing. `src/core/kernel/retessellate.js` is that sweep
ported with both corrected, used by `split.js` and `group.js`. The kernel's other booleans still use JSCAD's
(`core-190`); one needle face that was there before is `core-189`. No new e2e case: no control changed,
`print-prep.e2e.js` runs Split through the worker, and `splitWing.spec.js` holds the wing.

## Problem

Split a 64-slice lofted wing across its span: piece B has 10 open edges. It did before `core-171` too, so it is not the warped-wall change. A slicer may repair it or may not.

## Affected files

- `src/core/kernel/split.js`, `src/core/kernel/watertight.js`

## Proposed fix

Find the open sides after each repair pass (see `TROUBLESHOOTING.md`) and close them.

## Testing

- **Unit:** the built wing split across its span has both pieces closed.
- **Acceptance scenarios this could break:** 17.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
