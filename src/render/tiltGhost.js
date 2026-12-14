// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Tilt test's see-through copy (`TODO/ui-177`): the tilting body drawn translucent and posed
 * from the matrix the slider writes, with the edge it turns on and a curved arrow showing which way
 * is positive.
 *
 * - **A pose allocates nothing**: the group's matrix is overwritten in place from the caller's array.
 * - **Nothing here takes a click.** The meshes are not in the bodies' group, and their raycasts are
 *   switched off besides (`ui-041`).
 *
 * @module render/tiltGhost
 */

import { Group, Mesh, Vector3 } from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

import { createGhostMaterial, geom3ToBufferGeometry } from './mesh.js'

/** @typedef {[number, number, number]} Vec3 */

/** How far round the arrow goes, radians. */
const ARROW_SWEEP = (50 * Math.PI) / 180
const ARROW_STEPS = 16
/** The arrow's radius as a share of the body's distance from the edge, and its limits in mm. */
const ARROW_SHARE = 0.5
const ARROW_LIMITS_MM = /** @type {const} */ ([6, 40])
/** The edge and the arrow, CSS pixels wide: a hairline is lost on the model. */
const LINE_WIDTH_PX = 3

const noRaycast = () => {}

/**
 * @typedef {object} TiltGhostDeps
 * @property {() => any} scene The three.js scene, or `null` before mount.
 * @property {() => { ghost: number, edge: number }} colors
 * @property {() => void} scheduleRender
 */

/**
 * The arrow's points: an arc about the edge's middle that starts towards the body and turns the
 * way a positive angle turns it, ending in two head strokes.
 *
 * @param {{ fromMm: Vec3, toMm: Vec3 }} edge
 * @param {Vec3} centreMm
 * @returns {Float32Array}
 */
function arrowPositions(edge, centreMm) {
  const from = new Vector3(...edge.fromMm)
  const axis = new Vector3(...edge.toMm).sub(from).normalize()
  const middle = from.clone().add(new Vector3(...edge.toMm)).multiplyScalar(0.5)
  const towards = new Vector3(...centreMm).sub(middle)
  towards.addScaledVector(axis, -towards.dot(axis))
  const reach = towards.length()
  if (reach < 1e-9) towards.set(axis.y, axis.z, axis.x)
  const radius = Math.min(ARROW_LIMITS_MM[1], Math.max(ARROW_LIMITS_MM[0], reach * ARROW_SHARE))
  towards.normalize().multiplyScalar(radius)
  const at = (/** @type {number} */ angle, /** @type {number} */ scale = 1) =>
    towards.clone().multiplyScalar(scale).applyAxisAngle(axis, angle).add(middle)
  const points = Array.from({ length: ARROW_STEPS + 1 }, (_, i) => at((ARROW_SWEEP * i) / ARROW_STEPS))
  const tip = points[points.length - 1]
  points.push(at(ARROW_SWEEP * 0.75, 0.86), tip, at(ARROW_SWEEP * 0.75, 1.14), tip)
  return new Float32Array(points.flatMap((point) => [point.x, point.y, point.z]))
}

/**
 * Create the copy.
 *
 * @param {TiltGhostDeps} deps
 */
export function createTiltGhost(deps) {
  /** @type {Group | null} */
  let copy = null
  /** @type {Line2[]} */
  let lines = []
  /** @type {any} */
  let material = null

  function hide() {
    if (copy !== null) {
      copy.parent?.remove(copy)
      for (const child of copy.children) /** @type {Mesh} */ (child).geometry.dispose()
      copy = null
      material.dispose()
      material = null
    }
    for (const line of lines) {
      line.parent?.remove(line)
      line.geometry.dispose()
      ;/** @type {any} */ (line.material).dispose()
    }
    lines = []
    deps.scheduleRender()
  }

  /**
   * @param {string} name
   * @param {Float32Array} positions
   * @param {number} color
   */
  function line(name, positions, color) {
    const geometry = new LineGeometry().setPositions(positions)
    // Over everything, so the edge it turns on is always in sight.
    const object = new Line2(geometry, new LineMaterial({ color, linewidth: LINE_WIDTH_PX, transparent: true, depthTest: false, depthWrite: false }))
    object.name = name
    object.renderOrder = 21
    object.frustumCulled = false
    object.raycast = noRaycast
    return object
  }

  return {
    hide,

    /**
     * @param {readonly any[]} solids The body's drawn solids, as they sit.
     * @param {{ fromMm: Vec3, toMm: Vec3 }} edge
     * @param {Vec3} centreMm The body's centre.
     */
    show(solids, edge, centreMm) {
      hide()
      const scene = deps.scene()
      if (!scene) return
      const colors = deps.colors()
      material = createGhostMaterial(colors.ghost)
      material.opacity = 0.35
      copy = new Group()
      copy.name = 'tilt-ghost'
      copy.matrixAutoUpdate = false
      for (const solid of solids) {
        const mesh = new Mesh(geom3ToBufferGeometry(solid), material)
        mesh.renderOrder = 9
        mesh.raycast = noRaycast
        copy.add(mesh)
      }
      lines = [line('tilt-edge', new Float32Array([...edge.fromMm, ...edge.toMm]), colors.edge), line('tilt-arrow', arrowPositions(edge, centreMm), colors.edge)]
      scene.add(copy, ...lines)
      deps.scheduleRender()
    },

    /** @param {ArrayLike<number>} matrix Column-major 4×4. */
    pose(matrix) {
      if (copy === null) return
      copy.matrix.fromArray(/** @type {number[]} */ (matrix))
      copy.matrixWorldNeedsUpdate = true
      deps.scheduleRender()
    },

    recolor() {
      const colors = deps.colors()
      material?.color.setHex(colors.ghost)
      for (const object of lines) /** @type {any} */ (object.material).color.setHex(colors.edge)
      deps.scheduleRender()
    },

    dispose: hide,
  }
}
