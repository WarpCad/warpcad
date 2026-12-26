---
title: The checking-fit Section picture no longer matches, and skips the stills after it
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while doing ui-224)
depends: []
status: open
---

## Problem

`npm run docs:screenshots -- e2e/docs/checking-fit.docs.js` fails on `checking-fit-section.png`: 51 pixels differ on
`docs-laptop`, the same with `ui-224`'s source changes stashed. The file runs in series, so the stills after it are
skipped. `core-169`'s landing saw it fail once under load and pass alone.

## Affected files

- `e2e/docs/checking-fit.docs.js`, `docs/screenshots/checking-fit-section*.png`

## Proposed fix

Look at the diff image and find the commit that changed it. Regenerate the picture if the change was meant; otherwise
fix the cause.

## Effort

S

## Testing

- **E2E spec:** the docs still itself, green three runs in a row.
- **Viewports and engines:** the docs projects.
- **Acceptance scenarios this could break:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
