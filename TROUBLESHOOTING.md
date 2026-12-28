# TROUBLESHOOTING.md — Non-obvious root causes

Read this before debugging. Appended via `/troubleshoot` (see
`.claude/commands/troubleshoot.md`), newest entry at the bottom.

---

For connecting Claude Code to WarpCad, start with the common errors in
[`docs/claude-code.md`](docs/claude-code.md#when-something-goes-wrong).

### 2026-09-06 — `group.js`'s `names` list is not deduplicated: two records sharing a `name` would union a body with itself

**What happened:**

Not a failure that was observed — a hazard found by reading, while implementing
`TODO/ui-012` (gizmo/field transform sync), and logged rather than fixed because that
task does not exercise it. Recorded now because it is cheap to see today and expensive
to diagnose the day something does trip it: the symptom would be a *silently wrong
boolean result* or a doubled solid, with no error anywhere.

Expected: adding a part to a `Group` under a name that is already present replaces it,
or is rejected.
Actual: `add()` (`src/core/kernel/group.js`) does `parts[partName] = object` — which does
replace the entry in `parts` — but then appends unconditionally:

```js
const names = options.hidden ? group.names : [...group.names, partName]
```

So `names` ends up holding the same name twice. `combine()` then maps `names` through
`group.parts` and unions the result, meaning the surviving part is unioned **with
itself**. `booleans.union(x, x)` is not an error and not visibly wrong for a single
solid, so nothing fails loudly; it just does redundant kernel work and returns a
geometry whose polygon count and structure are not what the caller expects. `pick()` has
the same shape, since it also builds from `resolvePieces`.

**Why it happened:**

`add()` was ported from `jscad-utils`' `Group.add`, which had the same behaviour. In V1
nothing appended two records with one name to the same group, so it never surfaced. The
`parts` dictionary hides the duplication — only `names` carries it, and `names` is the
list `combine()` actually iterates.

**Why `ui-012` does not trip it, and how to keep it that way:**

`document.bodies()` — the real render path — reads `scene.byId` directly and never calls
`combine()`, so the ordinary viewport does not go through this code at all. More to the
point, `ui-012`'s supersession design appends transform records that are **deliberately
unnamed** (`src/core/transform.js` builds no `name` field, and its spec asserts that).
An unnamed record is never added to the group at all — see the `if (record.name)` guard
in `src/core/kernel/index.js`'s `evaluate` — so a superseding record cannot collide with
its predecessor's name.

**Fix / Prevention:**

If a future task ever needs a *named* superseding record, or any other path that adds two
parts under one name, fix `add()` first rather than working around it:

```js
const names = options.hidden || group.names.includes(partName)
  ? group.names
  : [...group.names, partName]
```

and cover it with a spec asserting `combine()`'s output for a group whose `names` had a
repeat — the assertion that catches it is polygon count or volume, not "it did not
throw", because it never throws.

Until then, the guard is the convention: **transform records carry no `name`**. A change
that starts naming them needs the `add()` fix in the same diff.

**Steps taken to resolve:**

1. Read `add()`, `combine()` and `resolvePieces` in `src/core/kernel/group.js` while
   designing `ui-012`'s supersession mechanism.
2. Confirmed the render path (`Viewport.vue` → `documentStore.raw.bodies()` →
   `src/core/document.js`) reads `scene.byId` and never reaches `combine()`.
3. Chose a design whose transform records are unnamed, so the hazard stays unreachable,
   and asserted that in `src/core/transform.spec.js` rather than leaving it to convention
   alone.
4. Logged it here instead of fixing it, per `TODO/ui-012`'s own instruction — the fix
   belongs with a task that has a reason to call `combine()` and can therefore test it
   against a real expectation.

---

### 2026-09-17 — Firefox Playwright projects can't launch at all in this sandbox: "Could not find profile folder"

**What happened:**

While running `TODO/ui-028`'s full 9-way engine × viewport matrix, every `firefox-*`
project (`firefox-phone`, `firefox-tablet`, `firefox-laptop`) failed **at browser
launch**, before any page loaded or any assertion ran:

```
<launching> .../firefox/Nightly.app/Contents/MacOS/firefox -no-remote -headless -profile ... -juggler-pipe -silent
[err] *** You are running in headless mode.
[err] Could not find profile folder.
<process did exit: exitCode=1, signal=null>
Error: browserType.launch: Failed to launch the browser process.
```

`npx playwright install firefox` completes with no output (it believes the browser is
already installed) and does not fix it.

**Why it happened:**

Not diagnosed further than "the cached Firefox build under
`~/Library/Caches/ms-playwright/firefox-*` in this sandbox is broken" — this is a
sandbox/environment defect, not a Playwright config or test-writing mistake in this
repo. Confirmed by re-running an already-shipped, already-green spec
(`e2e/fillet-chamfer-operation.e2e.js`, from `TODO/done/ui-027-...md`) against
`firefox-laptop` alone: it fails identically, with the same "Could not find profile
folder" message, for a spec that has nothing to do with `ui-028`.

**Why this matters for every future task in this environment:**

Any task whose Testing section calls for the full Chromium/Firefox/WebKit matrix
(`CLAUDE.md`'s Browser Support section) will see this same launch-time failure on all
three `firefox-*` projects, for reasons unrelated to whatever that task actually
changed. Don't spend time trying to fix the code, and don't treat it as a code
regression — confirm it against an unrelated, already-shipped spec first (as above) to
tell the two apart quickly, then report the other 6 (or, on a non-viewport-specific
spec, other 2) matrix cells' results and name Firefox as environment-blocked rather
than fixed or skipped.

**Fix / Prevention:**

Not fixed here (out of scope for a UI task, and the fix is sandbox/cache
reinstallation, not a repo change). If this needs to be unblocked for real: try
removing `~/Library/Caches/ms-playwright/firefox-*` entirely and re-running `npx
playwright install firefox` (a no-op reinstall over a corrupted cache may not
re-fetch), or run the Firefox projects in CI/a different machine instead of this
sandbox until its cache is confirmed healthy.

**Steps taken to resolve:**

1. Ran the full matrix for `e2e/resize-bisect-operation.e2e.js`; all 8 non-Firefox
   projects passed (30/30 tests), all 3 Firefox projects failed at launch (18/18
   launch failures, 0 reaching a page).
2. Ran `npx playwright install firefox` — no-op, failure unchanged.
3. Re-ran the same 3 Firefox projects against `e2e/fillet-chamfer-operation.e2e.js`
   (a different, already-shipped, already-green spec) to isolate repo-code vs.
   environment — identical failure, confirming this is environment-wide, not specific
   to the new spec or the new code.
4. Logged here rather than blocking `ui-028` on it, since 8 of 9 matrix cells are
   green and the 9th fails identically on code that shipped and passed review days
   earlier.

**Update 2026-10-04 (`TODO/sketch-003`):** no longer reproduces. All three `firefox-*` projects
launched and passed `e2e/sketch-reference-image.e2e.js` (and the full matrix run) in this
sandbox with no reinstall; the cache was evidently repaired in between. Run Firefox again
rather than assuming this entry still holds.

### 2026-09-24 — `TODO/ui-045`'s "trusted touch stops selecting" could not be reproduced as a pointer/raycast bug; it reproduces as viewport-chrome occlusion instead

**What happened:**

`TODO/ui-045` reported that on webkit-phone, a **trusted** `page.touchscreen.tap`
directly on a body's canvas pixel selected nothing after a trusted tap had already
landed on empty space, while a **synthetic** `PointerEvent` dispatched at the same
point/state selected correctly — and named `Viewport.vue`'s `onPointerDown`/
`onPointerUp` (specifically `setPointerCapture` succeeding only for a trusted
pointer, and WebKit's post-touch compatibility `click`) as the likely cause.

Extensive controlled reproduction in this sandbox (Playwright's WebKit-phone/tablet
and Chromium-phone/tablet projects, both `page.touchscreen.tap` and synthetic
`canvas.dispatchEvent(new PointerEvent(...))`, with temporary `console.log`
instrumentation of `onPointerUp` and `pickAt`'s `raycastHit` result) could **not**
reproduce a case where a trusted tap that genuinely reached the canvas
(`isClick: true`, `pressTravelPx: 0`, `pickAt` called) found no hit while a
synthetic tap at the identical point/state found one. Every reproduction that
looked like the reported symptom, on inspection, turned out to be one of these,
all ruled out one at a time:

1. **Literal coordinates from the finding are not portable.** The finding's own
   pixel examples ((372,240)/(135,290)/(268,255)) only mean anything for the exact
   camera/scene state they were measured against; replayed against a freshly
   dropped scene in this sandbox they simply don't land on the bodies at all —
   confirmed because even a *synthetic* tap at those same literal coordinates also
   found no hit.
2. **X-ray twin meshes were not the culprit.** `addXrayTwin` (`src/render/mesh.js`)
   sets `twin.raycast = () => {}`, explicitly excluding twins from picking — so a
   selected body's x-ray twin cannot be what a raycast resolves to instead of the
   real mesh.
3. **The transform gizmo's own screen-space rings are a real, separate overlap
   hazard.** A tap that lands on the gizmo attached to the *previously* selected
   body (e.g. a tap aimed at "empty grid" near a still-selected body) is captured
   by `Gizmo.vue`'s `onHandleDown`, which calls `event.stopPropagation()` — so it
   never reaches the canvas's own `onPointerDown` at all. For a press that doesn't
   move, `onHandleUp` correctly forwards to `pickAt` via a `handle-click` emit, so
   this path is *not* a bug in isolation — but it is the first proof that a real,
   coordinate-based trusted tap can be intercepted by DOM/SVG overlay chrome in a
   way a same-element `canvas.dispatchEvent()` (what every existing spec's
   `clickViewportAt` helper does) structurally cannot be.
4. **The real, reproducible chain**: `NavigationChrome` (`src/components/viewport/
   NavigationChrome.vue`) raises itself above an open bottom sheet via
   `--viewport-bottom-inset`. Once raised, at phone width its cluster (mode
   toggles + D-pad + zoom + settings gear) occupies a real, ~194×200px hit region
   that can land on top of wherever a body happens to be rendered on canvas. A
   trusted tap aimed at that body instead presses a real nav-chrome button
   (confirmed via a capture-phase window listener logging `event.target`:
   `target=nav-step-right`, not the canvas) — and if that button is a
   camera-moving one (a D-pad step, in the reproduction), **the camera silently
   orbits**. Every *subsequent* tap, computed for the body's pre-nudge screen
   position, then misses for a real, separate, correct reason: the body moved on
   screen because the camera did. Chained together this reproduces "tap the Cube,
   then the Cylinder — nothing is selected, either time" byte-for-byte, entirely
   without any bug in `pickAt`/raycasting, and — critically — **entirely on
   Chromium too**, not only WebKit, which the original finding's own synthetic-vs-
   trusted comparison could never have shown, because dispatching a `PointerEvent`
   directly on the canvas node always invokes its listeners regardless of what
   visually and positionally overlaps it. Filed separately as `TODO/ui-046` (a
   layout hazard, not a pointer-handling bug) rather than folded into `ui-045`.
5. **With coordinates verified clear of every overlay band** (Operations toolbar,
   orientation gizmo, navigation chrome even fully raised, Inspector/Library
   sheets), the exact empty→body→body sequence — and body→body with *no*
   intervening empty tap — worked correctly on **every single trusted-tap
   repetition**, on both webkit-phone and chromium-phone, **both before and after**
   any code change. This was checked explicitly by `git stash`-ing the code change
   out and re-running the identical instrumented sequence.

**Why it happened:**

Most likely, the original diagnosis session's own synthetic-vs-trusted comparison
was itself contaminated by exactly the mechanism in point 4 above (or something
adjacent to it — the gizmo in point 3 is a second, independently-confirmed way a
"same point" comparison can differ between a real hit-test and a same-element
dispatch) without realizing that a synthetic `canvas.dispatchEvent()` bypasses real
DOM hit-testing entirely, so it can never be blocked by whatever chrome/gizmo/sheet
genuinely sits on top of the canvas at that pixel. That would make "trusted fails,
synthetic succeeds at the same point" look like a WebKit/touch-trust bug when it is
actually "the trusted tap's real target wasn't the canvas at all." This sandbox's
Playwright-driven WebKit is also a plausible but unconfirmed second factor — see
Fix/Prevention.

**Fix / Prevention:**

- Applied a real, defensible, low-risk improvement regardless of the above:
  `Viewport.vue`'s `onPointerDown` now calls `event.preventDefault()`, which is the
  spec-defined way to suppress WebKit's post-touch compatibility mouse/`click`
  sequence — the concrete artifact the original finding's own event log flagged as
  suspicious, even though no listener in this codebase was found to react to it.
- Added `e2e/selection-inspector.e2e.js`'s new trusted-touch test (`page.
  touchscreen.tap`, not a synthetic dispatch) driving repeated empty/body/body
  taps, including body→body with no intervening empty tap, at coordinates verified
  clear of every overlay band — durable coverage of a gesture no existing spec in
  this repo drives with real touch input.
- This test **passes both before and after** the `preventDefault()` change in this
  sandbox, so it does not constitute proof the original defect is fixed — only that
  it cannot be reproduced here once DOM occlusion is controlled for. **The
  decisive check is still the real-device row `TODO/core-031` already logged in
  `TODO/VERIFY.md`** — an actual iPhone/iPad is the only thing that can confirm or
  rule this out, exactly as `TODO/ui-045`'s own "Not yet known" note anticipated.
- If a real device *does* reproduce a canvas-targeted trusted-tap failure, re-open
  with that device's own event log (target, `pointerId`, coordinates) captured the
  same way this session's temporary instrumentation did — `console.log` in
  `onPointerUp` and in `pickAt` right before its `raycastHit` call — since that is
  what let every hypothesis here be confirmed or ruled out on the actual evidence
  rather than by re-reading the code.

**Steps taken to resolve:**

1. Reproduced the exact `TODO/ui-045` literal coordinates against a freshly dropped
   scene; found even a synthetic tap at the same coordinates missed, ruling out
   "trust" as the variable for that specific case (coordinates aren't portable
   across scenes).
2. Read `addXrayTwin` (`src/render/mesh.js`) and confirmed `twin.raycast = () =>
   {}` rules out x-ray twins as a raycast-order hazard.
3. Instrumented `window` with capture-phase `pointerdown`/`pointerup`/`click`
   listeners logging `event.target`'s `data-testid`; found a "cube tap" landing on
   `nav-step-right` instead of the canvas once `NavigationChrome` had raised itself
   above an auto-opened Inspector sheet.
4. Instrumented `Viewport.vue`'s `onPointerUp` and `pickAt` directly (temporary
   `console.log`, removed before commit) to confirm: when a tap's target truly is
   the canvas, `isClick` is `true` and `raycastHit` runs — and found a case where
   the *identical* screen point that hit the cylinder cleanly earlier in the same
   test run later missed, traced to the camera having silently orbited (`data-
   camera-azimuth` changed) because an intervening tap had pressed a nav-chrome
   button rather than reaching the canvas.
5. Rebuilt the reproduction with coordinates checked against `navigation-chrome`'s,
   `orientation-gizmo`'s, and the Inspector sheet's own `boundingBox()`s to
   guarantee no overlap, and confirmed the full empty/body/body sequence — with and
   without intervening empty taps — passes on **every** repetition, on both
   `webkit-phone` and `chromium-phone`.
6. Re-ran step 5's exact sequence with `git stash` isolating the `preventDefault()`
   change in or out of the tree, to confirm honestly that the new test does not
   distinguish the two — logged here rather than silently claimed as a proven fix.
7. Filed `TODO/ui-046` for the confirmed, separate chrome-occlusion hazard (point 4
   above), since it is real and reproducible but is a layout question, not this
   finding's pointer-handling one.

### 2026-09-28 — A click can fall through a body along a shared triangle edge: three.js's raycast is not watertight on edges

**What happened:**

`e2e/selection-inspector.e2e.js` "at phone width one bottom sheet at a time" started
failing on chromium-phone and webkit-phone after `TODO/core-035` made new documents fold
at Normal resolution: a click on a freshly dropped Ø40 cylinder at canvas fraction
(0.5, 0.26) — (195, 205.66) px on a 390 px phone — selected nothing. It was
deterministic, not timing (waiting 1.5 s changed nothing), and not the mesh: a hit grid
over the cylinder was identical at Normal and Legacy, and **±0.3 px** either side of that
exact point hit at Normal too. At Legacy the same point hit.

**Why it happened:**

`Raycaster.intersectObjects` tests each triangle separately, and its ray–triangle test is
not watertight: a ray that lands **exactly** on the edge two triangles share can be
rejected by both through rounding. The crack is zero pixels wide, but a click lands on
exact CSS-pixel coordinates, and the canvas centre column is the camera's own axis, so a
symmetric body can put an edge precisely under it. Normal gives a Ø40 cylinder 48 sides
instead of 32; one of the new side-wall edges happened to project onto that column.
Finer resolutions mean more edges and so more such points — a class of miss that existed
before, made likelier.

**Fix / Prevention:**

`Viewport.vue`'s `raycastHit` raycasts the exact point first and, **only on a miss**,
retries at a quarter pixel each way (`src/render/pick.js`'s `PICK_OFFSETS_PX`) before
treating the click as empty space. Hits are unchanged; a miss by a whole pixel is still a
miss. If a pick "sometimes" misses at one exact coordinate, probe ±0.3 px before
suspecting the pointer path, the selection store or the mesh.

**Steps taken to resolve:**

1. Replayed the spec's exact synthetic clicks in a standalone Playwright script at
   Normal and at Legacy (the document switched to Legacy before the drop) — miss vs hit.
2. Ruled out placement (identical record params and bounds at both), timing (150 ms vs
   1.5 s wait), and the mesh (an 11 × 10 hit grid over the cylinder, identical).
3. Probed ±0.3 px and ±1 px around the miss: every neighbour hit. Zero-width crack.
4. Added the retry offsets; the spec passes unchanged at the same coordinates.

### 2026-09-29 — A row revised in place keeps its id, so the viewport kept drawing the old mesh

**What happened:**

Hand-driving `TODO/ui-052` (a Pi 4 changed to a Pi 5 with a cube snapped to its AV jack,
committed with **Leave broken**): the cube's Inspector, gizmo and dimension lines all
moved back to the cube's pre-snap position, but the cube's **mesh** stayed drawn at the
snapped position. Clicking where the gizmo said the cube was picked nothing. Every test
passed — they all read `data-body-center`/`data-body-volume`, which come from the
document, not from the three.js scene.

**Why it happened:**

`Viewport.vue`'s mesh sync skipped a body whenever `existing.userData.recordId ===
body.recordId` — "same terminal record, nothing to rebuild". That held while every edit
appended a record. `data-004`'s replace path, and `ui-052`'s `reviseRecords`, change a
row **in place**: the terminal record keeps its id while its evaluated geometry changes (a
snap left broken folds as identity; a revised row re-folds). Same id, different solid, so
the mesh was never swapped.

**Why this matters for every future task in this environment:**

Any feature that revises a record in place (mid-history edit, suppress, a condition
toggled, a composite param edit) can leave the rendered mesh out of step with the
document while every DOM-reported number is right. A spec that only reads
`scene-bodies` attributes cannot see it; it takes a pixel check or a pick.

**Fix / Prevention:**

`src/render/mesh.js`'s `bodyObjectIsCurrent(userData, body, hiddenShownKey)`: keep a mesh
only when the record id **and the evaluated geometry object** are both unchanged. The
fold cache (`core-031`) returns the same geometry object for an untouched record, so this
costs nothing at rest. Guarded by `mesh.spec.js` and by a pick in
`e2e/composite-param-edit.e2e.js` (click the gizmo hub's spot with nothing selected and
the cube must be picked), which fails against the old id-only check.

**Steps taken to resolve:**

1. Compared the cube's `data-body-center` (pre-snap) with a screenshot (mesh at the snap).
2. Found the id-only early-out in the mesh sync loop.
3. Added the geometry-identity check, wrote the unit test RED first, then proved the e2e
   pick fails with the old check and passes with the new one.

### 2026-10-10 — A real touch drag on an SVG handle ends in `pointercancel` at (0, 0), and "compute the move on release" throws the thing to the corner

**What happened:**

`TODO/io-007`'s cut-plane handle (an SVG circle in an overlay over the canvas) passed a spec that drives it with synthetic `PointerEvent`s, and was unusable with a real finger at phone width: the offset crept up for six moves, then jumped to the minimum. Two separate causes hid behind the one spec.

**Why it happened:**

1. The Split bottom sheet and the auto-opened Inspector sheet sat on top of the handle. `dispatchEvent` goes straight to the element, so it never notices; `document.elementFromPoint(handleCentre)` returned the sheet's paragraph.
2. The browser cancelled the touch after a few moves (an SVG child under an overlay did not carry `touch-action: none` on its ancestors). A `pointercancel` event has `clientX = clientY = 0`; the handler treated cancel like release, computed `(0 - startX)` of travel and clamped the offset to the minimum.

**Fix / Prevention:**

Ignore `pointercancel` position (keep the offset reached), put `touch-action: none` on the overlay `<svg>` as well as the handle, and assert in the e2e that `elementFromPoint` at the handle's centre is the handle. A trusted touch (`Input.dispatchTouchEvent` through a CDP session, `hasTouch` and `isMobile` context) is the only emulation that exercises both. The drag also converts each pointer step with the axis as projected at that moment, not one start-to-now conversion, because perspective changes pixels-per-mm as the plane moves and a synthetic burst under load otherwise drifts by a couple of millimetres.

**Steps taken to resolve:**

Hand-drove the Split sheet with CDP touch at 390x844, logged the offset per move, saw it jump at move 7, then read `onUp`.

### 2026-10-15 — A click on the File button missed because the autosave chip slid it sideways ~500 ms after an edit

**What happened:**

`openFileMenu` (click `file-menu-button`, expect `file-menu` visible) timed out at 5 s with "element(s) not found" three times in full-suite runs, always on Firefox, always in a test that had just placed or seeded a cube, never alone and never in 40 repeats at 7 workers (`TODO/testing-001`).

**Why it happened:**

The header is a right-aligned flex row and the save-status chip (`SaveStatus.vue`) had no fixed width. About 500 ms after an edit the autosave lands and its text changes ("Saved · HH:MM" replaces the pre-save text), which changed the chip's width and slid the File button 9-31 px left. A trace of a failing run showed the click resolved the button at x=1142 (its centre), the click action took 200 ms to perform, and every later snapshot still had `aria-expanded="false"` — the pointer went down on the button and the button had moved out from under it before the click completed (or after Playwright's stable check passed). Playwright's actionability check cannot see that, and it only fires when the click lands in the ~500 ms window after an edit, which a loaded Firefox stretches. Reproduced by running the two specs on three Firefox projects with 28 busy loops and 14 workers: ten failures with the identical signature across 8 different tests.

**Fix / Prevention:**

`SaveStatus` has a `min-width: 132px` (below 641 px it is already a fixed 20 px dot), so a routine status change no longer moves anything. `save-load-ui.e2e.js` has a rAF probe that records the File button's left edge across an autosave and fails if it takes more than one value. General rule: a control a user is about to click must not move when a status text beside it changes — give status text a floor width. When a Playwright click "succeeds" but the handler never ran, sample `getBoundingClientRect()` of the target every frame before suspecting the app's handlers.

**Steps taken to resolve:**

Read `FileMenu.vue` and `fileMenu.js` for a path that closes the menu behind the click (none), then reproduced under CPU contention with `--trace=retain-on-failure`, read the `after` snapshots (`aria-expanded` never became true), and probed the button's rect around an autosave.

### 2026-10-17 — A phone Library drag "does not register" because the sheet moved under the spec's drop point, not because the drag broke

**What happened:**

`e2e/save-load-ui.e2e.js` failed on all three phone projects: a Library drag released over the viewport placed nothing (`data-body-count` stayed put). It looked like a touch-pointer fault and was filed as `ui-072`.

**Why it happened:**

`ui-070` lifts the open Library sheet 44 px above the Inspector's collapsed tab, so at 390x844 the sheet top moved from y=410 to y=366. The spec dropped at 0.4 and 0.42 of the viewport height (y=369, 385), which is now on the sheet. `Viewport.vue`'s `dropTarget.contains` asks `document.elementFromPoint`, so a release over the sheet is correctly not a drop. A first drag still passed because the tab, and so the lift, only appears once something exists. The helper dispatches its own `PointerEvent`s, so nothing in a fast-mode run (which skips the phone projects) noticed.

**Fix / Prevention:**

The spec's drops moved up (0.3, 0.3, 0.2), and `dragRowIntoViewport` now throws `drop point (x, y) is covered by <testid>` when `elementFromPoint` at the end point is not inside the viewport. When a phone drop "does nothing", probe `elementFromPoint` at the release point before suspecting the handler. Also: a Library row far down the list (Sphere) sits below the sheet's clip at 390 px and needs the sheet scrolled; a script that taps its coordinates hits the Inspector tab.

**Steps taken to resolve:**

Reproduced on chromium-phone, then a throwaway spec logged `elementFromPoint` at the second drop point after the first placement (`library-tab` inside `library-panel`, not `viewport-canvas`) and the panel rect before and after (top 410.8 to 366.8). Confirmed by hand with real CDP touch drags that releases over the visible canvas register.

### 2026-10-18 — Full e2e run flakes on connected-panel and live-bridge specs under parallel load

**What happened:**

`e2e/mcp-connected-assistant.e2e.js` failed once with the sheet-to-readout gap at 73px (limit under 40px), and `e2e/docs/ai-live-bridge.docs.js` once timed out waiting for "enabled until". Both passed on isolated re-runs at phone and tablet, and passed on re-run of the full matrix's other specs.

**Why it happened:**

Not established. Both are timing-sensitive DOM measurements taken while a sheet or status is still animating or updating, and they failed only under the full run's parallel workers. Not yet confirmed to fail the same way on `main`.

**Fix / Prevention:**

Accepted as flakes for `ui-077` (`TODO/done/ui-077-show-version-in-header.md`). Open a `testing-*` finding to wait for settled geometry and status before measuring, rather than widening the 40px limit.

### 2026-10-28 — An MCP agent ignores a rule that is in the server instructions

**What happened:** An agent connected to a WarpCad MCP server behaved as if a rule near the end of `SERVER_INSTRUCTIONS` or `LIVE_SERVER_INSTRUCTIONS` did not exist.

**Why it happened:** Claude Code cuts `InitializeResult.instructions` (and each tool description) at 2,048 characters with no warning in the model's context, so a longer text arrives as a prefix that looks complete. The number comes from Claude Code issue reports, not its docs.

**Fix / Prevention:** `src/ai/mcpInstructions.spec.js` fails if either composed text passes 1,900 characters (2,048 minus the pointer line `ai-028` adds) or any MCP tool description passes 2,048. The most important rules come first in the text, because a cut loses the tail. When adding a line, shorten the server's own lines before dropping a shared rule.

**Steps taken to resolve:** Measured each line, trimmed the lease and refusal lines, and added the length guard.

### 2026-11-12 — `cargo tauri ios build --build-number 1` writes a four-part CFBundleVersion

**What happened:** The first release build of the iOS app (`TODO/build-019`) logged `Updated CFBundleVersion … to 1.17.0.1`. `xcrun altool --validate-app` still passed.

**Why it happened:** The Tauri CLI joins the app version and the number it is given with a dot. Apple's rule for `CFBundleVersion` is at most three period-separated integers, so a four-part value is a risk that surfaces at upload processing, not at validation.

**Fix / Prevention:** `warpcad-native/scripts/ios-release.sh` does not pass `--build-number`. It passes `--config '{"bundle":{"iOS":{"bundleVersion":"<n>"}}}'`, which writes `<n>` alone. The built IPA's `CFBundleVersion` is read back to confirm (`1`).

**Steps taken to resolve:** Built twice, unzipped the IPA's `Info.plist` and compared the two values.

### 2026-11-12 — Xcode's "Build Rust Code" step fails with `cargo: command not found`

**What happened:** Building `warpcad-native` from Xcode ended in `Command PhaseScriptExecution failed with a nonzero exit code`. The same build from a terminal worked.

**Why it happened:** Xcode runs script phases with the system PATH, which has no `~/.cargo/bin`. The first line of the build log's script output said `cargo: command not found`; the generic failure message hides it.

**Fix / Prevention:** `src-tauri/gen/apple/project.yml` and the committed Xcode project put `export PATH="$HOME/.cargo/bin:$PATH"` before `cargo tauri ios xcode-script`. Read the activity log (`~/Library/Developer/Xcode/DerivedData/warpcad-native-*/Logs/Build/*.xcactivitylog`, `gunzip -c | strings`) for the real error whenever a script phase fails.

**Steps taken to resolve:** Ran `gunzip -c <log> | strings | grep -i "not found"`.

### 2026-11-12 — `cargo tauri ios dev` on a physical iPad shows "Failed to request http://127.0.0.1:1430/"

**What happened:** The app installed and launched on the iPad but showed a plain-text error naming a localhost URL.

**Why it happened:** `ios dev` builds a development app that loads its web content from a server on the Mac. On a physical device `127.0.0.1` is the device itself. Only a simulator shares the Mac's network. This shell is meant to load only its bundled copy, so `--host` (which exposes the server) is the wrong answer.

**Fix / Prevention:** A device runs a release-style build: `npm run ios:install -- "<device name>"` builds with the `debugging` export method, installs with `xcrun devicectl` and launches. The device must be in the Apple developer account's device list, or signing fails with "Device … isn't registered"; running it once from Xcode registers it.

**Steps taken to resolve:** Read the on-screen error, then built and installed a bundled build and confirmed the viewport rendered.

### 2026-11-14 — `body :global(.sheet.split) > .child` in a scoped style silently styles the frame

**What happened:** After the Split sheet moved onto BaseSheet (`TODO/ui-116`), the phone sheet's Pieces list was 189 px wide instead of 364 px, and `number-entry` and `print-prep-keys` screenshots failed on the `firefox-phone` and `chromium-laptop` pair. ui-116's own run used `chromium-tablet` and `webkit-laptop`, so it never ran the phone-width Split snapshots.

**Why it happened:** Vue's scoped-style compiler keeps only the `:global(...)` part of a selector that has anything after it, so `body :global(.sheet.split) > .split__pieces { grid-column: 1 / -1 }` compiled to `.sheet.split { grid-column: 1 / -1 }`. The child rules never applied, and the pieces list, the actions row and the hints fell into one grid column.

**Fix / Prevention:** write the child rules as `.split > .split__pieces` (the frame's class is not scoped). `src/components/layout/scopedGlobalCombinator.spec.js` fails on any scoped `:global(...)` followed by a combinator or selector.

**Steps taken to resolve:** Ran `compileStyle` on the selector, saw the output, rewrote the nine child selectors.

### 2026-11-17 — safaridriver times out creating a session even after `--enable`

**What happened:** `testing-026` started `safaridriver -p <port>` (sandbox off) and `POST /session` with `browserName: safari`. After 30 s: `session not created: … timed out while connecting to a Safari instance … Request creation of a new automation session`, though `GET /status` answered `ready: true`. Same on 2026-11-07 and after the owner ran `sudo safaridriver --enable` and quit Safari. A `safaridriver &` started inside one tool call is killed when the call returns; run it as its own background task.

**Why it happened:** not found. Safari 27.2 was running with a window, and `defaults read com.apple.Safari AllowRemoteAutomation` has no key. The usual causes are a sheet open in Safari or Remote Automation off in the Develop menu.

**Fix / Prevention:** not fixed; the Safari rows became quick Mac checks (OWNER.md M22-M24). Next attempt: confirm Develop → Allow Remote Automation is ticked, quit Safari fully, then start the driver and the session within 30 s.

**Steps taken to resolve:** probed on three ports with the owner's Safari left running; did not quit it.

### 2026-11-17 — `fillet.js` reads the rim cross-section through `project`, which inflates it by about 6e-6 to 6e-5 mm

**What happened:** Found by reading while porting `miniPiTFT`'s `display-clearance` (`core-017`, VERIFY row #3, moved here by `testing-033`). `fillet.js` reads the section through `project`, whose `unionGeom2` round-trip inflates the outline by a shape-dependent amount. That is why `display-clearance` is compared to V1 at 4 decimal places rather than the 9 every other part uses.

**Why it happened:** `unionGeom2` rounds the outline as it unions it. On an inward rim the inflation lands inside the remainder and is invisible.

**Fix / Prevention:** nothing to do today. If a rim operation ever needs better than a micron, or stacks outward flares so the error compounds, replace the section reader with one that does not round-trip through `unionGeom2`.

**Steps taken to resolve:** none needed; recorded so the next person does not rediscover it.

### 2026-11-19 — A line starting with a `/** @type {...} */ (expr)` cast after an assignment with no semicolon is parsed as a call

**What happened:** Writing `releasePinchedEdges` (`io-033`), `const visiting = ...` followed on the next line by `/** @type {Set<number>} */ (visitors.get(corner))` made the code throw at run time; the cast's parentheses became a call of the previous line's value.

**Why it happened:** The repo writes no semicolons, and a line that starts with `(` continues the previous expression. A JSDoc cast is exactly that: a comment, then `(`.

**Fix / Prevention:** put the cast on the right of the assignment (`const visiting = /** @type {...} */ (expr)`) rather than starting a statement with it; never start a line with `(`, `[` or a backtick.

**Steps taken to resolve:** moved the cast onto the assignment's right side; the spec then ran.

### 2026-11-20 — A Playwright `afterEach` that calls `server.close()` waits on the browser's open connections

**What happened:** `e2e/pwa-update.e2e.js` failed once in a full matrix with "Test timeout of 180000ms exceeded while running afterEach hook" (`testing-046`). Alone, on all nine projects, it passed 36 of 36, so it looked unreproducible. Timing the hook's `server.close()` across the nine projects showed 3.9 s and 5.6 s on two of 36 runs, against 0 to 1 ms on the rest.

**Why it happened:** `http.Server#close()` does not resolve until every connection has ended. Playwright tears the `page` fixture down after the `afterEach` hooks, so the browser is still alive and still holds connections to the test's server (a worker or speculative connection). The 5.6 s case is Node's 5 s keep-alive timeout. A connection that never ends would hold the hook for the rest of the test's 180 s budget, which is the shape of the original failure. The hook also shares that budget with the test body.

**Fix / Prevention:** in a spec that starts its own server, close it with `server.closeIdleConnections()`, then `server.closeAllConnections()` after a short grace, and race the close against a labelled timeout (`closeServer` and `bounded` in `e2e/pwa-update.e2e.js`). Hooks that name the project in their error make the next occurrence traceable from a console log. The 180 s hang itself was not reproduced; the unbounded wait is measured, and it is the only unbounded step in the hook.

**Steps taken to resolve:** timed `close()` with a temporary probe (removed), replaced it with the bounded close, reran the spec on nine projects at 7 workers (36 of 36 in 26.6 s, against 31 s before).

### 2026-11-28 — The `ai-scripted` conflict test fails when the scripted turn beats the test's drag

**What happened:**

`E2E_DEV=1` run of `e2e/ai-scripted.e2e.js` (during `ai-054`): *the user moves the cube first, the Assistant fillets it*
failed on `chromium-tablet`, `merge-banner-text` not found, with **Undo: Move Cube 1** on screen. The same test then passed
16 of 16 run alone (`--repeat-each=16 --workers=1`).

**Why it happened:**

The transcript `edit-while-working-conflict.json` gives its turn about 0.3 s (`delayMs` 200 and 120). The test sends the
prompt, closes the panel and only then drags the gizmo. With the machine busy, the turn lands before the drag does: the
fillet applies to the unmoved cube, the move follows it, nothing conflicts and there is no banner. Confirmed by making a copy
of the spec wait for `ai-working-chip` to hide before dragging: same error, same page state, first try.

**Fix / Prevention:**

Filed as `testing-049`. A test of "an edit made during a turn" has to hold the turn open until the edit is in, not hope the
edit is faster. A failure here with no banner at all is this race; a banner naming the wrong step is the replica-id tie
(`OWNER.md` Q45).

**Steps taken to resolve:**

1. Read the failing run's `test-results/*/error-context.md`: the move was the newest step and there was no banner.
2. Repeated the one test on the same project, alone: 16 of 16 passed.
3. Forced the suspected order in a temporary spec copy: reproduced exactly. Removed the copy.

<!-- Template for new entries:

### YYYY-MM-DD — [Short title describing the discovery]

**What happened:**

**Why it happened:**

**Fix / Prevention:**

**Steps taken to resolve:**

-->

### 2026-12-14 — The dense-cut timing test fails only when the machine is busy

**What happened:**
`e2e/import-3mf.e2e.js`, "a dense 3MF as the whole-model cutter" (`core-085`), failed in a rotating-pair run on
`webkit-laptop`: landing gap 98 ms, limit 90. Alone it passed 5 of 5 (click 9–10 ms, landing 35–39 ms). With
`--repeat-each=14 --workers=7` it failed 2 of 14, on the click this time (123 and 167 ms, limit 50).

**Why it happened:**
On WebKit the test reads the longest gap between timers, not long tasks, so time the page waits to be scheduled on a
loaded machine counts against the app. The change under test was not on this test's path.

**Fix / Prevention:**
Before blaming a diff, run it alone and then with `--workers=7`:
`npm run test:e2e:headless -- e2e/import-3mf.e2e.js -g "dense 3MF" --project=webkit-laptop --repeat-each=14 --workers=7`.
The test itself is `TODO/FIND-testing-063`.

---

### 2026-12-25 — `extrudeFromSlices` has a handedness: a twist one way is bigger than the other

**What happened:** a 20 mm square lofted to the same square twisted +30° enclosed 6,309 mm³, and twisted −30°
8,976 mm³. A rectangle lofted to a rhombus lost a quarter of its volume (`core-171`, filed as "walls split inward").

**Why it happened:** a warped quad wall is two triangles, and the kernel always cuts from lower point *i* to upper
point *i + 1*. Which side of the smooth wall that diagonal lies on depends on which way the upper outline is turned.
It is not always inward.

**Fix / Prevention:** a Loft builds its own walls (`core/kernel/loft.js`): one point at the middle of a warped wall and
four triangles round it. To check any builder that walls quads, build the shape and its mirror image and compare
volumes.

**Steps taken to resolve:** computed the volumes of both diagonals and of the smooth wall, then mirrored the input.

### 2026-12-27 — A pulled bar that moved three times more on fine cells

**What happened:** the lightened mesh of an 80 x 30 x 10 mm bar pulled along its length moved 0.26 mm on the
optimiser's 2 mm cells and 0.75 mm on the check's 0.5 mm cells. Nine other parts differed by 1.04 to 1.14 times
(`core-185`).

**Why it happened:** `extract.js` splits every cube along the same diagonal, so two edges round a face come out bevelled
and two square. What is left of the loaded face sits up to a quarter of an optimiser cell off the middle each way. The
fine check spread the force over that remainder, so a straight pull was applied off the bar's axis and bent it. The
coarse cells do not see the bevel.

**Fix / Prevention:** a load keeps the line of action it has on the original (`distributeForce`'s `throughMm`). When two
meshings of one shape disagree, check where each load actually acts (the loaded area's centre) as well as its total: the
total force and the solve's residual were right both times.

**Steps taken to resolve:** ruled out dropped crumbs, the total force and the solve, then crossed the two suspects at
0.5 mm: the stored mesh against the optimiser's own cells subdivided, each with the load centred and off centre. The load's
place changed the movement about three times (0.27 to 0.75 mm, 0.27 to 0.90 mm); the shape barely at all.

### 2026-12-27 — A whole face missing from an STL the kernel counted as closed

**What happened:** a split wing piece wrote an STL with 4 open sides, and case 455 of `core-209` one with 9, while
`openEdgesOf` read 0 for both (`core-207`). In case 455 a 7 by 12 mm wall was missing from the file.

**Why it happened:** JSCAD's `snapPolygons` drops a whole face whose measured area is about 0. It reads 0 not only for
a sliver: corners lying exactly along a side have a turn of 1e-16, scaled to a full unit normal pointing anywhere, and
those normals can cancel the real ones; and an outline that crosses itself after the snap has two halves that cancel.
`watertight.js` had re-derived the rule to guess which faces would go, and missed both.

**Fix / Prevention:** ask the function, don't re-derive its rule. `leftOutOfFile` runs `snapPolygons` on the face, and
where one is left out of an otherwise closed surface, `openEdgesOf` counts the triangles `generalize` returns.

---

### 2026-12-28 — Playwright 1.66.1: Firefox baselines that looked restyled by the new browser were stale since an app refactor

**What happened:** taking 1.66.1 (the early `cancel` of the 1.65 entries above is gone: a bare page fired no event with
the chooser open, 40 of 40 on Firefox 162.0.1, Chromium 161 and WebKit 27.2), the full matrix failed 26 picture
comparisons and nothing else. Two Firefox pictures looked restyled: a white dropdown turned grey with another arrow,
and a tick box moved 4 px.

**Why it happened:** neither came from the browser. The baselines predated the 2026-12-18 `SelectInput` and
`CheckboxRow` refactors, and the difference had stayed inside the specs' tolerance on the old browser. The browser's
own change (text about 1 px higher) pushed them over.

**Fix / Prevention:** `@playwright/test` is pinned to exactly `1.66.1`. Before calling a picture difference browser
drift or a browser fault, take the same pictures on the same code with the old Playwright: compare old against new,
not the committed baseline against new.

**Steps taken to resolve:**

1. Copied the tree to a scratch folder (`git archive`, a copy of `node_modules` and `mcp/node_modules`) and put the
   three old Playwright packages in it (`npm pack`); the old browsers were still in the cache.
2. Ran the failing tests there with `--update-snapshots=all`, inside the test slot (`scripts/agents/slot.mjs`).
3. Compared those pictures with the new browser's: only shifts of about 1 px and edge shading, so the 26 were
   re-recorded.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---

### 2026-12-03 — A loop tested against its own face's plane: no short side two faces shared ever collapsed

**What happened:** five turned gear cuts exported closed at their exact corners but read open edges when welded at 1 to
10 µm (`TODO/core-099`). Expected `flatFaces.js` to collapse the short side at each spot; it refused every time.

**Why it happened:** `liesFlatOnAnother` skipped only the face being cleaned. For a second face losing the same corner,
it tested that face's loop against that face's own plane, which a loop always lies on, so the answer was always yes. A
second bug hid a fix: `sharedSide` read only the polygons that used a corner at the start, so a face whose corner had
been renamed was missed on the next collapse. Renaming was therefore measured as harmful and rejected.

**Fix:** skip the face the loop belongs to; read the users of every corner already merged into the dropped one.

**Lesson:** when a guard in this pass never lets anything through, test that it can say no and yes. And before rejecting
a rule on measured counts, check that every lookup follows merged corners.

---

### 2026-12-03 — A 2 s gear export test hits Vitest's 5 s timeout on a loaded Mac

**What happened:** a full unit run had one failure, `export.spec.js`'s turned planetary-gear cut: `Test timed out in
5000ms` at 5156 ms. Expected green; the change in the tree was a hinge recipe the test never loads.

**Why it happened:** the test takes about 2 s alone and has no timeout of its own. The Mac was at load average 58 to 62
(`backupd`, `corespotlightd`, `mediaanalysisd`) on top of the suite's own parallel workers.

**Fix / Prevention:** run the named test alone and read `uptime` before looking for a code cause. The lasting fix, an
explicit timeout, is `TODO/testing-052`.

---

### 2026-12-04 — Playwright 1.65 cancels an intercepted file chooser in Firefox: every Open spec loads nothing

**What happened:** after `@playwright/test` moved to 1.65, Firefox specs that open a file through `waitForEvent('filechooser')`
left the scene empty (`data-body-count="0"`, no Opened status). Chromium and WebKit passed.

**Why it happened:** under 1.65 (Firefox 159) the input gets a trusted `cancel` before `setFiles` delivers `change`.
`openWithInput` (`src/storage/fileSystem.js`) rightly treats `cancel` as a dismissed dialog, removes the input and
resolves "cancelled", so the files land on a settled promise. A bare page shows the same order; 1.64.1 fires only `change`.
Upstream: microsoft/playwright #43994 and #44067.

**Fix / Prevention:** `@playwright/test` is pinned to exactly `1.64.1`. Before raising it, check that a bare-page
`<input type=file>` gets no `cancel` in Firefox. Don't change the app's `cancel` handling for this.

---

### 2026-12-04 — The `ai-scripted` conflict test had two races, and holding the turn only closes one

**What happened:** while fixing the 2026-11-28 entry (`testing-049`), the first scripted reply was made to wait until the
spec released it. At `--repeat-each=20` on `chromium-tablet` and `webkit-laptop` the conflict test still ended with no merge
banner in some repeats. Holding the dev server's request for `src/ai/agent.js` for 6 s reproduced it 4 of 4.

**Why it happened:** `useAgent.send()` sets `chat.running`, which shows the working chip, **before** it awaits
`loadAgentModules()`, and the turn's fork is seeded inside `runTurn` after that. On a busy machine the drag landed first,
so the fork already held the move and nothing conflicted. (The 2026-11-28 entry's "about 0.3 s" is also wrong: `delayMs` is
per 9-character chunk, so those replies took seconds.)

**Fix / Prevention:** a spec that edits "during a turn" holds the reply (`hold: true` on a scripted turn) **and** waits for
that reply's text in `ai-transcript` before editing (`sendHeld` in `e2e/ai-scripted.e2e.js`). The working chip does not
mean the turn has taken its copy of the project.

**Steps taken to resolve:**

1. Read the failing runs' `test-results/*/error-context.md`: the move was on the undo stack and there was no banner.
2. Read `useAgent.send()` for what runs between the chip appearing and the fork.
3. Delayed the agent module with `page.route`: failed 4 of 4, and passed 4 of 4 with the wait. Removed the delay.

---

### 2026-12-05 — A flat grey box beside an upright SVG line in Playwright's Firefox: a CSS `drop-shadow` on the line

**What happened:** `gizmo-overlay-pixels`' Subtract-versus-redraw check failed 2 or 3 times in 21 on `firefox-tablet`
under load (`testing-053`). The WebGL canvas alone differed by 0 px; the changed pixels were a grey box about 10 px wide
beside the move gizmo's vertical Z shaft, present in one picture and shorter or missing in the other.

**Why it happened:** `filter: drop-shadow(...)` sat on the shaft's `<line>`. With the shaft upright (own box 0 px wide;
0.5 px too at laptop size) Playwright Firefox 157 usually drew the box; at 2 px of lean and more it did not. A bare static
page with the same shadow did not reproduce it. Desktop Firefox on screen was not checked. The same shadow was behind
`render-007`'s "two faint grey bars".

**Fix / Prevention:** put the filter on a parent `<g>` that also holds something wide (here the cone). Don't put a CSS
filter on an SVG line that can stand upright.

**Steps taken to resolve:**

1. Repeated the one test 21 times with 7 workers and saved both snapshots plus a difference mask from each failing copy.
2. Counted the box over 20 forced redraws with the filter as it was, removed, and moved to the group.
3. Leaned the line after each redraw (a resize makes Vue rewrite `x2`, which silently undid a first attempt).

---

### 2026-12-05 — Forty docs stills failed on unchanged pictures: a Playwright bump swapped Chromium, and Help showed the version

**What happened:** `npm run docs:screenshots` failed 40 stills (20 names, two themes) although no change had been meant to
alter them (`docs-044`). Most differed only in the arrows of `<select>` controls.

**Why it happened:** two causes. `@playwright/test` 1.63.0 to 1.64.1 moved the headless Chromium from 153 to 156. On a bare
page, 156 makes an auto-width `<select>` 4 CSS px narrower (38 against 42, for one `mm` option) and draws the arrow 4
device px further right at scale 2. And `native-help-offline` pictured Help's version line, which `pinVolatile` did not pin and
which follows the release number. Three of the 40 were also over 50 px on the old browser, from `testing-053`'s moved
gizmo shadow alone.

**Fix / Prevention:** re-record the stills in the same change as a Playwright bump (`npm run docs:screenshots`, look, then
`docs:screenshots:update`). Text that follows the release belongs in `pinVolatile`. To test "is it the browser?", run the
same code with the old binary: install it with the old `playwright-core`'s `cli.js` under a private
`PLAYWRIGHT_BROWSERS_PATH`, and point the docs projects' `launchOptions.executablePath` at it from a temporary config.

**Steps taken to resolve:**

1. Compared expected and actual for all 40 and grouped the changed regions.
2. Ran every docs still on Chromium 153 with the current code: 325 passed, 5 failed (2 version line, 3 gizmo shadow).
3. Put `Gizmo.vue` back to before `testing-053` for those 3 names on 153: 6 of 6 passed. Restored it.
4. Pinned the version line in `pinVolatile` and re-recorded the 40.

---

### 2026-12-05 — Playwright 1.65.2: 134 Firefox tests open or import a file and nothing loads

**What happened:** after a dependency update, the full matrix failed 134 Firefox tests, mostly
`data-body-count` staying `0` after **Open…** or an import. Chromium and WebKit e2e passed.

**Root cause:** under Playwright 1.65.2 (Firefox 159.0), a file input fires `cancel` with no files as soon as the
chooser opens, and `change` only after `setFiles`. The app treats `cancel` as a dismissed dialog and removes the
input. A bare page showed the same order. Whether desktop Firefox 159 does it too is not checked (`testing-059`).

**Fix / Prevention:** `@playwright/test` is held at 1.64.1. To tell a package from a browser, put only Playwright back
and re-run one failing spec. Also seen in the same update: TypeScript 7.0.2 breaks `vue-tsc` 3.3.14
(`ERR_PACKAGE_PATH_NOT_EXPORTED`, `./lib/tsc`), so TypeScript stays on 6.0.3.

**Steps taken to resolve:**

1. Reproduced with `e2e/save-load-ui.e2e.js` on `firefox-laptop`.
2. Put only Playwright back to 1.64.1: 35 of 35 passed.
3. Logged the input's events on a bare page under Firefox 159.

---

### 2026-12-05 — Desktop Firefox "fires `cancel` on open" too, when the Mac's screen is locked

**What happened:**
Checking the entry above on a desktop Firefox 158 (throwaway profile, driven over WebDriver BiDi), the input logged
`cancel` as soon as it was clicked, exactly like Playwright's 1.65 Firefox. Expected a native dialog and no event. No
dialog window appeared.

**Why it happened:**
The screen was locked (`CGSSessionScreenIsLocked`), so the window never had focus, and Firefox refuses a picker for a
window that is not active, reporting it as `cancel`. With `browser.disable_pickers_background_tabs=false` in the
throwaway profile the real dialog opened and no `cancel` fired. So desktop Firefox is fine; the 1.65 failure is
Playwright's Firefox patch (microsoft/playwright #43994), fixed in the 1.66 prereleases and not in 1.65.2.

**Fix / Prevention:**
Before trusting a picker result from an automated desktop browser, check `document.hasFocus()` and that a dialog window
really appeared. Two other traps in the same drive: Firefox on macOS relaunches itself, so wait for the debugging port
rather than the child process's output, and stop it by matching the throwaway profile path; a WebDriver session given
a `file` prompt handler other than `ignore` replaces the file picker with one that always cancels.

**Steps taken to resolve:**
1. Listed on-screen windows before and after the click (CoreGraphics, no titles).
2. Read the dismissal logic out of Firefox's `omni.ja` (`Session.sys.mjs`).
3. Checked the screen lock, then re-ran with the background-picker preference off.

---

### 2026-12-05 — Two `useShareLink` unit tests fail on a very loaded Mac: `settle()` counts timer turns

**What happened:**
A full unit run had two failures in `src/composables/useShareLink.spec.js` (the `hostile-merge.ndjson` link, and a long
share link pasted over a gist link): `expected 'opening' to be 'incomplete'` and `expected 'off' to be 'shown'`.
Expected green; the same tree's earlier run had passed 11,903 of 11,903. The 1-minute load average was about 127.

**Why it happened:**
A share link is packed and unpacked with `CompressionStream`/`DecompressionStream` (`src/core/shareLink.js`), which
finish off the main thread. The spec's `settle()` waits a fixed eight `setTimeout(0)` turns, so on a starved machine
the assertion runs before the link has been read.

**Fix / Prevention:**
Read `uptime` and run the file alone (50 of 50, three times) before looking for a code cause. The lasting fix is to
wait for the state instead of counting turns: `TODO/testing-061`.

**Steps taken to resolve:**
1. Checked that the diff touched nothing the spec imports.
2. Ran the file alone three times: 50 of 50 each.
3. Read `settle()` and `shareLink.js`, then re-ran the full unit suite: 11,903 of 11,903.

---

### 2026-12-05 — A see-through case drew the board inside it on top of the case when seen from the board's side

**What happened:**
`TODO/ui-174` added an Opacity slider. With a 90 % cube around a Raspberry Pi 5 and the camera under it
(bottom view), the Pi's translucent green board still read at nearly full strength, as if the case were not there.
From above the same scene was right. Expected: the case's wall, the nearer surface, dims everything behind it.

**Why it happened:**
three.js draws translucent meshes farthest first by the depth of each mesh's bounding-sphere **centre**
(`reversePainterSortStable` in `WebGLRenderLists`). The meshes here are baked in world coordinates, so that centre
is the middle of the shape. A case's middle is higher than the board's, so from below the board's centre is the
nearer one and the board is drawn last, over the case. Both materials write no depth (`depthWrite = false`, on
purpose, `TODO/render-003`), so nothing else corrects the order. A translucent part inside a translucent shell is the
whole point of the feature, and a box with the same centre as its case ties and happens to draw right, which is
how a first version of the regression test passed with the fix switched off.

**Fix / Prevention:**
`src/render/bodyMeshes.js` `orderTranslucent`: each see-through mesh gets a `renderOrder` in [-0.5, 0) by the
distance from the camera to the nearest point of its bounding box, farthest first (a shell's nearest surface is
always nearer than anything it encloses). It runs from `renderFrame` but returns at once unless the camera
moved or a material changed. `e2e/color-opacity.e2e.js` "seen from below" needs the inner box translucent and its
centre off the case's centre, or it cannot tell the two orders apart.

**Steps taken to resolve:**
1. Reproduced with a 90 % case and the camera under it, looked at the picture.
2. Read `WebGLRenderLists.js` for the sort key.
3. Wrote the unit test (`bodyMeshes.spec.js`) and the pixel test, and saw the pixel test fail with the call
   removed from `Viewport.vue` before trusting it.

---

### 2026-12-13 — Moving vertices of a boolean result cracked it: 53 open edges and +234 mm³ on a hinge leaf

**What happened:**
`TODO/core-111` snaps a near-flush operand face onto the base's plane before a boolean, by moving that face's
corners. On plain boxes it was exact. On the Library's `hinge.butt` leaf, itself a boolean result, a Union with a
body 0.005 mm off its top came out with 53 open edges and 234 mm³ of extra volume. Expected: a closed solid.

**Why it happened:**
A JSCAD boolean result is full of T-junctions: one polygon's corner lies partway along a neighbour's side. It is
closed only because that corner is exactly on the side. Move one end of the side and not the corner, or the corner
and not the ends, and there is a crack, which the next boolean turns into wrong volume. A test on primitives cannot
see it, because they have no T-junctions.

**Fix / Prevention:**
`src/core/kernel/flush.js` first inserts every corner that lies on a side a move touches into that side, then moves,
and ear-clips any polygon the move left non-planar or concave. Test any vertex-editing pass on a boolean result, not
only on primitives: `flush.spec.js` counts open seams strictly, because `makeWatertight` can hide a crack.

### 2026-12-13 — A finger's drag on a transform-gizmo arm stopped part-way, and every gizmo spec passed

**What happened:**

While testing `TODO/ui-178` with trusted touch, a drag down the Z arm moved a cube 7 mm of the 11 mm dragged. The
release looked ordinary: one `transform.translate`, at the wrong distance. A mouse, and specs that dispatch
`PointerEvent`s at the handle, never showed it.

**Why it happened:**

The gizmo's `<svg>` had no `touch-action`. Chromium took the gesture for a scroll after a few moves and fired
`pointercancel`; `Gizmo.vue` treats cancel like release (`clientX = 0` reads as plenty of travel), so it committed
the preview reached so far. Putting `touch-action: none` on the grab `<line>` / `<polygon>` changes nothing: Chromium
does not read it from a shape inside an `<svg>`. The same trap as the 2026-10-10 entry, on an older handle.

**Fix / Prevention:**

`touch-action: none` on `.tgizmo` itself. It takes no pointer, so only a touch that starts on a handle is affected.
A new SVG drag handle needs it on the `<svg>`, and a spec that drags it with trusted touch and asserts something
**while the finger is still down** (`e2e/show-collisions.e2e.js`).

**Steps taken to resolve:**

Drove the drag with `Input.dispatchTouchEvent` and logged pointer events on `window`: `pointercancel` at about
300 ms, `touchend` a second later.

---

### 2026-12-14 — A spec that counts timer turns fails under load, and takes a later test down with it

**What happened:** under load, `useShareLink.spec.js` failed with `expected 'opening' to be 'incomplete'`, and a later
gist test with `expected 'off' to be 'shown'` (`testing-061`). Delaying `DecompressionStream`'s output by 100 ms failed
19 of its 50 tests, some showing an earlier test's project name.

**Why it happened:** `settle()` waited eight `setTimeout(0)` turns, but `DecompressionStream` finishes off the main
thread, so no number of turns is enough. The abandoned read then went on into the next test. A Pinia action calls
`setActivePinia` with its own store's Pinia, so the old `share.show` made the old stores active, and the new test's
`useGistStore()` returned the previous test's store.

**Fix / Prevention:** wait for the state the test is about (`vi.waitFor`), and let every read a test starts finish
before the test ends. In a run with several failures, read the first one first: later ones can be spill-over. To show
such a race, preload a delayed `DecompressionStream` with `NODE_OPTIONS="--import <file>"`; no repo change is needed.

---

### 2026-12-23 — The overhang filter's inner solve went NaN on a 3D cantilever after 30 to 60 iterations

**What happened:** `lighten_part` (`ai-081`) ran `core-143`'s topology optimisation on a plain 3D cantilever with the overhang filter on, its default. After about 30 to 60 iterations the inner solve went non-finite and the run failed. `core-143`'s own cases never showed it.

**Why it happened:** `createOverhangFilter.apply` (`src/core/analysis/topopt/filters.js`) takes the smooth maximum of a cell's support densities, `sum ** (1 / q)`, and its derivative `sum ** (1 / q - 1) * xi ** (p - 1)`. With p = 40 a support density near 1e-8 gives `xi ** 40` of about 1e-320, a denormal. The sum is then a denormal, `sum ** (1 / q - 1)` overflows to Infinity, and a neighbour of density 0 multiplies it: `Infinity * 0 = NaN`. The guard was `sum > 0`, which a denormal passes.

**Fix / Prevention:** a support sum below `SMAX_MIN_SUM` (1e-280, a support density of about 1e-7) is treated as empty, so the smooth maximum is 0 and the derivative is 0. The result changes by less than 1e-7. The regression test in `filters.spec.js` fails on the old code. When a derivative has `sum ** negative`, guard on a threshold well above the denormal range, not on `> 0`.

**Steps taken to resolve:** traced the first non-finite value in the inner solve back to the filter's derivative array, printed the support sums at that iteration (denormal), and reproduced it with a 3D cantilever in Node.

---

### 2026-12-25 — `openEdgesOf` reads 0 and the exported file still has open or four-way edges

**What happened:** overlapping parts whose repaired solid counted 0 open edges wrote an STL or 3MF with an edge
met by four triangles, and in one case with a whole cap face missing (`core-159`).

**Why it happened:** `openEdgesOf` walks the polygons. The file is made later, by the serializer, which does two
more things. It splits a quad along a diagonal, which can lie on a side that already exists, so that side then
carries four triangles. And JSCAD's `generalize` snaps first (`snapPolygons`), which sums unit corner normals to
decide whether a polygon has any area; on a six-corner cap with corners in a line the sum can cancel to exactly
0, and the face is dropped.

**Fix / Prevention:** check the triangles that are written, not the polygons: serialise the solid (or take
`generalize({ snap: true, triangulate: true })`), weld the corners, and count directed edges that are not matched
exactly once by their reverse. `src/core/kernel/watertightOverlaps.spec.js` does this. `makeWatertight`'s
`turnQuads` turns a quad's diagonal where it would land on a side.

**Update (`core-160`):** the dropped face is repaired and visible now. `splitVanishingFaces` triangulates such a
face with its own corners, and `openEdgesOf` skips a face the serializer would leave out, so its sides read
open. The quad-diagonal half was left for `core-161`.

**Update (`core-161`):** `openEdgesOf` now counts the sides of the triangles the file holds, cut as the serializer
cuts them, so a quad's diagonal on an existing side reads as open. One thing to know about order when a side is still
open: a pass that closes narrow gaps (`closeLeftoverLoops`) must run before any pass that moves corners
(`cleanFlatFaces`), or be retried first. A gap 1.16 weld tolerances wide was widened to 48 by the cleanup, out of the
closing pass's reach. To find such a case, snapshot the open sides after each pass and see which one makes them grow.

**Update (`core-163`):** closing a gap by inserting a corner can put four faces on a side about one weld long, so
`releasePinchedEdges` must run after the closing pass even when the second cleanup changes nothing, and an endpoint
clearance belongs only where a new side is made (a join of a folded strip makes none).

**Steps taken to resolve:** generated 2,500 random groups with a fixed seed, checked the written triangles, reduced
the failing groups to the parts that matter and traced which step left the edge.

---

### 2026-12-25 — A face with corners along a straight side has a wrong `poly3.plane` and area

**What happened:** four faults in one day, all on faces that keep a corner part way along a straight side, which
`makeWatertight` leaves behind. A cap face was missing from an STL (`core-160`), Print pieces laid a turned, holed
part on the wrong face (`core-162`), the measure tool read 1712 mm2 of surface for 1839 (`core-164`), and a union,
subtract or bisect after an Offset of a turned part returned a solid with holes in it (`core-166`).

**Why it happened:** `poly3.plane` and `poly3.measureArea` add or use one unit normal per corner. At a corner within
rounding of a straight side that normal points anywhere, so the sum can be far off (planes up to 14 mm off the face's
own corners) or cancel to nothing. JSCAD's booleans split by the plane. An axis-aligned part is right by luck (its
rounding noise is zero) until it is turned, because a transform computes the planes again.

**Fix / Prevention:** for a normal or an area, use `newellOf` (`src/core/kernel/watertight.js`), which sums the whole
outline. Never hand such a face to a boolean: cut it into triangles of its own corners first
(`cutUnsteadyFaces` in `offset.js`). Setting `polygon.plane` is not enough, since the next transform recomputes it.
A test of a face-producing op should turn the part before and after the op, not only build it square to the axes.

**Which case fails depends on the JavaScript engine.** The rounding noise comes out differently in Node, Chromium and
WebKit: the same old records gave 36 open edges in Node and none in either browser for a subtract, while a bisect
broke in all of them. The app also builds a small cylinder with fewer sides (20 at 8 mm) than the kernel's default of
32, so compare volumes at the same segment count. A clean drive in one engine does not clear a case.

**Steps taken to resolve:** compared each polygon's `poly3.plane` with its own corners, then gave the faces the
outline's plane before the failing subtract, which gave no open edges and exactly the control volume.

---

### 2026-12-25 — An outcome that changes with the size of the load: try powers of two first

**What happened:** **Lighten** cut 10 pockets from a block at 222 N and gave a mesh at 100 N (`core-167`), though a
linear analysis lays out the same shape at any load. The search started with fixed constants and bisection bounds in
the optimiser. None of them was the cause.

**Why it happened:** rounding, amplified. 100 N and 1 N rounded differently in the last place, so the starting solves
differed by about 1 part in 10¹², and by step 100 the pocket layouts differed by about 1 in 100.

**Fix / Prevention:** to test that something is proportional to the load, run it at powers of two first (1, 2, 1024 N).
Those change only the exponent, so a proportional calculation matches bit for bit. If they match and 100 N does not,
the cause is rounding, not a constant. Here the loads are now divided by their largest component and rounded to a
multiple of 2⁻³² before anything is solved (`core/analysis/topopt/unitLoads.js`), and the figures multiplied back.
That makes proportional loads identical; it does not make the optimiser less sensitive to other small differences, such
as another engine or a slightly different shape.

**Steps taken to resolve:** compared densities and pocket outlines iteration by iteration, at several loads, in Node.

### 2026-12-26 — The same code gives another shape in another browser: `**`, `tanh`, `log`, `hypot` and `cbrt` are not fixed

**What happened:** **Lighten** cut 10 pockets from a block in Chromium and 8 in Firefox, from the same code on the same
machine (`core-169`). Node gave a third layout.

**Why it happened:** ECMAScript calls `**`, `Math.pow`, `Math.tanh`, `Math.exp`, `Math.log`, `Math.hypot`, `Math.cbrt`
and the trigonometric functions "implementation-approximated", and V8, SpiderMonkey and JavaScriptCore differ in the last
digit. IEEE 754 fixes only `+`, `-`, `*`, `/` and `Math.sqrt`. An optimiser that feeds each step into the next grew the
last digit into different pockets in 200 steps.

**Fix / Prevention:** anything iterated, whose result must match between engines, takes those functions from
`core/analysis/topopt/sameMaths.js` and nothing from `Math` but `sqrt`, `abs`, `min`, `max` and the roundings
(`sameMaths.spec.js` reads the loop's files and fails on one). It does not make an iteration less sensitive to a real
difference in its input; a load turned by 1e-9 can still give another layout. To find such a difference, run one problem in
all engines and compare the exact doubles (`bench/lighten-engines.mjs`); to test without three engines, stub the `Math`
functions to answer one step in the last digit away (`cuts.spec.js`).

### 2026-12-26 — Two browsers driving one preview server's live bridge get each other's calls

**What happened:** three engines were driven at once over MCP against one `vite preview` built with `VITE_LIVE_BRIDGE=1`,
and calls made for one browser were answered by another's tab.

**Why it happened:** the bridge has one endpoint, and one connected tab takes the calls. Nothing ties an MCP client to a
tab.

**Fix / Prevention:** one preview server, on its own port, for each browser driven at the same time. Do not pick 4190:
Node's `fetch` refuses it ("bad port").

### 2026-12-26 — Claude Code drops a long MCP call although the server sends SSE keep-alives

**What happened:** a tool call held 90 s on the local web host failed at 60 s with *The operation timed out*, and one
held 6 minutes on a 2025-11-25 session failed at 300 s with *sent no response or progress for 300s* (`ai-091`, Claude
Code 2.1.358).

**Why it happened:** two limits. A request must start answering within 60 s, and on 2026-07-28 both SDKs (the
TypeScript one and `rmcp`) hold the response headers until the handler emits its first message. After that, a call may
be silent for 5 minutes, and an SSE comment (`: keepalive`) does not count.

**Fix / Prevention:** send `notifications/progress` on the call's `progressToken`, well inside 60 s apart (both hosts:
every 30 s). To test a client's limit, hold a call on a throwaway server and drive it with `claude -p --mcp-config
<file> --strict-mcp-config`; `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT` shortens the idle one. A unit test sees only what the
host sends, not what a client counts.

### 2026-12-26 — A bisection that misses its target by a little: something is arriving all at once

**What happened:** **Lighten** refused parts as "no set of straight pockets comes out at this mass" when the nearest
volume it reached was 0.25 to 2 % off (`core-170`). The level was being bisected, and no level gave the volume asked.

**Why it happened:** the volume is not continuous in the level. An outline under 5.76 mm² is not cut
(`MIN_POCKET_MM2`), so a new pocket appears already that big, about 2 % of a 30 × 15 × 15 mm block.

**Fix / Prevention:** where a searched quantity has a threshold inside it, hold the set that passed the threshold and
search again (here: only the pockets there were at the last level that left too much). Widening the tolerance was
measured and rejected (`docs/decisions/3d-print-analysis.md`, "The volume that steps past the target").

**Steps taken to resolve:** traced 16 layouts level by level in Node; every step wider than the window was a new pocket.

### 2026-12-26 — Neighbouring row lists do not mean shared row lists, and sorted columns hide it

**What happened:** the first version of the block factor in `linalg/ldl.js` (`perf-015`) passed its specs and matched
the old code bit for bit on every captured Lighten step, yet solved some small systems wrongly, by up to 8e-4.

**Why it happened:** columns of L that share a row list are stored as windows into one array, each starting one entry
after the last, so the code took "the next column's list starts one entry later" to mean "shared". A column with a
single row also has its list just before the next column's, shared or not. When a column of the input lists its row
numbers out of order, the walk up the elimination tree can visit two such columns one after the other, and the pair was
processed as one block.

**Fix / Prevention:** a column joins the block only if it is also the parent's child (`parent[stop - 1] === stop`). When
a faster version of a numeric routine must give the same bits, fuzz it against the old one on random small systems,
**once with each column's entries sorted and once shuffled**: real meshes and hand-made matrices tend to come sorted.

**Steps taken to resolve:** ran the old and new factors on 120,000 shuffled random systems and compared every solve bit
for bit (1,339 differed before the fix, none after), then reduced a failing one to the six unknowns in `ldl.spec.js`.

### 2026-12-26 — A boolean can spoil a flat face while merging it, before any repair runs

**What happened:** splitting a 64-slice lofted wing across its span left one piece with 10 open edges
(`core-177`), and Export refused it. A 4.2 × 14 mm strip of the cut face was covered twice, once by a face
pointing the wrong way, so it added up to nothing (1,088 mm² of 1,147). On screen the face looked whole.

**Why it happened:** `@jscad/modeling` 2.13.0 merges the fragments of each flat face after a boolean
(`retessellate`), and that sweep loses parts of them: one side of its walk can stop moving, or drop a corner
that bends the outline by a fraction of a degree. It happens before `makeWatertight` runs, which cannot put
a lost area back.

**Fix / Prevention:** when a boolean's result is open along a flat face, compare that face's **signed** area
(each polygon's, with its sign) before and after `retessellate`, on the booleans' `*Geom3Sub` result. A
screenshot and an unsigned total both mislead. Every boolean the kernel runs on solids uses the corrected
sweep in `src/core/kernel/retessellate.js` (`core-190`): import `union`, `subtract` and `intersect` from there,
never `modeling.booleans` (`booleans.spec.js` fails on a file that does).

**Steps taken to resolve:** compared each cut face's area with the true section before and after the merge,
traced the sweep height by height to the step that lost it, then cut 200 wings before and after.

### 2026-12-27 — A refusal whose advice could not work

**What happened:** Lighten refused four cases with "raise the target so the material joins up" and "hold it more
firmly". None of those could help: on that bed the loaded end hangs over nothing, so no printable shape joins it to the
held face at any target (`core-174`).

**Why it happened:** the refusal described the symptom the optimiser saw (two pieces, or a solve that did not converge),
not the constraint that caused it.

**Fix / Prevention:** before telling a person what to change, check that the change can work. Here `printableCells`
gives the largest set of cells printable that way up, and what it does not join, no design does. The check runs after
the run has failed, not before it: run first, it would refuse some parts that land today, because the smooth overhang
filter lets a little through.

### 2026-12-27 — A side shared by four faces in an STL the kernel counted as closed

**What happened:** one piece of a split wing wrote a side that four triangles used. `openEdgesOf` read 0 (`core-189`).
The filed cause, a needle face and its exact reverse, was wrong: there was one needle.

**Why it happened:** the "reverse" was the end of the five-cornered face beside it, a strip about 0.9 of the snap width
wide that the needle lay folded back on. `joinFlattenedFaces` skipped the needle because that neighbour already had its
middle corner. The serializer then dropped the needle, and its own T-junction pass put the corner into the neighbour a
second time. The polygons balance, so a count over polygons cannot see it.

**Fix / Prevention:** join anyway, then cut the result at the repeated corner (`splitAtRepeatedCorners`), so a side
walked out and straight back cancels. When an STL and the kernel's count disagree, count the written triangles, side by
side, once each way.

### 2026-12-27 — `expansions.offset` misplaces a corner in the middle of a straight edge

**What happened:** Fillet and Chamfer refused plain plates with a hole ("slices do not correspond ... please report
it") after they were turned and moved (`core-206`). Unmoved, the same plate worked.

**Why it happened:** the section of the body kept corners in the middle of straight edges, left by the boolean's cuts.
`offset` finds an inset corner by crossing the two moved sides. At such a corner the sides are one line but for
rounding (a bend of 1e-13 rad), so the crossing lands anywhere along it: up to 0.34 mm out on a 20 mm plate, or the
corner is dropped. Position noise was not the cause, and a looser match would have hidden a wrong ring.

**Fix / Prevention:** drop straight corners from a section before offsetting it (`dropStraightCorners` in
`src/core/kernel/fillet.js`, within 0.000001 mm of the neighbours' line).

**Steps taken to resolve:** compared each inset ring's corners with the mitred corners worked out by hand, contour by
contour. Every real corner agreed to 3e-14 mm; only the leftovers missed.

---

### 2026-12-28 — A 3 × 2 grid read box by box "had three rows": the panel scrolled between the reads

**What happened:** `ui-208`'s spec sometimes read three or four distinct button tops on `chromium-phone` where the
strength chooser's grid has two (`testing-082`). It passed alone every time.

**Why it happened:** the grid never wrapped. Focusing **Load** as the form appeared scrolled the panel 18 px, and
`useAnswerInView` put it back two animation frames later. Six `boundingBox()` calls in a row could straddle that jump.
`ui-234` (`focus({ preventScroll: true })`) removed the jump after the last sighting.

**Fix / Prevention:** when a check compares the positions of several elements, read them all in one `evaluate`
(`locator.evaluateAll`), never one `boundingBox()` each. To find what moved, record the rectangle and `scrollTop`
every `requestAnimationFrame` from before the click, and print only the frames that changed.

**Steps taken to resolve:**

1. 300 repeats with 28 workers and 100 at 8× CPU throttle showed no movement on the current code.
2. Matched the three sightings' dates against the log: all were before `ui-234` landed.
3. Put the old `focus()` call back for one run: 38 of 100 probe reads saw the jump, and the spec failed 13 of 200.
