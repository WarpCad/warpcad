---
title: The style guard misses focus rings, tap sizes, blur, font stacks and raw controls
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **What shipped (2026-12-18).** Nine rules and one allow-list, as proposed, with these differences. `style-tap` accepts `max(48px, var(--tap))` as a floor (the 48 px ones keep their size by default and follow Kids), and four literals are exempt with reasons in `TAP_EXEMPT`; 36 px became `--tap-compact` (38 px) in two Sketch inputs. `--blur-panel` has a larger twin, `--blur-panel-lg` (the Library's 8 px). The raw-control rules cover selects, text inputs, text areas, checkboxes, radios, range and file inputs, not `<button>` (see `ui-186`'s note). Colours in JavaScript are read under all of `src/` except the style tooling, specs and the part recipes; `0xRRGGBB` stays limited to `src/render/` and `src/components/`. Swept: 43 focus rings, 21 blurs, 64 tap sizes, 1 font stack across 64 files.
>
> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`src/styles/guardScan.js` (`testing-036`) is strict and passes, but these cases get past it, each with real instances:

| Gap | Instances | Cost |
|---|---|---|
| Focus ring | 39 rules in 31 files write `outline: 2px solid var(--accent)`, e.g. `Inspector.vue:1139`, `ExportPopover.vue:307`, `LibraryRow.vue:540`; `--focus-ring` is used in 7 places | Every style redefines `--focus-ring`; those rules ignore it |
| Tap size | 67 width or height literals of 36–48 px, e.g. `ParamBindButton.vue:49`, `VariableRow.vue:347-390` | Kids sets `--tap: 48px`, so neighbouring controls differ in height |
| Backdrop blur | 21 literals, e.g. `ChatPanel.vue:355`, `NavigationChrome.vue:357` | No token, though Pixel is designed without blur |
| Font stack | `display/DescriptionText.vue:75` | Ignores `--font-mono` |
| Raw controls | see `ui-185`, `ui-186` | Nothing stops the next one |

Holes with no instance yet: `oklch()`, `lab()`, `hwb()` and `color()`; named colours in inline styles, SVG attributes or
JavaScript; colours in JavaScript outside `src/render` and `src/components`.

## Affected files

- `src/styles/guardScan.js` and its spec, `src/styles/semantic.css`, the files with instances

## Proposed fix

Add a rule for each row and close the holes. Sweep the focus, tap, blur and font instances in the same task, adding a
`--blur-panel` token. The raw-control rule starts with an allow-list of today's files that may only shrink; `ui-185` and
`ui-186` empty it. Leave alone `margin` (`ui-123`), looping animations (`ui-118`) and 1–3 px ring shadows.

## Interaction model

No control changes. **Feedback:** focus rings follow the chosen style.

## Documentation

`docs/decisions/theming.md`: list the new rules. Stills that show a focus ring may change.

## Effort

M

## Testing

- Unit: one failing example per rule, then the whole tree passes.
- E2E at `/`: `e2e/appearance.e2e.js` checks a focused Inspector field in Kids. Three viewports, three engines for the
  snapshots that change.
- **Acceptance scenarios:** none. **Closed findings to re-run:** `testing-036`, `ui-118`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
