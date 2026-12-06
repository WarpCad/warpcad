// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import {
  MIN_OPACITY,
  SEE_THROUGH_ALPHA,
  colorIntToCssHex,
  cssHexToColorInt,
  effectiveOverrideOf,
  foldColorOverrides,
  opacityFromPercent,
  ownOverrideOf,
  paintColorOf,
  recipeColorOf,
  screenPaintOf,
} from './colorOverride.js'

describe('colour conversions at the Inspector boundary (TODO/ui-037)', () => {
  it('writes a 0xRRGGBB integer as the #rrggbb string a native colour input takes', () => {
    expect(colorIntToCssHex(0xff0000)).toBe('#ff0000')
    expect(colorIntToCssHex(0x00ff00)).toBe('#00ff00')
    // Leading zeros are the easy thing to lose: 0x0000ff is not '#ff'.
    expect(colorIntToCssHex(0x0000ff)).toBe('#0000ff')
    expect(colorIntToCssHex(0)).toBe('#000000')
    expect(colorIntToCssHex(0xffffff)).toBe('#ffffff')
  })

  it('reads a #rrggbb string back, case-insensitively, and refuses anything else', () => {
    expect(cssHexToColorInt('#ff0000')).toBe(0xff0000)
    expect(cssHexToColorInt('#00FF7f')).toBe(0x00ff7f)
    expect(cssHexToColorInt('#000000')).toBe(0)
    expect(cssHexToColorInt('ff0000')).toBeNull()
    expect(cssHexToColorInt('#f00')).toBeNull()
    expect(cssHexToColorInt('#gg0000')).toBeNull()
    expect(cssHexToColorInt('')).toBeNull()
  })

  it('round-trips every channel boundary exactly', () => {
    for (const color of [0, 1, 0xff, 0x100, 0xff00, 0x10000, 0xff0000, 0xffffff, 0x9fc0e8]) {
      expect(cssHexToColorInt(colorIntToCssHex(color))).toBe(color)
    }
  })
})

describe('which override paints which part (TODO/ui-037)', () => {
  const whole = { color: 0xff0000 }
  const usbc = { color: 0x0000ff, subPart: 'usbc' }

  it('a body with no overrides has no override anywhere', () => {
    expect(effectiveOverrideOf(undefined, undefined)).toBeUndefined()
    expect(effectiveOverrideOf(undefined, 'usbc')).toBeUndefined()
    expect(ownOverrideOf(undefined, undefined)).toBeUndefined()
  })

  it('a sub-part override wins on its own part; the whole-body one paints the rest', () => {
    const overrides = [whole, usbc]
    expect(effectiveOverrideOf(overrides, 'usbc')).toEqual(usbc)
    expect(effectiveOverrideOf(overrides, 'ethernet')).toEqual(whole)
    expect(effectiveOverrideOf(overrides, undefined)).toEqual(whole)
  })

  it('order of the two records does not matter: the sub-part still wins on its part', () => {
    expect(effectiveOverrideOf([usbc, whole], 'usbc')).toEqual(usbc)
  })

  it('with only a sub-part override, every other part keeps the default', () => {
    expect(effectiveOverrideOf([usbc], 'ethernet')).toBeUndefined()
    expect(effectiveOverrideOf([usbc], undefined)).toBeUndefined()
  })

  it('"own" is exact: a part inheriting the whole-body colour has no override of its own', () => {
    const overrides = [whole, usbc]
    expect(ownOverrideOf(overrides, 'usbc')).toEqual(usbc)
    expect(ownOverrideOf(overrides, 'ethernet')).toBeUndefined()
    expect(ownOverrideOf(overrides, undefined)).toEqual(whole)
    expect(ownOverrideOf([usbc], undefined)).toBeUndefined()
  })
})

describe('a recipe s own baked-in colour, as a tier beneath a user override (TODO/render-003)', () => {
  const recipeColors = {
    washer: { color: 0x808080, alpha: 1 },
    mb: { color: 0x008000, alpha: 0.75 },
  }

  it('reports a fully-opaque recipe colour with colorAlpha omitted, matching a user override s own convention', () => {
    expect(recipeColorOf(recipeColors, 'washer')).toEqual({ color: 0x808080 })
  })

  it('carries a translucent recipe colour s alpha through as colorAlpha', () => {
    expect(recipeColorOf(recipeColors, 'mb')).toEqual({ color: 0x008000, colorAlpha: 0.75 })
  })

  it('a part the recipe never coloured has no recipe colour', () => {
    expect(recipeColorOf(recipeColors, 'shell')).toBeUndefined()
    expect(recipeColorOf({}, 'washer')).toBeUndefined()
    expect(recipeColorOf(undefined, 'washer')).toBeUndefined()
  })

  it('undefined for "the whole body" (no partName): a recipe colour is per-part, never averaged', () => {
    expect(recipeColorOf(recipeColors, undefined)).toBeUndefined()
  })

  it('paintColorOf: with no user override at all, the recipe colour applies', () => {
    expect(paintColorOf(undefined, recipeColors, 'washer')).toEqual({ color: 0x808080 })
    expect(paintColorOf(undefined, recipeColors, 'mb')).toEqual({ color: 0x008000, colorAlpha: 0.75 })
  })

  it('paintColorOf: a whole-body user override beats the recipe colour', () => {
    const overrides = [{ color: 0xff0000 }]
    expect(paintColorOf(overrides, recipeColors, 'washer')).toEqual({ color: 0xff0000 })
  })

  it('paintColorOf: a sub-part user override beats both the whole-body override and the recipe colour', () => {
    const overrides = [{ color: 0xff0000 }, { color: 0x0000ff, subPart: 'washer' }]
    expect(paintColorOf(overrides, recipeColors, 'washer')).toEqual({ color: 0x0000ff })
  })

  it('paintColorOf: neither a user override nor a recipe colour falls through to undefined — draw the palette', () => {
    expect(paintColorOf(undefined, recipeColors, 'shell')).toBeUndefined()
    expect(paintColorOf(undefined, undefined, undefined)).toBeUndefined()
  })
})

