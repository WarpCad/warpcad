---
title: Use Apple's drawn camera heights for the iPhone 17 Pro stand-in
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed by testing-055
depends: []
status: done
---

**Shipped 2026-12-13.** As proposed for `iphone-17-pro`: a 4.43 mm plateau, with `heightStatus` and `heightSource` on every
plateau. The reading holds: the sheet's extension lines start the 1.88 span at the plateau face, and the 17 Pro Max sheet
labels the same span "camera plateau to rear camera glass". The other iPhone drawings were read and the wording corrected,
but their heights are not applied; that is `core-120`. TechWeave keeps its 4 mm.

## Problem

Apple's iPhone 17 Pro dimensional drawing
(<https://developer.apple.com/download/files/accessories/dimensional-drawings/iphone-17-pro.pdf>, sheet 1, dated 2025-09-09,
read 2026-12-05) gives the body as 150.01 x 71.85 x 8.75 (WarpCad 150.0 x 71.9 x 8.75, agrees) and the back as:

- 2.55 mm from the back plate to the face of the camera plateau;
- a further 1.88 mm to the rear camera glass. Its label reads "back plate to rear camera glass", but its extension lines
  start at the plateau face (the two spans draw in the ratio 2.55 : 1.88), so the glass is 4.43 mm behind the back.

The stand-in's plateau is one block 4 mm deep (`iphone-17-pro` in `phoneModels.js`), marked `estimate`. A pocket cut from it
is 0.43 mm shallower than the lenses, so the bare phone would rest on them. The table's comment and
`docs/hardware-library.md` also say no manufacturer publishes any plateau figure, which is no longer true of the height.
The sheet dimensions **no plateau width or length**; it does place the lenses (⌀16.20 at (14.37, 14.37), (14.37, 33.61) and
(32.36, 23.99) from the top-left of the back; flash ⌀6.80 and sensor ⌀6.65 at x 58.03), all inside the stand-in's
71.9 x 44 block.

## Affected files

- `src/core/kernel/recipes/phoneModels.js` (the `iphone-17-pro` plateau, `ESTIMATE_PLATEAU`, the module comment)
- `src/core/kernel/recipes/kit.phone.js`, `docs/hardware-library.md`

## Proposed fix

Make the `iphone-17-pro` plateau 4.43 mm deep and record the height's source, keeping width, length and corner radius
`estimate`. Leave the legacy `TECHWEAVE_IPHONE_17_PRO` numbers byte for byte. Read Apple's drawings for the other iPhone rows
in the same pass and correct the "no manufacturer publishes" wording.

## Effort

M

## Testing

Unit, tolerance 0.001 mm: the model-path `iphone-17-pro` plateau is 4.43 deep with no case; a record with no model or case
is unchanged. The table spec allows a height `verified` while width and length are `estimate`. **Acceptance**: none unless a
scenario places the Phone row. **Regression surface**: `core-057` (named `body` and `plateau` parts, saved legacy records).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
