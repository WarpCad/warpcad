---
title: Take vue-tsc 3.4 and fix the two type errors it reports
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from a dependency update
depends: []
status: done
---

**Closed 2026-12-05 22:34 UTC.** 3.4.0 was still the newest `vue-tsc` and `vue-component-meta` on npm, so both were taken. In each component, `frame` now has a JSDoc type of any component or tag, because the type checker cannot follow `frame` and `frameProps` switching together. Both components compile and minify to the same code as before. `vue-component-meta` 3.3.14 and 3.4.0 extract the same props, events and slots from the 17 components that have a story (92 props). Typecheck, 11,903 unit tests, `npm run build-storybook` and `npm run licenses` passed. `formula`, `variables`, `overlay-focus` and `cold-read-chrome` e2e specs on all nine engine and viewport projects: 156 passed, 6 skipped (a phone-only test on tablet and laptop). Pair `webkit-tablet + firefox-laptop`: 1478 passed, 267 skipped, 0 failed. No acceptance scenario is affected, so none was driven. TypeScript stays on 6.0.3.

## Problem

`vue-tsc` and `vue-component-meta` 3.4.0 (published 2026-12-05) are not taken. With `vue-tsc` 3.4.0, `npm run typecheck`
fails with `TS2345` at `src/components/inspector/FormulaInsertList.vue:71` and
`src/components/inspector/ParamBindPopover.vue:116`: each binds a union of two prop objects, one without `title`, to a
component. TypeScript 7.0.2 still fails with `vue-tsc` 3.4.0 (`ERR_PACKAGE_PATH_NOT_EXPORTED`, `./lib/tsc`).

## Affected files

- `package.json`, `package-lock.json`, the two components above

## Proposed fix

Check for a newer `vue-tsc` first, in case this is a regression it has fixed. Then give the two bindings types that
satisfy the component's props without changing behaviour, and bump both packages. Leave TypeScript on 6 until
`vue-tsc` supports 7.

## Effort

S

## Testing

`npm run typecheck`, the unit suite, `npm run build-storybook` and an e2e pair pass. The Inspector's formula-insert and
parameter-bind pop-outs are exercised by their existing specs on all three engines. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
