// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reading a body's user colour overrides (`TODO/data-005`) the way the Inspector's
 * Color control and the viewport both need to (`TODO/ui-037`). Framework-free on
 * purpose: "which colour is this part?" is a rule, and a rule that lived in both a
 * component and the render loop would sooner or later answer differently in each.
 *
 * ## The precedence rule, stated once
 *
 * `Body.colorOverrides` holds at most one whole-body entry (no `subPart`) and one
 * entry per distinct `subPart`. For a given part:
 *
 * 1. that part's **own** entry, if it has one, wins;
 * 2. otherwise the **whole-body** entry applies;
 * 3. otherwise there is no *user* override and the part draws in the theme palette.
 *
 * So recolouring a Pi board red after its `usbc` was set blue leaves `usbc` blue:
 * the render reads as "the whole board is red, and that one part is different",
 * which is what a user who deliberately picked the part asked for. The two entries
 * are independent keys in the document (`colorOverridesOf`), and this rule is only
 * how they combine on screen — neither overwrites the other.
 *
 * ## The recipe tier (`TODO/render-003`)
 *
 * A composite recipe can bake its own colour into a part (`TODO/core-026`'s
 * `Group.colors`, e.g. a washer's `gray` or a Pi board's translucent `green`).
 * That is a **fourth** tier, sitting *beneath* both user-override tiers above and
 * *above* the theme palette — a user's pick, whole-body or per-part, always beats
 * a recipe's own default, but a recipe's own default beats the generic palette.
 * {@link paintColorOf} is the one function that folds all four tiers into a
 * single answer; {@link effectiveOverrideOf} alone answers only the top two, which
 * is what `ownColor`/`Reset` in the Inspector still need to know (resetting clears
 * a *user* override and falls through to whatever is beneath it, recipe colour
 * included — it does not, itself, need to know what that colour is).
 *
 * ## Opacity (`TODO/ui-174`)
 *
 * An override's `colorAlpha` is the part's opacity, and a record always carries a colour beside
 * it. Changing only the opacity therefore writes the colour already on screen ({@link screenPaintOf}).
 * A whole body whose parts differ in colour (a Pi, a bolt, a coloured group) has no one colour to
 * write, so its record is marked `keepPartColors`: each part keeps its **recipe** colour at that
 * opacity, and the record's colour paints only a part with no recipe colour. Without the flag,
 * making such a body see-through would paint every part the same.
 *
 * @module core/colorOverride
 */

/** @typedef {import('./document.js').ColorOverride} ColorOverride */

/** `group.renamePart` (`TODO/ui-094`), named here rather than imported so this module stays a leaf. */
const RENAME_PART_OP = 'group.renamePart'
/** @typedef {import('./kernel/group.js').PartColor} PartColor */

/**
 * A colour to paint with, normalised to the same `{ color, colorAlpha }` shape a
 * user override reports (`colorAlpha` omitted at full opacity) — the shape
 * `src/render/mesh.js`'s colour-keyed material cache already takes.
 *
 * @typedef {object} PaintColor
 * @property {number} color `0xRRGGBB`.
 * @property {number} [colorAlpha] `(0, 1]`. Omitted when 1.
 */

/** The lowest opacity the Inspector offers: below it a part is too faint to pick or find again. */
export const MIN_OPACITY = 0.1

/** The Inspector's Opacity slider step, in percent. */
export const OPACITY_STEP_PERCENT = 5

/** What the Inspector's one-tap See-through sets. */
export const SEE_THROUGH_ALPHA = 0.3

/**
 * The Opacity slider's percentage as a record's alpha, held to what the slider offers. The one
 * crossing between the control's percent and the document's `(0, 1]`.
 *
 * @param {number} percent
 * @returns {number} In `[MIN_OPACITY, 1]`; `1` for anything that is not a number.
 */
export function opacityFromPercent(percent) {
  if (!Number.isFinite(percent)) return 1
  return Math.min(100, Math.max(MIN_OPACITY * 100, percent)) / 100
}

