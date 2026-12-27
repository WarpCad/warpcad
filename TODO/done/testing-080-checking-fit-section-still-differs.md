---
title: The checking-fit Section picture no longer matches, and skips the stills after it
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while doing ui-224)
depends: []
status: done
---

**What shipped (2026-12-27).** The picture was changed by `755a7a7f` (`render-013`): moving the far plane from 40 m to
1 km flipped a depth tie between a cut-open jack's floor (a section cap) and the board's top face in the same plane.
Only the dark still failed (51 pixels against a limit of 50). The tie was a drawing bug, not just a stale picture: a
box standing on a slab showed the slab through about half of its cut face on all three engines. So the cap material
now has a polygon offset of -1 (`src/render/sectionPlane.js`), which the finding did not list, and both section stills
(light and dark) were regenerated. `e2e/section-view.e2e.js` holds the case.

## Problem

`npm run docs:screenshots -- e2e/docs/checking-fit.docs.js` fails on `checking-fit-section.png`: 51 pixels differ on
`docs-laptop`, the same with `ui-224`'s source changes stashed. The file runs in series, so the stills after it are
skipped. `core-169`'s landing saw it fail once under load and pass alone.

## Affected files

- `e2e/docs/checking-fit.docs.js`, `docs/screenshots/checking-fit-section*.png`

## Proposed fix

Look at the diff image and find the commit that changed it. Regenerate the picture if the change was meant; otherwise
fix the cause.

## Effort

S

## Testing

- **E2E spec:** the docs still itself, green three runs in a row.
- **Viewports and engines:** the docs projects.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
