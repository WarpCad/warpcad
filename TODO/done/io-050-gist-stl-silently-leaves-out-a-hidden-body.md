---
title: Say which hidden bodies a gist's STL files leave out, and let a person include them
category: io
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table
depends: [io-048]
status: done
---

> **Shipped as proposed**, with one addition: STL names are now given over every body, so ticking or hiding one
> never renames another (two bodies called *Leg* with the first hidden give `leg-2.stl`). The sizes are measured for
> every body once, so a tick updates the line without measuring again. **File ▾ → Save to gist** with nothing ticked
> still saves the project (`OWNER.md` Q200). Four Share-sheet docs pictures left stale by `io-048` were retaken.

> Filed 2026-12-11. Owner: "When I exported this gist it did not export the bottom part of the duct. Figure out why and
> write a todo to fix it." The project is the owner's *Closet fan duct Opus* (8 bodies), published 2026-12-11 22:05 UTC
> with **Include STL files** at Print.

## Problem

**Duct 1 was hidden in the view, so it got no STL, and nothing on screen said so.** The geometry is fine.

**Evidence (the published `.warpcad` replayed in Node through `loadProjectText`, `bodyStlExtras` and `exportBodies`, at
the design's Normal resolution, not Print):**

| Body | Hidden | STL planned | Exports on its own |
|---|---|---|---|
| Gasket template (fan ↔ flange) | no | yes | yes |
| NF-F12 reference (do not print) | **yes** | **no** | yes |
| Duct 1 (bottom, vents) | **yes** | **no** | yes: 1,982 triangles, 472 KB |
| Duct 2, Duct 3, Duct 4 (top straight) | no | yes | yes |
| scratch (empty, ignore) | no | yes, then dropped | no: "it has no triangles" |
| Duct 5 (plenum + fan flange) | no | yes | yes |

The five that are planned and can be exported are exactly the five STLs in the gist. The file's `viewHidden` holds
`bool-havgp5-667` (Duct 1) and `sketch-havgp5-499` (the fan). No agent tool changes visibility (nothing in `src/ai/`
refers to it), so the eye in the app is the only control that does this.

**Cause.** `bodyStlExtras` (`src/core/gistExtras.js`) returns early for a body that is not drawn:
`if (!isBodyDrawn(body)) return`. That is `io-048`'s decision ("one STL per visible body"), it is unit-tested, and
`docs/sharing.md` documents it. The defect is that the skip leaves no trace:

- `planExtras` (`src/stores/remoteShare.js`) never learns of the hidden body, so it is not in `dropped`. Only a body
  that fails to build gets there.
- `gistStlEstimateLine` counts only planned files: *5 STL files at Print, … Left out (no solid to export): …scratch….stl*.
  It names the body nobody wants and not the one that matters.
- The **Saved to gist** toast (`src/stores/fileMenu.js`) and the Share sheet's result (`ShareGistGroup.vue`,
  `filesWords` and `noteStlResult`) print `dropped`, so they miss it too.
- The gist's README lists all 8 bodies, and its **Files** line lists 5 STLs with no word about the rest.
- **Save to gist** asks nothing after the first save, so a body hidden later drops out of the gist on the next save.
  Because an update removes generated STLs it no longer writes, its earlier STL is deleted as well.

Hiding a part is how a person looks inside a model. It is not a clear "don't print this", and the person who downloads
the gist cannot tell that a piece is missing. The Shared view's **Export STL…** sheet already handles this well
(`src/stores/sharedExport.js`): every part is listed with a checkbox, and a hidden one starts unticked and says
*hidden in the view*.

**Workaround today:** show Duct 1 with its eye, then **File ▾ → Save to gist**.

## Affected files

- `src/core/gistExtras.js` (`bodyStlExtras`, `gistStlEstimateLine`, `normalizeGistStlChoice`)
- `src/stores/gistStlChoice.js` (the remembered choice, `canInclude`, `whyNot`)
- `src/stores/remoteShare.js` (`planExtras`, `buildStagedExtras`, `stlGroupsOf`)
- `src/stores/gistPublish.js` (`withStl`, `stlOutcome`), `src/stores/snippetPublish.js` (same planner)
- `src/components/storage/GistStlOption.vue` (shared by the dialog and the Share sheet)
- `src/stores/fileMenu.js`, `src/stores/snippetMenu.js`, `src/components/layout/ShareGistGroup.vue` (result wording)
- `src/core/gistReadme.js` (the **Files** line)
- `docs/sharing.md`, `e2e/docs/share-gist.docs.js`, `e2e/gist-share.e2e.js`

## Proposed fix

Keep the default (hidden bodies stay out, so the fan reference is not published as a part to print). Make it visible and
let the person change it.