/**
 * Fold a root-to-terminal run of records into the user colour overrides in force
 * (`TODO/data-005`): the newest `style.recolor` record per `subPart` (or per "the
 * whole body", the `undefined` key) wins, and a `null` colour is a reset that drops
 * only its own key. The one definition of that rule — `document.js`'s `bodies()` reads
 * a body's lineage with it and `userPart.js` reads a saved part's records with it
 * (`TODO/core-054`), so a placed copy cannot disagree with the body it came from.
 *
 * A `group.renamePart` record (`TODO/ui-094`) moves its part's entry to the new name, in place:
 * a recolour above the rename named the part by its old name, one below it uses the new one, and
 * both must paint the same part. A rename whose new name already has an entry is one the fold
 * left as a no-op (the name was taken), so it moves nothing.
 *
 * @param {Iterable<{ op: string, colorOverride?: number | null, colorAlpha?: number, keepPartColors?: boolean, subPart?: string, params?: any }>} records
 *   Root-first.
 * @returns {ColorOverride[] | undefined} `undefined` when none is in force.
 */
export function foldColorOverrides(records) {
  /** @type {Map<string | undefined, ColorOverride>} */
  let bySubPart = new Map()
  for (const record of records) {
    if (record.op === RENAME_PART_OP) {
      const from = record.params?.part
      const to = record.params?.to
      if (typeof from !== 'string' || typeof to !== 'string' || !bySubPart.has(from) || bySubPart.has(to)) continue
      /** @type {Map<string | undefined, ColorOverride>} */
      const renamed = new Map()
      for (const [key, entry] of bySubPart) renamed.set(key === from ? to : key, key === from ? { ...entry, subPart: to } : entry)
      bySubPart = renamed
      continue
    }
    if (record.op !== 'style.recolor' || record.colorOverride === undefined) continue
    if (record.colorOverride === null) {
      bySubPart.delete(record.subPart)
      continue
    }
    bySubPart.set(record.subPart, {
      color: record.colorOverride,
      ...(record.colorAlpha !== undefined ? { colorAlpha: record.colorAlpha } : {}),
      ...(record.keepPartColors === true ? { keepPartColors: true } : {}),
      ...(record.subPart !== undefined ? { subPart: record.subPart } : {}),
    })
  }
  return bySubPart.size === 0 ? undefined : [...bySubPart.values()]
}

/**
 * A `0xRRGGBB` integer as the `#rrggbb` string an `<input type="color">` takes.
 * Named for its boundary (CLAUDE.md: "name every conversion at its boundary"):
 * the document stores integers, the DOM speaks CSS hex, and this is the one
 * crossing.
 *
 * @param {number} color `0xRRGGBB`.
 * @returns {string} Lower-case `#rrggbb`.
 */
