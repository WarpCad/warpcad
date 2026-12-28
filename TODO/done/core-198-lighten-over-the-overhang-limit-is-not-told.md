---
title: "Lighten can land a shape over its own overhang limit when more is kept than can be printed, and the panel is not told"
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found by core-174)
depends: [core-174]
status: done
---

**What shipped (2026-12-28).** Said, not capped. When a lightened mesh is asked to keep more than prints that way up,
the note under the panel's figures, the Assistant's summary and `support.line` say how much has nothing to print on, up
to about what share can be kept with no support, and which beds take the whole target. It is one sentence group with
`core-197`'s, and `support.areaMm2` is now the whole area. The shape itself is unchanged: 160 of 160 accepted results are
bit-identical. Capping the target was measured and lost, and so was refusing before the mesh run: the figures are in
`docs/decisions/3d-print-analysis.md`, "More kept than prints that way up". Pockets are still not looked at, and an
over-share target can land as pockets. No task filed and no owner question added.

**Release note.** If you ask Lighten to keep more of a part than can be printed that way up without support, it now says
so: roughly how much needs support, about how much can be kept without it, and which way up would print it all. Keeping
less can make the part weaker, so check the peak stress again.

**Driven (2026-12-28).** Production build, by script, Chromium at 390x844, 820x1180 and 1440x900, light and dark: the
docs' shelf on a wall printed on +X showed the note with Apply in view and no sideways scroll, also with the longest
form of the sentence and the coarse-cells caution put into the note by hand. The docs example was run as written at
1440x900. No `TODO/ACCEPTANCE.md` scenario's steps run Lighten, so none was driven. Not printed.

## Problem

When the target is larger than the share of the body that can be printed that way up, Lighten can land a shape that
leans past its overhang limit. The count reaches only the tool result (`unsupportedCells`); the panel says nothing.

Measured by `core-174` (Node): `post` -x at 90 % kept lands with 13 violations, `offset` -y at 90 % with 27, and a small
test body does it from 70 %, which the panel's slider (20 to 80 %) allows.

## Affected files

- `src/core/analysis/topopt/simp.js`, `src/ai/tools/lighten.js`, `src/ai/analysisCard.js`, the Lighten panel, their specs

## Proposed fix

Compare the target with `printableCells`: say so, or cap the target at it, and show any remaining violations in the
panel. Once the shape cannot break the limit, a bed that joins nothing can be refused at once, before the mesh run, not
after it (`core-174` runs the check after, because run first it would refuse 6 of 600 random parts that land today).

## Testing

- **Unit:** a body and target that cannot be printed in full: the answer says so and no violation is left uncounted.
- **E2E spec:** `e2e/analysis-panel.e2e.js` when a message changes.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
