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
