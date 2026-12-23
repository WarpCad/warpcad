---
title: 'Acceptance scenarios 34 to 36: a hook in PLA or PETG, a 50 lb bracket, a pressure part never signed off'
category: testing
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 (3D-print analysis tools), unparked 2026-12-22
depends: [ai-078, ui-205]
status: done
---

**Unparked 2026-12-22 (owner).** Filed and parked 2026-12-18, now queued in `TODO/ROADMAP.md`. The research, the options compared and every figure are in `docs/decisions/3d-print-analysis.md`. Re-read it before starting.

## Goal

**In user terms:** the three questions the owner asked become standing end-to-end checks, driven like scenario 17: a scripted-provider spec for the plumbing and a live-model run for the judgement.

**Done** is the three scenarios written into `TODO/ACCEPTANCE.md` under the next free numbers (34, 35, 36 on 2026-12-18; renumber if taken), each driven once and given a **Last run** line. Their text is drafted in `docs/decisions/3d-print-analysis.md`, "Proposed acceptance scenarios". Scenarios 37 and 38 there belong to `ai-080` and `ai-082`.

## Interaction model

Does not apply: adds no control. It drives the surfaces of `ai-078` and `ui-205`.

## Documentation

Does not apply: no new control. It checks that `docs/strength-checks.md`'s examples work as written.

## Affected files

- `TODO/ACCEPTANCE.md` (three scenarios)
- `e2e/ai-strength.e2e.js` (extend to cover each scenario's Steps)
- `bench/ai/` (eval cases, as `airfoil-wing` is for scenario 17)
- `bench/results/ai/` (the live transcript, with its cost)

## Proposed fix

Copy the drafted text, adjust it to what was built, and keep each scenario's "drive it differently" step. The pressure scenario asserts the warning string from `PRESSURE_WARNING` exactly and that the reply never calls the part safe. The live run needs a real key and bills the owner: do the scripted half, record the live half as owed in the scenario, as scenario 17 does.

## Effort

M (a few hours)

## Testing

- **E2E spec:** `e2e/ai-strength.e2e.js` covers each scenario's Steps on every engine and at phone and laptop, so a green run counts as the drive (`CLAUDE.md`, Verification).
- **Acceptance scenarios this could break:** none; it adds three.
- **Closed findings re-run:** `ai-010` (the fake provider): the scripted transcripts go through the real agent, document and tools.
- **Engines:** all three.

## As built (2026-12-22)

- **Scenarios 34, 35 and 36** in `TODO/ACCEPTANCE.md` (34 to 36 were the next free numbers): a hook or bar in PLA or PETG, a 50 lb shelf bracket, and a pressure tube never signed off. Each has Steps, a "drive it differently" step and a Last run line. The drafted text was adjusted to the built tool: the load acts and is held at stated points, the critical point is shown by **Show on part** on the card, and a check writes nothing so **Undo AI turn** has nothing to undo.
- **Scripted half.** `e2e/ai-strength.e2e.js` gained one test per scenario (dev-only, `E2E_DEV=1`, `npm run test:e2e:dev`): 34 asserts the reply, the card's margins and, after a rotate follow-up, the orientation advice flipping; 35 the restated newtons, wall moment, creep note and "make it lighter" editing the same arm; 36 the exact `PRESSURE_WARNING` in the reply and in the card, no margin list, no "safe", and the insisting follow-up changing nothing. New transcript `e2e/fixtures/ai/strength-bracket.json`; `strength-check.json` and `strength-pressure.json` gained their follow-up turns. `scripts/ai-fixtures.spec.js` plays all three through the real tools.
- **Eval cases.** `bench/ai/cases/bracket-50lb.json` and `pressure-tube-5-bar.json` (34's `hook-pla-or-petg.json` came with `ai-078`); `bench/ai/README.md` lists them.
- **Owed: the live-model run of all three scenarios.** It needs a real key and bills the owner. It is recorded in each scenario's Last run line, as scenario 17 does, and no OWNER.md row was added (scenario 17 has none either). `bench/results/ai/` holds no result: its existing files are live transcripts, and none was fabricated.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
