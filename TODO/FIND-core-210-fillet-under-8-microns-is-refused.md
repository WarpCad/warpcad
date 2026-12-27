---
title: A Fillet with a radius under 0.008 mm is refused with "slices do not correspond"
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-188). Parked 2026-12-27 (filing bar): a radius under 0.008 mm, which nobody types
depends: [core-188]
status: deferred
---

## Problem

Measured 2026-12-27 on a plain 20 mm cube: a Fillet on Top with a radius of 0.001 to 0.007 mm is refused with *the
rim profile's slices do not correspond … please report it with the project file*. 0.008 mm is accepted, and Chamfer is
accepted at every one of them. Nobody types such a radius on purpose, but the text asks for a bug report.

## Affected files

- `src/core/kernel/fillet.js`

## Proposed fix

The first insets of a 32-slice profile are under a millionth of a millimetre here. Skip or merge insets the
correspondence check cannot tell apart, or refuse a radius that small in plain words.

## Testing

- **Unit:** a 0.004 mm Fillet on a cube is accepted, or refused with one plain sentence.
- **E2E spec:** none; no control changes.
- **Acceptance scenarios this could break:** 9.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
