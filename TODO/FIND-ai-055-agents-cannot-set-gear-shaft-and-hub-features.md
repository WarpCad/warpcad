---
title: Let the Assistant and MCP clients set a gear's Shaft & hub features
category: ai
kind: finding
priority: low
model: sonnet
depends: [ai-054]
status: open
---

## Problem

`ai-054` made `set_params` reach every setting a gear's schema describes, but not the **Shaft & hub** features the Inspector
also offers (`GEAR_STRUCTURED_PARAMS`, `src/core/gear/catalogue.js`): `boreFit`, `boreAngleDeg`, `dFlatMm`, `keywayMm`,
`nutTrap`, `hub`, `setScrew` and `lighteningHoles`. On a gear that carries none of them, `set_params` refuses each by name, and
`create`'s schema does not offer them. Seen 2026-11-28 from the code while closing `ai-054`.

Two things make this more than a longer allow-list: most values are objects (`{ "diameterMm": 20, "lengthMm": 10 }`), which
`set_params`' value schema does not take, and switching a feature off means removing the param, which it cannot say.

## Affected files

- `src/ai/tools/params.js`, `src/ai/tools/schema.js`, and their specs
- `e2e/fixtures/ai/` (`npm run ai:stamp`), `docs/agent-prompting.md` (`npm run docs:agent`), `docs/gears.md`, `docs/mcp.md`

## Proposed fix

Offer each feature in the op's parameter schema with its object shape, let `set_params` take an object value for it, and let
`null` remove it (`compositeParamEditRecord` already removes a structured param given `undefined`). Check the tool schema's size
against the limits `ai-052` recorded.

## Effort

M

## Testing

- Unit: on a dropped spur gear, `set_params` adds a hub, then a set screw, then removes both; a bevel gear refuses lightening
  holes; a value the recipe refuses changes nothing.
- Drive with a real MCP client, as `ai-054` did: the unit tests cannot show whether a model finds the setting.
- `ai-scripted` (`E2E_DEV=1`), since a schema changes. No acceptance scenario is affected.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
