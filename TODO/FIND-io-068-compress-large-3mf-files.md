---
title: Compress large 3MF files
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table (filed 2026-12-25 by `io-066`)
depends: []
status: open
---

## Problem

`createZip` (`src/core/zip.js`) stores without compressing, so a 3MF of a dense model is large: a 229,452-triangle scan is
16.27 MB as 3MF (11.47 MB as STL) and would be 3.14 MB deflated (measured by `io-066`,
`docs/decisions/persistence-export.md`, "Measured"). The files open fine; they are only bigger than they need to be.

## Affected files

- `src/core/zip.js`, `src/io/meshFormats/threeMfWrite.js`, `src/core/export.js`, `src/core/exportJob.js`

## Proposed fix

Deflate the entries with `CompressionStream('deflate-raw')`, which needs no dependency but makes the export job
asynchronous. Measure the time added on the same scan, and keep the Print pieces zip as it is unless the same change covers
it cleanly.

## Testing

- **Unit:** `readZip` and `parseThreeMf` read the result; the same input gives the same bytes on one engine.
- **E2E:** `export-ui.e2e.js`'s 3MF cases on all three engines.
- **Acceptance scenarios that could break:** 11 and 31.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
