// SPDX-License-Identifier: AGPL-3.0-or-later
// The scanner behind `src/styles/guard.spec.js` (`TODO/testing-036`): finds styling written outside the
// token files. Pure functions over text, so the spec can prove each rule bites with a fixture string.
// Node only, never imported by the app.
import { V1_CSS_COLOR_HEX } from '../core/kernel/colors.js'

/** @typedef {{ rule: string, line: number, text: string, fix: string }} Violation */

/** The rule ids, in report order. */
export const RULES = [
  'style-color', 'style-z-index', 'style-font', 'style-radius', 'style-spacing', 'style-var-fallback', 'style-var-undefined',
  'style-focus-ring', 'style-tap', 'style-blur', 'style-font-stack', 'style-fixed-top', 'style-error-line', 'style-focus-outline',
  'style-easing', 'style-disabled-opacity', 'style-base-name', 'style-invalid-field',
  'inline-style-color', 'svg-attr-color', 'js-color',
  'raw-select', 'raw-text-input', 'raw-textarea', 'raw-checkbox', 'raw-range', 'raw-file', 'raw-button',
]

/** Values that are never a colour literal. */
const NOT_A_COLOUR = new Set(['transparent', 'currentcolor', 'inherit', 'initial', 'unset', 'revert'])
const NAMED_COLOURS = new Set(Object.keys(V1_CSS_COLOR_HEX).map((n) => n.toLowerCase()).filter((n) => !NOT_A_COLOUR.has(n)))
/** Properties whose value can hold a named colour (a named colour elsewhere is a keyword, a font name, a string). */
const COLOUR_PROPS = /color|background|border|outline|fill|stroke|shadow|text-decoration|caret|accent/i
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_-])/i
/** Colour functions. `color-mix()` is allowed: it mixes tokens. */
const COLOUR_FN = '(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)'
const FUNC = new RegExp(`\\b${COLOUR_FN}\\(`, 'i')

/** A 36 to 48 px length: the range tap sizes live in. */
const TAP_SIZE = /(?<![\w.-])(?:3[6-9]|4[0-8])(?:\.\d+)?px\b/
/** A generic or named face inside a `font` shorthand. */
const FONT_FAMILY_WORD = /\b(?:monospace|sans-serif|serif|system-ui|ui-[a-z-]+|menlo|consolas|courier|arial|helvetica|roboto|georgia)\b|["']/i

const TOKEN_FIX = 'use a colour token from src/styles/semantic.css (var(--surface-1), var(--text-1), var(--accent) ...)'

/**
 * Blank out comments, keeping every newline so line numbers stay true.
 * @param {string} text
 * @returns {string}
 */
function blankComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
}

/**
 * 1-based line number of an offset.
 * @param {string} text
 * @param {number} index
 * @returns {number}
 */
function lineOf(text, index) {
  let n = 1
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) n++
  return n
}

/**
 * Every custom property a source text defines or sets from script.
 * @param {string} text
 * @returns {Set<string>}
 */
