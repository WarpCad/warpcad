---
title: The create tool's Twist description does not say the middle narrows or has a limit
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-26 (found while building core-173)
depends: [core-173]
status: open
---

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
