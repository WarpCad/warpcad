---
title: Point a person who picks a STEP file to step23mf
category: io
kind: finding
priority: medium
model: sonnet
depends: []
status: done
---

**Shipped 2026-12-04**, as proposed, plus one thing the file assumed already worked: a `.step` or `.stp` **dropped** on the
view never reached the refusal line. `useImageDrop` sent anything but `.stl` and `.3mf` to the Assistant, which with no key
opened the key dialog. The drop now goes to the importer (`useImageDrop.js`, new `useImageDrop.spec.js`). The sentence was
kept at full length: at 390 px it wraps to four lines, 358 x 77 px, with nothing scrolling sideways. With step23mf 1.0.0 the
page's example reads 45 parts, 29,266 triangles, 51.3 x 22.9 x 6.37 mm, and Print pieces writes all 45.

## Problem

Choosing or dropping a `.step` or `.stp` file is refused with *STEP files are not read yet. Export 3MF or STL from your
CAD program* (`STEP_REFUSAL`, `src/io/meshFormats/index.js`). A person who downloaded a vendor's STEP has no CAD program
to export from. `docs/import.md` ("Importing a model with its parts: 3MF") sends them through FreeCAD, which writes no
names, so every part arrives as `Part N`.

`@warpcad/step23mf` is published (1.0.0, MIT, <https://github.com/WarpCad/step23mf>) and keeps names and colours:
`npx @warpcad/step23mf part.step`. On 2026-11-28 its output for the Adafruit Feather HUZZAH STEP read in
`parseMeshFile` as 45 parts including `Board` and `ESP-12E`. The app mentions it only once, in the colours bullet.

Reading STEP in the app stays parked (`io-025`, owner, 2026-11-28).

## Interaction model

- **Precondition**: none.
- **Trigger**: unchanged. **File ▾ → Import model…** with a `.step` or `.stp` file, or dropping one on the view.
- **Feedback**: the existing refusal line (`model-import-error`) now reads *STEP files are not read yet. On a computer
  with Node, convert it with: npx @warpcad/step23mf part.step. Or export 3MF or STL from your CAD program*. Nothing is
  added to the project.
- **Placement**, **Selection response**, **Selection count**: n/a.
- **Small-screen behavior**: same line. At 390 px it must wrap with no horizontal scrolling, and the command must stay
  readable. Shorten the sentence if it covers too much of the view.

## Documentation

- **Page**: `docs/import.md`.
- **Example**: make `step23mf` the main route in the Feather example, and keep FreeCAD as a short alternative.
  1. Download `2821 Adafruit ESP8266 Feather.step` from Adafruit's CAD parts repository.
  2. With Node 20 or newer, run `npx @warpcad/step23mf "2821 Adafruit ESP8266 Feather.step" -o feather.3mf`. It prints
     `wrote feather.3mf (45 part(s), 5 color(s))`.
  3. **File ▾ → Import model…**, choose `feather.3mf`, click to place it.
  4. Click the board, then click the large module: the breadcrumb names it `ESP-12E`.
  Read the triangle count and sizes from the running app before writing them. Update the steps and bullets that name
  `Part 22` or say FreeCAD is needed.
- **Media**: none new. The import pictures come from synthetic fixtures.

## Affected files

- `src/io/meshFormats/index.js` (`STEP_REFUSAL`)
- `src/io/meshFormats/stl.spec.js` (asserts the exact text)
- `e2e/import-3mf.e2e.js` (asserts the exact text)
- `docs/import.md` (the refusal quote, the out-of-scope bullet, the Feather example)

## Proposed fix

Change the one string and the page. No new dependency, no CSP change, no reader.

## Effort

S

## Testing

- Unit: `stl.spec.js` expects the new text for `part.step` and `part.STP`.
- E2E: `e2e/import-3mf.e2e.js` (navigates to `/`) expects the new text, at phone, tablet and laptop. Add an assertion
  at phone width that the page does not scroll sideways while the line shows, with a snapshot per viewport. File picker
  and a status line only, so the default engine rotation is enough.
- Documentation drive: run the command on the real Feather STEP (`~/Downloads/`, never committed), import the result and
  follow the page's example in the running app.
- `TODO/ACCEPTANCE.md`: scenario 31 (3MF import). Its steps use the FreeCAD export and stay valid.
- Closed finding: re-run `io-024`'s STEP refusal (a `.step` chosen through the picker adds nothing).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
