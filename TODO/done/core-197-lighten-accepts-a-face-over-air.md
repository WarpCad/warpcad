---
title: "Lighten accepts beds where a held, loaded or kept face hangs over air, and does not count it"
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found by core-174)
depends: [core-174]
status: done
---

**What shipped (2026-12-28).** Said, not refused. Lighten now says how much support the held, loaded and kept faces of
a lightened mesh need, in a note under the panel's figures, in the Assistant's summary and in `support.line`. Every bed
accepted before is still accepted, with the same result to the last bit. Refusing was measured and lost: 12 of 26
accepted runs now speak, and for 10 of them the part as it is needs support on that bed anyway. A gap of 10 mm or less
held at both ends is taken as bridged (a rule of thumb; no source looked up). Pockets are not looked at and say so under
"Not checked". The rule, the figures and the rejected options are in `docs/decisions/3d-print-analysis.md`, "Support
under the faces that stay". Three of `core-175`'s checks in `lighten.spec.js` now expect the support line too, because
their 10 mm block hangs by about 40 mm² on that bed. No task filed and no owner question added.

**Release note.** When a face Lighten must keep would print over nothing, the result now tells you roughly how much needs
support, and which way up would avoid it when that is certain. Nothing that was accepted before is refused.

**Driven (2026-12-28).** Production build, by script, Chromium at 390x844, 820x1180 and 1440x900, light and dark: the
docs bracket printed on +X showed the note with Apply reachable and no sideways scroll, also with the coarse-cells
caution added to the note's text by hand. No `TODO/ACCEPTANCE.md` scenario runs Lighten, so none was driven. Not
printed.

## Problem

Lighten counts a held, loaded or kept cell as printed wherever it is: the cells are exempt from the overhang filter and
from `overhang.violations`. So a bed on which such a face hangs over nothing is accepted, the app counts 0 unsupported
cells, and the part cannot be printed without support that nobody was told about.

Measured by `core-174` (Node, the mesh stage). Of 26 accepted runs, 10 have such cells that nothing could support: `docs`,
`offset`, `sideload` and `gallows` on +x; `corner` on +x, +y and +z; `post` on +y, +z and -y. With those faces counted
the unsupported cells are 677 of 1,223 (`offset` +x), 568 of 2,240 (`docs` +x) and 416 of 1,161 (`gallows` +x). Good beds
show 0 to 56. The bodies are those of `docs/decisions/3d-print-analysis.md`, "Cuts along two axes".

## Affected files

- `src/core/analysis/topopt/` (`simp.js`, `filters.js`), `src/ai/tools/lighten.js`, their specs

## Proposed fix

Count the unsupported held, loaded and kept cells, and either refuse the bed by name (as `core-174` does for a part that
falls apart) or say how much needs support. This changes which parts are accepted, so measure both before choosing.

## Testing

- **Unit:** a body whose kept face hangs over nothing on one bed and stands on another.
- **E2E spec:** `e2e/analysis-panel.e2e.js` when a message changes.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
