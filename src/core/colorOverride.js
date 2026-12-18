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
 * An override's `colorAlpha` is the part's opacity.
 *
 * **An opacity with no colour (`TODO/FIND-ai-073`).** An override may carry `colorAlpha` and no
 * `color`; it then always carries `colorAlpha`, 1 included. Its colour is whatever lies beneath the
 * user tiers: for a part with its own colourless entry the whole body's colour, else the recipe
 * colour, else the **theme** — resolved when drawing, so it follows a theme switch. That is what a
 * change of opacity alone writes on a key with no user colour in force ({@link opacityOverrideOf}),
 * from the Inspector and from `set_color` alike. Before it, `ui-174` wrote the colour on screen,
 * which saved the theme of the moment as if the user had picked it; such colours in existing files
 * cannot be told apart from a pick and are kept. The format rules are in
 * `docs/decisions/document-sync.md`, "Compatibility plan: `ai-073`".
 *
 * `keepPartColors` (`ui-174`, still read): a whole-body override with a colour whose parts each keep
 * their recipe colour, the colour painting only a part with none. New writes need no flag: an
 * opacity with no colour already keeps every part's own colour.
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

/**
 * What paints a part once every tier is folded in ({@link paintColorOf}): a {@link PaintColor}, or
 * an opacity with **no colour**, which the drawer fills with its theme's body colour
 * (`TODO/FIND-ai-073`).
 *
 * @typedef {object} Paint
 * @property {number} [color] `0xRRGGBB`; omitted for the theme's colour.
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
    if (record.op !== 'style.recolor') continue
    if (record.colorOverride === null) {
      bySubPart.delete(record.subPart)
      continue
    }
    if (record.colorOverride === undefined) {
      // `TODO/FIND-ai-073`: an opacity with no colour. A record with neither changes nothing.
      if (typeof record.colorAlpha !== 'number') continue
      bySubPart.set(record.subPart, { colorAlpha: record.colorAlpha, ...(record.subPart !== undefined ? { subPart: record.subPart } : {}) })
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
 * An override with no colour (`TODO/FIND-ai-073`) gives its opacity; the colour comes from the
 * tiers beneath it (the whole body's colour under a part's own entry, then the recipe), and is
 * omitted when none has one: the drawer uses its theme's body colour. Such a paint at full opacity
 * is `undefined`, the plain palette.
 *
 * @param {readonly ColorOverride[] | undefined} overrides
 * @param {Readonly<Record<string, PartColor>> | undefined} recipeColors
 * @param {string | undefined} partName
 * @returns {Paint | undefined}
 */
export function paintColorOf(overrides, recipeColors, partName) {
  const override = effectiveOverrideOf(overrides, partName)
  if (!override) return recipeColorOf(recipeColors, partName)
  let color = override.color !== undefined ? overrideColorOn(override, recipeColors, partName) : undefined
  // A part's own opacity with no colour: the whole body's user colour first, as it would be without.
  const whole = color === undefined && override.subPart !== undefined ? ownOverrideOf(overrides, undefined) : undefined
  if (whole?.color !== undefined) color = overrideColorOn(whole, recipeColors, partName)
  color ??= recipeColorOf(recipeColors, partName)?.color
  if (color !== undefined) return { color, colorAlpha: override.colorAlpha === 1 ? undefined : override.colorAlpha }
  return override.colorAlpha === undefined || override.colorAlpha === 1 ? undefined : { colorAlpha: override.colorAlpha }
}

/**
 * The colour an override (or a live preview shaped like one) paints `partName`: its own colour,
 * unless it is a `keepPartColors` one and the part has a recipe colour to keep. An override with
 * no colour (`TODO/FIND-ai-073`) paints the part's recipe colour, else nothing of its own.
 *
 * @param {{ color?: number, keepPartColors?: boolean }} override
 * @param {Readonly<Record<string, PartColor>> | undefined} recipeColors
 * @param {string | undefined} partName
 * @returns {number | undefined} `0xRRGGBB`; `undefined` for the theme's colour.
 */
export function overrideColorOn(override, recipeColors, partName) {
  if (override.color !== undefined && !override.keepPartColors) return override.color
  return recipeColorOf(recipeColors, partName)?.color ?? override.color
}

/**
 * What a change of **opacity alone** writes on one key (`TODO/FIND-ai-073`), shared by the
 * Inspector's Opacity slider and `set_color` so the two cannot drift. A key with a user colour in
 * force (its own, or the whole body's that a part inherits) keeps that colour beside the opacity.
 * Anything else writes **no colour**, so the theme or the parts' recipe colours go on painting it.
 * Nothing here reads a theme: there is no colour of the moment to save.
 *
 * @param {readonly ColorOverride[] | undefined} overrides
 * @param {object} options
 * @param {Readonly<Record<string, PartColor>>} [options.recipeColors]
 * @param {string} [options.subPart] The part addressed, or omitted for the whole body.
 * @param {number} options.alpha `(0, 1]`.
 * @returns {{ color?: number, colorAlpha: number, keepPartColors?: boolean, subPart?: string }}
 */
export function opacityOverrideOf(overrides, { recipeColors, subPart, alpha }) {
  const key = subPart !== undefined ? { subPart } : {}
  const own = ownOverrideOf(overrides, subPart)
  if (own?.color !== undefined) {
    return { color: own.color, colorAlpha: alpha, ...(own.keepPartColors ? { keepPartColors: true } : {}), ...key }
  }
  if (own === undefined && subPart !== undefined) {
    const whole = ownOverrideOf(overrides, undefined)
    // Under a keep-colours entry a part with a recipe colour shows that, and writing none keeps it.
    const keepsRecipe = whole?.keepPartColors === true && recipeColorOf(recipeColors, subPart) !== undefined
    if (whole?.color !== undefined && !keepsRecipe) return { color: whole.color, colorAlpha: alpha, ...key }
  }
  return { colorAlpha: alpha, ...key }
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
  if (own?.color !== undefined) return { ...withAlpha(own.color, own.colorAlpha), ...(own.keepPartColors ? { keepPartColors: true } : {}) }
  // No colour of the user's on the whole body: the parts' own, at an opacity with no colour if any.
  const paints = partNames.filter((name) => !ownOverrideOf(overrides, name)).map((name) => recipeColorOf(recipeColors, name))
  const first = paints[0]
  if (paints.every((paint) => paint === undefined)) return withAlpha(themeColor, own?.colorAlpha)
  if (first !== undefined && paints.every((paint) => paint?.color === first.color)) {
    const shared = paints.every((paint) => paint?.colorAlpha === first.colorAlpha) ? first.colorAlpha : undefined
    return withAlpha(first.color, own ? own.colorAlpha : shared)
  }
  return { ...withAlpha(themeColor, own?.colorAlpha), keepPartColors: true }
}

/**
 * @param {number} color
 * @param {number | undefined} colorAlpha
 * @returns {PaintColor}
 */
function withAlpha(color, colorAlpha) {
  return colorAlpha === undefined || colorAlpha === 1 ? { color } : { color, colorAlpha }
}
