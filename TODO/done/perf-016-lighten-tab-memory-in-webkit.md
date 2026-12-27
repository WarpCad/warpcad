---
title: 'Find out why Lighten can use about 2 GB of tab memory in WebKit'
category: perf
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found by core-156)
depends: [core-156]
status: done
---

**What shipped** (2026-12-27): the swing was garbage from the surface decimation, not memory in use. `decimate.js`
emptied and refilled two `Set`s for every collapse it weighed, and WebKit left the old tables uncollected. Stamped
arrays in their place: on the docs' bracket the worst run of a WebKit session went from 510-5,425 MB to 265-350 MB of
physical footprint, with the same results. The docs' one-axis block is not lowered. The worker is not ended between
stages: nothing was needed beyond `decimate.js`. Figures in `docs/decisions/3d-print-analysis.md`, "Why WebKit's tab
memory swung to gigabytes". Filed `perf-018`.

## Problem

Whole Lighten runs on the docs' bracket in WebKit (production build, one Apple laptop) peaked at 1,969 MB on one run
and 880 MB on the next. The build before cuts along two axes also reached 1,689 MB, so the swing is not from that change.
Chromium stayed at 642 MB at most. iOS closes a web page that takes too much memory, and no phone has been measured.

## Affected files

- `src/core/analysis/`, `src/core/analysis/analysisClient.js`

## Proposed fix

Measure first: the same run several times in WebKit, by stage, and after the worker is ended. Then release or reuse what
is largest, or end the worker between stages. Keep a change only if the peak falls in repeated runs.

## Effort

M

## Testing

- **Unit:** none until the cause is found.
- **E2E spec:** none new; `e2e/analysis-panel.e2e.js`'s Lighten tests stay green on three engines.
- **Acceptance scenarios this could break:** none that do not run Lighten.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
