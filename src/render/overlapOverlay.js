// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where bodies hit, drawn in the live view (`TODO/ui-177`, the Tilt test; `TODO/ui-176`, Overlap):
 * a whole part tinted red, and the exact overlap solids drawn red through everything.
 *
 * - **Tints** are copies of the part's own surface, pulled a hair towards the camera so they sit on
 *   it. A plug clearance zone has no surface of its own to sit on, so it is drawn see-through. Each
 *   part's mesh is built once and kept until disposed, so a slider drag only shows and hides.
 * - **Overlaps** ignore depth and are drawn after every see-through body, at full strength.
 * - **The Overlap check** draws its solids as a lighter fill with a solid outline, dims them while
 *   a newer answer is on its way, and flashes the one a row was tapped for.
 * - **The section cut** does not touch them: their materials carry no clipping plane.
 * - **Materials are shared** and recoloured in place; none of it takes a click.
 *
 * @module render/overlapOverlay
 */

import { EdgesGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'

import { geom3ToBufferGeometry } from './mesh.js'

/** How see-through a tinted clearance zone is. */
const CLEARANCE_OPACITY = 0.4

/** How much of their strength the solids keep while stale. */
const DIMMED = 0.35

/** A flash: hidden, shown, hidden, shown, this long apart. */
const FLASH_STEPS = 4
const FLASH_STEP_MS = 140

const noRaycast = () => {}

/**
 * @typedef {object} OverlapOverlayDeps
 * @property {() => any} scene The three.js scene, or `null` before mount.
 * @property {() => { overlap: number }} colors
 * @property {() => void} scheduleRender
 */

/**
 * @param {OverlapOverlayDeps} deps
 * @param {{ fillOpacity?: number, outline?: boolean, name?: string }} [style] How the exact solids
 *   are drawn (solid by default), and what its meshes are named after (`overlap`).
 */
export function createOverlapOverlay(deps, style = {}) {
  const fillOpacity = style.fillOpacity ?? 1
  const prefix = style.name ?? 'overlap'
  /** @type {Map<string, Mesh>} */
  const tints = new Map()
  /** @type {Mesh[]} */
  let solids = []
  /** @type {LineSegments[]} */
  let outlines = []
  /** @type {ReturnType<typeof setTimeout>[]} */
  let timers = []
  let dimmed = false
  /** @type {{ tint: MeshStandardMaterial, clearance: MeshStandardMaterial, solid: MeshBasicMaterial, line: LineBasicMaterial } | null} */
  let materials = null

  function shared() {
    if (materials !== null) return materials
    const color = deps.colors().overlap
    const offset = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
    materials = {
      tint: new MeshStandardMaterial({ color, metalness: 0, roughness: 0.8, ...offset }),
      clearance: new MeshStandardMaterial({ color, metalness: 0, roughness: 0.9, transparent: true, opacity: CLEARANCE_OPACITY, depthWrite: false, ...offset }),
      // `transparent` puts it in the pass the see-through copy draws in, so its order can be after it.
      solid: new MeshBasicMaterial({ color, transparent: true, opacity: fillOpacity, depthTest: false, depthWrite: false, toneMapped: false }),
      line: new LineBasicMaterial({ color, transparent: true, opacity: 1, depthTest: false, depthWrite: false, toneMapped: false }),
    }
    fade()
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

  function fade() {
    if (materials === null) return
    const share = dimmed ? DIMMED : 1
    materials.solid.opacity = fillOpacity * share
    materials.line.opacity = share
  }

  /** @param {Mesh | LineSegments} mesh */
  function remove(mesh) {
    mesh.parent?.remove(mesh)
    mesh.geometry.dispose()
  }

  function stopFlash() {
    for (const timer of timers) clearTimeout(timer)
    timers = []
    for (const mesh of solids) mesh.visible = true
  }

  function clearSolids() {
    stopFlash()
    for (const mesh of [...solids, ...outlines]) remove(mesh)
    solids = []
    outlines = []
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
            mesh = meshOf(part.solid, material, `${prefix}-tint`, 8)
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
          const mesh = meshOf(solid, shared().solid, `${prefix}-solid`, 20)
          solids.push(mesh)
          scene.add(mesh)
          if (style.outline !== true) continue
          const outline = new LineSegments(new EdgesGeometry(mesh.geometry, 20), shared().line)
          outline.name = `${prefix}-outline`
          outline.renderOrder = 21
          outline.raycast = noRaycast
          outlines.push(outline)
          scene.add(outline)
        }
      }
      deps.scheduleRender()
    },

    /** @param {boolean} on A newer answer is on its way. */
    setDimmed(on) {
      if (dimmed === on) return
      dimmed = on
      fade()
      deps.scheduleRender()
    },

    /** @param {number} index Blink one of the solids, to say where it is. */
    flash(index) {
      stopFlash()
      const mesh = solids[index]
      if (mesh === undefined) return
      for (let step = 0; step < FLASH_STEPS; step += 1) {
        timers.push(
          setTimeout(() => {
            mesh.visible = step % 2 === 1
            deps.scheduleRender()
          }, step * FLASH_STEP_MS),
        )
      }
    },

    recolor() {
      if (materials === null) return
      const color = deps.colors().overlap
      materials.tint.color.setHex(color)
      materials.clearance.color.setHex(color)
      materials.solid.color.setHex(color)
      materials.line.color.setHex(color)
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
