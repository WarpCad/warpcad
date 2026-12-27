---
title: The create tool's Twist description does not say the middle narrows or has a limit
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while building core-173)
depends: [core-173]
status: done
---

**What shipped (2026-12-27).** The `rotateDeg` description says Loft walls run straight between slices, so a twist narrows
the middle, to add a slice every 30 to 45 degrees of turn, and that past about 130 degrees between two slices the twist
may not be followed. Re-measured after `core-178` and `core-179`: a 20 mm square 6 mm up holds 2,400 mm3, 1,600 at a 90
degree Twist, 2,166 with one slice in between and 2,339 with three. The Proposed fix's "is not followed" became "may not
be": equal outlines are followed to about 168 degrees, a 20 x 10 to 16 x 6 mm pair to 144 (150 builds as minus 30),
outlines tapered to half to 116 to 164, and 200 unrelated random pairs have a median of 116.5 (minimum 30.5). With
`claude -p --model haiku` over MCP, "loft a square to one twisted 90 degrees" made two slices in 3 of 3 runs on the old
description and a slice every 30 degrees or closer in 3 of 3 on the new one.

## Problem

The `rotateDeg` text in `src/ai/tools/schema.js` states the sign only. A model can ask for a 90 degree twist on two slices
and get a pinched part (a 20 mm square goes from 2,400 to 1,600 mm3), or 150 degrees and get a turn of 30 the other way.

## Proposed fix

Say in the description that walls run straight between slices, so add one slice every 30 to 45 degrees, and that past
about 130 degrees between two slices the twist is not followed. The schema change makes recorded AI transcripts stale:
`npm run ai:stamp`, and regenerate the agent docs.

## Affected files

- `src/ai/tools/schema.js`, the generated agent docs, `e2e/fixtures/ai/*.json` (stamps)

## Testing

- **Unit:** the existing generated-docs and fixture-stamp specs.
- **E2E spec:** `npm run test:e2e:dev` (`ai-scripted`).
- **Acceptance scenarios this could break:** 17.
- **Documentation:** generated (`docs/agent-tools.md`).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
