// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Joins the **Hinge between** session (`stores/hingeBetween.js`, TODO/core-098) to the 3D view
 * (`render/hingeEdges.js`): it draws the two bodies' edges while the session is armed, the hovered
 * and picked edge, and the hinge's preview on the picked edge, and hands the pointer gestures an
 * `edgePick` that turns a tap into a pick.
 *
 * The preview's solid is built once per hinge kind and kept, so picking another edge or Swap
 * sides only moves it.
 *
 * @module composables/useHingeBetweenView
 */

import { onBeforeUnmount, watch } from 'vue'

import { paramsForDrop } from '../core/library.js'
import { drawnSolidOf, evaluateOp } from '../core/kernel/index.js'
import { createHingeEdgeView } from '../render/hingeEdges.js'
import { useHingeBetweenStore } from '../stores/hingeBetween.js'

/**
 * @typedef {object} EdgePick What the pointer gestures call while the session is armed.
 * @property {() => boolean} active
 * @property {(clientXPx: number, clientYPx: number, touch: boolean) => void} tap
 * @property {(clientXPx: number, clientYPx: number) => void} hover A mouse moving with nothing pressed.
 */

/**
 * @param {object} deps
 * @param {() => any} deps.scene The three.js scene, or `null` before mount.
 * @param {() => any} deps.camera The three.js camera, or `null` before mount.
 * @param {{ left: number, top: number, width: number, height: number }} deps.viewportRect
 * @param {() => Readonly<import('../render/theme.js').SceneTheme>} deps.theme Reads the theme
 *   tokens (a style flush): called when the session arms, never per move.
 * @param {() => void} deps.scheduleRender
 * @returns {{ edgePick: EdgePick, recolor: () => void }}
 */
export function useHingeBetweenView(deps) {
  const store = useHingeBetweenStore()
  let colors = { edge: 0, highlight: 0, ghost: 0 }
  // The two bodies are drawn in the selection's two colours, so the edges and the preview take
  // colours neither uses: the hover tint, and the section red for the edge under the pointer.
  const readColors = () => {
    const theme = deps.theme()
    colors = { edge: theme.bodyHover, highlight: theme.section, ghost: theme.bodyHover }
  }
  const view = createHingeEdgeView({
    scene: deps.scene,
    camera: deps.camera,
    viewportRect: deps.viewportRect,
    colors: () => colors,
    scheduleRender: deps.scheduleRender,
  })
  /** Each kind's preview solid, built once. Plain, never reactive. */
  /** @type {Map<string, any>} */
  const previews = new Map()
  /** Scratch for the pointer path. */
  const scratch = { bodyId: '', index: -1 }

  /** @param {{ bodyId: string, index: number } | null} ref */
  const edgeOf = (ref) => (ref === null ? null : (store.edgesOf(ref.bodyId)[ref.index] ?? null))

  watch(
    () => [store.armed, store.edgeVersion],
    () => {
      if (store.armed) readColors()
      view.setEdges(store.armed ? [store.firstId, store.secondId].map((bodyId) => ({ bodyId, edges: store.edgesOf(bodyId) })) : [])
    },
  )
  watch(
    () => store.hovered,
    (ref) => view.setHover(edgeOf(ref)),
  )
  watch(
    () => store.picked,
    (ref) => view.setPicked(edgeOf(ref)),
  )
  watch(
    () => [store.armed, store.frame, store.kindId],
    () => {
      const frame = store.frame
      if (!store.armed || frame === null) {
        view.setPreview(null, null)
        return
      }
      const kind = store.kind
      let solid = previews.get(kind.id)
      if (solid === undefined) {
        try {
          solid = drawnSolidOf(evaluateOp(kind.op, paramsForDrop(kind.op, { x: 0, y: 0 }, { ...kind.params })))
        } catch {
          // The commit reports a hinge that will not build; the preview just does not show.
          solid = null
        }
        previews.set(kind.id, solid)
      }
      view.setPreview(solid, frame)
    },
  )

  store.setProjector((pointMm) => view.project(pointMm))
  onBeforeUnmount(() => {
    store.setProjector(null)
    view.dispose()
  })

  return {
    edgePick: {
      active: () => store.armed,
      tap(clientXPx, clientYPx, touch) {
        if (view.hitTest(clientXPx, clientYPx, touch, scratch)) store.pick({ bodyId: scratch.bodyId, index: scratch.index })
      },
      hover(clientXPx, clientYPx) {
        if (!view.hitTest(clientXPx, clientYPx, false, scratch)) {
          if (store.hovered !== null) store.hover(null)
          return
        }
        const current = store.hovered
        if (current === null || current.bodyId !== scratch.bodyId || current.index !== scratch.index) store.hover({ bodyId: scratch.bodyId, index: scratch.index })
      },
    },
    recolor() {
      if (!store.armed) return
      readColors()
      view.recolor()
    },
  }
}
