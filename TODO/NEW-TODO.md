# Enter new todo requests

New requests, one per section so they can be bulk created.  Once new todo's are created, remove them from here.

## ui: Show on part leaves the marker behind the Assistant sheet at phone and tablet width

Found by `ai-082` driving scenario 38. **Show on part** on a strength-check card frames the body about its centre
(`orbit.frameBounds`, `src/components/viewport/Viewport.vue` watch on `analysisMarker.frameRevision`) without allowing for
the Assistant sheet, which covers the lower half of the viewport at Half. For a short bar the marker lands just above
the sheet (scenario 35's bar: marker bottom at y 392, the sheet's top at 422 on chromium-phone), but for a tall body
whose marker is low (a 500 mm spar standing along Z, marker at its root) it is behind the sheet: the marker box is at y 553
on chromium-phone (sheet top 422) and y 761 on webkit-tablet (sheet top 755). Fold shows it. Repro: scenario 38 steps 1 to 3
at 390x844. Fix idea: frame into the part of the viewport the sheet leaves, and make sure the marker point is inside it.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

## ai: `capture_view` cannot draw a waterline

Found by `ai-083`. `analyse_hull`'s result card draws the waterline on the hull (a closed outline in world mm plus a labelled ring) through **Show on part**, but `capture_view`'s `marker` takes one point and a label only (`src/ai/tools/capture.js`, `src/render/analysisMarker.js`), so an agent without a viewport sees the ring and no outline. Fix idea: let `marker` carry `pathsMm` the way `stores/analysisMarker.js` now does, and draw it with `drawAnalysisMarker`'s plain 2D calls.

## ui: the waterline's ring sits on the Assistant sheet's edge at phone width

Found by `ai-083` driving scenario 39. On chromium-phone and firefox-phone the ring's box is at y 421 to 443 against a sheet top of 422, so half of it is behind the sheet at Half (the outline itself is on screen); Fold shows it all. Same cause as the `ai-082` item above: the camera frames the body without allowing for the sheet.

## ai: Stop or a failed turn marks earlier, landed turns as "not kept" and hides their result cards

Found by `perf-011` driving scenario 37. `applyEvent`'s `turn_end` case (`src/ai/transcript.js`) maps **every** non-error tool
row to `discarded` when a turn ends other than `done`, not only the rows of that turn. Repro: run a turn that calls
`analyse_stress` to the end (row ✓, result card shown), send a second request and press **Stop** while it solves. The first
row now reads **↺ not kept** and its card, with **Show on part**, is gone, although that turn landed. Seen in Firefox at
1440 x 900, and the card count fell 1 to 0 in Chromium and WebKit too. Fix idea: mark only the rows after the last user message.

