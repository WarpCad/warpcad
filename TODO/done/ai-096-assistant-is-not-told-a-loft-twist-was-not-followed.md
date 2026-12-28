---
title: The assistant is not told when a Loft could not follow a Twist
category: ai
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-27 (found while building ui-230)
depends: [ui-230]
status: done
---

**What shipped (2026-12-28).** As proposed, on every write that can make such a Loft: `create`, `copy` and `apply_records`. Each adds `twistNotes`, one `{ bodyId, note }` per pair, where the note is the Slices card's sentence with the upper slice named in front ("Slice 2: Too much twist from Slice 1 to follow, ..."). It is read off the solid the step's own fold built, so nothing is built twice. `set_params` does not take `slices` and a slice's Twist cannot be bound to a variable, so no other write can change one. A write that makes no Loft does not repeat it, and `describe_body` and `describe_step` do not say it (`TODO/NOTICED.md`).

## Problem

The **Slices** card says when a Twist between two slices is too large to follow (`ui-230`). A sketch made through the
assistant or MCP gets no such word: `create` answers as if the solid were what was asked for. The `rotateDeg`
description warns in general (`ai-093`), but a model that types 150 degrees is not told that this pair fell back.

## Proposed fix

Have the tool result for a lofted sketch carry one plain line per pair that fell back, naming the two slices and the
halfway Twist, from `unfollowedTwistsOf` (`src/core/kernel/registry.js`) and `twistNotes` (`src/sketch/profile.js`).

## Affected files

- `src/ai/tools/` (the create path), `src/ai/tools/*.spec.js`

## Testing

- **Unit:** `create` of the 20 x 10 to 16 x 6 mm pair at 150 degrees returns the line; at 90 it does not.
- **Acceptance scenarios this could break:** 25.
- **Documentation:** none; the tool result is read by the model.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
