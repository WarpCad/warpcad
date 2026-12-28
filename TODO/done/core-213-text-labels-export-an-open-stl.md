---
title: Text labels, the default one included, export an open STL with no message
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-207)
depends: []
status: done
---

## What shipped (2026-12-28)

Every label tried is now a closed solid. **Two causes.** A stroke that crosses itself (`8`, `&`, `@`, `^`, `{`) is
thickened into an outline that crosses itself, and JSCAD caps it as if it were simple ("8" alone: 38 open edges). And
the 3D union of sound strokes leaves bad sides at some bends (`a` at size 12: 6). **Fix:** each stroke is thickened
flat (`expand`), the area they cover together is found on a whole-number grid (new `src/core/kernel/region.js`) and
extruded once, capped by the kernel's triangulator. The rejected routes are in
[`docs/decisions/geometry-kernel.md`](../../docs/decisions/geometry-kernel.md), "Text labels".

**The volumes below are wrong.** 210.6 mm3 for "8" (size 10) and 653.3 mm3 for "208" (size 12) are the area of the
faulty caps, sampled. The strokes cover 189.4 and 609.3 mm3, so "8" was 26 % too big, not 13 %. The Testing bullet
"within 0.5 % of the sampled 210.6 mm3" is met against 189.4.

Measured: `8`, `@`, `Label`, `208` at size 10 had 54, 72, 32 and 51 bad sides, now 0; volume error +25.7, +6.7, +5.0
and +9.7 %, now 0. 4,860 labels (sizes 4 to 50, strokes 0.6 to 3, heights 0.4 to 10): 0 open, worst volume error
0.31 %. About 70,800 random labels: 0 open. "Label" builds in 0.6 ms (was 2.8).

**What a saved project sees:** labels redraw with the new shape, volume and weight; same body, kind and name. The
bounding box is unchanged. The visible outline changes only for `8` (it now has its two holes) and `^` (a stray spur
gone). `,` `6` `9` `;` `e` report up to 17 % less volume, because overlaps were counted twice.

**Driven** (production build; laptop 1440 x 900 Chromium and phone 390 x 844 WebKit): default Text placed; `8`, `208`,
`WarpCad 2.8` and the dotted punctuation typed and exported, 0 bad sides in every STL; Print pieces accepts a label; an
`8` engraved into a 40 x 20 x 2 mm plate exports closed and Print pieces accepts it; a project of labels written in
Node opens. No slicer or other program opened a file.

**Limits:** a 0.5 mm Fillet or Chamfer on `!`, `?`, `i`, `j` is still refused. The dots stay hollow diamonds (`Q340`)
and Stroke width stays half the drawn width (`Q339`). `boolean.union` of overlapping stroke prisms can still come
out open (`TODO/NOTICED.md`, with `core-190`). Export was left as it was: no label tried is open, and `docs/export.md`
needed no correction.

## Problem

Some Text labels are not closed solids, and **File ▾ → Export…** writes them without a word. The default label,
"Label" at size 10, stroke width 1.5 and height 2, is one: drag **Text** in, export, and the STL has 32 bad sides.
The same was true before `core-207`. **Print pieces** on the same body refuses: `Cannot export "Text 1": it is not
watertight (32 open edges), so a slicer may fill or drop part of it — repair it first`. No slicer was run.

`docs/export.md` says every exported file is closed; that is not true of these labels.

## Reproduction

In the built app, laptop 1440 x 900, Chromium, 2026-12-27: drag **Text** from the Library into the view, set the
**Text** field (and **Size** where given), then **File ▾ → Export…** with STL, and count the file's sides.

| Text | Size | Walked once | Walked twice the same way | Used by more than two faces | Volume in the file / of the strokes |
|---|---|---|---|---|---|
| `Label` (as placed) | 10 | 26 | 5 | 1 | 593.0 mm3 / not measured |
| `8` | 10 | 54 | 0 | 0 | 238.2 / 210.6 mm3 (13 % over) |
| `208` | 12 | 53 | 0 | 1 | 674.6 / 653.3 mm3 |

The volume of the strokes was sampled on a 0.01 mm grid: a point counts when it is inside any one stroke. The same
sampling agrees with the kernel within 0.1 % on the closed labels `1`, `O`, `B` and `WarpCad`. Export's only message
is `Exported text-1.stl — N triangles`.

In Node, `openEdgesOf(makeWatertight(label(...)))` over the 94 printable characters, stroke 1.5:

- size 10: `%` 7, `&` 13, `8` 54, `@` 72, `^` 30, `{` 45, `}` 6; words `Label` 32, `208` 51, `Left` 6, `v2.8` 58;
- size 12: `8` 52, `@` 48, `^` 41, `a` 6, `e` 6; words `208` 54, `v2.8` 52;
- `WarpCad` and `Pi 5` are closed at both sizes.

Unioned onto a 40 x 20 x 2 mm plate (Node), `8` reads 68 and `Label` 45.

## Affected files

- `src/core/kernel/text.js` (`label`: one extrusion per stroke, then `booleans.union`) and `text.spec.js`

## Proposed fix

Find why the union of the strokes comes out open. Two things to try: union the stroke outlines in 2D and extrude once;
or run `text.label` on the booleans `core-177` fixed ([`core-190`](../FIND-core-190-other-booleans-still-use-the-faulty-merge.md)).
[`core-070`](../DEFER-core-070-jscad-v3-outline-walls-and-text-labels.md) (parked, the JSCAD V3 switch) found that V3
closes the default label; `8` was not checked there for closure. Whether Export should also warn about an open body,
as Print pieces does, is part of this task.

## Effort

M

## Interaction model

n/a: the Text tool and the Export panel keep their controls.

## Documentation

`docs/export.md`: correct the "closed" statement only if some labels stay open.

## Testing

- **Unit:** every printable character at sizes 10 and 12, and `Label` and `208`, reads 0 open sides; the volume of `8`
  is within 0.5 % of the sampled 210.6 mm3; a label unioned onto a plate is closed.
- **Acceptance scenarios this could break:** 11.
- **Viewports and engines:** unit only.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
