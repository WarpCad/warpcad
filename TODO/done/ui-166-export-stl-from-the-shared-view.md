---
title: Export STLs from the view-only screen of a shared link, choosing parts and resolution
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-02 from the owner's request
depends: []
status: done
---

**Shipped 2026-12-02** as proposed, with these differences. **All in one file** keeps the name `warpcad-scene.stl`
(Q164). `runPrintPiecesExport` and the new `runPartsExport` share one worker helper. File names inside the zip are
capped at 80 characters before `.stl`. The WebKit native select needed its own rendering switched off to reach 44 px.
One STL was sliced here with CuraEngine; a real iPhone is OWNER.md I22.

## Goal

Owner, 2026-12-02: someone opens a gist in WarpCad and gets the view-only screen. They want to look at the model and
**export an STL at print resolution**, and **pick individual parts**. A gist's STLs sit at the bottom of its GitHub
page, where people miss them.

Today the Shared view (`SharedView.vue`) offers only **Make my own copy to edit** and **Save a copy of the file**. To get
an STL, a visitor has to make an editable copy, which may replace their own project, and then find **File ▾ → Export…**.

Done means a visitor opens the link, taps **Export STL…**, ticks parts, taps **Export** and gets the file or a zip. They
need no account and no copy, and nothing on their device changes. It works for `#/gist/…` and `#/share/v1/…` links.

## Interaction model

- **Precondition**: the Shared view is `ready` and the project has at least one 3D body. Otherwise the button is
  disabled, with *Nothing to export* beside it. The owner's own link gets the button too.
- **Trigger**: **Export STL…** (`shared-export-open`), between the main button and **Save a copy of the file**. It opens
  a sheet (`shared-export`):
  - **Parts**: one checkbox row per body, by name, plus **All** / **None**. Bodies the author hid with the eye start
    unticked and say *hidden in the view*. Every other body starts ticked.
  - **Resolution**: *Same as design*, Draft, Normal, Fine, **Print**. Starts on **Print**.
  - **Files**, shown only when there is a choice:
    - **One file per part (.zip)**: the default with two or more ticked.
    - **All in one file**: offered with two or more ticked.
    - **Print pieces, laid flat (.zip)**: offered when a ticked body has more than one visible named part (a split body).
  - A line saying what will be written, such as *Exports 3 parts as closet-fan-duct-stl.zip*, then **Export**
    (`shared-export-commit`) and **Cancel**.
- **Feedback**:
  - When some but not all parts are ticked, the ticked ones light up in the 3D view. The highlight clears on close.
  - A slow export shows *Exporting…* and *Writing …* (the `PENDING_AFTER_MS` rule). **Cancel** really stops it.
  - On success the sheet closes and `share.status` says *Exported bottom.stl — 12,480 triangles*.
  - A refusal names the part, in a `role="alert"`. The sheet stays open and nothing downloads.
  - If the model will not rebuild at the chosen resolution, the message says to try *Same as design*.
- **Placement**: n/a. **Selection response**: none. Tapping the model still selects nothing (`io-016`).
- **Selection count**: one or more ticked. With none, **Export** is disabled and says *Tick a part to export*.
- **Small-screen behavior**: a bottom sheet at 390 px with a scrolling parts list, a pinned **Export** button, 44 px
  targets and part of the model still visible. From 641 px it is a card. The main button stays in the thumb zone.

## Documentation

- **Page**: `docs/sharing.md`. Add **Download parts to 3D print** under *If someone sent you a WarpCad link*, change
  *There are two buttons* to three, and mention it in the gist section. Link to it from `docs/export.md`. Add a
  `shared-export` topic to `src/help/topics.js` for the sheet's **?**.
- **Example**: "Open the link. Tap **Export STL…**. Tap **None**, then tick **Bottom section**. Leave **Resolution** on
  **Print**. Tap **Export**. Your browser downloads `bottom-section.stl`. To get every part, tap **All** and leave
  **Files** on **One file per part (.zip)**."
- Say that sizes are in millimetres, and that parts keep the direction they face in the model, so the author's
  **About** text may say how to turn them.
- **Media**: `e2e/docs/shared-view.docs.js` adds `shared-export.png` and retakes `shared-view.png`, which gains the
  button. Both are embedded in `docs/sharing.md`.

## Affected files

- `src/stores/sharedExport.js` and `.spec.js` (new)
- `src/components/layout/SharedExportSheet.vue` and `.spec.js` (new)
- `src/components/layout/SharedView.vue`, `src/stores/share.js`
- `src/core/exportJob.js`, `src/core/exportClient.js`, `src/core/export.worker.js` (and specs)
- `src/help/topics.js`, `docs/sharing.md`, `docs/export.md`, `docs/decisions/share-link.md`
- `e2e/share-link.e2e.js`, `e2e/gist-share.e2e.js`, `e2e/docs/shared-view.docs.js`, `TODO/ACCEPTANCE.md`

