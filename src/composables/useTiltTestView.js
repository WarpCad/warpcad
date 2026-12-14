// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Joins the **Tilt test** session (`stores/tiltTest.js`, TODO/ui-177) to the 3D view: the edges to
 * tap (Hinge between's own edge view, with a 44 px band), the see-through copy the slider turns, and
 * the red tints and overlaps. It also hands the pointer gestures an `edgePick`.
 *
 * The copy is posed by the store calling straight into it, not through a watcher, so a slider event
 * costs one matrix write and one frame.
 *
 * @module composables/useTiltTestView
 */

import { onBeforeUnmount, toRaw, watch } from 'vue'

import { isGroup } from '../core/kernel/group.js'
import { isOuterTwin } from '../core/tiltReadout.js'
import { isPartDrawn } from '../core/visibility.js'
import { createHingeEdgeView } from '../render/hingeEdges.js'
import { createOverlapOverlay } from '../render/overlapOverlay.js'
import { createTiltGhost } from '../render/tiltGhost.js'
import { useDocumentStore } from '../stores/document.js'
import { useTiltTestStore } from '../stores/tiltTest.js'

/** @typedef {import('./useHingeBetweenView.js').EdgePick} EdgePick */

/** Half of the edge's 44 px hit band for a mouse; a finger gets a little more. */
const TILT_PICK_TOLERANCE_PX = Object.freeze({ mouse: 22, touch: 24 })
/** How much farther from the tap than the nearest edge its outside twin may be and still win. */
const TWIN_WITHIN_PX = Object.freeze({ mouse: 4, touch: 12 })

/**
 * One `edgePick` for the pointer gestures out of several: whichever session is armed gets the event.
 *
 * @param {...EdgePick} picks
 * @returns {EdgePick}
 */
export function combineEdgePicks(...picks) {
  const armed = () => picks.find((pick) => pick.active())
  return {
    active: () => armed() !== undefined,
    tap: (clientXPx, clientYPx, touch) => armed()?.tap(clientXPx, clientYPx, touch),
    hover: (clientXPx, clientYPx) => armed()?.hover(clientXPx, clientYPx),
  }
}

/**
 * @param {object} deps
 * @param {() => any} deps.scene The three.js scene, or `null` before mount.
 * @param {() => any} deps.camera The three.js camera, or `null` before mount.
 * @param {{ left: number, top: number, width: number, height: number }} deps.viewportRect
 * @param {() => Readonly<import('../render/theme.js').SceneTheme>} deps.theme Reads the theme
 *   tokens (a style flush): called when a test arms, never per move.
 * @param {() => void} deps.scheduleRender
 * @param {() => void} deps.applyVisibility Re-apply which bodies are drawn: the tilting one is hidden.
 * @returns {{ edgePick: EdgePick, recolor: () => void }}
 */
export function useTiltTestView(deps) {
  const store = useTiltTestStore()
  const documentStore = useDocumentStore()
  let colors = { edge: 0, highlight: 0, ghost: 0, overlap: 0 }
  const readColors = () => {
    const theme = deps.theme()
    colors = { edge: theme.bodyHover, highlight: theme.section, ghost: theme.bodySelected, overlap: theme.overlap }
  }
  const shared = { scene: deps.scene, scheduleRender: deps.scheduleRender, colors: () => colors }
  const edgeView = createHingeEdgeView({
    ...shared,
    camera: deps.camera,
    viewportRect: deps.viewportRect,
    tolerancePx: TILT_PICK_TOLERANCE_PX,
    lineWidthPx: 3,
    // A thin wall's two bottom edges are a few pixels apart at tablet and phone width: the
    // outside one takes the tap, since a part rocks on an outside edge.
    twin: { withinPx: TWIN_WITHIN_PX, prefers: (candidate, picked) => isOuterTwin(candidate, picked, store.centre()) },
  })
  const ghost = createTiltGhost(shared)
  const overlay = createOverlapOverlay(shared)
  /** Scratch for the pointer path. */
  const scratch = { bodyId: '', index: -1 }

  /** The tilting body's drawn solids, as they sit. */
  function movingSolids() {
    const body = toRaw(documentStore.raw)
      .bodies()
      .find((candidate) => candidate.id === store.movingId)
    if (body === undefined) return []
    const geometry = /** @type {any} */ (body.geometry)
    if (!isGroup(geometry)) return [geometry]
    return geometry.names.filter((name) => isPartDrawn(body, name)).map((name) => geometry.parts[name])
  }

  watch(
    () => [store.step, store.edgeVersion],
    () => {
      if (store.step !== 'off') readColors()
      edgeView.setEdges(store.step === 'edge' ? [{ bodyId: store.movingId, edges: store.edges() }] : [])
      if (store.step !== 'edge') edgeView.setHover(null)
      if (store.step !== 'tilt') {
        ghost.hide()
        overlay.dispose()
      }
      deps.applyVisibility()
    },
  )
  watch(
    () => store.edge,
    (edge) => {
      if (store.step !== 'tilt' || edge === null) return
      ghost.show(movingSolids(), edge, store.centre())
    },
  )
  watch(
    () => store.hovered,
    (index) => edgeView.setHover(index === null ? null : (store.edges()[index] ?? null)),
  )
  watch(
    () => store.overlayVersion,
    () => {
      if (store.step !== 'tilt') return
      overlay.setTints(store.tintParts())
      overlay.setSolids(store.overlapSolids())
    },
  )

  store.setPoseListener((matrix) => ghost.pose(matrix))
  store.setProjector((pointMm) => edgeView.project(pointMm))
  onBeforeUnmount(() => {
    store.cancel()
    store.setPoseListener(null)
    store.setProjector(null)
    edgeView.dispose()
    ghost.dispose()
    overlay.dispose()
  })

  return {
    edgePick: {
      active: () => store.step !== 'off',
      // A tap picks in the first step and does nothing in the second: the selection is locked.
      tap(clientXPx, clientYPx, touch) {
        if (store.step === 'edge' && edgeView.hitTest(clientXPx, clientYPx, touch, scratch)) store.pick(scratch.index)
      },
      hover(clientXPx, clientYPx) {
        if (store.step !== 'edge') return
        const index = edgeView.hitTest(clientXPx, clientYPx, false, scratch) ? scratch.index : null
        if (index !== store.hovered) store.hover(index)
      },
    },
    recolor() {
      if (store.step === 'off') return
      readColors()
      edgeView.recolor()
      ghost.recolor()
      overlay.recolor()
    },
  }
}
