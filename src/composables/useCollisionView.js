// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Joins **Show collisions** (`stores/collisionWatch.js`, `TODO/ui-178`) to the 3D view, with
 * `ui-177`'s overlay: the touched parts tinted while a body moves, and the exact overlap afterwards.
 *
 * @module composables/useCollisionView
 */

import { onBeforeUnmount, watch } from 'vue'

import { createOverlapOverlay } from '../render/overlapOverlay.js'
import { useCollisionWatchStore } from '../stores/collisionWatch.js'

/**
 * @param {object} deps
 * @param {() => any} deps.scene The three.js scene, or `null` before mount.
 * @param {() => Readonly<import('../render/theme.js').SceneTheme>} deps.theme Reads the theme
 *   tokens (a style flush): called when an answer arrives, never per frame.
 * @param {() => void} deps.scheduleRender
 * @returns {{ recolor: () => void }}
 */
export function useCollisionView(deps) {
  const store = useCollisionWatchStore()
  let color = 0
  const readColor = () => {
    color = deps.theme().overlap
  }
  const shared = { scene: deps.scene, scheduleRender: deps.scheduleRender, colors: () => ({ overlap: color }) }
  const tints = createOverlapOverlay(shared, { name: 'collision' })
  const solids = createOverlapOverlay(shared, { name: 'collision' })

  watch(
    () => store.tintsVersion,
    () => {
      const parts = store.tintParts()
      // Nothing touched: free the parts' meshes too, so none outlives the geometry it was made from.
      if (parts.length === 0) {
        tints.dispose()
        return
      }
      readColor()
      tints.recolor()
      tints.setTints(parts)
    },
  )
  watch(
    () => store.solidsVersion,
    () => {
      const next = store.solids()
      if (next.length === 0) {
        solids.dispose()
        return
      }
      readColor()
      solids.recolor()
      solids.setSolids(next)
    },
  )
  onBeforeUnmount(() => {
    store.dragEnd()
    tints.dispose()
    solids.dispose()
  })

  return {
    recolor() {
      readColor()
      tints.recolor()
      solids.recolor()
    },
  }
}
