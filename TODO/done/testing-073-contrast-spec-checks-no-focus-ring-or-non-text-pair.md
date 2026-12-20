---
title: The contrast spec checks no focus ring and no non-text pair; the Kids ring is about 1.4 to 1 on its own surfaces
category: testing
kind: finding
priority: medium
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped (2026-12-20):** `themeContrast.spec.js` now holds every theme's `--focus-ring` colour to 3:1 on
> `--surface-0/1/2`, outlines a style hand-writes in a `:focus` rule to the same, and `--accent`, `--text-positive`,
> `--warn` and `--danger` as text on `--surface-1` to 4.5:1. It failed first on Kids (1.32 to 1.44), Glass (2.22 to
> 2.38) and the missing green role. Kids draws an ink outline with the yellow kept as a `box-shadow` halo
> (`--kids-halo`, which each Kids ledge shadow appends; its input rule uses the ring too). Glass's alpha went from
> 0.55 to 0.8. **Beyond the three in the finding:** Glass's input rule hand-wrote a fainter ring (alpha 0.4), now
> `var(--focus-ring)`; and two more components drew `--accent-secondary` as text (the File menu's tick, the Split
> sheet's "fits" badge), now `--text-positive` like `FitBadge`, with a spec that keeps any component from doing it
> again. Light's `--text-positive` is a new `--teal-700` (#0c7560, 5.34:1). No other theme or pair failed. The
> E2E case is in `e2e/appearance.e2e.js`; 29 Light docs stills were refreshed (the badge colour).

## Problem

`themeContrast.spec.js` (`testing-067`) checks text: same-rule `color` + `background` pairs and `--text-1` / `--text-2`
on four surfaces (`:52-53`, `:85-89`). It checks no focus ring and no colour used as text other than those. Meanwhile
`testing-066` moved 43 focus rules from `2px solid var(--accent)` to `var(--focus-ring)`, so each style's ring colour
now reaches every control, including rows, tabs and header buttons that have no border of their own.

Measured 2026-12-18 with the repository's own `allThemes`, `contrast` and `resolveToken` (scratch script, not
committed):

- **Kids:** `--focus-ring: 4px solid var(--kids-sun)` (`#ffd23f`, `kids.css:85`) on its surfaces `#fff4d6`, `#ffffff`,
  `#fff9e8` (`kids.css:42-44`) is 1.44, 1.32 and 1.37 to 1. WCAG 1.4.11 asks 3 to 1 of a focus indicator. Before the
  sweep these controls drew the accent at 5.7 to 1.
- **Glass:** `rgba(0, 100, 210, 0.55)` (`glass.css:74`) composites to about 2.2 to 2.4 to 1.
- **Light:** the green "fits" badge (`--accent-secondary`, `#0f8a72`, 11px text, `FitBadge.vue:96-98`) on the
  Inspector's `--surface-1` is 4.06 to 1, under AA for small text. The spec's list never pairs it.

The ratios are confirmed. How bad the Kids ring looks is a judgment: 4px of saturated yellow is visible to most people,
and on Kids' own buttons it sits beside a dark ink border. On a borderless row it does not.

Nothing else covers it: `testing-067` and OWNER.md Q220 are about `--text-3` and `--danger` on untraced grounds;
`testing-066` checked that a ring is drawn, in the default theme.

## Affected files

- `src/styles/themeContrast.spec.js:25`, `:52-53`, `:85-89`
- `src/styles/skins/kids.css:36`, `:42-44`, `:85`; `src/styles/skins/glass.css:74`
- `src/components/inspector/FitBadge.vue:96-98`; `src/styles/themes/light.css` (`--accent-secondary`)

## Proposed fix

- Spec: for every theme, the resolved colour of `--focus-ring` against `--surface-0/1/2` at 3 to 1 (composite an alpha
  colour over the surface first); and `--accent`, `--accent-secondary`, `--warn` and `--danger` as text on
  `--surface-1` at 4.5 to 1. The spec then fails on Kids, Glass and the Light badge, by name.
- Kids: a ring in the ink (`--kids-ink`), or two-tone (`outline` in ink plus the yellow as a `box-shadow` halo) so the
  style keeps its colour. Recommendation, reversible: the two-tone ring. Glass: raise the alpha until 3 to 1 holds.
- Light badge: `--accent-secondary` is `var(--body-secondary)`, the 3D secondary-selection colour, so darkening one
  moves the other. Give the badge text its own role token (`--text-positive`) and leave the scene colour alone.

## Effort

S

## Testing

- Unit: the spec additions above are the test; they must fail before the three fixes and pass after.
- E2E at `/`: `e2e/overlay-focus.e2e.js` or `e2e/appearance.e2e.js`: under Kids, Tab to a list row and snapshot it. A
  ring colour reaches every screen: snapshots at the three viewports in the three engines for Kids and Glass.
- No new control: Interaction model does not apply. **Documentation:** `docs/appearance.md` stills regenerated if the
  Kids pictures show a focused control.
- **Acceptance scenarios:** none directly. **Closed findings to re-run:** `testing-066`, `testing-067`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
