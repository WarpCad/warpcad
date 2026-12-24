---
title: An Analyse section in the Inspector, starting with Will it tip? (analyse_tipping without the Assistant)
category: ui
kind: feature
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-23 (hand-driven UI for the new analysis tools)
depends: []
status: done
---

**Filed 2026-12-23** from the owner's request "look at all the new mcp tools and create ui for them". Every analysis tool of
the 3D-print batch (`ai-077` to `ai-085`) is reachable only by asking the Assistant, so a person with no API key cannot run any
of them, and one with a key has to phrase a question to get a number the app already knows how to compute. This task builds
the shared shell (an **Analyse** section in the Inspector and one analysis panel over the viewport) and its first analysis,
tipping. `ui-207` to `ui-211` add the others to the same section and panel.

## Goal

A person selects one part and, in the Inspector, taps **Analyse → Will it tip?**. A panel opens over the viewport with the
answer: whether it stands, the tip angle in degrees, the way it goes first, the sideways push (as a share of its weight) that
starts it, the centre of mass height, and the assumptions and what was not checked, word for word as `analyse_tipping` gives
them to the Assistant. **Show on part** marks the edge it tips over. **Tilt it** opens the Tilt test on that edge at the tip
angle, so the see-through copy stands on the point of tipping. Nothing in the project changes.

Done means: the 60 × 60 × 200 mm box of scenario 40 reads **Tips at 16.7°** in the panel with no Assistant connected, at all
three viewports.

## Interaction model

- **Precondition** — exactly one whole body selected (not a drilled-into part, not a past History step being previewed, not
  an inactive body). The section is absent otherwise, the same way the Parts section is absent for a bare solid. A body that is
  not a closed solid still shows the button; the panel then says why it cannot be checked, in `analyse_tipping`'s own sentence.
- **Trigger** — a new **Analyse** section in the Inspector (`src/components/inspector/AnalyseSection.vue`), after the body's
  own sections and above Delete, with one button, **Will it tip?** (`data-testid="inspector-analyse-tipping"`). Later tasks
  add their buttons to this section. No keyboard shortcut. Escape closes the panel.
