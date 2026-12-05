---
title: Check the stills taken inside docs movie specs on an ordinary run
category: docs
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from a full-matrix run
depends: []
status: open
---

## Problem

`npm run docs:screenshots` passes `--grep-invert @movie`, and the rotating e2e pair runs no docs project, so a still
captured at the end of an `@movie` test is compared only by `npm run test:e2e:full` or `docs:movies`. On 2026-12-05
`primitive-drag-cube-end.png` (light and dark) failed the full run: it still showed the orientation triad replaced on
2026-11-22, with no **Hinge between** button and no navigation-pad fold button. Both were re-recorded by hand. The same
runs warn about many "stale movie" GIFs.

## Affected files

- `package.json` (`docs:screenshots`), `e2e/docs/*.docs.js`, `.claude/commands/test.md`

## Proposed fix

Make the movie-end stills part of the ordinary docs check (move each into a test that is not tagged `@movie`, or have
`docs:screenshots` run them), and document which command covers them. Do not re-record GIFs in this task unless it is
done through a scoped movies folder, since `npm run docs:gifs` rewrites every GIF.

## Effort

S

## Testing

A deliberately changed movie-end still fails the command a person would normally run. `e2e/docs-media.spec.js` stays
green. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
