---
title: A record's own `segments` has no upper bound, so a 110-byte project exhausts memory
category: core
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-20).** `requireSegments` in the registry: a whole number from 4 to 256 at all eight sites (no
> saved fixture or docs example carries more). The proposal's premise that an unbuildable record already loads as a
> broken row was wrong: it refuses the whole load. So `loadEntries` now folds a log holding an out-of-range `segments`
> tolerantly and flags the rows that cannot build (that row and the ones built on it) as left broken; a local edit is
> still refused outright. A rolled-back such row is flagged, and Roll forward is refused with the reason, as for any
> broken tail row. Two floors moved up to 4: `profile.circle` accepted 3 and `modify.filletRim` 1 to 3 before.
> A value that reaches the kernel only through a variable binding or a user part's own definition still refuses the load.
>
> **Sweep of the other count-like parameters.** Missing a ceiling, filed as `core-132`: a sketch's helical
> `extrusion.turns` (1,000 turns builds in Node; the slices grow linearly) and the length of `text.label`'s `text`
> (read from the code, not measured). Capped already: revolve `segments` and helical `segmentsPerTurn` (1,024), loft
> `resolution` (clamped to 256), `twistSteps` and lead twists (step ceiling or vertex budget), thread turns (vertex
> budget), repeat targets (64), gear, rack and worm teeth and starts, sketch slices, outlines, points and polygon sides.
>
> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`MAX_SEGMENTS = 256` (`tessellation.js:42`) caps only the count the app chooses. A record's own `params.segments` goes
straight to JSCAD at eight sites (`params.segments ?? segmentsFor(…)`), checked only for a lower bound ("segments must
be four or more"). `parseProject` accepts any number.

- **Attacker:** anyone who sends a project: a file, a gist, a share link, a merged copy, a library part file.
  **Entry point:** the project loads. **Impact:** the tab freezes or dies from memory. Denial of service only, no data
  exposed. File → Open, Merge, autosave restore and hosted Load fold on the main thread by decision; the shared view's
  worker (`core-123`) has a time limit, not a memory limit, and 20 s is ample to allocate past it.

Confirmed 2026-12-18 in Node (scratch scripts, not committed):

- `primitive.cylinder { segments: 200000 }` builds 600,000 polygons in about 130 ms; `primitive.sphere { segments: 700 }`
  builds 245,000.
- A one-record project with `segments: 50000000` passes `parseProject` with no warning.
- `segments: 3000000` on a cylinder aborts Node ("heap out of memory") in about half a second under a 200 MB heap;
  `profile.circle { segments: 5e6 }` and `primitive.sphere { segments: 4000 }` do the same at 300 MB.

The agent path is already closed: the `create` tool refuses `segments` as an unknown field. Not driven: how each
browser reports a worker or tab that runs out of memory. Related, not part of this task: autosave restore has no
crash-loop guard, so a project that kills the tab is restored on the next launch.

## Affected files

- `src/core/kernel/registry.js:1715`, `:1727`, `:1756`, `:1840`, `:1862`, `:1899`, `:1946`, `:2401`
- `src/core/kernel/tessellation.js:42`
- `src/core/project.js` (`parseProject`, if the refusal should be at load rather than at build)

## Proposed fix

One `requireSegments(value, op)` in the registry: a whole number from 4 to a hard ceiling, used at all eight sites.
Use `MAX_SEGMENTS` (256) unless a saved fixture or a docs example carries more; if one does, 1,024. A record over the
ceiling becomes a broken row with the reason, as any other refused parameter does, so the rest of the project opens.
While there, sweep the registry's other count-like parameters (pattern counts, slices, text length) for the same
missing ceiling and list what is found in the retirement note.

## Effort

S

## Testing

- Unit: `registry.spec.js`: each of the eight ops refuses `segments` of 257 (or the chosen ceiling plus one), `1e9`,
  `NaN`, `Infinity`, a fraction and a negative; accepts 4 and the ceiling. `project.spec.js` or `document.spec.js`: a
  project with one such record loads with that row broken and the others built. Degenerate: `segments` absent.
- No UI: Interaction model and Documentation do not apply. Chromium only does not apply (no e2e).
- **Acceptance scenarios:** 8, 10. **Closed findings to re-run:** `core-035`, `core-123` (its heavy-link spec).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
