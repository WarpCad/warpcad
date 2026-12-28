---
title: Open and restore refuse a whole project when one step can't be built
category: core
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-27 (found while building core-187)
depends: [core-187]
status: done
---

**What shipped** (2026-12-28 UTC). A step this build can't build is **excused** on load, not flagged `leftBroken`:
it is worked out on every load and never written, so the file saved is byte for byte the file opened
(`docs/decisions/document-sync.md`, "As built: `core-204`"). A banner names the steps, History gives the reason, and the
export panels say what the file will be missing. A damaged file (unknown op, missing reference, forked lineage, kernel
crash) is still refused whole. Differences from the proposal: no read-only mode is needed, because nothing is added to
the file; the over-limit load of `core-128` and `core-132` now goes by the same rule. Assumed, and not filed as
questions: the flag is derived rather than stored, and Export is allowed with a warning. Limits: Suppress on an excused
step is refused while a later step changes the same body, and a later step suppressed to get past it can't be turned
back on while it is; a session already in `autosave-unreadable` can't be recovered in the app (only builds since
`core-187` could put one there, and none has been released). The banner, export and Shared view texts, `userReason`,
and the MCP and export-job specs were written after the code, not test-first.

## Problem

`loadEntries` (`src/core/document.js`) refuses the whole load when any step can't be built. A change to a kernel
check therefore stops files that open today: `core-187` refuses a Fillet or Chamfer on a leaning, twisted or bulging
wall that used to build (wrongly).

Driven 2026-12-27 on production builds, a project made with the earlier build (a Loft with its top shifted 3 mm, then
a 3 mm Chamfer) and then the new build:

- **File ▾ → Open** says `Couldn't open old.ndjson: Step 2 (Chamfer Loft) can't be built: modify.chamferRim: …` and
  leaves the screen alone.
- **Reload** (autosave restore) starts empty: `Couldn't restore your last session (…) — the unreadable copy was kept`.
  The copy goes to IndexedDB `warpcad` → `projects` → `autosave-unreadable`. Nothing in the app reads that key, it is
  one slot (the next failed restore overwrites it), and the file text in it is refused by Open too.
- On a phone both show only a red dot in the header; the words are in the File menu. A laptop header cuts them off
  after `Step 2 (Chamfer`.
- Getting the project back means editing the file by hand: remove the failing step's line, everything built on it,
  and the last (`project-state`) line. Removing only the step's line is refused (`pos names … not a record`).
- The message carries the raw kernel prefix `modify.chamferRim:`.

## Affected files

- `src/core/document.js` (`loadEntries`: `tolerateAll`, `flagTolerated`; `foldActive`)
- `src/stores/persistence.js` (`loadText`, restore), `src/stores/document.js`, `src/stores/hosted.js`
- `src/core/sharedBuild.js` (shared and gist links), `src/core/exportJob.js`, `src/stores/merge.js`
- `mcp/projectFile.js`
- `docs/fillet-chamfer.md` ("Older projects") and `docs/save-load.md`

## Proposed fix

Load the project with the failing step, and what builds on it, marked **broken**, as a missing part, an unusable
binding (`core-050`) or an over-limit `segments` (`core-128`) already do. Today `tolerateAll` is used by the impact
check (`src/core/dependents.js`), and with `flagTolerated` by the over-limit load and by merge. A safe version has to
settle:

- **Never lose the step.** Save, autosave, Push and Download copy must write it back with its params, flagged
  `leftBroken`, and a build without the flag must still read the file.
- **Say so.** A persistent message naming the steps, the broken row shown in History with a way to repair or delete
  it. Consider whether the project opens read-only until the user has seen it, so autosave does not at once make the
  flag part of their file.
- **Every entry point:** File Open, restore, disk Reload, hosted Load, gist and snippet links and the Shared view,
  MCP's project file (which re-reads on every call and writes back), export re-fold, merge.
- **What stays refused:** an unreadable or newer-format file, an unknown op (`sketch-001`).
- Strip the `modify.…:` prefix from the sentence shown.

`TODO/OWNER.md` Q336 asked whether this had to land before the next release; it has.

## Testing

- **Unit:** a file with a step that can't be built loads with that row and its dependents broken; save round-trips it.
- **E2E spec:** `e2e/save-load-ui.e2e.js` (Open and reload), all three engines.
- **Acceptance scenarios this could break:** 8, 10.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
