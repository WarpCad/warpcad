# TODO/NOTICED.md — Noticed, not queued

What a task saw on the way and did not fix, kept here so that it is not lost and does not become a task by itself.
**`/run-todos` never reads this file.** The owner, or `/whats-next`, promotes a line to a task when it earns one.
The rule for what goes here and what gets a task is in [README.md](README.md#the-filing-bar).

Started 2026-12-27 (owner: "update the roadmap so the list can be finished without runs creating so many new
issues"). In the two days before, the lanes closed 53 tasks and filed 78.

## How to add a line

One line per thing, newest first, in the table it fits. Say what was seen, the numbers, and where the detail is (the
closed task's file, a decision record, a spec). No task file, no roadmap row, no id.

## Leftovers and rare cases

| Date | Seen by | What | Detail |
|---|---|---|---|
| 2026-12-28 | `ui-238` | The stored docs picture `stress-panel.png` (light and dark) lacks the red *would break* line `core-200` added, so `docs:screenshots` fails on it | `e2e/docs/strength-checks.docs.js`, "stress-panel still" |
| 2026-12-28 | `ui-238` | In Playwright WebKit a press within about 16 px of the Analyse panel's right edge lands on the panel, not on what is drawn there, including the last 8 px of **Done**; the same before this change. Likely the overlay scrollbar; not tried in real Safari | `e2e/analysis-panel.e2e.js`, the `ui-238` spec's comment |
| 2026-12-28 | `core-195` | What is left after the per-pair Loft matching: one twisted four-slice Loft in 700 newly has crossing walls, a few newly depend on which way they face (at most 3.9 %), and some mends are still cancelled (48 of 494). Random shapes, not drawn in the app | [`done/core-195`](done/core-195-one-loft-plan-for-every-slice.md), `docs/decisions/geometry-kernel.md` |
| 2026-12-28 | `ai-097` | The desktop extension treats only a refused connection as never sent. A phone address over Wi-Fi that is unreachable another way (no route, a connect that times out) is answered *may or may not have completed*, though nothing was sent. From the code | [`done/ai-097`](done/ai-097-extension-retry-that-breaks-says-not-reachable.md) |
| 2026-12-28 | `core-211` | A Fillet or Chamfer a little wider than a round face is still built: on a 32-sided post of 3.1 mm radius, up to 3.18 mm (8 or 16 Fillet slices), 0.1 mm past where the outline closes, since `offset` re-opens it inside out with a small positive area. Older than `core-211`, which names no number past the close. Not checked for open edges | [decision record](../docs/decisions/geometry-kernel.md), "Too narrow a face" |
| 2026-12-28 | `ai-096` | `describe_body` and `describe_step` do not say a Loft's Twist was not followed; only the write that made it does. A tab's loaded project is built in the worker, where the tools cannot read the note without building it again. From the code | [`done/ai-096`](done/ai-096-assistant-is-not-told-a-loft-twist-was-not-followed.md) |
| 2026-12-28 | `core-212` | On WebKit, a Union of a circle-to-wing Loft (10 mm radius, 30 mm NACA 2412, 6 mm up) with a 40 mm Cube is listed with more volume than its two parts (65,393 mm3 against 65,214; STL 64,936), which the Assistant's `measure` would report. Not this change: `HEAD` without it over-reads too (65,182 against 65,128), and at one Cube position exported 16 bad sides; the new build exported 0 at three positions. Driven by script | [`done/core-212`](done/core-212-loft-still-depends-on-facing-for-regular-bottoms.md) |
| 2026-12-28 | `core-200` | The **Wing loads** card lists a spar margin below 1 like any other, with no line saying the spar would break (only the g it fails at). From the code, not driven | [`done/core-200`](done/core-200-strength-and-stress-show-a-margin-below-one-with-no-line.md); `wingCardOf` in `src/ai/analysisCard.js` |
| 2026-12-28 | `testing-059` | The 2026-12-18 `SelectInput` change (`c6f2281c`) also removed the form, label and phone-stacking rules of **Live MCP access…** (`ConnectClaudeCode.vue`): the duration label is body-sized and the copy buttons no longer stack full width on a phone. Local and native builds only | [`done/testing-059`](done/testing-059-playwright-165-firefox-fires-cancel-when-a-file-chooser-opens.md) |
| 2026-12-28 | `testing-059` | `npm run docs:screenshots:dev` fails on five dev-only stills, both themes (`ai-chat-panel`, `ai-chat-overlay-phone` and `-tablet`, `ai-live-bridge`, `ai-connect-starter`), last recorded 2026-12-17: the toolbar, the Section button, the setup command and the card above have changed. No landing run compares them | [`done/testing-059`](done/testing-059-playwright-165-firefox-fires-cancel-when-a-file-chooser-opens.md) |
| 2026-12-28 | `testing-059` | Three Firefox snapshots stayed green for days on a restyled dropdown, a moved tick box and new Help pages: the specs' tolerance let each through | `TROUBLESHOOTING.md`, 2026-12-28 |
| 2026-12-28 | `core-198` | Lighten can land pockets when more is kept than prints that way up (the shelf-on-a-wall kind: `docs` +x and `stairs` +z at 80 %, Node), and pockets are not looked at for support; only "Not checked" says so | [`done/core-198`](done/core-198-lighten-over-the-overhang-limit-is-not-told.md), [`docs/decisions/3d-print-analysis.md`](../docs/decisions/3d-print-analysis.md), "More kept than prints that way up" |
| 2026-12-28 | `core-213` | On a plain 4 x 20 x 1.6 mm box a 0.2 mm Chamfer, or a 0.2 mm Fillet on the `y+` or `y-` face, exports 6 or 12 bad sides. Found as 1 of 80 box sizes each. Node only, not driven in the app | [`done/core-213`](done/core-213-text-labels-export-an-open-stl.md) |
| 2026-12-28 | `core-213` | `boolean.union` of sound, overlapping stroke prisms can still come out open (`%` at size 10: 7 sides; `@` at 10 and 12: 72 and 48; `a` at 12: 6; 4 of 118). Labels no longer use it. `core-190` moved Union to the corrected merge and the counts did not change, so the cutting step is the cause | [`done/core-213`](done/core-213-text-labels-export-an-open-stl.md), [`core-190`](done/core-190-other-booleans-still-use-the-faulty-merge.md) |
| 2026-12-28 | `core-197` | A Fillet or a Subtract on a turned body makes the Inspector's Rotation read 0, 0, 0 (in Node: a box turned 17° about Z, then `modify.filletRim` or `boolean.subtract`). Chamfer not measured. No doc or decision record says it is intended | `rotationOf`, `src/core/inspector.js` |
| 2026-12-28 | `core-202` | The panel's **Strength check** reads a lightened mesh's ends off the middle (`sidePointOf`: the +X end of the `pull` mesh at (40, 2.11, 6), the bar's at y 0, z 5). A straight 200 lbf pull as a cantilever reads 48.9 MPa at an inside corner, where the plain bar is refused as not bending (built app, Chromium and WebKit, 1440 x 900) | Now a task: [`core-214`](FIND-core-214-strength-check-bends-a-pulled-lightened-mesh.md) (owner, 2026-12-28) |
| 2026-12-28 | `core-202` | **Vibration**'s point masses on a side of a lightened mesh sit on what is left of the face. The effect was not measured | [`done/core-202`](done/core-202-stress-analysis-bends-a-pulled-lightened-mesh.md) |
| 2026-12-28 | `core-202` | The lightened `corner-55` mesh moves 2.43 mm in Stress analysis against 1.94 mm on Lighten's coarse cells (Node). Not from where the load acts; cause not looked into | [`done/core-202`](done/core-202-stress-analysis-bends-a-pulled-lightened-mesh.md) |
| 2026-12-28 | `core-202` | Lightening a lightened mesh takes the bevelled face for the original's: the saved middle was (40, 0.5, 5.5) where the bar's is (40, 0, 5) (80 x 30 x 10 mm pulled bar, Node; not tried in the app) | [`done/core-202`](done/core-202-stress-analysis-bends-a-pulled-lightened-mesh.md) |
| 2026-12-28 | `core-207` | Four generated solids that were already open give different non-zero counts for the STL and for `openEdgesOf`. Both report them, so none is silent | [`done/core-207`](done/core-207-written-stl-open-where-the-kernel-counts-none.md) |
| 2026-12-28 | `ui-237` | At 844 x 390, with any Analyse panel open, the **Navigation controls** toggle is under the panel (panel y 145 to 382, toggle y 338 to 382, or 285 to 329 with the offline strip; three engines). The same before `ui-237`: the panel's 240 px floor (`ui-221`) | [`done/ui-237`](done/ui-237-short-phone-windows-navigation-and-analyse-panel-over-the-toolbar.md) |
| 2026-12-28 | `core-204` | Editing a step that was already unbuildable to another value that still can't be built is accepted; the row stays broken with the new reason (Chamfer 3 mm to 2 mm and 0.1 mm on the leaning Loft) | [`done/core-204`](done/core-204-open-keeps-the-good-steps.md), `docs/timeline.md` |
| 2026-12-28 | `core-204` | A `leftBroken` flag set by a merge or by the user stays in the file after the step builds again | [`docs/decisions/document-sync.md`](../docs/decisions/document-sync.md), "As built: `core-204`" |
| 2026-12-27 | `core-206` | A slanted-wall Loft takes a Chamfer at a 0.02 and 0.03 mm radius and is refused at 0.025 mm. Not traced | [`docs/decisions/geometry-kernel.md`](../docs/decisions/geometry-kernel.md), "Leftover corners are dropped before the inset" |
| 2026-12-27 | `core-193` | About 1 seeded cut in 240 through a worm still exports open after `makeWatertight` (18 of 4,320), the gap usually on the thread. One, traced on an earlier version, was a strip 0.23 um wide against a weld of 0.2265 um in `watertight.js`; the others were not traced. No slicer was tried | [`docs/decisions/geometry-kernel.md`](../docs/decisions/geometry-kernel.md), "A worm's thread" |

## Tests that failed once and passed alone

One row per test and project. Add the date and task to **Seen** each time. On the third landing that sees it, file one
`testing` task for it and move the row out.

| Test | Project | Seen | What it read |
|---|---|---|---|
| `e2e/load-timings.e2e.js`, "marks each stage of a load in order, and sends nothing" | `firefox-phone` | 2026-12-28 `core-211` | One of the five load marks was not a number in the landing pair; passed in the one-worker re-run. A fresh app with no Fillet or Chamfer, which `core-211` does not reach |
| `e2e/analysis-panel.e2e.js`, "with room to lift it, the toggle stays at the view’s left above the panel" (`ui-237`) | `chromium-phone` | 2026-12-28 `core-197` | the toggle’s foot at 740 with the panel’s top at 417: read once, before the toggle had lifted (no poll). The panel is **Will it tip?**; passed alone |
| `e2e/help.e2e.js`, "File ▾ → Help opens Getting started; an in-page link stays in the sheet and Back returns" | `webkit-laptop` | 2026-12-28 `ui-237` | `help-sheet` kept `data-page` `getting-started` for 5 s after the in-page link (`run-it-yourself` expected), on an idle Mac (5.9 of 14 CPUs); passed alone |
| `e2e/share-link-heavy.e2e.js`, "Make my own copy → Replace loads the heavy project without freezing the tab" | `firefox-phone` | 2026-12-27 `ui-235` | `shared-view` stayed `incomplete` to the 80 s limit. Parked as [`testing-083`](FIND-testing-083-heavy-share-link-copy-stays-incomplete-on-firefox-phone.md) |
| `e2e/analysis-panel.e2e.js`, "the bracket as it sits: in two sketches" | `firefox-laptop` | 2026-12-27 `ui-234` | Lighten's 5 minutes read as spent after 141 s. Parked as [`testing-084`](FIND-testing-084-two-axis-lighten-test-runs-out-of-time-under-load.md) |

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