describe('opacity (TODO/ui-174)', () => {
  const THEME = 0x9fc0e8
  const pi = { mb: { color: 0x008000, alpha: 0.75 }, ethernet: { color: 0xc0c0c0, alpha: 1 } }

  it('turns a slider percentage into an alpha, clamped to what the slider offers', () => {
    expect(opacityFromPercent(30)).toBeCloseTo(0.3, 12)
    expect(opacityFromPercent(10)).toBeCloseTo(MIN_OPACITY, 12)
    expect(opacityFromPercent(100)).toBe(1)
    expect(opacityFromPercent(0)).toBeCloseTo(MIN_OPACITY, 12)
    expect(opacityFromPercent(-20)).toBeCloseTo(MIN_OPACITY, 12)
    expect(opacityFromPercent(250)).toBe(1)
    expect(opacityFromPercent(Number.NaN)).toBe(1)
    expect(SEE_THROUGH_ALPHA).toBeCloseTo(0.3, 12)
  })

  it('the paint on screen for a bare body is the theme colour, opaque', () => {
    expect(screenPaintOf(undefined, { partNames: [], themeColor: THEME })).toEqual({ color: THEME })
  })

  it('an own whole-body override is the paint on screen', () => {
    expect(screenPaintOf([{ color: 0xff0000, colorAlpha: 0.5 }], { partNames: [], themeColor: THEME })).toEqual({
      color: 0xff0000,
      colorAlpha: 0.5,
    })
  })

  it('a single-part recipe gives its own colour and alpha', () => {
    expect(screenPaintOf(undefined, { recipeColors: { mb: pi.mb }, partNames: ['mb'], themeColor: THEME })).toEqual({
      color: 0x008000,
      colorAlpha: 0.75,
    })
  })

  it('parts of different colours have no one colour: each keeps its own', () => {
    const options = { recipeColors: pi, partNames: ['mb', 'ethernet'], themeColor: THEME }
    expect(screenPaintOf(undefined, options)).toEqual({ color: THEME, keepPartColors: true })
    // A part with a colour of the user's own is not painted by the whole-body entry, so it is not asked.
    expect(screenPaintOf([{ color: 0xff0000, subPart: 'ethernet' }], options)).toEqual({ color: 0x008000, colorAlpha: 0.75 })
  })

  it('a coloured part beside an uncoloured one keeps both', () => {
    expect(screenPaintOf(undefined, { recipeColors: { mb: pi.mb }, partNames: ['mb', 'lid'], themeColor: THEME })).toEqual({
      color: THEME,
      keepPartColors: true,
    })
  })

  it('a part takes its own paint: user colour, else recipe, else theme', () => {
    const options = { recipeColors: pi, partNames: ['mb', 'ethernet', 'lid'], themeColor: THEME }
    expect(screenPaintOf(undefined, { ...options, subPart: 'mb' })).toEqual({ color: 0x008000, colorAlpha: 0.75 })
    expect(screenPaintOf(undefined, { ...options, subPart: 'lid' })).toEqual({ color: THEME })
    expect(screenPaintOf([{ color: 0xff0000, colorAlpha: 0.2 }], { ...options, subPart: 'mb' })).toEqual({
      color: 0xff0000,
      colorAlpha: 0.2,
    })
  })

  it('a keep-colours override paints each part its recipe colour at the override alpha', () => {
    const overrides = [{ color: THEME, colorAlpha: 0.3, keepPartColors: true }]
    expect(paintColorOf(overrides, pi, 'ethernet')).toEqual({ color: 0xc0c0c0, colorAlpha: 0.3 })
    expect(paintColorOf(overrides, pi, 'mb')).toEqual({ color: 0x008000, colorAlpha: 0.3 })
    // A part with no colour of its own wears the colour the record took off the screen.
    expect(paintColorOf(overrides, pi, 'lid')).toEqual({ color: THEME, colorAlpha: 0.3 })
    expect(paintColorOf([{ color: THEME, keepPartColors: true }], pi, 'mb')).toEqual({ color: 0x008000, colorAlpha: undefined })
    expect(screenPaintOf(overrides, { recipeColors: pi, partNames: ['mb'], themeColor: THEME, subPart: 'mb' })).toEqual({
      color: 0x008000,
      colorAlpha: 0.3,
    })
  })

  it('the fold carries the flag from the record, and a later plain pick drops it', () => {
    const keep = { op: 'style.recolor', colorOverride: THEME, colorAlpha: 0.3, keepPartColors: true }
    expect(foldColorOverrides([keep])).toEqual([{ color: THEME, colorAlpha: 0.3, keepPartColors: true }])
    expect(foldColorOverrides([keep, { op: 'style.recolor', colorOverride: 0xff0000 }])).toEqual([{ color: 0xff0000 }])
  })
})
