---
title: Let the agent set a step's condition, so one project can hold per-option features
category: ai
kind: finding
priority: high
model: sonnet
milestone: none — Findings table, found while rebuilding the picam-touch case (2026-12-08)
depends: [core-115]
status: done
---

**Shipped:** one `set_condition { ids, when }` tool, and `when` / `condition` / `excludedByCondition` on `get_timeline` and
`describe_step`. A per-option cut is conditioned on its boolean step alone (`core-119` covers conditioning the cutter too).
Done ahead of `core-115`, which affects only `{ ref, param }` conditions beside a measured field.

## Problem

A record may carry `when: { var, in }` (`src/core/condition.js`) and the Inspector can set it, but no tool in
`src/ai/tools/` reads or writes it. An agent building a design with several boards, cameras or screens cannot make a cut
or a body exist only for some options.

Found rebuilding `picam-touch` over MCP. All Pi, camera and screen options switch without a broken step, but only
because every cut is sized from parts that all models share:

- one long port opening instead of one per port (`usbc`/`hdmi1`/`hdmi2` on a Pi 4 and 5, `microusb`/`hdmi` on a 2 and 3);
- one camera case shape instead of the JSCAD design's separate Camera Module 3 and HQ shells;
- numbers picked by measuring a part (`clamp(Screen.lens.width - 160, 0, 1)` to mean "7-inch"), because a formula cannot
  read which choice a variable holds;
- no recess for the HQ camera's `tripodMount` (the official HQ only, not the Arducam), so it must be unscrewed.

## Fix

Give the tool registry a way to set and clear `when` on a step (a `when` argument on `create` and `operate`, also inside
`apply_records`, or one `set_condition` tool), and report it in `get_timeline` and `describe_step`.

## Testing

Registry unit tests in `src/ai/tools/`; `mcp/server.spec.js` lists the new surface. Over MCP: two `piModel`-conditioned
cuts, then `set_variable` through every option with no broken row.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
