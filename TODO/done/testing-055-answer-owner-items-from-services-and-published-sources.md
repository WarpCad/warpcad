---
title: Answer the owner items that a service query or a published source settles
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from an owner-queue read at the owner's request
depends: []
status: done
---

**What shipped (2026-12-05).** No product code changed. M21 is answered; M13, M20, K1 and X6 are narrowed in
`TODO/OWNER.md`; Q83, Q85 and Q86 carry the facts and stay open; Q150 lost its pitch-table part, which showed no
mismatch. M13's stack-trace half could not be read (the Sentry project holds no event) and camera v1 has no official
drawing that was found. New questions: Q173 (Pi board hole size), Q174 (camera v3 depth), Q175 (one Sentry test event).
New findings: `core-107`, `core-108`, `core-109`, `core-110`, `docs-046`. `docs/decisions/hosting.md` had one wrong
sentence about Git LFS over-quota behaviour, corrected.

## Problem

Some `TODO/OWNER.md` items ask the owner to look up a fact that an agent can read itself.

## Affected files

- `TODO/OWNER.md`, `TODO/VERIFY.md`
- New `TODO/FIND-…` files for any failure

## Proposed fix

| Item | Route |
|---|---|
| M13 | The Sentry connector: the release named by the latest tagged commit exists, and a recent issue's stack trace shows source file names. Read only |
| K1 | GitHub's published Git LFS billing page; correct `docs/decisions/hosting.md` if the figures differ |
| M20, M21 | Compare the Pi board and camera recipes with Raspberry Pi's published mechanical drawings, dimension by dimension, with tolerances stated |
| X6 (dimensions only) | Compare the phone stand-in's plateau with Apple's published dimensional drawing. The test fit stays with the owner |
| Q83, Q85, Q86 (Q82 closed by `testing-056`) | Check each Pi accessory question against the V1 source and the part's drawing; attach the facts, and close it only where they leave nothing to decide |
| Q150 | Check the thread pitch tables against the ISO and ASME values from a primary or two independent sources; fix or file any mismatch. The clearance and form choices stay open |

If the Sentry connector is not available to the run, leave M13 and say so. Put no personal or project data in a web
query.

## Effort

M

## Testing

Every item listed is settled, moved or annotated with dated evidence; `npm run roadmap:check` and `npm run spdx` pass.
No acceptance scenario is affected (no product change in this task).

## Comparison record (2026-12-05)

Model figures were measured on the kernel's own output (`evaluateOp`, bounding box of each named part). Drawing
figures are dimension labels read on the rendered sheet; nothing was scaled off a drawing. **Tolerances:** a hole centre
passes within ±0.25 mm; any other dimensioned position, size or height within ±0.5 mm. Heights are above the board top.

Sheets, all under <https://datasheets.raspberrypi.com/>: `rpi/raspberry-pi-b-plus-mechanical-drawing.pdf`,
`rpi3/raspberry-pi-3-b-mechanical-drawing.pdf`, `rpi3/raspberry-pi-3-b-plus-mechanical-drawing.pdf`,
`rpi4/raspberry-pi-4-mechanical-drawing.pdf`, `rpi5/raspberry-pi-5-mechanical-drawing.pdf` (marked approximate),
`camera/camera-module-2-mechanical-drawing.pdf`, `camera/camera-module-3-standard-mechanical-drawing.pdf`,
`hq-camera/hq-camera-cs-mechanical-drawing.pdf`. Not found: a Pi 2 B sheet (`rpi2/…2-b-mechanical-drawing.pdf` is a
404; model 2 was compared with the B+ sheet) and a camera v1 sheet.

### Pi boards (M21)

