---
title: Splitting a 64-slice wing across its span leaves 10 open edges on piece B
category: core
kind: finding
priority: low
model: opus
milestone: none — Findings table, filed 2026-12-26 (found while building core-171)
depends: []
status: open
---

## Problem

Split a 64-slice lofted wing across its span: piece B has 10 open edges. It did before `core-171` too, so it is not the warped-wall change. A slicer may repair it or may not.

## Affected files

- `src/core/kernel/split.js`, `src/core/kernel/watertight.js`

## Proposed fix

Find the open sides after each repair pass (see `TROUBLESHOOTING.md`) and close them.

## Testing

- **Unit:** the built wing split across its span has both pieces closed.
- **Acceptance scenarios this could break:** 17.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