export function colorIntToCssHex(color) {
  return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`
}

/**
 * The inverse of {@link colorIntToCssHex}. Only the exact `#rrggbb` form a native
 * colour input produces is accepted — anything else is `null`, never a guess.
 *
 * @param {string} hex
 * @returns {number | null}
 */
export function cssHexToColorInt(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return null
  return Number.parseInt(hex.slice(1), 16)
}

/**
 * The entry that targets exactly this key — `partName`'s own override, or the
 * whole-body one when `partName` is undefined. Never falls back: a part that is
 * merely *inheriting* the whole-body colour has no override of its own, which is
 * what decides whether the Inspector's Reset button has anything to reset.
 *
 * @param {readonly ColorOverride[] | undefined} overrides
 * @param {string | undefined} partName
 * @returns {ColorOverride | undefined}
 */
export function ownOverrideOf(overrides, partName) {
  if (!overrides) return undefined
  for (const entry of overrides) {
    if (entry.subPart === partName) return entry
  }
  return undefined
}

/**
 * The override that actually paints `partName` — see the module doc's precedence
 * rule. With `partName` undefined (a bare body, or the whole-body swatch) this is
 * just the whole-body entry.
 *
 * @param {readonly ColorOverride[] | undefined} overrides
 * @param {string | undefined} partName
 * @returns {ColorOverride | undefined}
 */
export function effectiveOverrideOf(overrides, partName) {
  if (!overrides) return undefined
  if (partName !== undefined) {
    const own = ownOverrideOf(overrides, partName)
    if (own) return own
  }
  return ownOverrideOf(overrides, undefined)
}

/**
 * A recipe's own baked-in colour for `partName` (`TODO/core-026`'s
 * `Group.colors`), normalised to {@link PaintColor}'s shape — the recipe layer
 * names its alpha field `alpha`, not `colorAlpha`, and always materialises it
 * (`1` when the record left it out), so this is also where that gets converted
 * to the `colorAlpha`-omitted-at-1 convention every other tier already uses.
 *
 * `partName` undefined (a bare solid, or "the whole body" when nothing is
 * drilled in) always answers undefined: a recipe's colours are per-part, and
 * there is no single colour to report for a body with more than one visible
 * part (a bolt's gray head and silver thread do not average into one answer).
 * A caller that wants a defensible "whole body" colour for a single-part group
 * passes that one part's own name, not `undefined`.
 *
 * @param {Readonly<Record<string, PartColor>> | undefined} recipeColors
 * @param {string | undefined} partName
 * @returns {PaintColor | undefined}
 */
export function recipeColorOf(recipeColors, partName) {
  if (partName === undefined || !recipeColors) return undefined
  const entry = recipeColors[partName]
  if (!entry) return undefined
  return entry.alpha === 1 ? { color: entry.color } : { color: entry.color, colorAlpha: entry.alpha }
}

/**
 * The colour that actually paints `partName` once a recipe's own colour is
 * folded in as the tier beneath both user-override tiers and above the theme
 * palette — see the module doc's precedence rule. Returns `undefined` when none
 * of the four tiers apply, which means "draw the theme palette", exactly as
 * {@link effectiveOverrideOf} alone already meant before `TODO/render-003`.
 *
 * @param {readonly ColorOverride[] | undefined} overrides
 * @param {Readonly<Record<string, PartColor>> | undefined} recipeColors
 * @param {string | undefined} partName
 * @returns {PaintColor | undefined}
 */
export function paintColorOf(overrides, recipeColors, partName) {
  const override = effectiveOverrideOf(overrides, partName)
  if (override) return { color: overrideColorOn(override, recipeColors, partName), colorAlpha: override.colorAlpha }
  return recipeColorOf(recipeColors, partName)
}

/**
 * The colour an override (or a live preview shaped like one) paints `partName`: its own colour,
 * unless it is a `keepPartColors` one and the part has a recipe colour to keep.
 *
 * @param {{ color: number, keepPartColors?: boolean }} override
 * @param {Readonly<Record<string, PartColor>> | undefined} recipeColors
 * @param {string | undefined} partName
 * @returns {number} `0xRRGGBB`.
 */
export function overrideColorOn(override, recipeColors, partName) {
  if (!override.keepPartColors) return override.color
  return recipeColorOf(recipeColors, partName)?.color ?? override.color
}

/**
 * The paint on screen for what the Color control addresses (one part, or the whole body), in the
 * shape an override takes (`TODO/ui-174`): what a change of **opacity alone** writes, so that making
 * something see-through does not also recolour it.
 *
 * - A part: {@link paintColorOf}, else the theme colour.
 * - The whole body with an override of its own: that override.
 * - Otherwise the one recipe colour its visible parts share (a Washer's gray); the theme colour
 *   when none has one; and `keepPartColors` when they differ. A part with a user colour of its own
 *   is left out, because a whole-body entry does not paint it.
 *
 * @param {readonly ColorOverride[] | undefined} overrides
 * @param {object} options
 * @param {Readonly<Record<string, PartColor>>} [options.recipeColors]
 * @param {readonly string[]} options.partNames The body's visible parts; `[]` for a bare solid.
 * @param {number} options.themeColor `0xRRGGBB` the theme draws an uncoloured body in.
 * @param {string} [options.subPart] The part addressed, or omitted for the whole body.
 * @returns {{ color: number, colorAlpha?: number, keepPartColors?: boolean }}
 */
export function screenPaintOf(overrides, { recipeColors, partNames, themeColor, subPart }) {
  if (subPart !== undefined) {
    const paint = paintColorOf(overrides, recipeColors, subPart)
    return withAlpha(paint?.color ?? themeColor, paint?.colorAlpha)
  }
  const own = ownOverrideOf(overrides, undefined)
  if (own) return { ...withAlpha(own.color, own.colorAlpha), ...(own.keepPartColors ? { keepPartColors: true } : {}) }
  const paints = partNames.filter((name) => !ownOverrideOf(overrides, name)).map((name) => recipeColorOf(recipeColors, name))
  const first = paints[0]
  if (paints.every((paint) => paint === undefined)) return { color: themeColor }
  if (first !== undefined && paints.every((paint) => paint?.color === first.color)) {
    return withAlpha(first.color, paints.every((paint) => paint?.colorAlpha === first.colorAlpha) ? first.colorAlpha : undefined)
  }
  return { color: themeColor, keepPartColors: true }
}

/**
 * @param {number} color
 * @param {number | undefined} colorAlpha
 * @returns {PaintColor}
 */
function withAlpha(color, colorAlpha) {
  return colorAlpha === undefined || colorAlpha === 1 ? { color } : { color, colorAlpha }
}
