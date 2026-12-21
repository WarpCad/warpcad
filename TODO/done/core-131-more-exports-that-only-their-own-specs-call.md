---
title: Three exports nothing references, and fourteen more that only their own specs call
category: core
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-21).** `scripts/export-use.spec.js` lists every named export under `src/` and `mcp/` that no code
> uses (a name only specs mention counts as unused), with an allow-list for the documented test seams and for constants a
> spec pins, each with its reason. It failed on the 17 names plus 20 constants and seams (RED), passes now, and fails on a
> throwaway unused export (proved, then removed). Per name:
>
> | Name | Decision |
> |---|---|
> | `runtimeOps`, `SHEET_HEIGHTS`, `GIST_PROJECT_FILES` | deleted (no reference anywhere); the now unused `PROJECT_FILE_PREFERENCE` import in `gistBackend.js` went too |
> | `containsSecret` | deleted. `core-122`'s scrubber tests `KEY_PATTERN` directly on every path (`leaksPrivateText`, `scrubEvent`, `scrubBreadcrumb`), so it was a spare wrapper, not a gap; its spec cases now assert through `scrubEvent` |
> | `transformPoint`, `cubeMatrix` | deleted from the modules; each is now a private oracle inside its spec |
> | `frameInverseApply`, `isStamp`, `formatTriangleCount`, `involuteHalfAngleRadAt`, `diametralPitchPerInchToModuleMm` | deleted with their spec cases (the gear case calls `involuteHalfAngleFn(dims)(r)`; `formatCount`'s case moved to `meshAsset.spec.js`; `docs/decisions/gears.md` no longer lists the DP function) |
> | `phoneModelById`, `hexToUnitRgb`, `emptyMergeState`, `mentionedToolNames`, `mentionedOpNames` (and `codeIn`) | deleted from the modules; spec-only helpers now live in `__fixtures__/` beside their specs |
> | `toast` ref in `stores/library.js` | deleted; specs read the `library` toast from the toasts store |
> | none wired in | nothing was meant to be called by the app |
>
> Left in the allow-list, not this task's names: `stopTheme`, `setWrittenTargetsStorage`, and twelve spec-pinned tables and limits. `src/styles/cssTokens.js` and `guardScan.js` are treated as test-support modules.

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

## Problem

`core-125` deleted fourteen exports that only their own specs called. The class is not empty. All of these are older
than that task and were missed by it; none was added since.

**No reference anywhere** (`src`, `mcp`, `e2e`, `scripts`, `bench`, `docs`, `.claude`, and the native repository's
`src`):

- `runtimeOps` (`src/core/kernel/registry.js:2884`)
- `SHEET_HEIGHTS` (`src/stores/aiChat.js:44`)
- `GIST_PROJECT_FILES` (`src/storage/gistBackend.js:71`)

**Only their own spec calls them:**

- `containsSecret` (`core/errorReporting.js:89`), `transformPoint` (`io/meshMatrix.js:75`),
  `frameInverseApply` (`core/kernel/sketchFrame.js:93`), `isStamp` (`core/replica.js:110`),
  `cubeMatrix` (`render/viewCube.js:89`), `formatTriangleCount` (`io/meshFormats/stl.js:44`),
  `involuteHalfAngleRadAt` (`core/gear/involute.js:124`),
  `diametralPitchPerInchToModuleMm` (`core/gear/dimensions.js:83`),
  `phoneModelById` (`core/kernel/recipes/phoneModels.js:306`), `hexToUnitRgb` (`core/kernel/colors.js:243`),
  `emptyMergeState` (`core/merge/state.js:138`), `mentionedToolNames` and `mentionedOpNames` (`mcp/skills.js`), and the
  `toast` ref in `stores/library.js:218`.

- **Cost:** a spec that tests a function the app never calls reads as coverage of the app, and each one is a signature
  the type checker and the JSDoc rule keep alive. `containsSecret` is the one to look at before deleting: if the error
  scrubber was meant to call it and does not, that is a gap, not dead code.

Confirmed by a word grep per name on 2026-12-18. Left out on purpose: `keywordsOf` and `planJoint` (their docs say
they are exported for specs), and the `set…Dependencies` / `reset…` test seams.

## Affected files

- The files named above and their specs.

## Proposed fix

For each name, decide one of three and record it in the retirement note: delete it with its spec cases (the default);
keep it unexported if the module still uses it internally; or wire it in if it was meant to be called
(`containsSecret`: read `core-122`'s scrubber first). Then add the check `core-125` did not leave behind: a small spec
(beside `scripts/import-cycles.spec.js`) that lists every named export under `src/` and `mcp/` with no importer other
than its own spec, with an allow-list for the documented test seams, so the class stays empty.

## Effort

S

## Testing

- Unit: the new export guard, proven by adding one throwaway unused export and seeing it fail. `npm run typecheck`
  and the full unit run stay green after the deletions.
- No UI and no e2e: Interaction model and Documentation do not apply.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `core-125`, `core-122` (for `containsSecret`).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
