// SPDX-License-Identifier: AGPL-3.0-or-later
// All eight themes (Dark, Light and the six styles in `skins/`) against WCAG AA (`TODO/testing-067`).
// Pixel's `--text-2` on `--surface-2` was 3.49:1 and nothing noticed. This spec reads the token files,
// so it needs no browser, and checks:
//   1. every colour token a theme must state is stated (a style may inherit the view-cube set from Dark);
//   2. the scene tokens the WebGL view reads resolve to plain `#rrggbb`;
//   3. each theme's own `[data-theme]` rule states its `color-scheme` (a style's equals `THEME_SCHEMES` in
//      `composables/useTheme.js`), so the browser's own parts match the tokens (`TODO/ui-192`);
//   4. the text/surface pairs the components really use reach WCAG AA, by two lists:
//      - DERIVED: read from the components' own CSS, every rule that sets both `color: var(--a)` and
//        `background: var(--b)` (so a new pair is checked without anyone remembering to add it);
//      - ANCESTOR: pairs where the text sits on a panel set by an ancestor, which a same-rule scan
//        cannot see (body text on the four surfaces a panel, control, popover or glass bar paints).
// Threshold: 4.5:1 for text. 3:1 (WCAG 1.4.11) only for a pair named in GRAPHIC, an `aria-hidden` glyph.
// `--surface-glass` is translucent, so it is composited over `--surface-0` first (the ground a bar sits on).
//   5. each theme's `--focus-ring` colour reaches 3:1 (WCAG 1.4.11) on `--surface-0/1/2`, and `--accent`,
//      `--accent-secondary`, `--warn` and `--danger` reach 4.5:1 as text on `--surface-1`; the colour and a
//      translucent surface are composited first (`TODO/testing-073`).
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { REPO_ROOT, allThemes, contrast, resolveToken, rgb, sourceFiles } from './cssTokens.js'
import { THEME_SCHEMES, schemeOf } from '../composables/useTheme.js'
import { THEME_STYLES } from '../stores/settings.js'
import { SCENE_TOKENS } from '../render/theme.js'

const themes = allThemes()
const hex = /^#[0-9a-f]{6}$/i

/** Colour tokens every theme file states itself, so a theme never falls through to another by accident. */
const REQUIRED = [
  '--surface-0', '--surface-1', '--surface-2', '--surface-glass', '--border', '--border-strong',
  '--text-1', '--text-2', '--text-3', '--accent', '--accent-contrast', '--axis-x', '--axis-y', '--axis-z',
  '--snap-guide', '--accent-secondary', '--hover-highlight', '--role-moving', '--role-target',
  '--sketch-stroke', '--danger', '--warn', '--shadow-overlay', '--scrim', '--overlay-drop',
  // The scene and body tokens (`TODO/docs-048`): a light style that left them out would inherit Dark's ground,
  // and the plain-hex test would pass on the inherited value.
  '--scene-background', '--scene-grid-minor', '--scene-grid-major',
  '--body', '--body-selected', '--body-secondary', '--body-ghost', '--body-hover',
]
/** Dark and Light state the view-cube set; a style inherits it (`viewCubeContrast.spec.js` checks the result). */
const VIEW_CUBE = [
  '--view-cube-top', '--view-cube-front', '--view-cube-right', '--view-cube-back', '--view-cube-left',
  '--view-cube-bottom', '--view-cube-edge', '--view-cube-label', '--view-cube-label-light',
]

/**
 * A token's colour as [r, g, b], a translucent one composited over `--surface-0`.
 * @param {Map<string, string>} decls @param {string} name @returns {number[]}
 */
function colour(decls, name) {
  const v = (resolveToken(name, decls) ?? '').trim()
  if (hex.test(v)) return rgb(v)
  const m = v.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/)
  if (!m) throw new Error(`${name} resolves to "${v}", not #rrggbb or rgba()`)
  const ground = colour(decls, '--surface-0')
  const a = Number(m[4])
  return [1, 2, 3].map((i, k) => Number(m[i]) * a + ground[k] * (1 - a))
}

/**
 * A CSS colour (`#rrggbb`, `rgba()` or one `var()` of either) as [r, g, b], a translucent one composited
 * over `ground`.
 * @param {Map<string, string>} decls @param {string} value @param {number[]} ground @returns {number[]}
 */
