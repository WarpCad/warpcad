// SPDX-License-Identifier: AGPL-3.0-or-later
// Guards the rule in CLAUDE.md that colours (and z-index, font size and weight) are tokens, never literals
// (`TODO/testing-036`). Rules live in `guardScan.js`. Violations are phased in by an allow-list of
// nothing: the allow-list `ui-118` emptied is gone, so any violation fails. Radius, padding and gap are guarded
// (`TODO/ui-123`); margin is not.
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { REPO_ROOT, rel, sourceFiles, surface0 } from './cssTokens.js'
import { BUTTON_WHY, FOCUS_OUTLINE_EXEMPT, TAP_EXEMPT, compareToAllowlist, definedVariables, scanFile, scanScriptColours, scanStyleBlocks } from './guardScan.js'

const srcRoot = `${REPO_ROOT}src`
const files = sourceFiles(srcRoot, ['.vue', '.js', '.css']).filter((f) => !f.includes('/__fixtures__/'))
const texts = new Map(files.map((f) => [rel(f), readFileSync(f, 'utf-8')]))
/** Rules the allow-list may hold: the raw-control ones. `TODO/ui-185` empties it. Every other rule has no allowance. */
const ALLOW = JSON.parse(readFileSync(new URL('./guard-allowlist.json', import.meta.url), 'utf-8'))
const defined = new Set([...texts.values()].flatMap((t) => [...definedVariables(t)]))

/** Wrap a style body in a minimal component. */
/** @param {string} css @returns {string} */
const vue = (css) => `<template><div /></template>\n<style scoped>\n${css}\n</style>\n`
/** @param {{ rule: string }[]} vs @returns {string[]} */
const names = (vs) => vs.map((v) => v.rule)

describe('the tree is strict', () => {
  it('has no violation of any rule', () => {
    const scanned = [...texts].map(([file, text]) => ({ file, violations: scanFile(file, text, defined) }))
    const errors = compareToAllowlist(ALLOW, scanned)
    expect(errors, errors.join('\n')).toEqual([])
  })

  it('the allow-list holds only raw-control rules, and every entry names a file under src/', () => {
    for (const [rule, byFile] of Object.entries(ALLOW)) {
      expect(rule, `${rule} may not have an allowance`).toMatch(/^raw-/)
      for (const [file, n] of Object.entries(/** @type {Record<string, number>} */ (byFile))) {
        expect(texts.has(file), `${file} in the allow-list does not exist`).toBe(true)
        expect(n).toBeGreaterThan(0)
      }
    }
  })

  it('every tap-size exemption still matches a declaration, so none outlives its code', () => {
    for (const e of TAP_EXEMPT) {
      const text = texts.get(e.file)
      expect(text, `${e.file} does not exist`).toBeDefined()
      const hits = scanStyleBlocks(/** @type {string} */ (text), defined).filter((v) => v.rule === 'style-tap' && v.text === e.text)
      expect(hits.length, `${e.file} no longer has "${e.text}"; delete its exemption`).toBeGreaterThan(0)
      expect(e.why.length).toBeGreaterThan(10)
    }
  })
})

describe('focus-outline exemptions', () => {
  it('every exemption still matches a rule, and says why', () => {
    for (const e of FOCUS_OUTLINE_EXEMPT) {
      const text = texts.get(e.file)
      expect(text, `${e.file} does not exist`).toBeDefined()
      expect(/** @type {string} */ (text).replace(/\s+/g, ' '), `${e.file} no longer has "${e.selector}"; delete its exemption`).toContain(e.selector)
      expect(e.why.length).toBeGreaterThan(10)
    }
  })
})

