// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The 3D view's part of **Hinge between** (TODO/core-098): the two bodies' straight edges drawn
 * as lines, the edge under a mouse and the picked edge drawn brighter, a see-through preview of
 * the hinge on the picked edge, and the screen-space pick that turns a tap into an edge.
 *
 * - **The pick is screen space.** Each edge is projected to pixels and the tap takes the nearest
 *   within a tolerance: a finger gets more room than a mouse. Two edges about as near (an edge
 *   in front and one behind it) go to the one nearer the camera.
 * - **Nothing here works out where an edge is.** The edges and the hinge's frame come from
 *   `src/core/hinge/`; this module only draws them and measures pixels.
 * - **No allocation on the pointer path.** Hover and tap reuse scratch vectors; the line buffers
 *   are built when the edge set changes, never per move.
 *
 * Framework-free: the scene, the camera, the viewport's rect and size, the colours and the frame
 * scheduler are handed in.
 *
 * @module render/hingeEdges
 */

import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments, Matrix4, Mesh, Vector3 } from 'three'

import { createGhostMaterial, geom3ToBufferGeometry } from './mesh.js'

/** @typedef {import('../core/hinge/edges.js').FeatureEdge} FeatureEdge */
/** @typedef {import('../core/hinge/between.js').HingeFrame} HingeFrame */
/** @typedef {{ bodyId: string, index: number }} EdgeRef */

/** How far from an edge a tap still picks it, CSS pixels. A finger is less exact than a mouse. */
export const EDGE_PICK_TOLERANCE_PX = Object.freeze({ mouse: 10, touch: 24 })

/** Two edges whose screen distances differ by less than this are a tie, broken by depth. */
const TIE_PX = 3

/**
 * @typedef {object} HingeEdgeViewDeps
 * @property {() => any} scene The three.js scene, or `null` before mount.
 * @property {() => any} camera The three.js camera, or `null` before mount.
 * @property {{ left: number, top: number, width: number, height: number }} viewportRect
 * @property {() => { edge: number, highlight: number, ghost: number }} colors
 * @property {() => void} scheduleRender
 */

/**
 * @typedef {object} HingeEdgeView
 * @property {(sets: ReadonlyArray<{ bodyId: string, edges: readonly FeatureEdge[] }>) => void} setEdges
 * @property {(edge: FeatureEdge | null) => void} setHover
 * @property {(edge: FeatureEdge | null) => void} setPicked
 * @property {(solid: any, frame: HingeFrame | null) => void} setPreview The hinge's own solid (or `null`), and where to put it.
 * @property {(clientXPx: number, clientYPx: number, touch: boolean, out: EdgeRef) => boolean} hitTest
 *   Write the edge nearest a point (within the tolerance) into `out`; false when there is none.
 * @property {(pointMm: readonly number[]) => { x: number, y: number } | null} project A world point in client pixels.
 * @property {() => void} recolor
 * @property {() => void} dispose
 */

/**
 * The screen distance from a point to a segment, pixels.
 *
 * @param {number} px
 * @param {number} py
 * @param {number} ax
 * @param {number} ay
 * @param {number} bx
 * @param {number} by
 * @returns {number}
 */
