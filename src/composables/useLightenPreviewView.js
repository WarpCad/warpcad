// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Joins the Analyse panel's Lighten preview (`stores/analysisPanel.js`, `TODO/ui-210`) to the 3D view.
 * The store holds the mesh outside Vue's reactivity and counts `previewRevision`; this redraws or frees
 * the see-through shape when the count moves.
 *
 * @module composables/useLightenPreviewView
 */

import { onBeforeUnmount, watch } from 'vue'

import { createLightenPreview } from '../render/lightenPreview.js'
import { useAnalysisPanelStore } from '../stores/analysisPanel.js'

/**
 * @param {object} deps
 * @param {() => any} deps.scene The three.js scene, or `null` before mount.
 * @param {() => Readonly<import('../render/theme.js').SceneTheme>} deps.theme Reads the theme tokens
 *   (a style flush): called when a preview arrives, never per frame.
 * @param {() => void} deps.scheduleRender
 * @returns {{ recolor: () => void, triangles: () => number }}
 */
export function useLightenPreviewView(deps) {
  const panel = useAnalysisPanelStore()
  const preview = createLightenPreview({
    scene: deps.scene,
    scheduleRender: deps.scheduleRender,
    colors: () => ({ ghost: deps.theme().bodyHover }),
  })
  watch(
    () => panel.previewRevision,
    () => {
      const mesh = panel.previewMesh()
      if (mesh === null) preview.hide()
      else preview.show(mesh)
    },
  )
  onBeforeUnmount(() => preview.dispose())
  return { recolor: () => preview.recolor(), triangles: () => preview.triangles() }
}