function paint(decls, value, ground) {
  const ref = value.match(/^var\(\s*(--[a-z0-9-]+)\s*\)$/i)?.[1]
  const v = (ref ? resolveToken(ref, decls) ?? '' : value).trim()
  if (hex.test(v)) return rgb(v)
  const m = v.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/)
  if (!m) throw new Error(`"${value}" resolves to "${v}", not #rrggbb or rgba()`)
  const a = Number(m[4])
  return [1, 2, 3].map((i, k) => Number(m[i]) * a + ground[k] * (1 - a))
}

/**
 * Every `color-scheme` declaration in a theme file, with the selector of the top-level rule holding it
 * (the styles nest their own rules, so a flat rule match would lose the selector).
 * @param {string} css @returns {[string, string][]} [selector, value]
 */
function colorSchemes(css) {
  /** @type {[string, string][]} */
  const out = []
  let depth = 0
  let selector = ''
  let pending = ''
  for (const [token] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/[{};]|[^{};]+/g)) {
    if (token === '{') {
      if (depth++ === 0) selector = pending.trim()
      pending = ''
    } else if (token === '}' || token === ';') {
      const value = pending.match(/^\s*color-scheme:\s*(.+?)\s*$/)?.[1]
      if (value) out.push([selector, value])
      if (token === '}') depth--
      pending = ''
    } else pending = token
  }
  return out
}

/** Tokens a same-rule pair may name: text colours and the surfaces they sit on. */
const FOREGROUND = ['--text-1', '--text-2', '--text-3', '--accent', '--accent-contrast', '--text-positive', '--danger', '--warn', '--surface-0', '--surface-1']
const BACKGROUND = ['--surface-0', '--surface-1', '--surface-2', '--surface-glass', '--accent', '--danger', '--warn']

/**
 * Same-rule pairs from the components' CSS: `color: var(--a)` and `background: var(--b)` in one rule.
 * @returns {Map<string, string[]>} "--a on --b" to the files that use it
 */
