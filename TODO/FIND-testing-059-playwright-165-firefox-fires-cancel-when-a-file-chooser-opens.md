---
title: Take Playwright 1.65 once its Firefox file chooser no longer drops the picked file
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from a dependency update
depends: []
status: open
---

## Problem

`@playwright/test` is held at 1.64.1. With 1.65.2 (Firefox 159.0) the full matrix failed 134 Firefox tests and no
Chromium or WebKit e2e test: a file input fires `cancel`, with no files, as soon as the chooser opens, then `input` and
`change` after `setFiles`. `openWithInput` (`src/storage/fileSystem.js`) treats `cancel` as a dismissed dialog and
removes the input, so nothing loads. A bare page showed the same order on 2026-12-05. With 1.64.1 and every other
package updated, `e2e/save-load-ui.e2e.js` passed 35 of 35 on `firefox-laptop`. Not checked: whether desktop Firefox 159
does the same without automation. The same run also had 25 documentation stills 51 to 85 px over under Chromium 159,
and a few Firefox picture differences.

## Affected files

- `package.json`, `package-lock.json`, `src/storage/fileSystem.js`, `docs/screenshots/`

## Proposed fix

First find out whether a desktop Firefox 159 fires `cancel` on open. If it does, this is a product bug for real users:
fix `openWithInput` and the other file inputs. If it does not, check for a newer Playwright or an upstream report, and
take it when the early `cancel` is gone. Then compare and re-record the documentation stills the new Chromium moves.

## Effort

M

## Testing

`npm run test:e2e:full` and `npm run docs:screenshots` pass on the newer Playwright, on all three engines. Acceptance
scenario 10 (save and reload) is driven if `src/storage/` changes.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
