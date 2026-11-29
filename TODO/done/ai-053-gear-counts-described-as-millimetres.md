---
title: The AI create tool tells the model that gear tooth counts are in millimetres
category: ai
kind: finding
priority: medium
model: sonnet
depends: []
status: done
---

Shipped as proposed. Only the descriptions changed: a count keeps `type: number`, so the input check accepts what it did
before. `npm run docs:agent` produced no change.

## Problem

`unitSentence` (`src/ai/tools/schema.js`) labels any number whose key does not end in `Deg` as millimetres. The gear
ops, creatable by an agent since `ui-057`, therefore describe counts as lengths. Seen 2026-11-27 (`core-049`):
`gear.spur` `teeth` reads "Teeth, in millimetres.", `gear.wormPair` `starts` reads "Starts, in millimetres.", and
`gear.planetary` `planets` reads "Planets, in millimetres."

Since `ui-080` the thread ops are creatable too, and their `starts` reads the same way.

## Affected files

- `src/ai/tools/schema.js` (`unitSentence`, `propertyFromDefault`), `src/ai/tools/schema.spec.js`
- The recorded fingerprints in `e2e/fixtures/ai/` (`npm run ai:stamp`) and `docs/agent-prompting.md`
  (`npm run docs:agent`)

## Proposed fix

Take the unit from the op's own parameter schema where it has one (`unit: ''` is a count), and say "a whole number" for
`integer` fields. Keep the millimetre default only for keys with no schema.

## Effort

S

## Testing

- Unit: no gear count field's description mentions millimetres; every `...Mm` field still does.
- `ai-scripted` (`E2E_DEV=1`) after re-stamping. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
