// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The lightened shape before it is applied (`TODO/ui-210`): the optimiser's surface, drawn see-through
 * over the original with the placement ghost's material, as the Tilt test's copy is (`./tiltGhost.js`).
 *
 * - **It lies inside the original**, so it ignores depth: tested against it, nothing would show.
 * - **Nothing here takes a click**, and it is not one of the bodies' meshes.
 * - The caller's typed arrays are read, never kept: hiding it frees the geometry and the material.
 *
 * @module render/lightenPreview
 */

import { BufferAttribute, BufferGeometry, Mesh } from 'three'

import { createGhostMaterial } from './mesh.js'

/**
 * @typedef {object} LightenPreviewDeps
 * @property {() => any} scene The three.js scene, or `null` before mount.
 * @property {() => { ghost: number }} colors
 * @property {() => void} scheduleRender
 */

/** @param {LightenPreviewDeps} deps */
export function createLightenPreview(deps) {
  /** @type {Mesh | null} */
  let drawn = null

  function hide() {
    if (drawn === null) return
    drawn.parent?.remove(drawn)
    drawn.geometry.dispose()
    ;/** @type {any} */ (drawn.material).dispose()
    drawn = null
    deps.scheduleRender()
  }

  return {
    hide,

    /** @param {{ positions: Float32Array, indices: Uint32Array }} mesh World millimetres, wound outwards. */
    show(mesh) {
      hide()
      const scene = deps.scene()
      if (!scene) return
      const indexed = new BufferGeometry()
      indexed.setAttribute('position', new BufferAttribute(mesh.positions, 3))
      indexed.setIndex(new BufferAttribute(mesh.indices, 1))
      // Flat shading, as a body's own mesh has.
      const geometry = indexed.toNonIndexed()
      geometry.computeVertexNormals()
      const material = createGhostMaterial(deps.colors().ghost)
      material.depthTest = false
      drawn = new Mesh(geometry, material)
      drawn.name = 'lighten-preview'
      drawn.renderOrder = 9
      drawn.raycast = () => {}
      scene.add(drawn)
      deps.scheduleRender()
    },

    recolor() {
      if (drawn === null) return
      ;/** @type {any} */ (drawn.material).color.setHex(deps.colors().ghost)
      deps.scheduleRender()
    },

    /** How many triangles are drawn, 0 for none (the e2e build reads it). @returns {number} */
    triangles: () => (drawn === null ? 0 : drawn.geometry.getAttribute('position').count / 3),

    dispose: hide,
  }
}
