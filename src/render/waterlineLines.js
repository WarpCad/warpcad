// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The waterline on the hull (`TODO/ai-083`): closed outlines in world millimetres, drawn as one
 * screen-width line in the danger colour over the model, when a hull card's **Show on part** is
 * pressed (`stores/analysisMarker.js`'s `pathsMm`). The points are the tool's own result, already in
 * world millimetres, so nothing is projected per frame: the line is a scene object the camera moves
 * past like any other, and a pose or an orbit allocates nothing.
 *
 * - **Never a pick target**: its raycast is switched off, so a tap through it still selects the body.
 * - **Over the model**, depth test off, so a waterline on the far side of the hull still shows its
 *   outline; it is thin, and the ring and label say where the near end is.
 * - Built once per show and thrown away on hide: it is not document state.
 *
 * @module render/waterlineLines
 */

import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

/** @typedef {[number, number, number]} Vec3 */

/** The line's width in CSS pixels: a hairline is lost on the model. */
const LINE_WIDTH_PX = 3
const noRaycast = () => {}

/**
 * The segment end points of closed outlines, two points per segment, ready for a line geometry.
 *
 * @param {readonly (readonly Vec3[])[]} loops Each loop's points, in order.
 * @returns {Float32Array} `6 × segmentCount` numbers.
 */
export function segmentPositionsOf(loops) {
  let segments = 0
  for (const loop of loops) segments += Math.max(0, loop.length - 1)
  const out = new Float32Array(segments * 6)
  let at = 0
  for (const loop of loops) {
    for (let index = 0; index + 1 < loop.length; index += 1) {
      out.set(loop[index], at)
      out.set(loop[index + 1], at + 3)
      at += 6
    }
  }
  return out
}

/**
 * @typedef {object} WaterlineLinesDeps
 * @property {() => any} scene The three.js scene, or `null` before mount.
 * @property {() => number} color The line's colour as a hex number (the theme's danger colour).
 * @property {() => void} scheduleRender
 */

/**
 * @param {WaterlineLinesDeps} deps
 */
export function createWaterlineLines(deps) {
  /** @type {LineSegments2 | null} */
  let line = null

  function hide() {
    if (line === null) return
    line.parent?.remove(line)
    line.geometry.dispose()
    ;/** @type {any} */ (line.material).dispose()
    line = null
    deps.scheduleRender()
  }

  return {
    hide,

    /** @param {readonly (readonly Vec3[])[]} loops Closed outlines, world millimetres. */
    show(loops) {
      hide()
      const scene = deps.scene()
      if (!scene || loops.length === 0) return
      const geometry = new LineSegmentsGeometry().setPositions(segmentPositionsOf(loops))
      const object = new LineSegments2(geometry, new LineMaterial({ color: deps.color(), linewidth: LINE_WIDTH_PX, transparent: true, depthTest: false, depthWrite: false }))
      object.name = 'hull-waterline'
      object.renderOrder = 22
      object.frustumCulled = false
      object.raycast = noRaycast
      line = object
      scene.add(object)
      deps.scheduleRender()
    },

    /** @returns {number} The segments drawn now (0 when hidden). */
    segmentCount() {
      return line === null ? 0 : line.geometry.attributes.instanceStart.count
    },

    recolor() {
      if (line !== null) {
        /** @type {any} */ (line.material).color.setHex(deps.color())
        deps.scheduleRender()
      }
    },

    dispose: hide,
  }
}
