// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one adapter between the Inspector's Color control and the document
 * (`TODO/ui-037`).
 *
 * A separate module rather than folded into `useParamCommands.js`: a param edit
 * rebuilds the creation record and restores the pose (three records, one
 * `batch`), whereas a colour pick is exactly one `style.recolor` record that
 * never touches geometry. Sharing a file would mean sharing nothing but a name.
 *
 * ## One pick, one record, one Undo step
 *
 * A native `<input type="color">` fires `input` continuously while its picker is
 * open, and `change` once. So:
 *
 * - `input` → {@link preview}: the running colour goes into the UI-only
 *   `colorPreview` store, which the viewport paints straight onto the mesh. No
 *   record, no Undo step — the live feedback `TODO/ui-037`'s Interaction model
 *   asks for, on `ui-012`'s live-drag precedent.
 * - `change` → {@link setColor}: exactly one record for the whole gesture, via
 *   `document.setColorOverride` (`TODO/data-005`), and the preview ends in the
 *   same breath.
 *
 * A second pick on the same body appends one more record that **supersedes the
 * first** — it chains on the lineage's terminal, which the first pick's record now
 * is — so the History list shows each pick as its own step on that body, and one
 * Undo steps back exactly one pick. It is never a second, independent body entry.
 *
 * ## Opacity (`TODO/ui-174`)
 *
 * The Opacity slider follows the same two steps: {@link previewOpacity} while it is dragged,
 * {@link setOpacity} on release. The release writes what `set_color`'s opacity alone writes
 * (`core/colorOverride.js`'s `opacityOverrideOf`, `TODO/FIND-ai-073`): the user's own colour if
 * the key has one, else **no colour**, so a body with no colour of its own follows the theme. It
 * used to write the colour on screen (`ui-174`), which saved the theme of the moment. The preview
 * still paints the colour on screen, which the theme cannot change mid-drag. A hue pick carries
 * the user's opacity forward.
 *
 * ## Addressing
 *
 * `subPart` is `ui-016`'s single drilled-in part name, exactly what
 * `setColorOverride` takes. Omitted means the whole body. See
 * `src/core/colorOverride.js` for how the two combine on screen.
 *
 * @module composables/useColorCommands
 */

import { effectiveOverrideOf, opacityOverrideOf, ownOverrideOf, screenPaintOf } from '../core/colorOverride.js'
import { isGroup } from '../core/kernel/group.js'
import { SCENE_THEMES } from '../render/theme.js'
import { useColorPreviewStore } from '../stores/colorPreview.js'
import { useDocumentStore } from '../stores/document.js'

/**
 * `themeColor` is the `0xRRGGBB` the theme is drawing an uncoloured body in; the dark scheme's
 * when left out.
 *
 * @returns {{
 *   preview: (bodyId: string, color: number, subPart?: string) => void,
 *   screenPaint: (bodyId: string, subPart?: string, themeColor?: number) => { color: number, colorAlpha?: number, keepPartColors?: boolean } | undefined,
 *   previewOpacity: (bodyId: string, alpha: number, subPart?: string, themeColor?: number) => void,
 *   setOpacity: (bodyId: string, alpha: number, subPart?: string) => void,
 *   cancelPreview: () => void,
 *   setColor: (bodyId: string, color: number, subPart?: string) => void,
 *   resetColor: (bodyId: string, subPart?: string) => void,
 * }}
 */
export function useColorCommands() {
  const documentStore = useDocumentStore()
  const colorPreview = useColorPreviewStore()

  /** @param {string} bodyId */
  const bodyOf = (bodyId) => documentStore.raw.bodies().find((candidate) => candidate.id === bodyId)

  /**
   * The override this exact key already has, if any.
   *
   * @param {string} bodyId
   * @param {string | undefined} subPart
   */
  const ownOf = (bodyId, subPart) => ownOverrideOf(bodyOf(bodyId)?.colorOverrides, subPart)

  /**
   * The user's opacity in force on this key (its own, else the whole body's), which a hue pick
   * keeps: the native picker has no alpha channel, so re-picking a hue must not silently make a
   * translucent part opaque.
   *
   * @param {string} bodyId
   * @param {string | undefined} subPart
   */
  const userAlphaOf = (bodyId, subPart) => effectiveOverrideOf(bodyOf(bodyId)?.colorOverrides, subPart)?.colorAlpha

  /**
   * @param {string} bodyId
   * @param {string} [subPart]
   * @param {number} [themeColor]
   */
  function screenPaint(bodyId, subPart, themeColor = SCENE_THEMES.dark.body) {
    const body = bodyOf(bodyId)
    if (!body) return undefined
    const group = isGroup(body.geometry) ? body.geometry : undefined
    return screenPaintOf(body.colorOverrides, { recipeColors: group?.colors, partNames: group?.names ?? [], themeColor, subPart })
  }

  return {
    preview(bodyId, color, subPart) {
      colorPreview.set(bodyId, color, subPart, { colorAlpha: userAlphaOf(bodyId, subPart) })
    },

    screenPaint,

    previewOpacity(bodyId, alpha, subPart, themeColor) {
      const paint = screenPaint(bodyId, subPart, themeColor)
      if (!paint) return
      colorPreview.set(bodyId, paint.color, subPart, { colorAlpha: alpha, keepPartColors: paint.keepPartColors })
    },

    setOpacity(bodyId, alpha, subPart) {
      colorPreview.clear()
      const body = bodyOf(bodyId)
      if (!body) return
      // The opacity already in force is not a mutation.
      if ((screenPaint(bodyId, subPart)?.colorAlpha ?? 1) === alpha) return
      const group = isGroup(body.geometry) ? body.geometry : undefined
      documentStore.setColorOverride(bodyId, opacityOverrideOf(body.colorOverrides, { recipeColors: group?.colors, subPart, alpha }), { origin: 'local' })
    },

    cancelPreview() {
      colorPreview.clear()
    },

    setColor(bodyId, color, subPart) {
      // Cleared first and unconditionally: whether or not a record follows, the
      // gesture is over, and a preview left behind would keep painting a colour
      // the document does not hold.
      colorPreview.clear()
      const own = ownOf(bodyId, subPart)
      // Re-picking the colour already in force is not a mutation — the same rule
      // `translateBy` applies to a zero-length drag. Under a keep-part-colours opacity the
      // stored colour is not what the parts show, so picking it does paint them.
      if (own && own.color === color && !own.keepPartColors) return
      const alpha = userAlphaOf(bodyId, subPart)
      // Every mutation goes through the command layer inside an origin-tagged
      // transaction (CLAUDE.md Architecture); `'local'` because this is the
      // user's own pick. The user's opacity is kept (see `userAlphaOf`).
      documentStore.setColorOverride(
        bodyId,
        {
          color,
          ...(alpha !== undefined ? { colorAlpha: alpha } : {}),
          ...(subPart !== undefined ? { subPart } : {}),
        },
        { origin: 'local' }
      )
    },

    resetColor(bodyId, subPart) {
      colorPreview.clear()
      // Nothing of this key's own to reset: not a mutation, and not an Undo step.
      if (!ownOf(bodyId, subPart)) return
      documentStore.clearColorOverride(bodyId, subPart !== undefined ? { subPart } : {}, { origin: 'local' })
    },
  }
}