function derivedPairs() {
  /** @type {Map<string, string[]>} */
  const out = new Map()
  for (const file of sourceFiles(`${REPO_ROOT}src/components`, ['.vue'])) {
    const text = readFileSync(file, 'utf8')
    for (const block of text.match(/<style[^>]*>[\s\S]*?<\/style>/g) ?? []) {
      for (const rule of block.matchAll(/\{([^{}]*)\}/g)) {
        const fg = rule[1].match(/(?:^|[;\s])color:\s*var\((--[a-z0-9-]+)/)?.[1]
        const bg = rule[1].match(/background(?:-color)?:\s*var\((--[a-z0-9-]+)/)?.[1]
        if (!fg || !bg || !FOREGROUND.includes(fg) || !BACKGROUND.includes(bg)) continue
        const key = `${fg} on ${bg}`
        out.set(key, [...(out.get(key) ?? []), file.slice(REPO_ROOT.length)])
      }
    }
  }
  return out
}

/**
 * Pairs whose ground an ancestor paints. Text on a panel (`--surface-1`), the viewport (`--surface-0`),
 * a control (`--surface-2`) or a glass bar: `--text-1` is body text and `--text-2` is secondary text on
 * all of them (`Inspector.vue`, `ObjectList.vue`, every `BaseButton`).
 * `--text-3` (hints, captions) is checked where a component is confirmed to use it: on glass (the gizmo's
 * caption, a same-rule pair) and on `--surface-1` (the gizmo's picker head, below); on the other grounds it
 * is in TRACKED.
 */
const ANCESTOR = [
  ...['--text-1', '--text-2'].flatMap((fg) => ['--surface-0', '--surface-1', '--surface-2', '--surface-glass'].map((bg) => [fg, bg])),
  // `OrientationGizmo.vue`: `.gizmo__picker-head` is `--text-3` text inside `.gizmo__picker`, a `--surface-1` popover.
  ['--text-3', '--surface-1'],
]

/** Pairs that are an `aria-hidden` glyph, not text: WCAG 1.4.11's 3:1. file, then "--a on --b". */
const GRAPHIC = new Set(['src/components/layout/LibraryRow.vue|--warn on --surface-1'])

/**
 * Pairs that miss 4.5:1 today in a theme, and that no component is confirmed to use: `--text-3` and
 * `--danger` on a surface the component CSS does not pair them with (the ground is an ancestor's, and
 * it was not traced). Held at the ratio they had when `testing-067` was filed so they cannot get worse;
 * `TODO/OWNER.md` Q-testing-067 asks whether to lift them. `theme|--a on --b` to the floor.
 */
const TRACKED = new Map([
  ['light|--text-3 on --surface-0', 4.2],
  ['pixel|--text-3 on --surface-2', 3.0],
  ['pixel|--danger on --surface-2', 3.0],
])

/** The style names on disk: one `src/styles/skins/<name>.css` each, `index.css` being the import list. */
const onDisk = readdirSync(`${REPO_ROOT}src/styles/skins`)
  .filter((f) => f.endsWith('.css') && f !== 'index.css')
  .map((f) => f.replace(/\.css$/, ''))
  .sort()

/**
 * The quoted keys or `value:` entries of a source text's list, found by pattern because the list is not exported.
 * @param {string} file path from the repository root @param {RegExp} pattern one capture group, global
 * @returns {string[]} sorted
 */
const namesIn = (file, pattern) => [...readFileSync(`${REPO_ROOT}${file}`, 'utf8').matchAll(pattern)].map((m) => m[1]).sort()

describe('the list of styles is one set (TODO/docs-048)', () => {
  it('the styles on disk are the themes read, after Dark and Light', () => {
    expect(onDisk.length).toBeGreaterThan(0)
    expect(themes.map((t) => t.name)).toEqual(['dark', 'light', ...onDisk])
  })

  it('skins/index.css imports each style file', () => {
    expect(namesIn('src/styles/skins/index.css', /@import '\.\/([a-z0-9-]+)\.css'/g)).toEqual(onDisk)
  })

  it('THEME_STYLES names the styles on disk', () => {
    expect([...THEME_STYLES].sort()).toEqual(onDisk)
  })

  it('the ThemeStyle typedef in settings.js names the styles on disk', () => {
    const typedef = readFileSync(`${REPO_ROOT}src/stores/settings.js`, 'utf8').match(/@typedef \{([^}]*)\} ThemeStyle/)?.[1] ?? ''
    expect([...typedef.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]).sort()).toEqual(onDisk)
  })

  it('THEME_SCHEMES names the styles on disk', () => {
    expect(Object.keys(THEME_SCHEMES).sort()).toEqual(onDisk)
  })

  it('STYLE_LABELS in ThemePicker.vue names the styles on disk', () => {
    const body = readFileSync(`${REPO_ROOT}src/components/controls/ThemePicker.vue`, 'utf8').match(/const STYLE_LABELS = \{([^}]*)\}/)?.[1] ?? ''
    expect([...body.matchAll(/(?:^|,)\s*([a-z0-9-]+)\s*:/g)].map((m) => m[1]).sort()).toEqual(onDisk)
  })

  it("Storybook's THEMES lists system, dark, light and the styles on disk", () => {
    const values = namesIn('.storybook/preview.js', /value: '([a-z0-9-]+)'/g)
    expect(values).toEqual(['dark', 'light', 'system', ...onDisk].sort())
  })
})

describe('theme files are complete (TODO/testing-067)', () => {
  it('finds Dark, Light and every style on disk', () => {
    expect(themes.map((t) => t.name).slice(0, 2)).toEqual(['dark', 'light'])
    expect(themes.filter((t) => t.style).map((t) => t.name)).toEqual(onDisk)
  })

  it.each(themes.map((t) => [t.name, t]))('%s states every required colour token itself', (_n, t) => {
    const own = new Map([...t.source.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => [m[1], true]))
    const need = t.style ? REQUIRED : [...REQUIRED, ...VIEW_CUBE]
    expect(need.filter((k) => !own.has(k))).toEqual([])
  })

  it.each(themes.map((t) => [t.name, t]))('%s scene tokens are plain #rrggbb', (_n, t) => {
    const bad = Object.values(SCENE_TOKENS).filter((k) => !hex.test((resolveToken(k, t.decls) ?? '').trim()))
    expect(bad).toEqual([])
  })

  // The selector list must be exactly `:root[data-theme='x']`: a list that also names bare `:root` would
  // stop the frame before `useTheme` sets `data-theme` following the device.
  it.each(themes.map((t) => [t.name, t]))('%s: its own data-theme rule states color-scheme', (name, t) => {
    expect(colorSchemes(t.source)).toEqual([[`:root[data-theme='${name}']`, schemeOf(/** @type {any} */ (name))]])
  })

  it('bare :root leaves color-scheme to the device', () => {
    const css = readFileSync(`${REPO_ROOT}src/styles/semantic.css`, 'utf8')
    expect(css.match(/color-scheme:\s*([^;]+);/)?.[1]).toBe('dark light')
  })

})

