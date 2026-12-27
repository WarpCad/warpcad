---
title: "Lighten accepts beds where a held, loaded or kept face hangs over air, and does not count it"
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found by core-174)
depends: [core-174]
status: open
---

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
