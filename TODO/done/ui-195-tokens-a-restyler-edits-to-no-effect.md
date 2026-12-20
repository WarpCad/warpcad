---
title: Some tokens change nothing when a style sets them, and some looks have no token at all
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped (2026-12-20).** As proposed, with these differences. `--opacity-disabled` is 0.45 (the value on the most-seen buttons: Base, Icon, Operations). 21 disabled rules use it, including `ParamFields`' disabled select (0.8 before) and the view cube's disabled faces (0.55 and 0.4). The easing guard found two more animations the finding missed (`LibrarySectionPopout`, `OperationsGroupPopover`), and `BillOfMaterials` had no easing at all; all now read `--ease-standard`. `tokens.spec.js` checks that every role token is read outside `src/styles/`, and that Pixel squares every semantic radius. No Pixel snapshots exist in `appearance.e2e.js`; 38 docs pictures moved by the dimming change and the popover shadow and were refreshed. Closed finding `testing-066` was re-driven by hand (Kids, real Tab focus: 4 px ring, 48 px tap).

## Problem

The owner's goal is to restyle the UI by editing the token and style files. Five places where an edit there does not
do what the name says:

1. **`--shadow-popover`** (`semantic.css:94`) is set by all six styles and required by `tokens.spec.js`, and no
   component uses it. `BaseDialog`, `BasePopover` and `BaseSheet` all draw `--shadow-overlay`.
2. **`--ease-standard`** (`semantic.css:60`) is set by Kids, Glass and Pixel (Pixel: `steps(2)`, "no easing") and used
   only inside style files. The six component transitions write `ease` or `ease-out`: `ObjectList.vue:913`,
   `Inspector.vue:1249`, `PromptsViewRow.vue:304`, `WebMcpChip.vue:78` and `:89`, `AppView.vue:775`.
3. **`--radius-xs` and `--radius-thumb`**: Pixel zeroes `--radius-sm/md/lg/pill/round` ("no curves") but not these two,
   so about 20 rules keep a rounded corner there (`LibraryRow.vue:742-1063`, `SaveStatus.vue:165`,
   `TimelinePanel.vue:170`, among others).
4. **The disabled look has no token.** 19 files write `opacity: 0.45`, `0.5` or `0.55` in their disabled rule, and no
   guard rule covers it.
5. **Base names read directly.** `--font-weight-1` in `ParamBindButton.vue` and `NavigationChrome.vue`, and
   `--font-size-5` in `AppearanceSheet.vue` and `BaseSheet.vue`. Every style overrides the semantic `--weight-*` and
   size names, so those four places do not follow. `base.css`'s header says a component never reads a base name
   (`--space-*` excepted); nothing enforces it.

Confirmed by a key-set and usage count over the token and component files (scratch script) and by grep. None of this
is a visible defect in Dark or Light; each is a style that silently does not reach something.

## Affected files

- `src/styles/semantic.css:60`, `:94`; `src/styles/skins/pixel.css`; `src/styles/tokens.spec.js`
- The component files named above; the 19 files with a literal disabled opacity (list them in the task with
  `grep -rn "opacity: 0\.\(45\|5\|55\)" src/components`)
- `src/styles/guardScan.js`

## Proposed fix

- Point `BasePopover` at `--shadow-popover` (its name says so), or delete the token and its six settings. Recommended:
  use it.
- `var(--ease-standard)` in the six transitions; guard rule: a `transition` or `animation` that uses a duration token
  with a literal easing keyword fails.
- `--radius-xs: 0` and `--radius-thumb: 0` in Pixel.
- `--opacity-disabled` in `semantic.css`, used by the 19 rules; guard rule: a literal opacity in a `:disabled` or
  `[aria-disabled]` rule fails.
- Guard rule: `var(--font-size-N)` / `var(--font-weight-N)` outside `src/styles/` fails; move the four uses to the
  semantic names.

## Effort

S

## Testing

- Unit: `src/styles/guard.spec.js` for the three new rules; `tokens.spec.js`: every token in `SCALES` is used by at
  least one file outside `src/styles/` (so an unused token fails from then on).
- E2E at `/`: none new. The changes are no-ops in Dark and Light; under Pixel the corners change, so refresh the Pixel
  snapshots in `e2e/appearance.e2e.js` at the three viewports and three engines.
- No new control: Interaction model does not apply. **Documentation:** `docs/decisions/theming.md` gains the two new
  tokens (see `docs-048`).
- **Acceptance scenarios:** none. **Closed findings to re-run:** `testing-066`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
