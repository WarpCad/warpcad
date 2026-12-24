---
title: Stress analysis by hand advises a cellCount the panel has no control for
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-24 (found landing ui-210)
depends: [ui-210]
status: done
---

**Shipped 2026-12-24**, a little wider than proposed. Three sentences a panel run can show are now worded for a person: the
time-cap advice (*Try a simpler body, or try again with fewer other programs busy.*), the edited-meanwhile refusal (*Press
Run to analyse the body as it is now.*) and the solvers' "use larger cells", which is left off. Lighten's own
edited-meanwhile refusal named `lighten_part` and its solver refusals carried the same words, so those changed too. The
Assistant's sentences are unchanged. The "too many cells" refusal cannot be reached from the panel, which never passes
`cellCount`, so it was left alone.

## Problem

When `analyse_stress` stops at its time cap, its sentence ends "Ask for a coarser mesh (a smaller cellCount), or analyse a
simpler body." (`src/ai/tools/stress.js:378`). The Analyse panel's **Stress analysis** shows the tool's sentence as it is, and a
person there has no `cellCount` to change. `ui-210` fixed the same thing for Lighten with a `byHand` flag on the run's context.

## Affected files

- `src/ai/tools/stress.js`, `src/stores/analysisPanel.js` (the `stress` runner), their specs

## Proposed fix

Pass `byHand` from the panel's stress runner and word the advice for a person, as `optimiseLighten` does: keep the Assistant's
sentence unchanged. Check the tool's other refusals a panel run can reach (too many cells) for the same words.

## Effort

S

## Testing

- **Unit:** the by-hand time-cap sentence names no `cellCount`; the Assistant's is unchanged.
- **E2E spec:** none new; the time cap takes minutes to reach.
- **Acceptance scenarios this could break:** 37 (stress through the Assistant).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