1. **A Parts list in `GistStlOption.vue`**, shown while **Include STL files** is ticked: one checkbox per body, the same
   pattern as the Shared view's sheet. A visible body starts ticked. A hidden one starts unticked and says *hidden in the
   view*. A body with no solid is disabled and says *nothing to export*.
2. **Remember only what the person changed**, per project, beside `includeStl` and `stlQuality` in `localStorage`: a map
   of body id to ticked or unticked. A body with no entry follows its eye. Drop ids that are no longer in the scene. Treat
   the stored value as untrusted and normalize it, as `normalizeGistStlChoice` does now. It never goes in the document.
3. **One planner answers both questions.** `bodyStlExtras` takes the overrides, and the planner also returns the names of
   the bodies left out because they are hidden. Keep these apart from `dropped`, because the reason differs. The estimate,
   the limit check, the publish and the snippet publisher all read that one result.
4. **Name them everywhere the files are named:**
   - estimate line: *Not included (hidden in the view): Duct 1 (bottom, vents), NF-F12 reference (do not print).*
   - result toast and Share sheet row: *(hidden, no STL: Duct 1 (bottom, vents), …)*. This is the only notice on a
     **Save to gist**, which opens no dialog. Cap a long list: three names, then *and N more*.
   - README: a line after **Files**, *No STL for: …*, escaped like the other names. Keep it off the **Files** line, which
     an update parses to decide what to remove.
   - A body the person unticked is their own choice: list it in the README line, not in the warning.
5. `canInclude` becomes "at least one body", since a hidden body can now be ticked. With nothing ticked, the option says
   *Tick a part to include* and publishing is disabled, as the Shared view's sheet does.

Agent-staged STLs (`stage_gist_files`) name their bodies by id and are unchanged.

## Interaction model

- **Precondition** — connected to GitHub, at least one body, **Include STL files** ticked.
- **Trigger** — the **Parts** checkboxes under **Quality**, in **File ▾ → Save as gist…** and the Share sheet's
  **Short link with GitHub** group.
- **Feedback** — the count, the total size and the *Not included* line update on each tick. The result names the STLs
  written and any hidden body left out.
- **Placement** — n/a. **Selection response** — n/a: ticking a part does not select it or change its eye.
- **Selection count** — n/a; at least one ticked part to publish with the option on.
- **Small-screen behavior** — at 390 px the list stacks under **Quality** and scrolls inside the dialog past about five
  rows, so **Save** stays reachable. Rows keep the 44 px tap size; long names wrap.

## Documentation

- **Page** — `docs/sharing.md`, "Include STL files in a gist". Replace "A shape you hid with its eye is left out".
- **Example** — 1. Add a cube and a cylinder. 2. Hide *Cylinder 1* with its eye. 3. **File ▾ → Save as gist…**, name it
  **Part**, tick **Include STL files**. 4. *Cylinder 1* is unticked and says *hidden in the view*. 5. Tick it: the line
  goes from 1 STL file to 2. 6. **Save**, and the gist holds `part_cube-1.stl` and `part_cylinder-1.stl`.
- **Media** — retake `docs/screenshots/gist-stl-option.png` through `e2e/docs/share-gist.docs.js`, with one part hidden.

## Effort

M.

## Testing

- **Unit** (`gistExtras.spec.js`, `gistStlChoice.spec.js`, `useGistPublish.spec.js`, `snippetPublish.spec.js`,
  `gistReadme.spec.js`, and the two component specs):
  - Write first, failing today: a project with a hidden body publishes, and the result names that body.
  - A hidden body ticked gets its STL; a visible one unticked does not. The choice survives a reload.
  - Hiding a body after the first save, then updating: its STL is removed **and** the toast names it.
  - Degenerate cases: every body hidden, nothing ticked, a remembered id that is gone, two bodies with one name, a
    malformed `localStorage` value, a visible body with no solid.
  - Keep the existing case "only visible bodies: one hidden in the view gets no file": it is still the default.
- **E2E** — extend case 21 of `e2e/gist-share.e2e.js` (navigates to `/`, fake gist API): hide one body, read the line,
  save, check it is missing and named, then tick it, save again and check the file arrives. All three viewports with a
  snapshot each, and all three engines (worker, WebGL and persistence).
- **Acceptance scenarios that could break:** 30 (publish a project and open it from a short link). Re-drive it.
- **Closed findings to re-run:** `io-048` (case 21), `io-049` (README first; the update removes old names through the
  **Files** line), `io-040` (case 15, agent-staged STL), `ui-089` (the eye changes the view only).
- **The owner's case:** with several visible bodies, one hidden and one empty, the dialog shows before **Save** is tapped
  which get an STL, which is hidden and which has nothing to export.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
