---
title: Correct two source comments about the thread tables and Touchscreen 2
category: docs
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed by testing-055
depends: []
status: done
---

Shipped 2026-12-13 as proposed, comments only. The new `thread-pitches.js` comment also says that ISO 261 lists further
fine pitches the table leaves out (recorded by `testing-055`), and that ISO 262 has not been read.

## Problem

Two comments are wrong or out of date after `testing-055` (2026-12-05):

- `thread-pitches.js` says the pitches were checked against Wikipedia only and that ISO 261 and ASME B1.1 were not consulted.
  Every pitch in it has since been checked against ISO 261:1998 Table 2
  (<https://cdn.standards.iteh.ai/samples/4165/ec50482690954e82931c52fdce3bc8bb/ISO-261-1998.pdf>) and NBS Handbook H28
  (1969) Part I, Table 2.7 (<https://nvlpubs.nist.gov/nistpubs/Legacy/hb/nbshandbook28-1969p1.pdf>), with no mismatch.
  ASME B1.1 itself has still not been read.
- `raspberrypi.touchScreen2.js` and the note in `registry.js` call the part "the HyperPixel 4 rectangular display", copying
  V1's doc comment. Its dimensions are those of Raspberry Pi's 5-inch Touch Display 2
  (<https://pip-assets.raspberrypi.com/categories/1083-raspberry-pi-touch-display-2/documents/RP-010430-MM-3-touch-display-2-5-inch-product-brief.pdf>).

## Affected files

- `src/core/kernel/tables/thread-pitches.js` (module comment)
- `src/core/kernel/recipes/raspberrypi.touchScreen2.js` (module comment), `src/core/kernel/registry.js` (the screen row's note)

## Proposed fix

Reword both comments with the sources above. No label, number or behaviour changes: the dropdown keeps **Touchscreen 2**.

## Effort

S

## Testing

None beyond the existing unit suite and `npm run typecheck` (comments only). **Acceptance**: none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