export function distanceToSegmentPx(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/**
 * Create the Hinge between view.
 *
 * @param {HingeEdgeViewDeps} deps
 * @returns {HingeEdgeView}
 */
export function createHingeEdgeView(deps) {
  const { viewportRect } = deps
  /** @type {ReadonlyArray<{ bodyId: string, edges: readonly FeatureEdge[] }>} */
  let sets = []
  /** @type {LineSegments | null} */
  let lines = null
  /** @type {LineSegments | null} */
  let hoverLine = null
  /** @type {LineSegments | null} */
  let pickedLine = null
  /** @type {Mesh | null} */
  let preview = null
  /** The solid the preview mesh was built from, so a new frame only moves it. */
  let previewSolid = /** @type {any} */ (null)

  // Scratch for the pointer path.
  const scratchA = new Vector3()
  const scratchB = new Vector3()
  const scratchMatrix = new Matrix4()

  /** @param {LineSegments | null} object */
  function remove(object) {
    if (object === null) return
    object.parent?.remove(object)
    object.geometry.dispose()
    const material = /** @type {any} */ (object.material)
    material.dispose()
  }

  /** @param {Mesh} mesh */
  function disposePreview(mesh) {
    mesh.parent?.remove(mesh)
    mesh.geometry.dispose()
    const material = /** @type {any} */ (mesh.material)
    material.dispose()
  }

  /**
   * @param {Float32Array} positions
   * @param {number} color
   * @param {number} opacity
   * @param {number} renderOrder
   * @returns {LineSegments}
   */
  function lineObject(positions, color, opacity, renderOrder) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    // Drawn over the bodies, so an edge on the far side still shows where it is.
    const material = new LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })
    const object = new LineSegments(geometry, material)
    object.renderOrder = renderOrder
    object.frustumCulled = false
    object.userData.hingeBetween = true
    return object
  }

  /**
   * @param {FeatureEdge | null} edge
   * @param {LineSegments | null} current
   * @param {number} color
   * @param {number} renderOrder
   * @returns {LineSegments | null}
   */
  function single(edge, current, color, renderOrder) {
    remove(current)
    const scene = deps.scene()
    if (edge === null || !scene) return null
    const object = lineObject(new Float32Array([...edge.startMm, ...edge.endMm]), color, 1, renderOrder)
    scene.add(object)
    return object
  }

  return {
    setEdges(next) {
      sets = next
      remove(lines)
      lines = null
      const scene = deps.scene()
      const count = next.reduce((sum, set) => sum + set.edges.length, 0)
      if (scene && count > 0) {
        const positions = new Float32Array(count * 6)
        let offset = 0
        for (const set of next) {
          for (const edge of set.edges) {
            positions.set(edge.startMm, offset)
            positions.set(edge.endMm, offset + 3)
            offset += 6
          }
        }
        lines = lineObject(positions, deps.colors().edge, 0.75, 10)
        scene.add(lines)
      }
      deps.scheduleRender()
    },

    setHover(edge) {
      hoverLine = single(edge, hoverLine, deps.colors().highlight, 11)
      deps.scheduleRender()
    },

    setPicked(edge) {
      pickedLine = single(edge, pickedLine, deps.colors().highlight, 12)
      deps.scheduleRender()
    },

    setPreview(solid, frame) {
      const scene = deps.scene()
      if (solid === null || frame === null || !scene) {
        if (preview) preview.visible = false
        deps.scheduleRender()
        return
      }
      if (preview === null || previewSolid !== solid) {
        if (preview) disposePreview(preview)
        preview = new Mesh(geom3ToBufferGeometry(solid), createGhostMaterial(deps.colors().ghost))
        preview.matrixAutoUpdate = false
        preview.renderOrder = 9
        preview.userData.hingeBetween = true
        previewSolid = solid
        scene.add(preview)
      }
      const { xUnit: x, yUnit: y, zUnit: z, originMm: o } = frame
      scratchMatrix.set(x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2], 0, 0, 0, 1)
      preview.matrix.copy(scratchMatrix)
      preview.matrixWorldNeedsUpdate = true
      preview.visible = true
      deps.scheduleRender()
    },

    hitTest(clientXPx, clientYPx, touch, out) {
      const camera = deps.camera()
      if (!camera) return false
      const tolerance = touch ? EDGE_PICK_TOLERANCE_PX.touch : EDGE_PICK_TOLERANCE_PX.mouse
      const { left, top, width, height } = viewportRect
      let found = false
      let bestPx = Infinity
      let bestDepth = Infinity
      for (const set of sets) {
        for (let index = 0; index < set.edges.length; index += 1) {
          const edge = set.edges[index]
          scratchA.set(edge.startMm[0], edge.startMm[1], edge.startMm[2]).project(camera)
          scratchB.set(edge.endMm[0], edge.endMm[1], edge.endMm[2]).project(camera)
          // Behind the camera, or past its far plane.
          if (Math.abs(scratchA.z) > 1 || Math.abs(scratchB.z) > 1) continue
          const ax = left + ((scratchA.x + 1) / 2) * width
          const ay = top + ((1 - scratchA.y) / 2) * height
          const bx = left + ((scratchB.x + 1) / 2) * width
          const by = top + ((1 - scratchB.y) / 2) * height
          const distancePx = distanceToSegmentPx(clientXPx, clientYPx, ax, ay, bx, by)
          if (distancePx > tolerance) continue
          const depth = (scratchA.z + scratchB.z) / 2
          const nearer = distancePx < bestPx - TIE_PX || (distancePx < bestPx + TIE_PX && depth < bestDepth)
          if (!nearer) continue
          out.bodyId = set.bodyId
          out.index = index
          found = true
          bestPx = distancePx
          bestDepth = depth
        }
      }
      return found
    },

    project(pointMm) {
      const camera = deps.camera()
      if (!camera) return null
      scratchA.set(pointMm[0], pointMm[1], pointMm[2]).project(camera)
      if (Math.abs(scratchA.z) > 1) return null
      return {
        x: viewportRect.left + ((scratchA.x + 1) / 2) * viewportRect.width,
        y: viewportRect.top + ((1 - scratchA.y) / 2) * viewportRect.height,
      }
    },

    recolor() {
      const colors = deps.colors()
      if (lines) /** @type {any} */ (lines.material).color.setHex(colors.edge)
      if (hoverLine) /** @type {any} */ (hoverLine.material).color.setHex(colors.highlight)
      if (pickedLine) /** @type {any} */ (pickedLine.material).color.setHex(colors.highlight)
      if (preview) /** @type {any} */ (preview.material).color.setHex(colors.ghost)
      deps.scheduleRender()
    },

    dispose() {
      remove(lines)
      remove(hoverLine)
      remove(pickedLine)
      lines = null
      hoverLine = null
      pickedLine = null
      if (preview) disposePreview(preview)
      preview = null
      previewSolid = null
      sets = []
    },
  }
}
