---
title: Every native build downloads and runs an unpinned npm package
category: build
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: open
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`scripts/build-mcpb.mjs` runs `npx --yes @anthropic-ai/mcpb pack …` with no version. `../warpcad-native/scripts/build-web.mjs`
runs that on every native build and copies the result into the app's resources. The package is in neither `package.json` nor
a lockfile, so `npm audit` does not cover it and two builds can use different code. The repository already pins its other
`npx` tool (`license-checker@25.0.1`).

- **Attacker:** whoever compromises the package or one of its dependencies on npm.
- **Entry point:** the next native build. **Impact:** code runs as the owner on the Mac that signs the app, and it writes
  the extension that ships inside it.

## Affected files

- `scripts/build-mcpb.mjs`, `package.json`, `package-lock.json`

## Proposed fix

Make it an exact-version devDependency and call the local binary. Check its licence and its dependencies' first. If they
are not compatible, write the archive with `createZip` in `src/core/zip.js` instead (it holds three files) and confirm
Claude desktop accepts it. Add a guard spec that fails on an `npx --yes` without a version in `scripts/` or `package.json`.

## Interaction model

n/a: no control is added or changed.

## Documentation

None.

## Effort

S

## Testing

Unit: the guard spec, and a check that the packed file holds exactly `manifest.json`, `server/index.js` and
`server/forwarder.js`. Run `npm run mcpb:build` with the network off. No e2e.

**Acceptance scenarios:** none. **Closed findings to re-run:** `ui-180`, `build-025`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
