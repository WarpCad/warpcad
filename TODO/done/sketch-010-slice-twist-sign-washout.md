---
title: The Slices card's Twist sign calls a nose-up turn "washout"
category: sketch
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-23 from core-146
depends: []
status: done
---

## Problem

`docs/sketch-mode.md` ("Tapered and twisted lofts") and scenario 17's AI transcript
(`e2e/fixtures/ai/airfoil-wing.json`: "2 degrees of washout", Twist `-2`) call a slice **Twist** of `-2` washout. Washout
turns the tip's leading edge down relative to the root, so the tip sits at a lower angle of attack.

The geometry says the opposite. The page puts the airfoil on the origin with the leading edge there, the chord along
+X (the flow) and the camber bulging to +Y, and says a positive twist turns counter-clockwise as seen from above the
sketch. A counter-clockwise turn about the leading edge lifts the trailing edge, which is nose **down** (washout), so
Twist `+2` is washout and Twist `-2` is **wash-in**: the tip carries more incidence than the root, which loads the tip
harder and stalls it first. `core-146`'s planform reader (`src/core/analysis/aero/planform.js`, `planformFromSketchParams`)
works from this geometry and takes incidence as `−rotateDeg`.

Checked 2026-12-23, by reading, not by driving: the doc text above, the fixture's assistant text, the `rotateDeg`
comment in `planform.js` that derives incidence from the same slice transform, and that `profile.js` stores the Twist
field as `rotateDeg` unchanged. Nothing in `src/` applies a sign flip between the field and the loft.

Either the words are wrong (the step-by-step should say Twist `2` for washout) or the field's sign is wrong (a
negative number should turn clockwise-seen-from-above so that `-2` is washout, which would reverse every stored sketch).
The words are the smaller, reversible change and keep every saved project as it was.

## Affected files

- `docs/sketch-mode.md` (the "washed-out wing panel" steps and caption)
- `e2e/fixtures/ai/airfoil-wing.json` and the AI system prompt or tool text that tells the model what Twist means
  (`src/ai/`), found with `grep -rn -i "washout" src docs e2e`
- `docs/screenshots/sketch-slice-offset-twist.png` if its caption names the sign

## Proposed fix

- Say which way Twist turns in the Slices card's own hint and the docs: positive is counter-clockwise from above, which
  lifts the trailing edge (washout on a wing whose camber is up); a negative twist is wash-in.
- Change the doc's example to Twist `2` for a washed-out tip, and the fixture's assistant text and the model's guidance
  to match. Re-record the screenshot if the field shows the value.
- If the owner would rather flip the field's sign instead, that is a document migration and its own task.

## Effort

S (under a day)

## Testing

- Unit: a spec that builds a two-slice loft with Twist `2` and checks the tip's trailing edge sits higher than the
  root's by `chord * sin(2 deg)` (so the test, not prose, holds the convention), and that `planformFromSketchParams`
  reports incidence `-2` for it.
- **E2E spec:** `e2e/ai-scripted.e2e.js`, which plays `airfoil-wing.json` (dev-only, so `npm run test:e2e:dev`), and the rotating pair.
- **Acceptance scenarios this could break:** scenario 17 (the airfoil wing), re-driven with the `run` skill.
- **Closed findings re-run:** `core-093` (the knife-edge trailing edge): the tip's trailing edge still lofts.
- **Engines:** Chromium, Firefox and WebKit for the e2e spec; the unit spec runs in Node.

## As-built

Confirmed first by reading `sliceTransformMm` (`src/sketch/profile.js`) and `planformFromSketchParams`
(`src/core/analysis/aero/planform.js`): `rotateDeg` is counter-clockwise from +Z with the chord along +X, so a positive
value lifts the trailing edge (washout) and incidence is `-rotateDeg`. The field was not changed; only the words.

- `docs/sketch-mode.md`: says positive is washout and negative is wash-in; the example is Twist `2`; the caption matches.
- The Slices card's Twist label carries a hint (`SlicePanel.vue`) saying which way it turns.
- `slices.rotateDeg` text in `src/ai/tools/schema.js` (regenerated `docs/agent-tools.md`, `docs/agent-prompting.md`,
  `public/llms-full.txt`) states the sign; the schema change made every recorded AI transcript stale, so
  `npm run ai:stamp` re-stamped the 14 fixtures that use `create` (stamps only).
- `e2e/fixtures/ai/airfoil-wing.json`: `rotateDeg` 2 (a real washout, as the assistant's text says).
- `e2e/docs/sketch-airfoil.docs.js` types `2` so the next `npm run docs:media` re-records the picture.
  **Owed:** `docs/screenshots/sketch-slice-offset-twist.png` still shows `-2` until then.
- Unit spec in `planform.spec.js`: a two-slice loft with Twist 2 puts the tip's trailing edge `chord * sin(2 deg)` above
  the root's, and `planformFromSketchParams` reads incidence `-2` (and `+2` for Twist `-2`).

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
