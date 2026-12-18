---
title: Every native build downloads and runs an unpinned npm package
category: build
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

> **Shipped (2026-12-18), the TODO's alternative route:** `scripts/build-mcpb.mjs` now writes the archive with `createZip` and runs no packer, so
> there is no dependency to pin and nothing to audit. **Why not the devDependency:** `@anthropic-ai/mcpb@2.1.2` is MIT, but it has nine direct
> dependencies (`zod`, `fflate`, `ignore`, `galactus`, `commander`, `node-forge`, `pretty-bytes`, `@inquirer/prompts`, `zod-to-json-schema`), 55
> installed packages and about 960 kB unpacked, to write a zip of three files. As a devDependency it would not touch the production `npm run licenses`
> allow-list (that run uses `--production`), but it would still put `node-forge` and a prompt library in every `npm install`. **Format check:** the
> packer's output was inspected once, installed with `--ignore-scripts` in a scratch folder outside the repository: a plain zip, `manifest.json` at the
> root, three entries, no directory entries, no signature. The new archive is stored rather than deflated, has the same three files byte for byte, and the
> packer's own `info` and `unpack` read it and unpack it identical to the source. `scripts/build-mcpb.spec.js` holds the three-file check;
> `scripts/npx-pinned.spec.js` fails on any `npx --yes` in `scripts/` or `package.json` that lacks an exact version. `npm run mcpb:build` was run
> with `HTTPS_PROXY=http://127.0.0.1:9`, `HTTP_PROXY=http://127.0.0.1:9` and `npm_config_offline=true`: it wrote the archive (the script never opens a
> socket). `warpcad-native/scripts/build-web.mjs` is unchanged: it calls `npm run mcpb:build` and copies `dist/warpcad.mcpb`, both as before.
> **Not checked:** that the Claude desktop app itself accepts a stored (not deflated) archive, as no desktop app was driven: it is a standard zip method 0
> that the packer's reader (`fflate`) reads.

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