describe('each rule bites, naming the file, line and fix', () => {
  it('a :focus-visible rule that drops the outline without drawing var(--focus-ring) (TODO/ui-193)', () => {
    const bad = [
      '.a:focus-visible { outline: none; border-color: var(--accent); }',
      '.b:hover,\n.b:focus-visible:not(:disabled) { outline: 0; }',
      '.c:focus-visible { outline-style: none; box-shadow: 0 0 0 2px var(--accent); }',
    ].join('\n')
    const vs = scanStyleBlocks(vue(bad), defined)
    expect(names(vs)).toEqual(Array(3).fill('style-focus-outline'))
    expect(vs[0].line).toBe(3)
    expect(vs[0].fix).toContain('--focus-ring')
    const ok = [
      '.a:focus { outline: none; }',
      '.b:focus-visible { outline: none; outline: var(--focus-ring); }',
      '.c:focus-visible { outline: none; }\n.c:focus-visible .c__glyph { outline: var(--focus-ring); }',
      '.d:not(.x, .y):focus-visible { outline: none; }\n.d:not(.x, .y):focus-visible::after { outline: var(--focus-ring); }',
      '.e:focus-visible { outline: var(--focus-ring); }',
    ].join('\n')
    expect(scanStyleBlocks(vue(ok), defined)).toEqual([])
  })

  it('a transition or animation that names a duration token but a literal easing (TODO/ui-195)', () => {
    const d = new Set([...defined, '--duration-fast', '--duration-base', '--ease-standard'])
    const bad = '.a { transition: transform var(--duration-fast) ease; }\n.b { transition: grid-template-columns var(--duration-base) ease-out; }\n.c { animation: spin var(--duration-base) linear infinite; }'
    const vs = scanStyleBlocks(vue(bad), d)
    expect(names(vs)).toEqual(Array(3).fill('style-easing'))
    expect(vs[0].fix).toContain('--ease-standard')
    const ok = '.a { transition: transform var(--duration-fast) var(--ease-standard); }\n.b { transition: none; }\n.c { animation: spin 1s linear infinite; }'
    expect(scanStyleBlocks(vue(ok), d)).toEqual([])
  })

  it('a literal opacity in a disabled rule (TODO/ui-195)', () => {
    const d = new Set([...defined, '--opacity-disabled'])
    const bad = '.a:disabled { opacity: 0.45; }\n.b[aria-disabled=\'true\'] > span { opacity: 0.5; }\n.c[data-disabled=\'true\'] .c__face { opacity: 0.55; }'
    const vs = scanStyleBlocks(vue(bad), d)
    expect(names(vs)).toEqual(Array(3).fill('style-disabled-opacity'))
    expect(vs[0].fix).toContain('--opacity-disabled')
    const ok = '.a:disabled { opacity: var(--opacity-disabled); }\n.b:disabled { opacity: 1; }\n.c:hover { opacity: 0.5; }'
    expect(scanStyleBlocks(vue(ok), d)).toEqual([])
  })

  it('a caller rule that draws an invalid field itself (TODO/ui-198)', () => {
    const d = new Set([...defined, '--field-invalid-border'])
    const bad = ".a[aria-invalid='true'] { border-color: var(--danger); }\n.b input[aria-invalid] { outline: 1px solid var(--danger); }\n.c--invalid { border-color: var(--danger); }"
    const vs = scanStyleBlocks(vue(bad), d)
    expect(names(vs)).toEqual(Array(3).fill('style-invalid-field'))
    expect(vs[0].fix).toContain('invalid')
    const ok = ".a:focus { border-color: var(--accent); }\n.b__hint { color: var(--text-2); }\n.c[aria-busy='true'] { opacity: 1; }"
    expect(scanStyleBlocks(vue(ok), d)).toEqual([])
  })

  it('a base scale name read from a component (TODO/ui-195)', () => {
    const d = new Set([...defined, '--font-size-5', '--font-weight-1', '--text-size-lg', '--weight-medium'])
    const vs = scanStyleBlocks(vue('.a { font-size: var(--font-size-5); font-weight: var(--font-weight-1); }'), d)
    expect(names(vs)).toEqual(['style-base-name', 'style-base-name'])
    expect(vs[0].fix).toContain('--text-size-')
    expect(scanStyleBlocks(vue('.a { font-size: var(--text-size-lg); font-weight: var(--weight-medium); }'), d)).toEqual([])
  })

  it('the focus-outline rule also reaches the style sheets, where only an exempt selector passes', () => {
    const css = '.z:focus-visible { outline: none; }'
    expect(names(scanFile('src/styles/skins/x.css', css, defined))).toEqual(['style-focus-outline'])
  })

  it('colour literals in a style block: hex, rgb(), hsla() and named colours', () => {
    const vs = scanStyleBlocks(vue('.a {\n  color: #ff0000;\n  background: rgba(0, 0, 0, 0.5);\n  border: 1px solid red;\n  fill: hsl(10 20% 30%);\n}'), defined)
    expect(names(vs)).toEqual(['style-color', 'style-color', 'style-color', 'style-color'])
    expect(vs[0].line).toBe(4)
    expect(vs[0].text).toContain('#ff0000')
    expect(vs[0].fix).toContain('src/styles/semantic.css')
  })

  it('allows transparent, currentColor, inherit, tokens, selectors and ids', () => {
    const css = '#app .row:hover {\n  color: inherit;\n  background: transparent;\n  border-color: currentColor;\n  fill: var(--accent);\n  content: "red";\n  font-family: var(--font);\n  backdrop-filter: none;\n  outline: var(--focus-ring);\n  min-height: var(--tap);\n}'
    expect(scanStyleBlocks(vue(css), defined)).toEqual([])
  })

  it('z-index with a number, but not a token or calc() on one', () => {
    expect(names(scanStyleBlocks(vue('.a { z-index: 10; }\n.b { z-index: -1; }'), defined))).toEqual(['style-z-index', 'style-z-index'])
    expect(scanStyleBlocks(vue('.a { z-index: var(--z-panel); z-index: calc(var(--z-panel) + 1); }'), defined)).toEqual([])
  })

  it('font-size and font-weight with a number, but not a token', () => {
    expect(names(scanStyleBlocks(vue('.a { font-size: 12px; font-weight: 600; }'), defined))).toEqual(['style-font', 'style-font'])
    expect(scanStyleBlocks(vue('.a { font-size: var(--text-size-sm); font-weight: var(--weight-bold); }'), new Set(['--text-size-sm', '--weight-bold']))).toEqual([])
  })

  it('border-radius with a number, but not 0 or a token', () => {
    const bad = '.a { border-radius: 4px; border-radius: 50%; border-radius: 12px 12px 0 0; border-top-left-radius: 3px; border-radius: calc(var(--radius-sm) - 2px); }'
    expect(names(scanStyleBlocks(vue(bad), defined))).toEqual(Array(5).fill('style-radius'))
    const vs = scanStyleBlocks(vue('.a { border-radius: 4px; }'), defined)
    expect(vs[0].fix).toContain('--radius-')
    const ok = '.a { border-radius: 0; border-radius: var(--radius-sm); border-radius: 0 var(--radius-sm) var(--radius-sm) 0; border-radius: var(--radius-round); }'
    expect(scanStyleBlocks(vue(ok), defined)).toEqual([])
  })

  it('padding and gap with a number, but not 0 or a token', () => {
    const bad = '.a { padding: 8px 12px; gap: 4px; row-gap: 2px; padding-left: 0.5rem; padding-bottom: calc(12px + var(--layout-safe-bottom)); }'
    expect(names(scanStyleBlocks(vue(bad), defined))).toEqual(Array(5).fill('style-spacing'))
    const vs = scanStyleBlocks(vue('.a { gap: 4px; }'), defined)
    expect(vs[0].fix).toContain('--space-')
    const ok = '.a { padding: 0 var(--space-4); gap: var(--space-2); padding-bottom: calc(var(--space-5) + var(--layout-safe-bottom)); margin: 4px; }'
    expect(scanStyleBlocks(vue(ok), new Set([...defined, '--space-4', '--space-2', '--space-5']))).toEqual([])
  })

  it('a var() fallback that is not itself a var()', () => {
    const vs = scanStyleBlocks(vue('.a { margin: var(--layout-x, 4px); gap: var(--layout-x, var(--layout-x)); }'), new Set(['--layout-x']))
    expect(names(vs)).toEqual(['style-var-fallback'])
  })

  it('a var() naming something defined nowhere under src/', () => {
    const vs = scanStyleBlocks(vue('.a { color: var(--nope-nothing); }'), defined)
    expect(names(vs)).toEqual(['style-var-undefined'])
    expect(vs[0].fix).toContain('--nope-nothing')
  })

  it('an error line that colours itself instead of drawing through ErrorLine (TODO/ui-197)', () => {
    const vs = scanStyleBlocks(vue('.a__error,\n.a__note { color: var(--danger); }\n@media (max-width: 9px) { .b .b__error { color: var(--danger); } }'), defined)
    expect(names(vs)).toEqual(['style-error-line', 'style-error-line'])
    expect(vs[0].fix).toContain('ErrorLine')
    const ok = '.a__error { margin: 0; border-color: var(--danger); }\n.a__error .a__icon { color: var(--danger); }\n.a__warning { color: var(--danger); }'
    expect(scanStyleBlocks(vue(ok), defined)).toEqual([])
  })

  it('colour literals in style= and :style= attributes', () => {
    const t = '<template>\n<div style="color: #fff" />\n<div :style="{ background: \'rgb(1,2,3)\' }" />\n<div :style="{ width: w }" />\n</template>'
    const vs = scanFile('src/components/x/X.vue', t, defined)
    expect(names(vs)).toEqual(['inline-style-color', 'inline-style-color'])
    expect(vs.map((v) => v.line)).toEqual([2, 3])
  })

  it('0x six-digit and quoted #hex literals in JavaScript, outside the exempt files', () => {
    const js = "const a = 0xff8800\nconst b = '#abc'\nconst c = 0x10\n// '#fff' in a comment\n"
    const vs = scanScriptColours(js)
    expect(names(vs)).toEqual(['js-color', 'js-color'])
    expect(vs.map((v) => v.line)).toEqual([1, 2])
    expect(scanFile('src/render/theme.js', js, defined)).toEqual([])
    expect(scanFile('src/core/kernel/colors.js', js, defined)).toEqual([])
    expect(names(scanFile('src/render/scene.js', js, defined))).toEqual(['js-color', 'js-color'])
    expect(names(scanFile('src/core/other.js', js, defined))).toEqual(['js-color'])
    expect(scanFile('src/styles/x.vue', vue('.a { color: #fff; }'), defined)).toEqual([])
  })

  it('a hand-written focus ring: outline in the accent colour instead of var(--focus-ring)', () => {
    const vs = scanStyleBlocks(vue('.a:focus-visible { outline: 2px solid var(--accent); }\n.b:focus-visible { outline: var(--focus-ring); outline-offset: 2px; }\n.c { outline: 3px solid var(--warn); outline: none; }'), defined)
    expect(names(vs)).toEqual(['style-focus-ring'])
    expect(vs[0].fix).toContain('--focus-ring')
  })

  it('a width or height literal of 36 to 48 px, but not a token, a floor over --tap, or another size', () => {
    const bad = '.a { min-height: 44px; width: 44px; height: 48px; min-width: 36px; width: calc(44px + var(--layout-safe-bottom)); }'
    const vs = scanStyleBlocks(vue(bad), defined)
    expect(names(vs)).toEqual(Array(5).fill('style-tap'))
    expect(vs[0].fix).toContain('--tap')
    const ok = '.a { min-height: var(--tap); height: var(--tap-compact); min-height: max(48px, var(--tap)); width: 24px; width: 440px; width: 100%; max-width: min(340px, 100%); line-height: 44px; }'
    expect(scanStyleBlocks(vue(ok), new Set([...defined, '--layout-safe-bottom']))).toEqual([])
  })

  it('a backdrop blur literal, but not the token or none', () => {
    const vs = scanStyleBlocks(vue('.a { backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(8px) saturate(120%); }\n.b { backdrop-filter: var(--blur-panel); backdrop-filter: none; }'), new Set([...defined, '--blur-panel']))
    expect(names(vs)).toEqual(['style-blur', 'style-blur'])
    expect(vs[0].fix).toContain('--blur-panel')
  })

  it('a font stack written out instead of var(--font) or var(--font-mono)', () => {
    const bad = '.a { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-family: system-ui; font: 12px monospace; }'
    expect(names(scanStyleBlocks(vue(bad), defined))).toEqual(['style-font-stack', 'style-font-stack', 'style-font-stack'])
    const ok = '.a { font-family: var(--font-mono); font-family: inherit; font: inherit; font: 700 1rem / 1.25 var(--font); }'
    expect(scanStyleBlocks(vue(ok), new Set([...defined, '--font', '--font-mono']))).toEqual([])
  })

  it('the colour functions oklch, oklab, lab, lch, hwb and color()', () => {
    const vs = scanStyleBlocks(vue('.a { color: oklch(0.7 0.1 200); background: lab(50% 10 10); fill: hwb(10 20% 30%); border-color: color(display-p3 1 0 0); stroke: lch(5% 3 3); outline-color: oklab(1 0 0); }'), defined)
    expect(names(vs)).toEqual(Array(6).fill('style-color'))
    expect(scanStyleBlocks(vue('.a { background: color-mix(in srgb, var(--accent) 20%, transparent); }'), defined)).toEqual([])
  })

  it('a named colour or a colour function in style=, :style=, SVG attributes and JavaScript', () => {
    const t = [
      '<template>',
      '<div style="color: red" />',
      '<div :style="{ background: \'white\' }" />',
      '<div :style="{ color: \'oklch(1 0 0)\' }" />',
      '<div :style="{ width: w, background: \'var(--surface-1)\' }" />',
      '<svg><rect fill="red" /><path stroke="rgb(1,2,3)" /><g :fill="\'black\'" /><rect fill="var(--accent)" /><rect :fill="c" /><path fill="none" /></svg>',
      '</template>',
    ].join('\n')
    const vs = scanFile('src/components/x/X.vue', t, defined)
    expect(vs.map((v) => `${v.rule}@${v.line}`)).toEqual(['inline-style-color@2', 'inline-style-color@3', 'inline-style-color@4', 'svg-attr-color@6', 'svg-attr-color@6', 'svg-attr-color@6'])
    const js = "el.style.color = 'red'\nconst o = { background: \"white\", fill: 'rgba(0,0,0,.5)' }\nnode.setAttribute('stroke', 'blue')\nconst ok = { color: theme.accent, label: 'red apple', f: `rgb(${n}, ${n}, ${n})` }\n"
    expect(scanScriptColours(js).map((v) => v.line)).toEqual([1, 2, 2, 3])
  })

  it('colours in JavaScript anywhere under src/, not only render and components', () => {
    const js = "export const C = '#ff8800'\n"
    expect(names(scanFile('src/composables/useX.js', js, defined))).toEqual(['js-color'])
    expect(names(scanFile('src/stores/x.js', js, defined))).toEqual(['js-color'])
    expect(names(scanFile('src/views/X.vue', `<script setup>\n${js}</script>`, defined))).toEqual(['js-color'])
    expect(scanFile('src/composables/useX.spec.js', js, defined)).toEqual([])
    expect(scanFile('src/core/mask.js', 'const m = x & 0xffffff', defined)).toEqual([])
    expect(names(scanFile('src/render/x.js', 'const m = 0xffffff', defined))).toEqual(['js-color'])
    expect(scanFile('src/core/kernel/recipes/x.js', "const headColor = 'gray'", defined)).toEqual([])
    expect(scanFile('src/styles/cssTokens.js', js, defined)).toEqual([])
  })

  it('raw selects, text inputs, text areas, checkboxes, radios, range sliders and file inputs outside src/components/controls/', () => {
    const t = [
      '<template>',
      '<select v-model="a"><option /></select>',
      '<input v-model="b" />',
      '<input type="password" />',
      '<input',
      '  :type="kind"',
      '/>',
      '<textarea v-model="c" />',
      '<input type="checkbox" />',
      '<input type="radio" />',
      '<input type="range" />',
      '<input type="file" />',
      '<input type="hidden" />',
      '<SelectInput v-model="a" /><TextInput v-model="b" /><NumberField v-model="n" />',
      '</template>',
    ].join('\n')
    const vs = scanFile('src/components/x/X.vue', t, defined)
    expect(vs.map((v) => `${v.rule}@${v.line}`)).toEqual([
      'raw-select@2', 'raw-text-input@3', 'raw-text-input@4', 'raw-text-input@5', 'raw-textarea@8', 'raw-checkbox@9', 'raw-checkbox@10', 'raw-range@11', 'raw-file@12',
    ])
    expect(vs[0].fix).toContain('SelectInput')
    expect(scanFile('src/components/controls/SelectInput.vue', t, defined)).toEqual([])
    expect(names(scanFile('src/views/X.vue', '<template><select /></template>', defined))).toEqual(['raw-select'])
  })

  it('a hand-drawn text button: a <button> whose own CSS gives it a fill, a border, a radius and a tap floor', () => {
    const filled = '.go {\n min-height: var(--tap);\n border: 1px solid var(--border-strong);\n border-radius: var(--radius-sm);\n background: var(--surface-2);\n}'
    const tpl = (/** @type {string} */ tag) => `<template>\n<div>\n${tag}\n</div>\n</template>\n<style scoped>\n${filled}\n</style>\n`
    const hit = scanFile('src/components/x/X.vue', tpl('<button type="button" class="go" data-testid="x">Go</button>'), defined)
    expect(hit.map((v) => `${v.rule}@${v.line}`)).toEqual(['raw-button@3'])
    expect(hit[0].fix).toContain('BaseButton')
    // A modifier class and a bound class both count; a button the rule does not style, and BaseButton, do not.
    expect(names(scanFile('src/components/x/X.vue', tpl('<button class="a go--x" :class="{ go: on }">Go</button>'), defined))).toEqual(['raw-button'])
    expect(scanFile('src/components/x/X.vue', tpl('<button class="other">Go</button><BaseButton class="go">Go</BaseButton>'), defined)).toEqual([])
    // A transparent fill is an icon or tab button, a different thing.
    const bare = '<template><button class="t">x</button></template>\n<style scoped>\n.t {\n min-height: var(--tap);\n border-radius: var(--radius-sm);\n background: transparent;\n border: 1px solid var(--border);\n}\n</style>'
    expect(scanFile('src/components/x/X.vue', bare, defined)).toEqual([])
    // The base parts are where buttons are drawn.
    expect(scanFile('src/components/controls/BaseButton.vue', tpl('<button class="go">Go</button>'), defined)).toEqual([])
  })

  it('a tap-size height is a tap floor too (`height` or `min-height`), and `line-height` is not one', () => {
    const css = (/** @type {string} */ size) => `<template>\n<button class="go">Go</button>\n</template>\n<style scoped>\n.go {\n ${size};\n border: 1px solid var(--border);\n border-radius: var(--radius-sm);\n background: var(--surface-1);\n}\n</style>\n`
    const hits = (/** @type {string} */ size) => names(scanFile('src/components/x/X.vue', css(size), defined))
    expect(hits('height: var(--tap)')).toContain('raw-button')
    expect(hits('width: var(--tap); height: var(--tap)')).toContain('raw-button')
    expect(hits('line-height: var(--tap)')).not.toContain('raw-button')
    expect(hits('max-height: var(--tap)')).not.toContain('raw-button')
  })

  it('every hand-styled button the allow-list keeps has a one-line reason, and no reason outlives its entry', () => {
    const kept = Object.keys(ALLOW['raw-button'] ?? {})
    for (const file of kept) expect(BUTTON_WHY[file]?.length ?? 0, `${file} is allow-listed for raw-button without a reason in BUTTON_WHY`).toBeGreaterThan(10)
    for (const file of Object.keys(BUTTON_WHY)) expect(kept, `${file} has a reason but no raw-button entry`).toContain(file)
  })

  it('a fixed rule with a literal top in the header range (48 to 72 px), in the rule or through a shared class', () => {
    const flag = (/** @type {string} */ css) => names(scanStyleBlocks(vue(css), defined)).filter((n) => n === 'style-fixed-top')
    expect(flag('.a {\n  position: fixed;\n  top: 64px;\n}')).toEqual(['style-fixed-top'])
    expect(flag('.a { position: fixed; top: calc(52px + var(--layout-safe-top)); }')).toEqual(['style-fixed-top'])
    // `body .popover.a` has no position of its own: the class it shares with the fixed rule names it.
    expect(flag('.a { position: fixed; }\nbody .popover.a { top: 56px; }')).toEqual(['style-fixed-top'])
    expect(flag('@media (max-width: 640px) { .a { position: fixed; top: 48px; } }')).toEqual(['style-fixed-top'])
    expect(flag('.a { position: fixed; top: 72px; }')).toEqual(['style-fixed-top'])
    expect(flag('.a { position: fixed; top: calc(var(--layout-header-bottom) + 4px); }')).toEqual([])
    expect(flag('.a { position: fixed; top: 8px; }\n.b { position: fixed; top: 80px; }')).toEqual([])
    expect(flag('.a { position: absolute; top: 60px; }')).toEqual([])
    expect(flag('.a { position: fixed; margin-top: 60px; }')).toEqual([])
    const [hit] = scanStyleBlocks(vue('.a {\n  position: fixed;\n  top: 64px;\n}'), defined).filter((v) => v.rule === 'style-fixed-top')
    expect(hit.line).toBe(5)
    expect(hit.fix).toContain('--layout-header-bottom')
  })

  it('the failure message names the file, line and fix', () => {
    const scanned = [{ file: 'src/components/x/X.vue', violations: scanStyleBlocks(vue('.a {\n color: #ff0000;\n}'), defined) }]
    const [msg] = compareToAllowlist({}, scanned)
    expect(msg).toContain('src/components/x/X.vue:4')
    expect(msg).toContain('#ff0000')
    expect(msg).toContain('Fix:')
  })
})

