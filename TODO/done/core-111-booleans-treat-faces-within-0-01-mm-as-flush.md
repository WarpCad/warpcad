---
title: Treat faces within 0.01 mm as flush in a boolean
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, owner decision 2026-12-05 (OWNER.md Q92)
depends: []
status: done
---

**What shipped (2026-12-13):** `src/core/kernel/flush.js` moves an operand's near-flush face onto the base's plane
before `boolean.union`, `boolean.subtract` and `boolean.intersect` run (the base never moves), and holds
`FLUSH_TOLERANCE_MM`, which `measure.js` re-exports. Subtract and Intersect cut through or drop slivers. Union levels
near-flush steps and keeps a hairline gap between facing faces, because closing gaps broke the hinge (`core-097`,
`core-102`; the owner can overturn this, OWNER.md Q201). Built-in recipes' own booleans keep the exact answer, through
an `exactBooleans` flag set in `index.js`. Moving corners cracked boolean-result operands at T-junctions
(`TROUBLESHOOTING.md`, 2026-12-13), so corners on a touched side are inserted before the move.

## Problem

Two 40 mm cubes overlapping by 20 mm in X, the second offset in Y by a small amount, then **Subtract**: from
0.00002 mm of offset up, a skin as thick as the offset remains and Size and the dimension lines read the uncut
40 mm, not 20 (`testing-057`, measured in the kernel and on a production build). The geometry is exact for the
numbers entered, but a skin that thin is never intended.

**Decided 2026-12-05 (owner):** "It seems that the intent of the subtract should not leave the sliver." Faces that
miss flush by **under 0.01 mm** are treated as flush, so the cut goes through. Thicker skins stay exactly as entered:
they can be deliberate (sacrificial layers, living hinges).

## Affected files

- `src/core/kernel/registry.js` (`boolean.subtract`, `boolean.union`, `boolean.intersect`, `keepingParts`)
- A new framework-free module under `src/core/kernel/` for the tolerance rule, with its spec

## Proposed fix

State the tolerance once, as a named constant in millimetres. Make operand faces that lie within it of a base face
coincident before the boolean, or remove the skin afterwards; pick by which keeps the result watertight and moves no
other face. Never change the stored document: only the derived geometry differs. Decide, from tests, what Union (a
gap under the tolerance) and Intersect (a sliver result) should do under the same rule, and say so in the commit. Do
not change the booleans that recipes, splits and groups call internally unless a test shows the same skin there.

A saved project that has such a skin will rebuild without it: say so in the commit and the docs.

## Effort

M

## Testing

- **Unit**, on the 40 mm cube case: offsets 0, 0.00002, 0.001, 0.0057 and 0.0099 mm read 20 mm in X with the flush
  volume (tolerance 0.001 mm); 0.0101, 0.05 and 0.4 mm keep the skin, unchanged from today. Cover a face on each
  axis, both directions of offset, a rotated pair, a curved operand (a cylinder end cap against a face), a result that
  would be empty, and a watertightness check on every result.
- **E2E**: from `/`, subtract the 0.001 mm case with the app's Subtract button and read Size 20 in the Inspector, on
  all three engines.
- **Acceptance**: re-drive the boolean scenarios.
- **Regression surface**: closed findings filed against booleans, keeping parts (`ai-041`) included.
- **Docs**: the Subtract page states the 0.01 mm rule with the cube example.

## Shared tolerance (note from `core-113`)

`core-113` (overlap between bodies, part by part) landed first and needed the same rule, so the constant
already exists: `FLUSH_TOLERANCE_MM = 0.01` in `src/core/kernel/measure.js`, read by `src/core/kernel/overlap.js`.
Use that constant here rather than stating a second one. If this task's new tolerance module is the better home,
move it there and re-export it from `measure.js`, so the two rules stay one value.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
