---
title: In the native app a file opened from outside is copied into the projects folder before it is checked
category: io
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-20 (`io-057`).** As proposed, with one difference: Open had no size cap on a picked file and no
> "too large" wording, so this adds one for a file copied in from elsewhere (100 MB, "That file is larger than
> 100 MB"; `Q269`). A file already in the projects folder has no cap. The refusal is shown as an alert
> (`announceRefusal`).

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`openInbound` (`fileMenu.js:318-345`) handles a file handed to the app by the system ("Open in WarpCad", a share
sheet). It calls `importOpenedFile`, which reads the whole file and writes `<name>.warpcad` into Documents
(`native/files.js:394-404`), then reads it back, and only then tries to parse it. So:

- Any `.ndjson` sent to WarpCad leaves a file in the projects folder even when it is not a project (the app is an
  alternate handler for that extension). Open then refuses it by name, and the junk "project" stays in the list.
- There is no size limit before the read; a very large file is read whole into the web view, twice.

- **Platforms:** iOS, iPadOS, macOS (where the shell forwards opened files). **Status:** confirmed in code; low
  severity, no data is lost.

## Affected files

- `src/stores/fileMenu.js:318-345`
- `src/native/files.js:347-349`, `:394-404`

## Proposed fix

Check before copying. Read the opened file once (refuse above the same size cap Open uses for a picked file, with the
existing "too large" wording), parse it as a project, and call `writeProjectFile` only when it parses. A file that is
not a project gets the usual "Couldn't open <name>" notice and leaves nothing behind. Keep one read: hand the text
already read to `requestOpenShared` instead of reading the copy back.

## Effort

S

## Testing

- Unit: `fileMenu.spec.js` over `src/native/__fixtures__/fakeFs.js`: a non-project `.ndjson` writes nothing to Documents
  and announces the refusal; a file over the cap is refused before any read of its body; a real project is copied once
  and opened.
- E2E at `/`: one case in `e2e/native-files.e2e.js` (the faked shell): after a refused inbound file, the project list is
  unchanged. Chromium only across the three viewports (no canvas; storage is the fake).
- No new control: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** 28. **Closed findings to re-run:** `io-036`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