export function definedVariables(text) {
  const bare = blankComments(text)
  const out = new Set()
  for (const m of bare.matchAll(/(--[a-z][a-z0-9-]*)\s*:/gi)) out.add(m[1])
  for (const m of bare.matchAll(/['"`](--[a-z][a-z0-9-]*)['"`]/gi)) out.add(m[1])
  return out
}

/**
 * The text of each `<style>` block of a .vue file, padded with newlines so line numbers match the file.
 * @param {string} text
 * @returns {string[]}
 */
function styleBlocks(text) {
  /** @type {string[]} */
  const out = []
  for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    out.push('\n'.repeat(lineOf(text, m.index + m[0].indexOf('>') + 1) - 1) + m[1])
  }
  return out
}

/**
 * Every custom-property use that has a fallback, with the balanced fallback, with the balanced fallback.
 * @param {string} bare comment-free text
 * @returns {{ index: number, name: string, fallback: string }[]}
 */
function varFallbacks(bare) {
  const out = []
  for (const m of bare.matchAll(/var\(\s*(--[a-z][a-z0-9-]*)\s*,/gi)) {
    let depth = 1
    let i = m.index + m[0].length
    const from = i
    for (; i < bare.length && depth > 0; i++) {
      if (bare[i] === '(') depth++
      else if (bare[i] === ')') depth--
    }
    out.push({ index: m.index, name: m[1], fallback: bare.slice(from, i - 1).trim() })
  }
  return out
}

/**
 * @param {string} value a declaration value
 * @param {string} prop its property name
 * @returns {boolean} true when it holds a colour literal
 */
function hasColourLiteral(value, prop) {
  const v = value.replace(/var\([^)]*\)/gi, ' ').replace(/(["']).*?\1/g, ' ')
  if (HEX.test(v) || FUNC.test(v)) return true
  if (!COLOUR_PROPS.test(prop)) return false
  return (v.toLowerCase().match(/[a-z]+/g) ?? []).some((w) => NAMED_COLOURS.has(w))
}

/** A literal length from 48 to 72 px: a header height written out, where the header's bottom edge was meant. */
const HEADER_PX = /(?<![\w.-])(?:4[89]|5\d|6\d|7[0-2])(?:\.\d+)?px\b/

/**
 * The classes of each selector's last compound: the elements a CSS rule styles.
 * @param {string} selector
 * @returns {string[]}
 */
function targetClasses(selector) {
  return selector.split(',').flatMap((part) => [...(part.trim().split(/[\s>+~]+/).pop() ?? '').matchAll(/\.([\w-]+)/g)].map((c) => c[1]))
}

/**
 * `position: fixed` rules with a literal `top` in the header range (`TODO/ui-189`): the overlay ignores the top safe
 * area, so it lands under the status bar or over the header. A rule counts as fixed when it says so, or when it styles
 * a class another rule in the file makes fixed (`body .popover.ops__popover` beside `.ops__popover`).
 * @param {string[]} blocks comment-free style blocks, line-padded
 * @returns {Violation[]}
 */
function scanFixedTops(blocks) {
  const rules = blocks.flatMap((bare) => [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    bare, selector: m[1], body: m[2], from: m.index + m[1].length + 1, fixed: /(?<![\w-])position\s*:\s*fixed/.test(m[2]),
  })))
  const fixed = new Set(rules.filter((r) => r.fixed).flatMap((r) => targetClasses(r.selector)))
  /** @type {Violation[]} */
  const found = []
  for (const r of rules) {
    if (!r.fixed && !targetClasses(r.selector).some((c) => fixed.has(c))) continue
    for (const d of r.body.matchAll(/(?<![\w-])top\s*:\s*([^;]+?)\s*(?=;|$)/g)) {
      if (!HEADER_PX.test(d[1])) continue
      found.push({ rule: 'style-fixed-top', line: lineOf(r.bare, r.from + d.index), text: d[0].trim(), fix: 'place it from var(--layout-header-bottom) (src/styles/semantic.css), e.g. calc(var(--layout-header-bottom) + 8px), so it clears the top safe area' })
    }
  }
  return found
}

/**
 * An `__error` class that colours itself (`TODO/ui-197`): the line is `ErrorLine`'s, or a `BaseBanner` box, and a
 * hand-written one drifts and forgets its `role="alert"`.
 * @param {string[]} blocks comment-free style blocks, line-padded
 * @returns {Violation[]}
 */
function scanErrorLines(blocks) {
  /** @type {Violation[]} */
  const found = []
  for (const bare of blocks) {
    for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const colour = /(?<![\w-])color\s*:\s*var\(\s*--danger\s*\)/.exec(m[2])
      if (!colour || !targetClasses(m[1]).some((c) => c.endsWith('__error'))) continue
      found.push({ rule: 'style-error-line', line: lineOf(bare, m.index + m[1].length + 1 + colour.index), text: colour[0], fix: 'draw the line with ErrorLine from src/components/display/ (or BaseBanner layout="box" tone="danger") and drop this colour' })
    }
  }
  return found
}

/** Selectors that may drop the outline without drawing `--focus-ring`, each with what shows focus instead. `guard.spec.js` fails on an entry whose rule is gone. */
export const FOCUS_OUTLINE_EXEMPT = [
  { file: 'src/styles/skins/deco.css', selector: '.base-button:not(.base-button--quiet, .base-button--link, .base-button--link-danger):focus-visible', why: 'the button is clipped, which clips an outline with it, so focus thickens the inner line on ::after' },
  { file: 'src/styles/skins/deco.css', selector: '.segmented__option:focus-visible', why: 'clipped like the Deco buttons: focus thickens the inner line on ::after' },
]

/** An outline switched off, in any of the three ways of writing it. */
const OUTLINE_OFF = /(?<![\w-])outline(?:-style|-width)?\s*:\s*(?:none|0(?:px)?)\s*(?=;|!|$)/
/** An outline drawn from the style's ring token. */
const OUTLINE_RING = /(?<![\w-])outline\s*:\s*var\(\s*--focus-ring\s*\)/

/**
 * The parts of a selector list, split at the commas outside brackets (`:not(.a, .b)` stays whole).
 * @param {string} selector
 * @returns {string[]}
 */
function selectorParts(selector) {
  /** @type {string[]} */
  const parts = []
  let depth = 0
  let part = ''
  for (const c of selector.replace(/\s+/g, ' ')) {
    if (c === '(') depth++
    else if (c === ')') depth--
    if (c === ',' && depth === 0) {
      parts.push(part.trim())
      part = ''
    } else part += c
  }
  parts.push(part.trim())
  return parts
}

/**
 * A `:focus-visible` rule that drops the outline and draws no ring (`TODO/ui-193`): a border or background change
 * alone is faint in some style, or gone where a style removes the border. The ring may be in the same rule, or on a
 * named child or pseudo-element of the same selector.
 * @param {string[]} blocks comment-free style blocks, line-padded
 * @param {string} [file] the file's repository path, for the exemptions
 * @returns {Violation[]}
 */
function scanFocusOutlines(blocks, file) {
  const rules = blocks.flatMap((bare) => [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    bare, parts: selectorParts(m[1]), body: m[2], from: m.index + m[1].length + 1,
  })))
  const ringed = rules.filter((r) => OUTLINE_RING.test(r.body)).flatMap((r) => r.parts)
  /** @type {Violation[]} */
  const found = []
  for (const r of rules) {
    const off = OUTLINE_OFF.exec(r.body)
    if (!off || OUTLINE_RING.test(r.body)) continue
    const bare = r.parts.filter((p) => p.includes(':focus-visible')
      && !ringed.some((c) => c.startsWith(p) && /^(?:\s|>|::)/.test(c.slice(p.length)))
      && !FOCUS_OUTLINE_EXEMPT.some((e) => e.file === file && e.selector === p))
    if (bare.length === 0) continue
    found.push({ rule: 'style-focus-outline', line: lineOf(r.bare, r.from + off.index), text: `${bare[0]} { ${off[0].trim()} }`, fix: 'write `outline: var(--focus-ring)` with an outline-offset (in this rule or on a named child), so keyboard focus shows in every style; or list the selector in FOCUS_OUTLINE_EXEMPT with why' })
  }
  return found
}

