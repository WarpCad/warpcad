---
title: Compress large 3MF files
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table (filed 2026-12-25 by `io-066`)
depends: []
status: done
---

## What shipped (2026-12-25)

The 3MF's entries are deflated by a new `createCompressedZip`; `createZip` still stores, so the Print pieces and
one-STL-per-part zips and the Claude Desktop extension are unchanged. On the same 229,452-triangle scan the file went
from 16,266,646 to 3,144,649 bytes and the export from 1,170 to 1,302 ms (median of 3). Writing a 3MF is now
asynchronous: `exportBodies` refuses `3mf` by name, `exportThreeMf` writes it, and `runExportJob` returns a promise,
which also touched `export.worker.js` and `exportClient.js`. Where `CompressionStream` or `deflate-raw` is missing the
entries are stored. `readZip` still reads stored zips only, so the tests read a 3MF with `listZipEntries` and
`readZipEntry`.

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