describe('the allow-list only shrinks', () => {
  /** @param {number} n @returns {{ file: string, violations: import('./guardScan.js').Violation[] }[]} */
  const scanned = (n) => [{ file: 'src/a.vue', violations: Array.from({ length: n }, (_, i) => ({ rule: 'style-color', line: i + 1, text: 'color: #fff', fix: 'x' })) }]

  it('passes at exactly the allowance', () => {
    expect(compareToAllowlist({ 'style-color': { 'src/a.vue': 2 } }, scanned(2))).toEqual([])
  })

  it('fails when a file exceeds its allowance', () => {
    const [msg] = compareToAllowlist({ 'style-color': { 'src/a.vue': 1 } }, scanned(2))
    expect(msg).toMatch(/has 2, allowed 1/)
  })

  it('fails when a file is under its allowance, telling the author to tighten the list', () => {
    const [msg] = compareToAllowlist({ 'style-color': { 'src/a.vue': 3 } }, scanned(1))
    expect(msg).toMatch(/has 1, allowed 3/)
    expect(msg).toContain('guard-allowlist.json')
  })

  it('fails when a migrated file still has an entry', () => {
    expect(compareToAllowlist({ 'style-color': { 'src/a.vue': 1 } }, scanned(0))).toHaveLength(1)
  })

  it('fails on a file the list does not mention', () => {
    expect(compareToAllowlist({}, scanned(1))).toHaveLength(1)
  })
})

