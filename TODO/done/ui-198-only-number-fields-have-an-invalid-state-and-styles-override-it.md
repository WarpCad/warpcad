---
title: Only NumberField has an invalid state, and every style overrides it
category: ui
kind: finding
priority: low
model: sonnet
milestone: none — Findings table, filed 2026-12-18 from the architecture audit
depends: []
status: done
---

> Filed 2026-12-18 from the architecture audit (`.claude/prompts/architecture-audit.md`, third run).

> **What shipped (2026-12-20).** As proposed. The rule lives in `src/components/controls/fieldInvalid.css`, imported by the four parts, not in `src/styles/`, because `tokens.spec.js` wants every role token read outside `src/styles/`. It is `:root:root:root .text-input[aria-invalid='true'], …` (five classes), so it outranks every style's three-class `border` whatever the load order. Callers' `.params__*--invalid` outline went too: the mark is the border alone. A caller now sees `aria-invalid` absent, not `"false"`, when valid. The guard is `style-invalid-field` plus a spec that no skin file mentions `aria-invalid`.

## Problem

`NumberField.vue` has an `invalid` prop that sets `aria-invalid` (`:54`, `:215`) and draws a danger border
(`:244-246`). `TextInput`, `SelectInput` and `TextArea` have neither, so callers that need the state draw their own:
`SaveToLibrarySheet.vue:75`, `:125`; `StepLimitSheet.vue:73`, `:122`; `CurveSheet.vue:112`, `:180`;
`ParamFields.vue:587`, `:590`, `:636`, `:639`, `:902-906` (this one adds an outline the others lack). That is five
definitions of one state.

And the one base rule loses under any style. It is written
`:where(.number-field[aria-invalid='true']) { border-color: var(--danger) }`, which has no specificity beyond the
scoped attribute. Each of the six style files sets `.text-input, .number-field, .select-input { border: … }` nested
under `:root[data-theme='<name>']` (`kids.css:170-177`, `glass.css:181-188`, `deco.css:284-289`,
`minimal.css:180-186`, `blueprint.css:190-195`, `pixel.css:252-257`), which is more specific and unlayered. No style
file mentions `invalid`. So under any of the six styles a `NumberField` marked invalid keeps the style's normal border:
the variable minimum and maximum fields (`VariableRow.vue:229`, `:232`) lose their mark, and they have no caller rule to
fall back on. The error text below the field still appears.

**Status:** confirmed by reading the cascade; not rendered.

## Affected files

- `src/components/controls/NumberField.vue:54`, `:215`, `:244-246`
- `src/components/controls/TextInput.vue`, `SelectInput.vue`, `TextArea.vue`
- The four caller files above; the six files in `src/styles/skins/`

## Proposed fix

- Give `TextInput`, `SelectInput` and `TextArea` the same `invalid` prop (sets `aria-invalid`).
- Put one rule for all four parts where a style can restyle it and where it wins over a style's plain border: a
  semantic token `--field-invalid-border` (default `var(--danger)`) and a rule in the shared field CSS written at the
  same specificity the styles use, or in each style file. Recommended: one rule in `src/styles/` under
  `:root .text-input[aria-invalid='true'], …` plus a guard that every style file either leaves it alone or sets the
  token.
- Delete the four caller copies and pass `invalid` instead.
- `ui-197`'s `ErrorLine` supplies the `id` these fields point at with `aria-describedby`; not a dependency.

## Effort

S

## Testing

- Unit: component specs for the three parts (`invalid` sets `aria-invalid`); `src/styles/guard.spec.js`: a caller rule
  on `[aria-invalid]` outside the base parts fails.
- E2E at `/`: `e2e/appearance.e2e.js`: under Kids, enter a minimum above the maximum in a variable row and assert the
  field's computed `border-color` is the danger colour. All three engines; phone and laptop viewports, with a snapshot
  under Dark and under Kids.
- No new control: Interaction model does not apply. **Documentation:** none.
- **Acceptance scenarios:** 21 (variables). **Closed findings to re-run:** `ui-185`, `ui-115`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