| Dimension | Drawing | Model | Sheet | Result |
|---|---|---|---|---|
| Board, corner radius | 85 x 56, R3 (no radius on 5) | 85 x 56, R3 | all | pass |
| Mounting hole centres | 58 x 49, 3.5 in | same | all | pass |
| Mounting hole diameter | 2.75 ± 0.05; ⌀2.7 on 4 and 5 | 3.25 | all | +0.50 / +0.55, V1's explicit value: Q173 |
| Ethernet centre y | 10.25 / 45.75 / 10.2 | same | 2-3 / 4 / 5 | pass |
| USB centres y | 29, 47 / 9, 27 / 29.1, 47 | same | 2-3 / 4 / 5 | pass |
| Micro-USB x; HDMI x; AV x | 10.6; 32; 53.5 | same | B+, 3B, 3B+ | pass |
| Camera connector x, y | 45 (32 + 13), 11.5 | 45, 11.2 | B+, 3B, 3B+ | pass (0.3) |
| Display connector y (x on 4) | 28 (x 4) | 28 (x 3.5 on 2-3, 4 on 4) | B+, 3B, 3B+, 4 | pass; x not dimensioned on 2-3 |
| USB-C x, micro-HDMI x | 11.2, 26, 39.5 / 11.2, 25.8, 39.2 | same | 4 / 5 | pass |
| Camera x, y; AV x | 46.5, 11.5; 54 | 46.5, 11.2; 54 | 4 | pass (0.3) |
| GPIO centre | 29 from first hole, on the hole line | 32.5, 52.5 | all | pass |
| LEDs (model 3) | x 1.1, y 7.9 and 11.5 | same | 3B | pass |
| Power button y, status LED y | 18.4, 13.3 | same | 5 | pass |
| Fan holes | ⌀3, 6 in from the nearest mounting hole | (3.5, 9.5), (61.5, 46.5), 3.25 | 5 | pass |
| Ethernet and USB overhang | 3 | 3 (ethernet, USB) | 5 | pass |
| Height: ethernet | 13.5 | 13.475; 13.83 on 4 | B+, 3B, 3B+, 4 | pass |
| Height: USB | 16.0 | 15.84; 15.73 on 4 | B+, 3B, 3B+, 4 | pass |
| Height: GPIO; ribbon sockets | 8.5; 5.5 | 8.72; 5.7 | B+, 3B, 3B+, 4 | pass |
| Height: AV | 6 | 5.8 | B+, 3B, 3B+, 4 | pass |
| Height: HDMI (2-3) | 6.5 | 7.4 | B+, 3B, 3B+ | **fail, +0.9: `core-109`** |
| Height: USB-C, micro-HDMI | 3.2, 3.0 | 3.2, 3.0 | 4 | pass |

Not compared, because the sheet gives no figure: connector footprints and edge overhangs on the B+, 3 and 4; LEDs on
the B+ and 4; micro-SD; board thickness; the Pi 5's SoC, camera and PCIe connectors, and its side-view heights (the
sheet does not say which part each belongs to).

### Cameras (M20)

| Camera | Dimension | Drawing | Model | Result |
|---|---|---|---|---|
| v2 | board, corners, holes | 23.862 x 25, R2, 4 x ⌀2.2 at 2 and 14.5 / 2 and 23 | same | pass |
| v2 | sensor size and centre | 8.5 x 8.5 at (14.4, 12.5); 14.4 is 23.862 − 9.462 | 8.5 x 8.5 at (14.5, 12.5) | pass (0.1) |
| v2 | lens connector, ribbon | centre (4.7, 13.8); one block here from x 2.7 to 10.7, y 13.8 | covers it | pass |
| v2 | display connector | 5.5 x 20.8 at the edge, centred 12.5 | same | pass |
| v3 | board, holes | 23.862 x 25 x 1.12, ⌀2.2 as v2 | same | pass |
| v3 | sensor footprint and centre | 10.8 x 10.8 at (14.4, 12.5) | 10.8 x 10.8 at (14.5, 12.5) | pass (0.1) |
| v3 | lens ribbon | 7.3 x 8.9 | 7.3 x 8.9, within 0.1 of place | pass |
| v3 | display connector | 5.71 x 19.61 x 2.75 | same | pass |
| v3 | lens diameter | ⌀5.75 | 8.1 | **fail: `core-108`** |
| v3 | lens front to ribbon back | 11.3 | 12.675 | **fail: `core-108`, Q174** |
| HQ | board | 38 x 38 x 1.4 | 38 x 38 x 1.1 | pass (0.3) |
| HQ | lens mount ring | ⌀36, ⌀30.75, 10.35 | ⌀36, ⌀30.75, 10.2 | pass |
| HQ | sensor width | 8.5 | 8.5 | pass |
| HQ | tripod base depth, post width | 7.62, 13.97 | 7.62, 14 | pass |
| HQ | ribbon connector | 5.71 x 2.75 | 5.5 x 2.45 | pass (0.3) |
| HQ | hole centre from edge | 4 (30 apart) | 4.375 (29.25 apart) | **fail: `core-107`** |
| HQ | hole diameter | ⌀2.5 | 3.25 | **fail, +0.75: `core-107`** |

`arducam-hq` was not compared (no maker's drawing read).

### Other items

M13, K1, X6, Q83, Q85, Q86 and Q150 carry their evidence and source URLs in `TODO/OWNER.md`. The pitch comparison was
run as a script of the app's table against values transcribed from the rendered standard pages: 34 metric sizes (34
coarse, 40 fine values) and 20 Unified sizes (39 threads-per-inch values), no mismatch. ISO 261 lists further fine
pitches that the app does not offer (for M30 to M48 one coarser than the app's `fine`); the app cites the shorter ISO 262
list, so that is not counted as a mismatch, and ISO 262 itself was not read.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
