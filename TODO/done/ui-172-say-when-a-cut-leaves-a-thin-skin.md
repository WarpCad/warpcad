---
title: Say when a cut leaves a thin skin
category: ui
kind: feature
priority: medium
model: sonnet
milestone: none — Findings table, owner request 2026-12-05
depends: [core-111]
status: done
---

**Shipped 2026-12-13.** As proposed, with these limits. The check runs in the evaluation worker only when a Subtract
result is selected, so the evaluation itself does no new work. It pairs a tool's face with a parallel face of the base,
or of another tool (the web between two cuts), and confirms the material on the finished solid. It says nothing for
tapered or doubly curved skins, or between two faces of one tool. Moving or turning the result keeps the note; a later
reshaping step removes it. "Set Y back to 0" is Undo, set Y, Subtract again. The 0.4 mm limit and the wording are
OWNER.md Q208.

## Goal

After a **Subtract** that leaves a thin skin of 0.01 mm or more (below that `core-111` treats the faces as flush),
the app says so, with the thickness, so an accidental one is noticed. The geometry is never changed.

**Decided 2026-12-05 (owner):** yes to filing this note beside the flush rule.

**Proposed, for the owner to correct:** "thin" means under 0.4 mm (one common nozzle width); the wording is
"This cut leaves a skin 0.2 mm thick."

## Interaction model

- **Precondition:** the selected body is a Subtract result with a skin from 0.01 mm up to the thin limit.
- **Trigger:** none; it follows the evaluation.
- **Feedback:** a note in the Inspector for that body, naming the thickness. It goes away when the skin does.
- **Placement:** n/a. **Selection response:** the note, in the Inspector. **Selection count:** exactly one.
- **Small-screen behavior:** same Inspector note at every width, wrapping without horizontal scroll at 390 px.

## Documentation

- **Page:** the Subtract page.
- **Example:** place two 40 mm cubes overlapping by 20 mm, set the second's Y to 0.2, Subtract, select the result and
  read the note; set Y back to 0 and the note goes.
- **Media:** one shot of the note, in `e2e/docs/`.

## Affected files

- `src/core/kernel/` (find the skin and its thickness, framework-free, off the main thread)
- `src/components/inspector/`
- `e2e/` (new spec)

## Proposed fix

Detect the skin from the operands' faces rather than by searching the result mesh, if that can say the same thing.
Report only what is certain: no note is better than a wrong one. The evaluation budget must not grow noticeably.

## Effort

M

## Testing

- **Unit:** the cube case at 0.01, 0.2 and just under the limit reports the offset (tolerance 0.001 mm); flush, over
  the limit and a plain thin wall that no cut left report nothing.
- **E2E:** from `/`, the docs example, at all three viewports and engines.
- **Acceptance:** re-drive the boolean scenarios.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