- **Feedback** — the panel (`src/components/viewport/AnalysisPanel.vue`, title **Will it tip?**) opens at once with the
  verdict line (**Stands**, **Balances** or **Falls**), the numbers (Tip angle, Tips towards, Push to tip, Centre of mass
  height), the tool's `summary` sentence, and two folded lists, **Assumptions** and **Not checked**. **Show on part** frames
  the body and puts `ui-205`'s marker at the middle of the critical edge, labelled `Tips at 16.7°`, caption `Tipping edge`;
  the button then reads **Hide marker**. **Tilt it** (only when the result carries `tilt`) closes the panel and arms the Tilt
  test on that body and edge at the tip angle. While the panel is open an edit that changes the body re-runs it; the old answer
  stays, dimmed, until the new one lands (the Overlap check's rule).
- **Placement** — n/a: read-only, creates no geometry.
- **Selection response** — the Inspector shows the Analyse section for the one selected body; the gizmo is unchanged. The
  panel stays open while that body stays the only one selected. Selecting anything else, selecting nothing, a History
  preview, the sketch editor, or the body leaving the model closes it.
- **Selection count** — exactly 1. With 0 or 2+ the section is not shown, so there is no disabled state to read.
- **Small-screen behavior** — at phone width the panel is a short bottom sheet above the Library tab (the Tilt test panel's
  `BaseSheet` `tier="dock"`), its two lists folded to one line each, and the Inspector sheet folds to its tab as the panel
  opens (`Inspector.vue`'s Tilt test and Overlap watchers). `AppView.vue`'s `navRaised` includes the panel. Tap targets stay
  44 px. At tablet and laptop width the panel sits under the Operations toolbar (`useBelowToolbar`).

## Documentation

- **Page** — `docs/strength-checks.md`, section "Will it tip over?", a new subsection **Without the Assistant** before the
  Assistant example. A short line in `docs/selection-and-inspector.md` names the
  Analyse section and links here.
- **Example** — "Drag a **Cube** into the 3D view and set its **Size** to X `60`, Y `60`, Z `200`. With it selected, scroll
  the Inspector to **Analyse** and tap **Will it tip?**. The panel reads **Stands** and **Tip angle 16.7°**: the centre is
  30 mm in from each edge and 100 mm up, and atan(30 / 100) = 16.7°. Tap **Show on part** to see the edge it goes over first,
  then **Tilt it** to see it standing on that edge. Change Z to `100` and the panel updates to **31°**."
- **Media** — `e2e/docs/strength-checks.docs.js`: shot `docs/screenshots/tipping-panel.png` (laptop) and a short movie
  `docs/media/tipping-panel.gif` (select, Will it tip?, Show on part, Tilt it), both embedded in `docs/strength-checks.md`.

## Affected files

- `src/components/inspector/AnalyseSection.vue` and `.spec.js` (new); `src/components/inspector/Inspector.vue` (mount it;
  fold the sheet when the panel opens)
- `src/stores/analysisPanel.js` and `.spec.js` (new): the session
- `src/components/viewport/AnalysisPanel.vue` and `.spec.js` (new); `src/components/viewport/Viewport.vue` (mount it beside
  `TiltTestPanel`)
- `src/views/AppView.vue` (`navRaised`)
- `src/stores/tiltTest.js` (an `armAt(bodyId, edgeIndex, angleDeg)` that does `arm`, `pick` and `setAngle` in one call)
- `e2e/analysis-panel.e2e.js` (new), `e2e/docs/strength-checks.docs.js`
- `docs/strength-checks.md`, `docs/selection-and-inspector.md`

## Proposed fix

- **One result, two readers.** The store runs the tool's own `run()` from the one registry
  (`createTippingTool().run({ document: toRaw(documentStore.raw) }, { ids: [bodyId] })`), so the panel shows exactly what the
  Assistant is told: the same numbers, the same `summary`, `assumptions` and `notChecked`. The UI adds no tool of its own and
  no second wording. This is a new consumer of `src/ai/tools/`; it is read-only, needs no transport and no `ctx` beyond the
  document, and is framework-free on the tool side. Record it in `docs/decisions/ai-partner.md` as a third reader of the
  registry (not a transport), and in OWNER.md as an assumption to confirm.
- **The store** (`stores/analysisPanel.js`, UI state only, the shape of `stores/overlapCheck.js`): `open(kind, bodyId)`,
  `close()`, `kind` (`'tipping'` now; later tasks add theirs), `status` (`idle | running | done | failed`), `result` (a
  `shallowRef` of the plain result object, never deep-reactive), `error`, `stale`. It watches `documentStore.version` while
  open and re-runs when the body's geometry changed. It closes on the same events as the Overlap check. It never writes the
  document, so it never enters undo, a save or a merge.
- **The panel** is a shell keyed by `kind`: a title, a body slot per kind (`TippingResult.vue` for this task, small enough to
  be a section of the panel if under 30 template lines), the folded Assumptions and Not checked lists, and Done. Later tasks
  add an inputs slot above the result (`ui-207` is the first with inputs).
- **The marker point** is the middle of `result.critical.fromMm`/`toMm` (or `pointMm` for a base of kind `end`), worked out
  by a small pure function in `src/ai/analysisCard.js` (`tippingCardOf`), not in the component.
- **Tilt it.** `analyse_tipping` returns `tilt.edge` as `e<index>-<check>` over `allEdgesOf`, and the Tilt test's edge list is
  the same `featureEdgesOf(bodyPolygonsOf(geometry))` in the same order, so the index is the Tilt test's. `tiltTest.armAt` arms
  the body, picks that index and sets the angle. The Tilt test's `liftingEdge` may flip the edge so a positive angle lifts the
  part; `armAt` takes the absolute tip angle and turns the way that lifts, so the copy goes onto the edge rather than into the
  table. Clamp to the Tilt test's ±45° range (a tip angle above 45° opens it at 45° and says so).
- Main thread is fine: `tippingOf` reads the evaluated mesh (mass properties and a convex hull), not the kernel. Check it stays
  under 16 ms on the bracket fixture; if not, move it to `core/analysis/analysisClient.js`'s worker.
- Colours from the design tokens; dark and light.

## Effort

M (a few hours)

## Testing

- **Unit:** `analysisPanel.spec.js` (opens, runs, closes on each of the Overlap check's events, re-runs on an edit of the
  body and not on an edit of another, never changes `documentStore.version`); `AnalyseSection.spec.js` (absent for 0, 2 or a
  drilled-into part; present for one body); `AnalysisPanel.spec.js` (verdict and numbers with units, folded lists, no Tilt it
  without `tilt`, the tool's sentence for an open mesh); `analysisCard.spec.js` (`tippingCardOf`: the edge midpoint, an `end`
  base, `toBeCloseTo` at 1e-6 mm); `tiltTest.spec.js` (`armAt` lifts rather than sinks for both edge directions, clamps at 45°).
- **E2E spec:** `e2e/analysis-panel.e2e.js`, at `/`, no Assistant key: place a cube, size it 60 × 60 × 200, select it,
  Analyse → Will it tip? shows **Stands** and 16.7°; Show on part shows the marker; Tilt it opens the Tilt test with the panel
  angle 16.7; back, change Z to 100 and the panel reads 31.0° (atan(30/50) = 30.96°); select nothing and the panel closes; the
  document version and undo stack are unchanged throughout.
- **Viewports:** all three reference viewports with a snapshot at each (the panel is a bottom sheet on a phone).
- **Engines:** all three (a viewport overlay and the Tilt test's WebGL copy).
- **Acceptance scenarios this could break:** 1 (bodies stay visible under the panel and marker), 6 (the section is absent for
  a drilled-into part), 7 (touch-only navigation with the panel open), 40 (add a *hand-driven* variant: the same box through
  the Inspector gives the same 16.7°).
- **Closed findings re-run:** `ui-177` (the Tilt test's edge tap, slider and Done, after `armAt` is added) and `ui-205` (the
  marker hides on an edit and on the next turn; the Assistant card's Show on part still works with the panel's marker
  stores shared).

## As built (2026-12-23)

- **Entry.** `src/components/inspector/AnalyseSection.vue`, mounted in `Inspector.vue` above Delete for one whole body
  (absent for a drilled-into part, and for 0 or 2+ selected, since the Inspector shows one body). **Will it tip?** toggles:
  pressed again it closes the panel.
- **Session.** `src/stores/analysisPanel.js` runs `createTippingTool().run({ document }, { ids })`; a quick tool settles at
  once, a promise (for `ui-209`'s long reads) is awaited. Live on an edit of that body only; closes on any other selection,
  a History preview, the sketch editor, the body leaving, and the Tilt test starting. Opening it cancels a Tilt test, so the
  two never share the view. `tiltIt()` parses `tilt.edge` (`e<index>-…`) and calls the new `tiltTest.armAt`.
- **Panel.** `src/components/viewport/AnalysisPanel.vue`, a dock `BaseSheet` with the Tilt test panel's placement. Its title
  row carries a **?** to a new Help topic, `tipping` (`src/help/topics.js`, recorded in `docs/help-slugs.json`). Testids are
  prefixed `analysis-panel-…` because the Assistant's card already uses `analysis-show-on-part`.
- **Card.** `tippingCardOf` in `src/ai/analysisCard.js`: the verdict, Tip angle, Tips, Push to tip, Centre of mass height,
  the marker at the critical edge's midpoint with the edge drawn (`pathsMm`), label `Tips at 16.7°`. **Changed from the plan:**
  the tool's `summary` is shown less its agent-only sentence (the `describe_body` edge id and `capture_view`), which means
  nothing to a person; every other sentence, the assumptions and the not-checked list are word for word.
- **Phone, found by the e2e run.** Docked above the Library tab alone (the plan's wording), the panel covered the Inspector's
  tab, so the part could not be edited while it was open. It now docks above both tabs
  (`--layout-inspector-tab-height` moved to the root in `src/styles/semantic.css`, since the sheet teleports to `<body>`), and
  because the dock layer sits above the Inspector sheet, the panel **steps aside while the Inspector sheet is open** at phone
  width (`analysisPanel.covered`, set by `Inspector.vue`) and comes back when it folds.
- **Tests.** Unit: `analysisPanel.spec.js` (9), `AnalyseSection.spec.js` (3), `AnalysisPanel.spec.js` (5),
  `analysisCard.spec.js` (5 new), `tiltTest.spec.js` (3 new for `armAt`). E2E: `e2e/analysis-panel.e2e.js` (2 tests), green on
  all nine engine × viewport projects before landing, snapshots in `test-results/analysis-panel-snapshots/`.
- **Docs.** `docs/strength-checks.md` "Will it tip over?" split into **Without the Assistant** and **With the Assistant**;
  `docs/selection-and-inspector.md` names the Analyse section; `docs/decisions/ai-partner.md` records the third reader of the
  registry. Media from the new `e2e/docs/analysis-panel.docs.js` (own spec, so `strength-checks.docs.js`'s movie hash is
  untouched): `tipping-panel.png` and `tipping-panel.gif`, light and dark; fixture `e2e/docs/fixtures/tower.ndjson`.
- **Landing fix.** The first landing run's unit stage caught a style-guard violation (`src/styles/guard.spec.js`,
  `style-error-line`): the panel's error sentence drew its own danger colour. It is now `display/ErrorLine.vue`.
- **Not done here:** extra weights (a weighted base) stay with the Assistant (OWNER.md Q297).

**Decided 2026-12-24 (owner, /owner), Q296:** Keep the analyses in the Inspector's Analyse section, not on the Operations toolbar.

**Decided 2026-12-24 (owner, /owner), Q297:** The panels keep calling each tool's own `run()`, with the smaller set of inputs; the rest stays with the Assistant.

**Decided 2026-12-24 (owner, /owner), Q298:** `analyse_frame` stays with the Assistant; no frame editor is filed.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
