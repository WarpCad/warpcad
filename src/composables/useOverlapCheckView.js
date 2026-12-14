// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Joins the **Overlap** check (`stores/overlapCheck.js`, `TODO/ui-176`) to the 3D view: the red
 * solids, dimmed while a newer answer is on its way, and a tapped row's frame and flash.
 *
 * @module composables/useOverlapCheckView
 */

import { onBeforeUnmount, watch } from 'vue'

import { createOverlapOverlay } from '../render/overlapOverlay.js'
import { useOverlapCheckStore } from '../stores/overlapCheck.js'

/** The smallest half-size a row is framed at, mm: a sliver alone would fill the view. */
const FRAME_HALF_MM = 12

/** On a narrow view the list covers the bottom, so a row is framed from further back. */
const NARROW_FRAME_SCALE = 1.6
const NARROW_PX = 640

/** How see-through the overlap's fill is; its outline is solid. */
const FILL_OPACITY = 0.6

/**
 * @param {object} deps
 * @param {() => any} deps.scene The three.js scene, or `null` before mount.
 * @param {() => Readonly<import('../render/theme.js').SceneTheme>} deps.theme Reads the theme
 *   tokens (a style flush): called when an answer arrives, never per frame.
 * @param {() => void} deps.scheduleRender
 * @param {() => number} deps.widthPx The view's width.
 * @param {(minMm: number[], maxMm: number[]) => void} deps.frame Aim the camera at a box.
 * @returns {{ recolor: () => void }}
 */
export function useOverlapCheckView(deps) {
  const store = useOverlapCheckStore()
  let color = 0
  const readColor = () => {
    color = deps.theme().overlap
  }
  const overlay = createOverlapOverlay(
    { scene: deps.scene, scheduleRender: deps.scheduleRender, colors: () => ({ overlap: color }) },
    { fillOpacity: FILL_OPACITY, outline: true },
  )

  watch(
    () => store.solidsVersion,
    () => {
      if (!store.open) {
        overlay.dispose()
        return
      }
      readColor()
      overlay.recolor()
      overlay.setSolids(store.solids())
    },
  )
  watch(
    () => store.stale,
    (stale) => overlay.setDimmed(stale),
  )

  store.setRowListener((index) => {
    const [min, max] = store.rows[index].boundsMm
    const middle = min.map((value, axis) => (value + max[axis]) / 2)
    const scale = deps.widthPx() <= NARROW_PX ? NARROW_FRAME_SCALE : 1
    const half = min.map((value, axis) => Math.max((max[axis] - value) / 2, FRAME_HALF_MM) * scale)
    deps.frame(
      middle.map((value, axis) => value - half[axis]),
      middle.map((value, axis) => value + half[axis]),
    )
    overlay.flash(index)
  })
  onBeforeUnmount(() => {
    store.close()
    store.setRowListener(null)
    overlay.dispose()
  })

  return {
    recolor() {
      if (!store.open) return
      readColor()
      overlay.recolor()
    },
  }
}
