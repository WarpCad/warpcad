---
title: Drive the owner checks that need computer use or the iOS Simulator
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from an owner-queue read at the owner's request
depends: []
status: open
---

## Problem

Some `TODO/OWNER.md` checks need a real desktop window, a native prompt or the iOS Simulator's own screen. A
terminal run cannot drive them; a Claude desktop session with computer use can (as `testing-028` does).

## Affected files

- `TODO/OWNER.md`, `TODO/VERIFY.md`
- New `TODO/FIND-…` files for any failure

## Proposed fix

**Held: run in the Claude desktop app with computer use**, with or after `testing-028`.

| Item | Check |
|---|---|
| M1 | The macOS Dock tile and app switcher |
| M7 | Chrome's local-network prompt and the sheet's wording |
| M10 | Desktop Firefox's storage prompt on first save |
| M29 | Slice the thread cut in UltiMaker Cura and look for warnings |
| M30 | Desktop Firefox: no grey band beside the blue move arrow |
| I7, I8, E3, E4, I19 | iOS Simulator: home-screen icon, launch screen, status bar by theme, Help's version line. A Simulator pass is recorded as evidence; an item that names real hardware stays |

Record results as `testing-054` does (a passing row becomes `OK` with date and evidence and its item moves to **Answered**; a failure files a finding; an unsettled item stays with a dated line). OWNER.md I14 to I16 were left unsettled there for want of a click in the native window.

## Effort

M

## Testing

Every item listed is settled, moved or annotated with dated evidence; `npm run roadmap:check` and `npm run spdx` pass.
No acceptance scenario is affected (no product change in this task).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