## Proposed fix

1. **Do not reuse `stores/exportDialog.js`.** It reads the live document, and in the Shared view that is the
   *visitor's own project*. Reusing it would export the wrong model. It also refuses while `timeline.previewing`, which
   is always true here. Write `stores/sharedExport.js`, and share the parts that are not tied to a document:
   `runExport`, `cancelExport`, `refoldRequestOf`, `saveBytes`, `PENDING_AFTER_MS`.
2. **Reach the shared project.** `stores/share.js` gets a `document()` accessor that returns the plain throwaway
   document, or `null`. Never make it reactive. `sharedExport` imports `share`, not the other way round (`ui-109`), and
   closes and cancels when `share.phase` leaves `ready` or `share.revision` changes.
3. **Rows** come from `timeline.previewBodies`, which already follows the shared project. Use `isBodyDrawn`
   (`src/core/visibility.js`) for the starting ticks. This differs on purpose from **File ▾ → Export…**, which includes
   bodies hidden with the eye: a visitor should not print the author's fan reference model.
4. **Highlight** with `hoverHighlight.setHoverMany`, which also follows the previewed scene.
5. **Resolution.** Pass a `refold` only when the choice differs from the shared document's own resolution. The choice
   lives in memory only: nothing goes to settings or IndexedDB ("opening never writes").
6. **Separate files.** Add a worker mode that takes bodies or a `refold` and returns one STL per body in a zip
   (`createZip`). Refold once for all parts. Name files with `slugifyName`, add `-2` for repeats, and name the zip
   `<project>-stl.zip`. Keep the no-worker fallback and the refusal rule. An empty ticked body refuses the whole export.
7. **Print pieces at a resolution.** `runPrintPiecesJob` has no `refold` today, so it ignores resolution. Let it take
   one. **File ▾ → Export… → Print pieces** stays as it is.
8. **Names are untrusted**: they arrived in a link. Render them as text only, and slug every file name.
9. Record the sheet, and why hidden bodies start unticked, in `docs/decisions/share-link.md`.

Out of scope: OBJ and glTF here; tapping parts in the 3D view; picking one part inside a grouped body (Print pieces
covers split bodies); turning parts to their print direction in the other two modes; using the author's staged STL list.

## Effort

M

## Testing

1. **Unit**
   - `sharedExport.spec.js`: starting ticks with a hidden body; All / None; nothing ticked; which **Files** choices
     show; Print sends a `refold`, *Same as design* does not; cancel, and leaving the view mid-export, download nothing;
     a refusal keeps the sheet open; settings are unchanged. **With a different project in the live document, the
     exported bodies are the shared ones.**
   - `exportJob.spec.js` / `exportClient.spec.js`: one STL per body; repeated names; a name such as `../../x`; an empty
     body refused by name; one refold for many parts; Print pieces with a `refold`; the fallback. A Ø40 cylinder at Print
     has more triangles than at Normal, its bounding box is 40 mm (`toBeCloseTo`, 3 digits), and it has no open edges.
   - `SharedExportSheet.spec.js` and `SharedView.spec.js`: labels, focus in and out, Esc, alert, own link, *Nothing to
     export*, and a name containing HTML shown as text.
2. **E2E**, from `/`, in `e2e/share-link.e2e.js`, opening the link in a fresh context:
   - Cube and Cylinder: export only the Cylinder at Print; parse the STL; its triangle count beats *Same as design*.
   - Both as one file each: the zip holds two closed STLs with the right names. Both in one file: one STL.
   - A hidden body starts unticked and is not in the file. A split body offers **Print pieces**.
   - A context with its own saved project: the file holds the shared model, and the autosave record is byte-identical.
   - Cancel a slow export: nothing downloads.
   - One case in `e2e/gist-share.e2e.js`, against the fake gist API, including the owner's own link.
   - **All three engines and viewports** (WebGL, worker, download, touch), by the rotating pair, with a snapshot of the
     sheet at each viewport. Measure 44 px targets and no horizontal scroll. Include a 30-part project at 390 px.
3. **`TODO/ACCEPTANCE.md`**: add an export step to scenario 29, and change its step 3 expectation, which allows only
   the main button. Re-drive 11, 29 and 30. Open one exported STL in a slicer, or log that check in `TODO/OWNER.md`.
4. **Closed findings to re-run**: `io-016` (opening never writes, taps select nothing), `ui-091` (About popup),
   `perf-001` (export stays in the worker), `core-035` and `core-053` (re-fold), `io-039` (empty body), `io-007` (Print
   pieces), `ui-109` (no import cycle).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
