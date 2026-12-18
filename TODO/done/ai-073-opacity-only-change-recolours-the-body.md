---
title: An agent that changes only opacity also changes the colour outside the dark theme
category: ai
kind: finding
priority: medium
model: opus
milestone: none — Findings table, filed 2026-12-17 from the architecture audit
depends: []
status: done
---

> **Shipped 2026-12-17 (full fix, as decided).** A colour override may carry `colorAlpha` and no colour: the record leaves out `colorOverride` and always writes `colorAlpha`. `set_color` with opacity alone, and the Opacity slider and See-through chip on a key with no user colour, write it, so the theme keeps colouring the shape. `style.js` no longer imports `src/render/`. No format-version change; the compatibility plan is in `docs/decisions/document-sync.md`. Group does not carry a colourless opacity onto a part with no recipe colour (Q217). Owner questions Q216, Q217, Q218. The e2e drives the fake in-page WebMCP; `npm run test:e2e:dev` (the dev-only specs) was green, but no new live-bridge spec was written (Q218).

> Filed 2026-12-17 from the architecture audit (`.claude/prompts/architecture-audit.md`, second run).

## Problem

`set_color` tells the model that opacity alone keeps the colour on screen. For a body with no colour of its own,
`src/ai/tools/style.js:73` takes that colour from `SCENE_THEMES.dark.body` whatever theme is showing, and writes it into
the project. In Light, `{ opacity: 0.3 }` turns a `#6f8fb8` body into `#9fc0e8`, and the change is saved. The six styles
have the same problem.

There is a wider form. The Inspector's slider passes the real colour on screen (`ui-174` chose that), so a body made
see-through in Light keeps Light's blue after a switch to Dark. A theme colour has been saved as if the user chose it.

`style.js:18` is also the only import from `src/ai/` into `src/render/`.

## Affected files

- `src/ai/tools/style.js`, `src/composables/useColorCommands.js:95`, the tool context
- for the wider fix: `src/core/document.js`, the merge files, `src/render/bodyMeshes.js`

## Proposed fix

**Decided 2026-12-17 (owner, asked at the end of the audit): the full fix.** Let a colour override carry opacity with no
colour, and resolve the colour from the theme when drawing. The small fix, passing the colour on screen to the tool, was
offered and not chosen.

1. Allow an override with `colorAlpha` and no `color`, in the document, its validation, the merge and the saved file.
2. `set_color` with opacity alone writes no colour, and so does the Inspector's Opacity slider on a body with no colour of
   its own. That replaces `ui-174`'s choice to store the colour on screen. Bodies with their own or recipe colours keep them.
3. `src/render/bodyMeshes.js` takes the colour from the theme and recolours on a theme change. Remove the `src/render/`
   import from `style.js`.
4. **Compatibility plan, written before any code:** what an older build does with an override that has no colour, and
   whether the format version has to change. Existing files keep the colour they saved; it cannot be told apart from a
   colour the user chose.

## Interaction model

No control changes. **Feedback:** only the opacity changes, and a see-through body with no colour of
its own follows the theme when it is switched.

## Documentation

The page that covers Opacity: say a body with no colour of its own follows the theme. Example: set Opacity to 50%, switch
**File ▾ → Appearance…** to Light, and the body takes Light's colour and stays see-through.

## Effort

M

## Testing

- Unit: `style.spec.js` writes no colour for opacity alone; save, load, undo and merge of an override with no colour,
  including against a copy that set one; an old file loads unchanged.
- E2E at `/`: in Light, run the tool through the live bridge and compare the painted colour before and after,
  then switch to Dark and check it follows. Do the same with the slider. Three viewports, all three engines.
- **Acceptance scenarios:** 10, 13, 22, 25. **Closed findings to re-run:** `ui-174`, `ai-056`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
