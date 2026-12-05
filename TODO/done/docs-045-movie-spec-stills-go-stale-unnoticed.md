---
title: Check the stills taken inside docs movie specs on an ordinary run
category: docs
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from a full-matrix run
depends: []
status: done
---

**What shipped (2026-12-05):** the one still taken inside a `@movie` test, `primitive-drag-cube-end.png`, now has its
own untagged test, so `npm run docs:screenshots` compares it; the committed light and dark pictures pass unchanged. So
that it cannot recur, `e2e/docs-media.spec.js` (in the `guards` project, which every pair run includes) fails on a
`shot` inside a `@movie` test. Documented in `.claude/commands/test.md` and `CONTRIBUTING.md`. Proof: with a 40x40 red
box drawn into the light baseline, `npm run docs:screenshots` gave 337 passed, 1 failed (that still, 1599 pixels), 706
skipped in 3.8 min; the file was then restored, and no GIF or movie changed. No other still was stale. The GIFs were not
re-recorded: the movie's steps are unchanged, so `primitive-drag-cube.gif` and its dark twin only join the existing
stale-hash warnings (OWNER.md Q129 and Q131 cover re-recording).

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