/**
 * A rule outside the base parts that draws an invalid field itself (`TODO/ui-198`): `TextInput`, `SelectInput`, `TextArea` and
 * `NumberField` take `invalid`, and one rule in `src/components/controls/fieldInvalid.css` draws it from `--field-invalid-border`,
 * written to outrank every style's own `border`. A caller's own `[aria-invalid]` or `--invalid` rule is the second definition
 * that loses to a style (or, with an outline, adds a mark the others lack).
 * @param {string[]} blocks comment-free style blocks, line-padded
 * @returns {Violation[]}
 */
function scanInvalidField(blocks) {
  /** @type {Violation[]} */
  const found = []
  for (const bare of blocks) {
    for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const hit = /\[aria-invalid|--invalid(?![\w-])/.exec(m[1])
      if (!hit) continue
      found.push({ rule: 'style-invalid-field', line: lineOf(bare, m.index + m[1].length - m[1].trimStart().length), text: m[1].trim().replace(/\s+/g, ' '), fix: 'pass `invalid` to the base part (TextInput, SelectInput, TextArea, NumberField): one rule draws it from --field-invalid-border and outranks every style, so do not write an invalid rule of your own' })
    }
  }
  return found
}

/**
 * A literal opacity in a rule whose selector says "disabled" (`TODO/ui-195`): the disabled look is `--opacity-disabled`,
 * so a style or theme can change every dimmed control at once. `opacity: 1` (a reset) and `0` are not a look.
 * @param {string[]} blocks comment-free style blocks, line-padded
 * @returns {Violation[]}
 */
function scanDisabledOpacity(blocks) {
  /** @type {Violation[]} */
  const found = []
  for (const bare of blocks) {
    for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/disabled/i.test(m[1])) continue
      for (const d of m[2].matchAll(/(?<![\w-])opacity\s*:\s*(0?\.\d+)\s*(?=;|$)/g)) {
        found.push({ rule: 'style-disabled-opacity', line: lineOf(bare, m.index + m[1].length + 1 + d.index), text: d[0].trim(), fix: 'write `opacity: var(--opacity-disabled)` (src/styles/semantic.css), so every disabled control dims the same and a style can change it' })
      }
    }
  }
  return found
}