describe('first-paint copies of --surface-0', () => {
  const { dark } = surface0()

  it('index.html and the PWA manifest hold the dark value', () => {
    expect(readFileSync(`${REPO_ROOT}index.html`, 'utf-8').toLowerCase()).toContain(`background: ${dark}`)
    const vite = readFileSync(`${REPO_ROOT}vite.config.js`, 'utf-8')
    expect(vite.match(/background_color:\s*'(#[0-9a-f]{6})'/i)?.[1].toLowerCase()).toBe(dark)
    expect(vite.match(/theme_color:\s*'(#[0-9a-f]{6})'/i)?.[1].toLowerCase()).toBe(dark)
  })

  it('index.html carries one theme-color tag per base scheme, equal to the token (TODO/ui-194)', () => {
    const { light } = surface0()
    const html = readFileSync(`${REPO_ROOT}index.html`, 'utf-8').toLowerCase()
    const tag = (/** @type {string} */ scheme, /** @type {string | undefined} */ value) =>
      new RegExp(`<meta\\s+name="theme-color"\\s+media="\\(prefers-color-scheme: ${scheme}\\)"\\s+content="${value}"`)
    expect(html).toMatch(tag('dark', dark))
    expect(html).toMatch(tag('light', light))
  })

  it('the native shell window backgroundColor equals it, when warpcad-native is checked out', () => {
    const conf = `${REPO_ROOT}../warpcad-native/src-tauri/tauri.conf.json`
    if (!existsSync(conf)) {
      console.warn('style guard: ../warpcad-native is not checked out, skipping the tauri.conf.json backgroundColor check')
      return
    }
    const windows = JSON.parse(readFileSync(conf, 'utf-8')).app?.windows ?? []
    expect(windows.length, 'tauri.conf.json lists no window').toBeGreaterThan(0)
    for (const w of windows) expect(String(w.backgroundColor).toLowerCase(), 'tauri.conf.json backgroundColor').toBe(dark)
  })
})
