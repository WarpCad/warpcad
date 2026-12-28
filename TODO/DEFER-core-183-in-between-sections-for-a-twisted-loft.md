---
title: Build in-between sections for a twisted pair of slices, so the Loft keeps its width
category: core
kind: feature
priority: low
model: opus
milestone: deferred; the owner kept the narrowing 2026-12-28 (Q319), so not wanted unless asked for again
depends: [core-173]
status: deferred
---

## Goal

A two-slice Loft with a large Twist keeps its width instead of narrowing in the middle, as a Linear extrude's Twist does,
by building sections between the two drawn ones. The owner kept the narrowing on 2026-12-28 (Q319), so this waits until someone asks for it.

## Affected files

- `src/sketch/resample.js`, `src/core/kernel/registry.js`, `docs/sketch-mode.md`

## Testing

- **Unit:** a 20 mm square twisted 90 degrees over 6 mm is within a stated tolerance of 2,400 mm3, closed; untwisted
  Lofts are unchanged.
- **Acceptance scenarios this could break:** 9, 17, 38.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
