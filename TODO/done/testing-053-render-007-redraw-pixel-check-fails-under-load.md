---
title: The Subtract redraw pixel check (render-007) fails on firefox-tablet under load
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-04 by testing-050
depends: []
status: done
---

**What shipped.** A small app fix instead of a narrower comparison. The Subtract left nothing stale: in three failing
copies (81, 137 and 198 px, firefox-tablet) the WebGL canvas alone differed by 0 px, and every changed pixel was in the
overlay, in a flat grey box about 10 px wide beside the move gizmo's upright Z shaft that one picture had and the other had
less of or not at all. Playwright's Firefox drew that box for the CSS `drop-shadow` on the shaft's `<line>`: on one
dropped cube it was there in 266 of 280 pictures after a forced redraw, so the test failed when its two pictures
disagreed about it. With the shaft's `x2` nudged after each redraw, the box appeared at 0 px of lean (tablet and laptop) and 0.5 px
(laptop; not tablet), and not at 2, 10 or 30 px. A static page with the same shadow on an SVG line did not reproduce it
(0 of 336 pictures). `Gizmo.vue` now puts one shadow on each arrow's `<g>`, whose box includes the cone: 0 of 280. The
40-pixel limit and the comparison are unchanged. A new test in the same spec holds it (RED on firefox-tablet and
firefox-laptop; the other seven projects passed before the fix too). Not checked: whether desktop Firefox on screen drew
the box (`TODO/OWNER.md` M30). 21 documentation stills were re-recorded; 40 other screenshot tests already failed without
this change and are filed as `docs-044`. Checked 2026-12-05.

## Problem

`e2e/gizmo-overlay-pixels.e2e.js`, "Subtract with the bolt’s tap matches a forced full redraw", fails with more than the
allowed 40 changed pixels between the view after the Subtract and the view after a forced redraw
(*a forced full redraw draws what the Subtract left on screen*, polled for 20 s).

| Condition, 2026-12-04 | Result |
|---|---|
| Five pair runs, firefox-tablet + chromium-laptop | one failure in the third: 86 changed pixels (the report did not name the project) |
| `--repeat-each=21 --workers=7`, firefox-tablet | 2 of 21 fail: 134 and 145 changed pixels |
| `--repeat-each=21 --workers=7`, chromium-laptop | 21 of 21 pass |

Not known: whether the Subtract leaves a stale picture on Firefox (a render bug a person could see) or the comparison
picks up something else that differs between the two shots. The poll runs for 20 s, so a late frame is not enough to
explain it.

## Affected files

- `e2e/gizmo-overlay-pixels.e2e.js`
- `src/render/` if the picture after the Subtract proves stale

## Proposed fix

Reproduce with `npm run test:e2e:headless -- e2e/gizmo-overlay-pixels.e2e.js -g "tap matches" --project=firefox-tablet
--repeat-each=21 --workers=7`, save both pictures from a failing copy and look at where they differ. If the view is
stale, fix the redraw. If the difference is outside what the check is about, narrow the comparison. Do not raise the
40-pixel limit without those pictures.

## Effort

S

## Testing

The command above passes 21 of 21, then the whole spec on all three engines at the three viewports. The limit still
fails a view that was not redrawn after the Subtract. Closed findings to re-run: `render-007`, `testing-039`. No
acceptance scenario is affected unless `src/render/` changes (then scenario drives that cover Subtract).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
