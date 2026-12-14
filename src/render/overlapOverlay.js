// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where bodies hit, drawn in the live view (`TODO/ui-177`; `ui-176` reuses it): a whole part tinted
 * red, and the exact overlap solids drawn red through everything.
 *
 * - **Tints** are copies of the part's own surface, pulled a hair towards the camera so they sit on
 *   it. A plug clearance zone has no surface of its own to sit on, so it is drawn see-through. Each
 *   part's mesh is built once and kept until disposed, so a slider drag only shows and hides.
 * - **Overlaps** ignore depth and are drawn after every see-through body, at full strength.
 * - **Materials are shared** and recoloured in place; none of it takes a click.
 *
 * @module render/overlapOverlay
 */

import { Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'

import { geom3ToBufferGeometry } from './mesh.js'

/** How see-through a tinted clearance zone is. */
const CLEARANCE_OPACITY = 0.4

const noRaycast = () => {}

/**
 * @typedef {object} OverlapOverlayDeps
 * @property {() => any} scene The three.js scene, or `null` before mount.
 * @property {() => { overlap: number }} colors
 * @property {() => void} scheduleRender
 */

/**
 * @param {OverlapOverlayDeps} deps
 */
export function createOverlapOverlay(deps) {
  /** @type {Map<string, Mesh>} */
  const tints = new Map()
  /** @type {Mesh[]} */
  let solids = []
  /** @type {{ tint: MeshStandardMaterial, clearance: MeshStandardMaterial, solid: MeshBasicMaterial } | null} */
  let materials = null

  function shared() {
    if (materials !== null) return materials
    const color = deps.colors().overlap
    const offset = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
    materials = {
      tint: new MeshStandardMaterial({ color, metalness: 0, roughness: 0.8, ...offset }),
      clearance: new MeshStandardMaterial({ color, metalness: 0, roughness: 0.9, transparent: true, opacity: CLEARANCE_OPACITY, depthWrite: false, ...offset }),
      // `transparent` puts it in the pass the see-through copy draws in, so its order can be after it.
      solid: new MeshBasicMaterial({ color, transparent: true, opacity: 1, depthTest: false, depthWrite: false, toneMapped: false }),
    }
    return materials
  }

  /**
   * @param {any} solid
   * @param {any} material
   * @param {string} name
   * @param {number} renderOrder
   */
  function meshOf(solid, material, name, renderOrder) {
    const mesh = new Mesh(geom3ToBufferGeometry(solid), material)
    mesh.name = name
    mesh.renderOrder = renderOrder
    mesh.raycast = noRaycast
    return mesh
  }

  /** @param {Mesh} mesh */
  function remove(mesh) {
    mesh.parent?.remove(mesh)
    mesh.geometry.dispose()
  }

  function clearSolids() {
    for (const mesh of solids) remove(mesh)
    solids = []
  }

  return {
    /** @param {ReadonlyArray<{ key: string, solid: any, clearance: boolean }>} parts The parts to tint; the rest are hidden. */
    setTints(parts) {
      const scene = deps.scene()
      for (const mesh of tints.values()) mesh.visible = false
      if (scene) {
        for (const part of parts) {
          let mesh = tints.get(part.key)
          if (mesh === undefined) {
            const material = part.clearance ? shared().clearance : shared().tint
            mesh = meshOf(part.solid, material, 'overlap-tint', 8)
            tints.set(part.key, mesh)
            scene.add(mesh)
          }
          mesh.visible = true
        }
      }
      deps.scheduleRender()
    },

    /** @param {readonly any[]} next The overlap solids, world space. */
    setSolids(next) {
      clearSolids()
      const scene = deps.scene()
      if (scene) {
        for (const solid of next) {
          const mesh = meshOf(solid, shared().solid, 'overlap-solid', 20)
          solids.push(mesh)
          scene.add(mesh)
        }
      }
      deps.scheduleRender()
    },

    recolor() {
      if (materials === null) return
      const color = deps.colors().overlap
      materials.tint.color.setHex(color)
      materials.clearance.color.setHex(color)
      materials.solid.color.setHex(color)
      deps.scheduleRender()
    },

    /** Forget the parts' meshes and free the materials. */
    dispose() {
      for (const mesh of tints.values()) remove(mesh)
      tints.clear()
      clearSolids()
      if (materials !== null) for (const material of Object.values(materials)) material.dispose()
      materials = null
      deps.scheduleRender()
    },
  }
}