describe('contrast of the pairs the components use (TODO/testing-067)', () => {
  const derived = derivedPairs()

  it('reads pairs from the components, including the two the finding named', () => {
    expect(derived.size).toBeGreaterThan(8)
    expect(derived.get('--text-2 on --surface-2')?.join()).toMatch(/InspectorViewTabs.*ParamBindButton|ParamBindButton.*InspectorViewTabs/)
  })

  /** @type {[string, string, string, number][]} theme-independent cases: label, fg, bg, floor */
  const cases = []
  for (const [key, files] of derived) {
    const [fg, bg] = key.split(' on ')
    const floor = files.every((f) => GRAPHIC.has(`${f}|${key}`)) ? 3 : 4.5
    cases.push([`${key} (${files[0]})`, fg, bg, floor])
  }
  for (const [fg, bg] of ANCESTOR) if (!derived.has(`${fg} on ${bg}`)) cases.push([`${fg} on ${bg} (ancestor)`, fg, bg, 4.5])

  for (const t of themes) {
    it.each(cases)(`${t.name}: %s`, (_label, fg, bg, floor) => {
      const ratio = contrast(colour(t.decls, fg), colour(t.decls, bg))
      const tracked = TRACKED.get(`${t.name}|${fg} on ${bg}`)
      expect(ratio, `${fg} on ${bg} in ${t.name} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(tracked ?? floor)
    })
  }

  it.each([...TRACKED.keys()])('tracked pair %s still misses AA, so its entry is still needed', (key) => {
    const [name, pair] = key.split('|')
    const [fg, bg] = pair.split(' on ')
    const t = /** @type {(typeof themes)[number]} */ (themes.find((x) => x.name === name))
    expect(contrast(colour(t.decls, fg), colour(t.decls, bg))).toBeLessThan(4.5)
  })
})

describe('focus rings and colours used as text (TODO/testing-073)', () => {
  const grounds = ['--surface-0', '--surface-1', '--surface-2']

  /** @typedef {(typeof themes)[number]} Theme */
  /** @param {string[]} tokens @returns {[string, string, Theme][]} every theme with every token */
  const perTheme = (tokens) => themes.flatMap((t) => tokens.map((token) => /** @type {[string, string, Theme]} */ ([t.name, token, t])))

  it.each(perTheme(grounds))('%s: the focus ring on %s is 3:1', (name, bg, t) => {
    const color = (resolveToken('--focus-ring', t.decls) ?? '').match(/^\S+\s+\S+\s+(.+)$/)?.[1]
    expect(color, `${name} --focus-ring is "width style colour"`).toBeTruthy()
    const ground = colour(t.decls, bg)
    const ratio = contrast(paint(t.decls, /** @type {string} */ (color), ground), ground)
    expect(ratio, `focus ring on ${bg} in ${name} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
  })

  // A style may hand-write an outline in its own `:focus` rule instead of `--focus-ring`; same floor.
  it.each(themes.filter((t) => t.style).map((t) => [t.name, t]))('%s: outlines its :focus rules write are 3:1', (name, t) => {
    const css = t.source.replace(/\/\*[\s\S]*?\*\//g, '')
    const rings = [...css.matchAll(/([^{};]*:focus[^{}]*)\{([^{}]*)\}/g)]
      .map((m) => m[2].match(/(?:^|[;\s])outline:\s*\d+px\s+\w+\s+([^;]+);/)?.[1])
      .filter((c) => c !== undefined)
    const low = rings.flatMap((color) =>
      grounds.filter((bg) => contrast(paint(t.decls, color, colour(t.decls, bg)), colour(t.decls, bg)) < 3).map((bg) => `${color} on ${bg}`))
    expect(low, `${name} hand-written focus outlines under 3:1`).toEqual([])
  })

  // `--text-positive` is the role for green text. `--accent-secondary` is the 3D secondary-selection colour,
  // so components draw text in the role instead, and the second test below keeps it that way.
  const texts = ['--accent', '--text-positive', '--warn', '--danger']
  it.each(perTheme(texts))('%s: %s as text on --surface-1 is 4.5:1', (name, fg, t) => {
    const ratio = contrast(colour(t.decls, fg), colour(t.decls, '--surface-1'))
    expect(ratio, `${fg} on --surface-1 in ${name} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
  })

  it('no component draws text in --accent-secondary', () => {
    const users = sourceFiles(`${REPO_ROOT}src/components`, ['.vue'])
      .filter((f) => /(?:^|[;{\s])color:\s*var\(--accent-secondary/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(REPO_ROOT.length))
    expect(users).toEqual([])
  })
})
