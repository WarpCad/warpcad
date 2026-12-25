---
title: Export a 3MF that keeps each part's colour, for multicolour 3D printing
category: io
kind: feature
priority: medium
model: opus
milestone: none — Findings table, outside the milestone plan (filed 2026-12-24 at the owner's request)
depends: []
status: done
---

> **What shipped (2026-12-25).** 3MF is the fourth Export format, as proposed, with the three open questions taking their
> recommendations (OWNER.md Q308 to Q310) and no new dependency. **One line of the Goal is not met yet:** the file has not
> been opened in any multicolour slicer. What the slicers should do with it was read from their source
> (`docs/decisions/persistence-export.md`), not tried; the check is OWNER.md **M50**, and the two-colour print is **X20**.
> Follow-ups: `io-067` (OrcaSlicer filament assignment and part names, held on M50), `core-159` (rare open edges),
> `io-068` (compressing large 3MF files).

> Filed 2026-12-24. Owner: "add 3mf export so that I can export an object and maintain its colors to print in a
> multicolor 3d printer."

## Goal

**In user terms:** choose **3MF** in **File ▾ → Export…**, open the file in the slicer of a multicolour printer, and find
each differently coloured part as its own piece, in its colour, already in position, ready to be given a filament.

**What exists today (read from the code, 2026-12-24).** Export writes STL, OBJ and glTF; 3MF is import only
(`src/io/meshFormats/threeMf.js`, `io-024`, and its colours, `io-027`). No export carries a model's colours: glTF paints
everything one theme colour (`src/render/export.js`). Two things stand in the way besides the missing writer:

1. **Parts are fused.** `solidsForExport` calls `exportSolidsOf` (`src/core/kernel/group.js`), which unions a group's visible
   parts into one solid unless they are marked separate. The boundary between a red part and a white one is gone.
2. **The user's colours never reach the worker.** `PackedBody` is `{ id, name, geometry }`. A group's recipe `colors` cross,
   but `Body.colorOverrides`, which holds what the Inspector's Color control sets, does not.

Done means:

- One selected body, several, or the whole scene export as one `.3mf`, in millimetres, with the scope rules of the other formats.
- Every part has the colour the viewport paints it, by `paintColorOf` (`src/core/colorOverride.js`): the part's own override,
  then the whole body's, then the recipe's.
- Within a body, visible parts of the same colour are one closed solid. Parts of different colours are separate closed
  solids that share no volume, under one parent object, so the slicer keeps them assembled.
- Holes are cut from every part, hidden parts stay out, and the **Resolution** override works, as for STL.
- STL, OBJ and glTF files do not change.
- The file has been opened in at least one multicolour slicer, and what that slicer does with the colours is written down.

**Not in this task:** face painting, more than one colour within a single solid, per-printer filament profiles, 3MF in Print
pieces, the shared view or gists.

## Interaction model

- **Precondition** — the same as the other formats: at least one 3D body, and History not previewing a past step.
- **Trigger** — a fourth choice, **3MF**, in the Format radio group of the Export popover (**File ▾ → Export…**). The
  popover lists `EXPORT_FORMATS`' keys, so the new entry appears there. STL stays the default; the choice is remembered.
- **Feedback** — with 3MF chosen, a line says how many colours the file will have, for example `2 colours, each a separate
  part`. With one colour it says so, and that parts are coloured in the Inspector. The status line afterwards reads as
  for the other formats: `Exported sign.3mf — 1,234 triangles`.
- **Placement** — n/a (no geometry is created).
- **Selection response** — unchanged: the scope follows the selection, and a drilled-in part exports its whole body.
- **Selection count** — none required; 0 selected is the whole scene, as today.
- **Small-screen behavior** — the same popover, with one more row at tap size. Check it still fits at 390×844 without
  hiding the **Export** button.

## Documentation

- **Page** — `docs/export.md`: 3MF in the formats table (and "The three formats" renamed), plus a section **Print in more
  than one colour**. Add a short pointer in `docs/3d-printing.md`. Correct the "export STL, OBJ and glTF" lists in
  `docs/features.md`, `docs/README.md` and `docs/getting-started.md` where they appear.
- **Example** — 1. Drag a **Cube** into the 3D view, then a **Cylinder** onto its top face. 2. Select both and **Group** them.
  3. Click the cylinder until only it is selected, and set its **Color** to red; set the cube's to white. 4. **File ▾ →
  Export…**, choose **3MF**, read `2 colours, each a separate part`, press **Export**. 5. Open the file in your slicer and give
  each part a filament. The page must also say that **Union** and **Subtract** make one solid with one colour, so parts to
  print in different colours are kept in a **Group**.
- **Media** — one still in `e2e/docs/export.docs.js`: the popover with 3MF chosen and the colour line showing, embedded in
  `docs/export.md`. Generated with `npm run docs:media`.

## Open questions (take the recommendation and log it if no answer comes)

1. **Where two parts of different colours overlap, which keeps the shared volume?** Recommend the **later** part in part
   order: an inlay or lettering added to a base should cut into the base. One solid per colour with the overlap left in
   both is not an option, since slicers resolve that differently.
2. **What colour does a part with none get?** Recommend one fixed neutral grey, not the theme's body colour, so the same
   model exports the same file in light and dark.
3. **Opacity?** Recommend writing every colour opaque. See-through is a viewing aid here, and a filament choice in print.

## Affected files

- `src/io/meshFormats/threeMfWrite.js` (new: solids and colours to 3MF bytes) and its spec
- `src/core/export.js` (`EXPORT_FORMATS`, `ExportFormat`, a colour-aware sibling of `solidsForExport`)
- `src/core/kernel/group.js` (a sibling of `exportSolidsOf` that returns shells per colour; `exportSolidsOf` itself unchanged)
- `src/core/kernel/transport.js`, `src/core/exportClient.js`, `src/core/exportJob.js` (colour overrides to the worker)
- `src/stores/exportDialog.js`, `src/components/storage/ExportPopover.vue` (the colour line; the `'stl' | 'obj' | 'glb'` cast)
- `docs/decisions/persistence-export.md` (the writer decision), `docs/export.md`, `docs/3d-printing.md`, `e2e/docs/export.docs.js`

## Proposed fix

1. **Check slicers first.** Hand-make a two-colour 3MF each way, with core-spec `basematerials` and with the materials
   extension's `m:colorgroup`, and record what Bambu Studio, OrcaSlicer and PrusaSlicer do with each: colours kept, parts kept
   separate, or neither. None of this has been tried here (`docs/decisions/mesh-import.md` says so for Bambu and Orca), so do not
   assume the colours are read. Separate parts are the fallback that lets a person assign filaments by hand. If a slicer needs
   its own metadata to preassign filaments, record what it needs and file that separately. What cannot be driven on this Mac
   goes to `TODO/OWNER.md`.
2. **Carry the colours.** Add optional `colorOverrides` to `PackedBody`; the re-fold path already gets them from
   `document.bodies()`. Resolve every part through `paintColorOf`, on the worker side, never with a second copy of the rule.
3. **Split by colour.** For a body, bucket the visible parts by resolved colour. One bucket: use today's `exportSolidsOf`
   result unchanged. Several: combine each bucket with the holes cut, subtract the buckets that win the overlap (question
   1), and drop a bucket left empty. Then run `makeWatertight` on each. Only boxes that overlap need the subtraction. Parts marked
   `separateParts` or in `clearSets` are already clear of each other and stay separate shells.
4. **Write it.** A 3MF is a zip of `[Content_Types].xml`, `_rels/.rels` and `3D/3dmodel.model`. `createZip` (`src/core/zip.js`)
   writes the zip and `../step23mf/src/threemf.js` already writes `basematerials` and nested objects, so start from its layout.
   Share vertices by exact coordinate, write `unit="millimeter"`, and XML-escape names, which are untrusted. `createZip` stores
   without compressing: measure a dense model and add deflate (`CompressionStream`) only if the size calls for it.
5. **Decide the dependency in writing.** Recommend hand-rolling, as the reader did. `docs/decisions/persistence-export.md` needs
   the comparison and rejection table, with `@jscad/3mf-serializer`'s health and colour support checked at that time.

## Effort

L. The writer is small; splitting overlapping parts by colour and keeping each piece closed is the work.

## Testing

- **Unit, writer:** the output read back by `parseThreeMf` gives the same parts, names, colours and sizes (coordinates within
  1e-6 mm). A name with `<`, `&` or quotes. Same input, same bytes.
- **Unit, colour split:** 0 open edges on every shell. The shells' volumes add up to the STL solid's volume within 0.1 %, for two
  overlapping cubes, two that share a face, and a cylinder sunk into a box. Degenerate cases: one part wholly inside another (the
  loser is hollowed, or dropped if nothing is left), identical parts in two colours, a hole through both colours, hidden parts, a
  bare solid, and an empty body, refused by name as today.
- **Unit, colours:** part override, whole-body override, recipe colour and no colour each arrive through both the packed and the
  re-fold path. A renamed part keeps its colour.
- **Regression:** STL and OBJ bytes for a coloured group are identical before and after this task.
- **E2E:** extend `e2e/export-ui.e2e.js` (navigates to `/`) with the documented example: group, colour one part, choose 3MF, read
  the colour line, export, then parse the download and check two objects and two colours. A second case at another Resolution.
  All **three viewports** with a snapshot at each, because the popover grows a row, and all **three engines** (kernel worker).
- **Acceptance scenarios that could break:** 11 (export opens elsewhere), 13 (recolour) and 31 (3MF import; import the exported
  file back). Re-drive them.
- **Closed findings re-run:** `io-004` (open edges), `core-088` and `core-089` (gear sets, now as 3MF too), `io-039` (empty
  Subtract result), `io-027` (3MF colours on import).
- **Owner check:** one two-colour print on the real printer, filed in `TODO/OWNER.md` with the printer and slicer named there.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
