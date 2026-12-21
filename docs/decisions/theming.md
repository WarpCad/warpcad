# Theming: which files to edit to restyle WarpCad

**Status:** accepted 2026-11-14, closing `TODO/ui-111` (the theme architecture umbrella). This page is for whoever restyles
the app. It is not end-user Help: the user-facing part (choosing System, Dark or Light) is in [`docs/help.md`](../help.md#light-and-dark).
No library is chosen here, so there is no options table. The three owner decisions of 2026-11-10 were: base components live
in the existing component folders, themes are System, Dark and Light chosen in the app, and the guard is a Vitest spec.

## Where each kind of change goes

| To change | Edit | Notes |
|---|---|---|
| The palette, type sizes, spacing steps, radii, durations | `src/styles/base.css` | Raw values with no meaning. Every other layer reads these. |
| What a role means (`--surface-0`, `--text-1`, `--accent`, `--z-modal`, `--text-size-sm`, `--scene-background`) | `src/styles/semantic.css` | Role names stay stable, so no component changes. |
| One theme's look | `src/styles/themes/dark.css`, `src/styles/themes/light.css` | Each redefines the same set of roles. A new theme is a third file plus an `@import` in `src/styles/index.css`. For a look that goes past tokens, see Styles below. |
| Reduced motion | `src/styles/reset.css` | One rule zeroes `--duration-1` and `--duration-2`. Looping spinners and the tier crossfade carry their own handling. |
| Which theme is active, and the choice offered to the user | `src/composables/useTheme.js`, `src/stores/settings.js` | `useTheme` is the only reader of `prefers-color-scheme`. It writes `<html data-theme>`. |
| The 3D view's colours | the `--scene-*`, `--axis-*` and body tokens in the theme files; `src/render/theme.js` maps them | The renderer reads the tokens once per theme change, never per frame. `src/render/theme.spec.js` holds the JS fallback equal to the CSS. |
| How buttons, fields, dialogs, toasts, chips look | the base components in `src/components/controls/`, `display/` and `layout/` (`BaseButton`, `IconButton`, `TextInput`, `NumberField`, `BaseDialog`, `BaseToast`, `BaseChip` and the rest) | Restyling one restyles it everywhere it is used. |

### Form fields and the base parts (`TODO/ui-185`)

`TODO/ui-115` built `TextInput`, `SelectInput`, `FieldLabel`, `FileInput` and `NumberField`, and this page used to say the app
used them. It did not: until `TODO/ui-185` most fields were hand-written `<select>`, `<input>` and `<textarea>` elements with a
local `__input` rule, so a style reached the number fields and two selects and left every other field in the default shape.
`ui-185` moves them over one family at a time, and `src/styles/guard-allowlist.json` is the ledger: an entry per file and rule that
still has a raw control, which the guard fails on when the file no longer has one. **Selects** moved first (`SelectInput`, with
a `dense` 32 px variant for the Library rows; it has an explicit height because WebKit ignores `min-height` on a native select).

**Text inputs** followed: `TextInput` now has an uncontrolled mode (leave `modelValue` out and it never holds the text, which is how the key and token
password fields keep a secret out of any ref: read it through the component ref at the moment of use), a `mono` face for names and links, and
a `dense` variant for the Inspector's read-only values; `FieldLabel` wraps the labelled ones. The guard treats `type="color"` like `hidden`: a swatch
is a picker the browser draws, not a field a style restyles. Two engine facts to know when a style changes a select: WebKit (every iPhone and
iPad) draws a native select with its own corner and ignores `border-radius` (the border and sizes do follow the style), and it needs the
explicit `height` `SelectInput` sets. **Text areas** are a new part, `TextArea`: a `<textarea>` that wears the same `.text-input` class as `TextInput`, so one rule restyles both, with `mono` (formulas, links) and `fixed` (no drag handle) variants. **Tick boxes and radios** are a new part, `CheckboxRow`: the `<label>` and `<input>` pair with tap-size row, 20 px box and the shared focus ring. `class` lands on the row, every other attribute (including `data-testid`) on the input, and `row-attrs` carries what belongs on the label; it works with `v-model` (a boolean, an array or a radio group) or with `:checked` and `@change`. **Sliders and file pickers** closed the task: `RangeInput` is the pill track and tap-tall thumb the Opacity row drew by hand, now the one slider (`touch-action: pan-y`, so dragging up or down still scrolls), and the three hidden file inputs use the existing `FileInput`. The allow-list now holds only the `raw-button` entries `TODO/ui-186` left, each with its reason in `BUTTON_WHY`.


## Styles

Besides the two base themes there are six **styles**: `kids`, `glass`, `deco`, `minimal`, `blueprint` and `pixel`, one file
each in `src/styles/skins/`, imported by `src/main.js` through `src/styles/skins/index.css` (and by Storybook, whose Theme
menu and `Themes/Showcase` story show them). The user picks one under File ▾ → Appearance (`ThemePicker.vue`, since `TODO/ui-151`); the end-user page is
[`docs/help.md`](../help.md#styles).

A style is more than a theme. A theme only redefines tokens; a style also restyles the base components by class name
(button shape, borders, textures, ornament, type), because recolouring alone gave six versions of the same interface. Every
rule in a style file is nested under its own `:root[data-theme='<name>']`, so it applies only while that style is chosen.
The one exception is the top-level `.theme-swatch--<name>` rule, which draws the style's tile in the Appearance picker.

| To change | Edit |
|---|---|
| A style's look | its file in `src/styles/skins/` |
| The list of styles, their order | `THEME_STYLES` in `src/stores/settings.js`, `STYLE_LABELS` in `src/components/controls/ThemePicker.vue`, `skins/index.css` |
| Whether a style is light or dark | `THEME_SCHEMES` in `src/composables/useTheme.js` and the file's `color-scheme`; keep them in step |
| A style's picker tile | the `.theme-swatch--<name>` rule at the top of its file |

### To add a style (`TODO/docs-048`)

Seven places (six of them checked), and `src/styles/themeContrast.spec.js` fails on any that is missed (the style names are read from `skins/*.css` on disk):

1. `src/styles/skins/<name>.css`: every rule nested under `:root[data-theme='<name>']`, its own `color-scheme`, every colour token in `REQUIRED` (including the `--scene-*` and `--body*` ones, stated in the file and not inherited from Dark), and a top-level `.theme-swatch--<name>` rule.
2. `src/styles/skins/index.css`: the `@import './<name>.css'`.
3. `THEME_STYLES` and the `ThemeStyle` typedef in `src/stores/settings.js`.
4. `THEME_SCHEMES` in `src/composables/useTheme.js` (`'light'` or `'dark'`, equal to the file's `color-scheme`).
5. `STYLE_LABELS` in `src/components/controls/ThemePicker.vue`.
6. `THEMES` in `.storybook/preview.js`.
7. The style list and a sentence on its look in [`docs/appearance.md`](../appearance.md#styles), which the spec cannot check.

The old seventh place, a hard-coded list of names in `themeContrast.spec.js`, is gone. `src/styles/skinSelectors.spec.js` also fails when a class a style file names exists in no `.vue` under `src/components/` or `src/views/` (a renamed component class would otherwise drop that style's treatment without a sound). Its allow-list is the Storybook stand-ins `.sb-surface` and `.showcase*`, and `.theme-swatch--<style>`, which `ThemePicker.vue` builds in a template expression. `src/components/controls/fieldInvalid.css` is a base-part stylesheet, not a style file: a style never writes an invalid rule (`style-invalid-field`), so the test has nothing to allow for it.

How it fits the rest:

- **`useTheme`**: `resolved` is the painted theme's name (`'dark'`, `'light'` or a style) and is what `<html data-theme>`
  carries; `scheme` is its brightness. The Help pictures and the renderer's fallback palette read `scheme`. `onChange`
  fires on any change of name, so a switch between two dark themes still recolours the 3D view.
- **The 3D view** reads each style's `--scene-*` and body tokens like any theme's, so each must stay a plain `#rrggbb`.
- **Dense clusters keep their geometry.** A style's button padding must not grow the navigation cluster over the grid
  readout at phone width, so each file restores `.chrome__mode`'s own sizing.
- **Fonts.** The CSP allows fonts from `'self'` only, so the display faces the styles depend on are bundled from
  Fontsource: Fredoka (Kids), Chewy (Kids headings), Limelight (Art Deco titles), Architects Daughter (Blueprint) and
  Silkscreen (Pixel labels). Chosen 2026-11-15 by the owner; `OFL-1.1` was added to `npm run licenses` for them (Chewy is
  Apache-2.0). Each face is fetched only when first drawn and is not precached. The other faces the stacks name
  (Josefin Sans, Instrument Serif, Inter, IBM Plex Mono) are used only where installed; their system fallbacks carry those
  styles well enough. Storybook loads the same bundled files, so it previews what the app shows.

  | Option | Why not |
  |---|---|
  | Fontsource packages (chosen) | Versioned, licence in each package's metadata, so `npm run licenses` and the third-party notices see it. Repo: 6.3k stars, 44 open issues, pushed 2026-11-09; packages 5.3.0 of 2026-07. |
  | Google Fonts stylesheet | Blocked by the CSP (`font-src 'self' data:`), and a request to a third party on every load. |
  | Hand-copied `.woff2` files under `public/` | No version or licence record; an update means re-downloading by hand. |
  | No web fonts | Pixel and Blueprint lose the lettering their look depends on. |

- **`src/styles/themeContrast.spec.js` covers all eight themes** (`TODO/testing-067`): every required colour token, the scene and body ones included, is stated by
  the theme itself (a style may inherit the view-cube set from Dark), the scene tokens are plain `#rrggbb`, each style's
  `color-scheme` equals `THEME_SCHEMES`, and the text and surface pairs the components use reach WCAG AA (4.5:1; 3:1 only for an
  `aria-hidden` glyph). The pairs are read from the components' own CSS (a rule setting both `color` and `background` from tokens),
  plus a short list for text on an ancestor's ground. Glass is composited over `--surface-0` first. A pair that still misses AA and
  that no component is confirmed to use is held at a floor in the spec's `TRACKED` map, so it cannot get worse. Contrast helpers
  live in `cssTokens.js` and are shared with `viewCubeContrast.spec.js`.

## The three hand-copied values

`--surface-0` is also written, on purpose, in three places that load before the token files or outside this repository:

- `index.html`, the first-paint background, dark and light. `src/styles/tokens.spec.js` fails if it drifts from the token.
- `vite.config.js`, the web manifest's `background_color` and `theme_color`. The same spec checks it.
- `../warpcad-native/src-tauri/tauri.conf.json`, `backgroundColor`. `src/styles/guard.spec.js` checks it whenever the native repository is checked out beside this one (it is skipped otherwise), so change it with `--surface-0` and run the spec in a workspace that has both.

## The guard

`src/styles/guard.spec.js` (rules in `src/styles/guardScan.js`) fails on a raw colour, a numeric `z-index`, a numeric
`font-size` or `font-weight`, a numeric `border-radius` (`--radius-xs/-sm/-md/-lg/-pill/-round/-thumb`, or `0`), a `var(--x, literal)` fallback, or a `var()` naming a token nothing defines, anywhere under
`src/` outside `src/styles/`. It is strict: the only allow-list is the raw-control one below. Numeric `padding` and `gap` (and their `-top`, `-left`, `row-gap` forms) must be `--space-1…8` or the half steps `--space-4h` (10px) and `--space-5h` (14px), or `0`; `margin` is not guarded. Off-scale values were snapped to the nearest step when `TODO/ui-123` part 2 landed.

### Rules added by `TODO/testing-066`

Each one has a failing fixture in `guard.spec.js`. Every style redefines the token a rule points at, so a literal ignores the chosen style.

| Rule | Fails on | Use instead |
|---|---|---|
| `style-focus-ring` | `outline: 2px solid var(--accent)` | `outline: var(--focus-ring)` |
| `style-tap` | a `width`/`height` (or `min-`/`max-`, `inline-size`, `block-size`) literal of 36 to 48 px | `var(--tap)`, `var(--tap-compact)`, or `max(48px, var(--tap))` for a larger floor |
| `style-blur` | `backdrop-filter: blur(6px)` | `var(--blur-panel)` (6px) or `var(--blur-panel-lg)` (8px); Pixel sets both to `none` |
| `style-font-stack` | a `font-family` (or `font` shorthand) naming faces | `var(--font)` or `var(--font-mono)` |
| `style-fixed-top` | `position: fixed; top: 64px` (any literal from 48 to 72 px) | `calc(var(--layout-header-bottom) + 12px)`, so the overlay clears the top safe area (`TODO/ui-189`) |
| `style-easing` | a `transition` or `animation` with a duration token and a literal easing (`ease`, `ease-out`, `linear`, `cubic-bezier()`, `steps()`) | `var(--ease-standard)` after the duration; Kids overshoots, Glass eases gently, Pixel steps it (`TODO/ui-195`) |
| `style-disabled-opacity` | a literal `opacity` (other than `1`) in a rule whose selector says `disabled` | `opacity: var(--opacity-disabled)` (0.45); one value dims every disabled control (`TODO/ui-195`) |
| `style-base-name` | `var(--font-size-N)` or `var(--font-weight-N)` in a component | the role: `--text-size-*`, `--weight-regular`/`-medium`/`-bold`. A style overrides the roles, not the base scale (`TODO/ui-195`) |
| `raw-select`, `raw-text-input`, `raw-textarea`, `raw-checkbox`, `raw-range`, `raw-file` | a native control in a template outside `src/components/controls/` | the base part (`SelectInput`, `TextInput`, `NumberField`, `TextArea`, `CheckboxRow`, `RangeInput`, `FileInput`) |
| `style-invalid-field` | a rule outside the base parts whose selector holds `[aria-invalid` or `--invalid` | pass `invalid` to `TextInput`, `SelectInput`, `TextArea` or `NumberField`: one rule in `src/components/controls/fieldInvalid.css` draws `--field-invalid-border` (default `--danger`) at a specificity that beats every style's own field `border`. A style changes the mark by setting the token, never by writing an invalid rule (`TODO/ui-198`) |
| `svg-attr-color` | a colour literal or named colour in an SVG `fill`, `stroke`, `stop-color` ... attribute | a token through CSS, or `currentColor` |

The colour rules also catch `oklch()`, `oklab()`, `lab()`, `lch()`, `hwb()` and `color()` (`color-mix()` of tokens is fine), named colours in `style=` / `:style=`,
and colours in JavaScript anywhere under `src/` (quoted `#hex`, quoted colour functions, a named colour given to a `color`, `background`, `fill` or `stroke` key or to `setAttribute`).
`0xRRGGBB` is read only in `src/render/` and `src/components/`, where it is a colour and not a bit mask. A template literal that computes a colour from numbers is not a literal. `src/core/kernel/recipes/` is exempt: a bolt's `headColor: 'gray'` is the model's own data.

**Exemptions.** Three tap-size literals stay, listed with reasons in `TAP_EXEMPT` (`guardScan.js`), and the spec fails when one stops matching: the Split sheet's pinned 36 px title line, the sketch toolbar's 46 px sides stepper, and the 46 px style thumbnail. (A fourth, the Tilt marks' `44px` slider inset, went when `TODO/ui-185` moved the slider onto `RangeInput` and the marks onto its thumb travel.)

**The raw-control allow-list** is `src/styles/guard-allowlist.json`: each file that has a native control today, with its count. It only shrinks. The spec fails when a file's count drops
below its entry (lower or delete the entry), and when a file with no entry gains a control. `TODO/ui-185` moves the controls onto the base parts and empties it.

## How to check a restyle

`npx vitest run src/styles` for the guard, the token specs and the contrast spec, then `npm run docs:media` (every docs picture is generated, and
`e2e/docs-media.spec.js` compares them) and a layout e2e run. A snapshot diff after a deliberate restyle is expected; list it in
the commit.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
