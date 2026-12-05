---
title: Take vue-tsc 3.4 and fix the two type errors it reports
category: testing
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-05 from a dependency update
depends: []
status: open
---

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
