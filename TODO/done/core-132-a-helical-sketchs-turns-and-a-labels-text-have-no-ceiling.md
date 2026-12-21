---
title: A helical sketch's `turns` and a label's `text` have no upper bound
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-20 from `core-128`
depends: []
status: done
---

> **What shipped (2026-12-21).** Two ceilings, each checked where the value is read and, for a loaded project, flagged so
> the row opens broken as `core-128`'s `segments` does (`loadEntries` in `src/core/document.js`; a local edit is refused
> outright). A helical sketch's `turns` times `segmentsPerTurn` is at most `MAX_HELICAL_SLICES` = 20,000 slices
> (`src/sketch/profile.js`; a saved fixture or docs example uses 96 at most, 20,000 builds in about a tenth of a second,
> and cost is linear in slices). A label's `text` is at most `MAX_LABEL_CHARS` = 256 characters (`src/core/kernel/text.js`;
> measured 2026-12-21: about 3.5 ms a character, 256 builds in about a second, saved labels are a few characters).
> Both messages say what to do (reduce the turns or segments per turn; shorten the label or split it). Zero and negative
> turns stay refused with their own message. No UI change: the refusal appears as the broken row's reason in History
> and as the editor's existing sketch error. No docs page lists limits, so none changed. Scenarios 8, 9 and 10 are covered by
> their e2e specs in the landing run; `core-128`'s repro (a hostile `segments`) still opens with the row broken.

> Filed by `core-128`'s sweep of the registry's count-like parameters.

## Problem

A project is untrusted input, and two values that decide how much geometry is built have no ceiling:

- A sketch's helical `extrusion.turns` is checked only as positive (`src/sketch/profile.js`, `EXTRUSION_PARAM_RULES`).
  The slices built are `turns` times `segmentsPerTurn`. 1,000 turns builds in Node in about 160 ms; the cost grows
  linearly, so a large value exhausts memory.
- `text.label`'s `text` has no length limit (`src/core/kernel/text.js`): every stroke is extruded and then unioned.
  Read from the code, not measured.

Impact: the tab freezes or dies from memory when the project loads. Denial of service only.

## Affected files

- `src/sketch/profile.js`, `src/core/kernel/text.js`, `src/core/kernel/registry.js`

## Proposed fix

A ceiling for each, chosen above any saved fixture and docs example: helical vertices under a budget as
`twistedExtrude` does, and a character limit for a label. A project over a ceiling should open with that row broken,
as `core-128` does for `segments` (`loadEntries` in `src/core/document.js`).

## Effort

S

## Testing

- Unit: each refuses one over its ceiling and accepts the ceiling; a project with such a record loads with that row
  broken. Degenerate: zero and negative stay refused.
- **Acceptance scenarios:** 8, 9, 10. **Closed findings to re-run:** `core-128`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