/**
 * Rules for the `<style>` blocks of a .vue file outside `src/styles/`.
 * @param {string} text the whole .vue file
 * @param {Set<string>} defined every custom property defined anywhere under `src/`
 * @returns {Violation[]}
 */
export function scanStyleBlocks(text, defined) {
  /** @type {Violation[]} */
  const found = []
  for (const block of styleBlocks(text)) {
    const bare = blankComments(block)
    for (const m of bare.matchAll(/(?<![\w-])([a-z-]+)\s*:\s*([^;{}]+?)\s*(?=[;}])/gi)) {
      const [whole, prop, value] = m
      const line = lineOf(bare, m.index)
      const shown = whole.trim()
      if (hasColourLiteral(value, prop)) found.push({ rule: 'style-color', line, text: shown, fix: TOKEN_FIX })
      if (prop === 'z-index' && /^[+-]?\d/.test(value)) {
        found.push({ rule: 'style-z-index', line, text: shown, fix: 'use a --z-* token from src/styles/semantic.css, or calc() on one' })
      }
      if ((prop === 'font-size' || prop === 'font-weight') && /^[+-]?[\d.]/.test(value)) {
        found.push({ rule: 'style-font', line, text: shown, fix: 'use a --font-size-* / --text-size-* / --font-weight-* token from src/styles/' })
      }
      if (prop === 'outline' && /var\(\s*--accent\s*\)/.test(value)) {
        found.push({ rule: 'style-focus-ring', line, text: shown, fix: 'write `outline: var(--focus-ring)`: every style sets that token (width, line and colour), so the ring follows the chosen style' })
      }
      if (/^(?:min-|max-)?(?:width|height|inline-size|block-size)$/.test(prop) && TAP_SIZE.test(value) && !/var\(\s*--tap/.test(value)) {
        found.push({ rule: 'style-tap', line, text: shown, fix: 'use var(--tap) (or var(--tap-compact)), or max(48px, var(--tap)) for a larger floor: Kids raises --tap, and a neighbour left at a literal ends up a different height' })
      }
      if (/^(?:-webkit-)?backdrop-filter$/.test(prop) && /blur\(\s*[\d.]/.test(value)) {
        found.push({ rule: 'style-blur', line, text: shown, fix: 'use var(--blur-panel) (or --blur-panel-lg) from src/styles/semantic.css: Pixel sets it to none' })
      }
      if ((prop === 'font-family' && !/^(?:inherit|initial|unset|var\(\s*--[a-z-]+\s*\))$/i.test(value)) || (prop === 'font' && FONT_FAMILY_WORD.test(value.replace(/var\([^)]*\)/gi, ' ')))) {
        found.push({ rule: 'style-font-stack', line, text: shown, fix: 'use var(--font) or var(--font-mono) from src/styles/semantic.css, so a style that sets its own face reaches this text' })
      }
      if (/^(?:transition|animation)$/.test(prop) && /var\(\s*--duration/.test(value) && /(?<![\w-])(?:ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)(?![\w-])|cubic-bezier\(|steps\(/.test(value)) {
        found.push({ rule: 'style-easing', line, text: shown, fix: 'write var(--ease-standard) after the duration token: a style that sets its own easing (Pixel steps it) reaches only the transitions that read it' })
      }
      if (/var\(\s*--(?:font-size|font-weight)-\d/.test(value)) {
        found.push({ rule: 'style-base-name', line, text: shown, fix: 'read the role name, not the base scale: --text-size-* for a size, --weight-regular|medium|bold for a weight. A style overrides the roles, so a base name does not follow it' })
      }
      if (/^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/.test(prop) && /[1-9]/.test(value.replace(/var\([^)]*\)/gi, ' '))) {
        found.push({ rule: 'style-radius', line, text: shown, fix: 'use --radius-xs / -sm / -md / -lg / -pill / -round from src/styles/semantic.css, or 0' })
      }
      if (/^(?:padding|gap|row-gap|column-gap)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?$/.test(prop) && /[1-9]/.test(value.replace(/var\([^)]*\)/gi, ' '))) {
        found.push({ rule: 'style-spacing', line, text: shown, fix: 'use a --space-* token from src/styles/ (--space-1 ... --space-8, plus the half steps), or 0' })
      }
    }
    for (const u of varFallbacks(bare)) {
      if (u.fallback && !/^var\(/i.test(u.fallback)) {
        found.push({ rule: 'style-var-fallback', line: lineOf(bare, u.index), text: `var(${u.name}, ${u.fallback})`, fix: 'drop the literal fallback, or make it another var()' })
      }
    }
    for (const m of bare.matchAll(/var\(\s*(--[a-z][a-z0-9-]*)/gi)) {
      if (!defined.has(m[1])) {
        found.push({ rule: 'style-var-undefined', line: lineOf(bare, m.index), text: `var(${m[1]})`, fix: `define ${m[1]} in src/styles/ (or fix the name): nothing under src/ defines it` })
      }
    }
  }
  found.push(...scanFixedTops(styleBlocks(text).map(blankComments)))
  found.push(...scanErrorLines(styleBlocks(text).map(blankComments)))
  found.push(...scanFocusOutlines(styleBlocks(text).map(blankComments)))
  found.push(...scanDisabledOpacity(styleBlocks(text).map(blankComments)))
  found.push(...scanInvalidField(styleBlocks(text).map(blankComments)))
  return found
}

/**
 * The template of a .vue file with its style and script blocks and comments blanked, line numbers kept.
 * @param {string} text
 * @returns {string}
 */
function templateOnly(text) {
  const template = text.replace(/<style\b[\s\S]*?<\/style>|<script\b[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, ' '))
  return blankComments(template)
}

/**
 * Colour literals in a .vue template's `style="..."` and `:style="..."` attributes (hex, colour functions and
 * named colours), and in SVG paint attributes (`fill`, `stroke`, `stop-color` ...).
 * @param {string} text the whole .vue file
 * @returns {Violation[]}
 */
export function scanInlineStyles(text) {
  /** @type {Violation[]} */
  const found = []
  const bare = templateOnly(text)
  for (const m of bare.matchAll(/(?<![\w-]):?style\s*=\s*("[^"]*"|'[^']*')/gi)) {
    const value = m[1].slice(1, -1)
    let bad = HEX.test(value.replace(/&#\d+;/g, '')) || FUNC.test(value)
    for (const d of value.matchAll(/([A-Za-z-]+)\s*:\s*(?:'([^']*)'|"([^"]*)"|([^;,}]+))/g)) {
      const prop = d[1].replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
      if (hasColourLiteral(d[2] ?? d[3] ?? d[4] ?? '', prop)) bad = true
    }
    if (bad) found.push({ rule: 'inline-style-color', line: lineOf(bare, m.index), text: m[0].trim(), fix: `${TOKEN_FIX} (in the binding, a quoted var() string)` })
  }
  for (const m of bare.matchAll(/(?<![\w-])(:?)(fill|stroke|stop-color|flood-color|lighting-color|color)\s*=\s*("[^"]*"|'[^']*')/gi)) {
    const inner = m[3].slice(1, -1)
    const values = m[1] ? [...inner.matchAll(/'([^']*)'|"([^"]*)"/g)].map((q) => q[1] ?? q[2]) : [inner]
    if (values.some((v) => hasColourLiteral(v, 'fill'))) {
      found.push({ rule: 'svg-attr-color', line: lineOf(bare, m.index), text: m[0].trim(), fix: `${TOKEN_FIX} (an SVG attribute takes style="fill: var(--accent)" or a CSS class, and currentColor)` })
    }
  }
  return found
}

/** The form a raw control's fix points at, by rule. */
const RAW_FIX = {
  'raw-select': 'use SelectInput from src/components/controls/ (TODO/ui-185)',
  'raw-text-input': 'use TextInput (or NumberField) from src/components/controls/ (TODO/ui-185)',
  'raw-textarea': 'use a text-area base part from src/components/controls/ (TODO/ui-185)',
  'raw-checkbox': 'use a CheckboxRow base part from src/components/controls/ (TODO/ui-185)',
  'raw-range': 'use a RangeInput base part from src/components/controls/ (TODO/ui-185)',
  'raw-file': 'use FileInput from src/components/controls/ (TODO/ui-185)',
}

/**
 * Raw form controls in a .vue template: `<select>`, `<textarea>`, and `<input>` by type. The base parts in
 * `src/components/controls/` are the one place these are written; everywhere else a restyle would miss them.
 * @param {string} text the whole .vue file
 * @returns {Violation[]}
 */
export function scanRawControls(text) {
  /** @type {Violation[]} */
  const found = []
  const bare = templateOnly(text)
  for (const m of bare.matchAll(/<(select|textarea|input)(?=[\s/>])/g)) {
    // The opening tag ends at the first `>` outside quotes.
    let i = m.index + m[0].length
    let quote = ''
    for (; i < bare.length; i++) {
      const c = bare[i]
      if (quote) { if (c === quote) quote = '' } else if (c === '"' || c === "'") quote = c
      else if (c === '>') break
    }
    const tag = bare.slice(m.index, i + 1)
    let rule = m[1] === 'select' ? 'raw-select' : 'raw-textarea'
    if (m[1] === 'input') {
      const type = tag.match(/(?<![\w:-])type\s*=\s*"([^"]*)"/i)?.[1]?.toLowerCase()
      // A colour swatch is a picker the browser draws, not a text field a style restyles; hidden inputs are not drawn at all.
      if (type === 'hidden' || type === 'color') continue
      rule = type === 'checkbox' || type === 'radio' ? 'raw-checkbox' : type === 'range' ? 'raw-range' : type === 'file' ? 'raw-file' : 'raw-text-input'
    }
    found.push({ rule, line: lineOf(bare, m.index), text: tag.split('\n')[0].trim(), fix: RAW_FIX[/** @type {keyof typeof RAW_FIX} */ (rule)] })
  }
  return found
}

/**
 * Hand-drawn text buttons in a .vue file: a `<button>` whose own scoped CSS gives it a fill, a 1px border, a radius and a
 * `--tap` size (`height` or `min-height`), which is what `BaseButton` is (`TODO/ui-186`). In any style but the default these keep the stock shape beside
 * restyled neighbours. Icon buttons, tabs, chips and list rows are other things, and the fixed look they have
 * (a transparent fill, no border, no tap size) is not flagged. A button that is deliberately its own control stays
 * on the allow-list under `raw-button` with a reason in `BUTTON_WHY`.
 * @param {string} text the whole .vue file
 * @returns {Violation[]}
 */
export function scanRawButtons(text) {
  /** @type {Violation[]} */
  const found = []
  const rules = []
  for (const block of styleBlocks(text)) {
    for (const m of blankComments(block).matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push({ selector: m[1], body: m[2] })
  }
  /** @type {Set<string>} */
  const styled = new Set()
  for (const { selector, body } of rules) {
    if (!/(?:^|[;\s])background(?:-color)?\s*:(?!\s*(?:transparent|none)\b)/.test(body) || !/border-radius\s*:/.test(body)) continue
    if (!/(?:^|[;\s])(?:min-)?height\s*:[^;]*var\(\s*--tap/.test(body) || !/(?:^|[;\s])border\s*:\s*1px/.test(body)) continue
    for (const part of selector.split(',')) {
      const last = part.trim().split(/\s+/).pop() ?? ''
      if (/:(?:hover|active|focus)/.test(last)) continue
      for (const c of last.matchAll(/\.([\w-]+)/g)) styled.add(c[1])
    }
  }
  if (styled.size === 0) return found
  const bare = templateOnly(text)
  for (const m of bare.matchAll(/<button(?=[\s/>])/g)) {
    let i = m.index + m[0].length
    let quote = ''
    for (; i < bare.length; i++) {
      const c = bare[i]
      if (quote) { if (c === quote) quote = '' } else if (c === '"' || c === "'") quote = c
      else if (c === '>') break
    }
    const tag = bare.slice(m.index, i + 1)
    const classes = [...(tag.match(/(?<![\w:-])class\s*=\s*"([^"]*)"/)?.[1] ?? '').split(/\s+/)]
    const bound = tag.match(/:class\s*=\s*"([^"]*)"/)?.[1] ?? ''
    classes.push(...[...bound.matchAll(/['"]([\w-]+)['"]/g)].map((q) => q[1]), ...[...bound.matchAll(/(?<![\w'"-])([\w-]+)\s*:/g)].map((q) => q[1]))
    if (classes.some((c) => c && styled.has(c))) {
      found.push({ rule: 'raw-button', line: lineOf(bare, m.index), text: tag.split('\n')[0].trim(), fix: 'use BaseButton from src/components/controls/ (TODO/ui-186), or keep it and list the file under raw-button with a reason in BUTTON_WHY' })
    }
  }
  return found
}

/** Files still allow-listed for `raw-button`, each with why the hand-drawn look is deliberate. `guard.spec.js` fails on a file without a reason and on a reason without an entry. */
export const BUTTON_WHY = /** @type {Record<string, string>} */ ({
  'src/components/ai/ActivityRow.vue': 'an activity list row and a picture disclosure, not an action button',
  'src/components/features/SplitSheet.vue': 'role="radio" connector-kind choices drawn as picture chips',
  'src/components/inspector/InspectorViewTabs.vue': 'tabs with a selected state, not action buttons',
  'src/components/inspector/ParamBindButton.vue': 'an icon-only toggle on the parameter row',
  'src/components/inspector/ParamBoundChip.vue': 'a variable chip and its menu items',
  'src/components/inspector/ParamFields.vue': 'the number field stepper and quick-pick chips, sized to the field row',
  'src/components/inspector/SketchBodyFields.vue': 'an accent-outlined action; BaseButton has no outline-accent variant yet (follow-up, OWNER Q221)',
  'src/components/inspector/VariableRow.vue': 'the row\'s more-actions menu trigger',
  'src/components/inspector/VariablesPanel.vue': 'the panel header\'s compact + toggle',
  'src/components/layout/LibraryRail.vue': 'the rail\'s own square section toggle, a glyph with a count badge, drawn like the tiles around it',
  'src/components/layout/LibraryRow.vue': 'library list rows and their reset chips, and the rail tiles, which are picture buttons to drag, not text buttons',
  'src/components/layout/UserPartMenu.vue': 'a row menu trigger',
  'src/components/sketch/CurveSheet.vue': 'accent-outlined sheet actions; BaseButton has no outline-accent variant yet (follow-up, OWNER Q221)',
  'src/components/sketch/SlicePanel.vue': 'a selectable slice card with a count line',
  'src/components/storage/NativeOpenSheet.vue': 'a two-line bordered project card (name over date); ListRow has no card border, so it stays a card',
  'src/components/viewport/OperationsGroupPopover.vue': 'toolbar group members, drawn like the toolbar\'s own buttons',
  'src/components/viewport/OperationsToolbar.vue': 'the operations toolbar\'s own buttons: a fixed-size strip that sets its tiers',
  'src/components/viewport/OverlapResults.vue': 'a result row with a name over a size line',
  'src/components/viewport/SectionControl.vue': 'overlay toggles that fill with the accent when on, like the toolbar toggles, laid out by the panel grid',
})

/**
 * `0xRRGGBB`, quoted `'#hex'`, quoted colour functions and named colours given to a colour property, in JavaScript.
 * @param {string} text a .js file, or the text of a .vue file
 * @param {{ hexMask?: boolean }} [options] `hexMask: false` skips `0xRRGGBB`, which outside the 3D view is as often a bit mask or a code point
 * @returns {Violation[]}
 */
export function scanScriptColours(text, { hexMask = true } = {}) {
  /** @type {Violation[]} */
  const found = []
  const script = text.replace(/<style\b[\s\S]*?<\/style>/gi, (m) => m.replace(/[^\n]/g, ' '))
  const bare = script.replace(/\/\*[\s\S]*?\*\/|(?<![:'"`])\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '))
  const fix = 'read the colour from the theme (src/render/theme.js) or a CSS custom property instead of hardcoding it'
  if (hexMask) for (const m of bare.matchAll(/\b0x[0-9a-f]{6}\b/gi)) found.push({ rule: 'js-color', line: lineOf(bare, m.index), text: m[0], fix })
  for (const m of bare.matchAll(/(["'`])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\1/gi)) {
    found.push({ rule: 'js-color', line: lineOf(bare, m.index), text: m[0], fix })
  }
  // The rest read script only: a .vue template's colours are the inline-style and SVG rules' business.
  const code = /<template[\s>]/.test(text) ? bare.replace(/<template[\s\S]*<\/template>/i, (m) => m.replace(/[^\n]/g, ' ')) : bare
  for (const m of code.matchAll(new RegExp(`(["'\`])${COLOUR_FN}\\(`, 'gi'))) {
    // A template literal with `${}` computes its colour from numbers (a canvas ramp); only a fixed string is a literal.
    if (m[1] === '`' && code.slice(m.index + 1, code.indexOf('`', m.index + 1)).includes('${')) continue
    found.push({ rule: 'js-color', line: lineOf(code, m.index), text: code.slice(m.index, m.index + 24).split('\n')[0], fix })
  }
  // A named colour handed to a colour-bearing key, assignment or setAttribute: `color: 'red'`, `.fill = "white"`.
  for (const m of code.matchAll(/(?:\b([A-Za-z]*(?:[Cc]olou?r|[Bb]ackground|[Ff]ill|[Ss]troke))\s*[:=]|setAttribute\(\s*["']([a-z-]+)["']\s*,)\s*(["'`])([A-Za-z]+)\3/g)) {
    const key = (m[1] ?? m[2]).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
    if (COLOUR_PROPS.test(key) && NAMED_COLOURS.has(m[4].toLowerCase())) {
      found.push({ rule: 'js-color', line: lineOf(code, m.index), text: m[0], fix })
    }
  }
  return found.sort((a, b) => a.line - b.line)
}

/**
 * Files the JavaScript colour rule never reads (a trailing `/` is a folder): the theme's fallback table, the named-colour
 * data, and the part recipes, whose colour names are the model's own data (a bolt's `headColor: 'gray'`), not interface colours.
 */
export const JS_COLOUR_EXEMPT = ['src/render/theme.js', 'src/core/kernel/colors.js', 'src/core/kernel/recipes/']

/** Declarations a tap-size literal is kept on, each with the reason. `file` and `text` must both match, and the guard spec fails on an entry that no longer matches. */
export const TAP_EXEMPT = [
  { file: 'src/components/features/SplitSheet.vue', text: 'min-height: 36px', why: 'the pinned title line is exactly 36px so the kind group can pin under it' },
  { file: 'src/components/viewport/SketchToolbar.vue', text: 'width: 46px', why: 'the fixed width of the sides stepper, a compact icon-only control with its own height token' },
  { file: 'src/components/controls/ThemePicker.vue', text: 'height: 46px', why: 'a style thumbnail with a fixed picture size, not a tap target' },
]

/** True for a file the JavaScript colour rule reads: any non-test source under `src/` outside the style tooling. */
function scansScriptColours(/** @type {string} */ relPath) {
  if (!relPath.startsWith('src/') || JS_COLOUR_EXEMPT.some((e) => (e.endsWith('/') ? relPath.startsWith(e) : relPath === e))) return false
  if (relPath.startsWith('src/styles/') || /\.(?:spec|story|stories)\.js$|\/__fixtures__\//.test(relPath)) return false
  return relPath.endsWith('.js') || relPath.endsWith('.vue')
}

/**
 * Run every rule that applies to one file.
 * @param {string} relPath repo-relative, forward slashes
 * @param {string} text file contents
 * @param {Set<string>} defined every custom property defined anywhere under `src/`
 * @returns {Violation[]}
 */
export function scanFile(relPath, text, defined) {
  /** @type {Violation[]} */
  const out = []
  if (relPath.endsWith('.vue') && !relPath.startsWith('src/styles/')) {
    const style = scanStyleBlocks(text, defined).filter((v) => !(v.rule === 'style-tap' && TAP_EXEMPT.some((e) => e.file === relPath && e.text === v.text)))
    out.push(...style, ...scanInlineStyles(text))
    if (!relPath.startsWith('src/components/controls/')) out.push(...scanRawControls(text), ...scanRawButtons(text))
  }
  if (relPath.endsWith('.css')) out.push(...scanFocusOutlines([blankComments(text)], relPath))
  if (scansScriptColours(relPath)) out.push(...scanScriptColours(text, { hexMask: relPath.startsWith('src/render/') || relPath.startsWith('src/components/') }))
  return out
}

/**
 * Compare found violations against the allow-list. A file over its allowance, and a file under it, both fail.
 * @param {Record<string, Record<string, number>>} allow rule -> file -> allowed count
 * @param {{ file: string, violations: Violation[] }[]} scanned
 * @returns {string[]} one message per problem; empty when the tree matches the list exactly
 */
export function compareToAllowlist(allow, scanned) {
  /** @type {string[]} */
  const errors = []
  /** @type {Map<string, Map<string, Violation[]>>} */
  const byRule = new Map()
  for (const { file, violations } of scanned) {
    for (const v of violations) {
      if (!byRule.has(v.rule)) byRule.set(v.rule, new Map())
      const files = /** @type {Map<string, Violation[]>} */ (byRule.get(v.rule))
      files.set(file, [...(files.get(file) ?? []), v])
    }
  }
  for (const rule of RULES) {
    const files = byRule.get(rule) ?? new Map()
    const allowed = allow[rule] ?? {}
    for (const file of new Set([...files.keys(), ...Object.keys(allowed)])) {
      const hits = files.get(file) ?? []
      const limit = allowed[file] ?? 0
      if (hits.length > limit) {
        const lines = hits.map((/** @type {Violation} */ h) => `  ${file}:${h.line}  ${h.text}`).join('\n')
        errors.push(`[${rule}] ${file} has ${hits.length}, allowed ${limit}. Fix: ${hits[0].fix}\n${lines}`)
      } else if (hits.length < limit) {
        errors.push(`[${rule}] ${file} has ${hits.length}, allowed ${limit}. It was migrated: lower its entry in src/styles/guard-allowlist.json to ${hits.length}${hits.length ? '' : ' (delete the entry)'}. The list only shrinks.`)
      }
    }
  }
  return errors
}
