---
title: The two Print pieces stills still show the old file sizes
category: docs
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-21 from the docs-049 run
depends: []
status: done
---

> **What shipped (2026-12-21).** As proposed: only the four stills were re-recorded. The whole-kilobyte wording was
> checked first. The old popover showed one decimal (`2.2 KB`, 1024-byte units); `core-130` moved every size site to
> the one shared wording, which has whole kilobytes, and kept a decimal (`tenths`) only for the Share link. So
> `2 KB` is what the app should say, and no code changed.

> Filed 2026-12-21. The `docs-049` run of `npm run docs:screenshots` had 390 passed, 4 failed, 818 skipped.

## Problem

`print-pieces-popover` and `print-pieces-with-keys` (`e2e/docs/print-prep.docs.js`, `docs-laptop` and
`docs-laptop-dark`) differ from the committed pictures by 1,044 to 1,233 pixels. The pictures read `2.2 KB`; the app
reads `2 KB`. `core-130` (`ed080f7a`) moved the Export popover's piece list onto `formatFileSize`
(`src/core/byteSize.js`: 1000-byte units, whole kilobytes) and re-recorded no still. The change was intended.

## Affected files

- `docs/screenshots/print-pieces-popover*.png`, `print-pieces-with-keys*.png`

## Proposed fix

`npm run docs:screenshots:update -- e2e/docs/print-prep.docs.js`, then look at the four pictures.

## Effort

S

## Testing

- `npm run docs:screenshots` passes.
- **Acceptance scenarios:** none. **Closed findings to re-run:** none.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
