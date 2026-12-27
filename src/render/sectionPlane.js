// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The section plane (`TODO/FIND-render-010`): a plane that cuts the scene so the inside of a case,
 * and the board it holds, can be seen in cross-section. Shared by the live viewport
 * (`bodyMeshes.js`) and the assistant's offscreen `capture_view` (`offscreenCapture.js`), which is
 * where it started.
 *
 * View state, never document state: nothing here writes to the project, enters Undo or reaches an
 * export.
 *
 * ## The plane
 *
 * three.js clips a fragment whose signed distance to a material's clipping plane is negative, so
 * the kept half is the one the normal points into. With `flipped` off the normal is **minus** the
 * axis and the constant is the offset: `axis = z, offsetMm = 20` keeps everything below Z = 20 and
 * cuts the top away, which is what the capture has always drawn. `flipped` negates the plane, so
 * the same cut keeps the other half. Offsets are document millimetres along the axis (Z-up, so `z`
 * is height).
 *
 * ## Cut faces
 *
 * A clipped solid is hollow where the plane passes through it. Each clipped mesh gets a **cap**: the
 * same geometry drawn again with back faces only, in the theme's `section` colour, clipped by the
 * same plane. Through the cut the inside of the far walls shows in that one flat colour, so a cut
 * wall reads as solid. That is right for closed solids; two overlapping bodies show the farther
 * one's inside in the overlap (`TODO/ui-176` draws overlaps on purpose), and a non-manifold import
 * can show holes. A see-through body takes the plane but its cap is hidden, or the solid inside
 * would show through its translucent walls.
 *
 * ## The live scene: one plane, no per-frame work
 *
 * {@link createSectionView} keeps **one** `Plane` and writes into it, so moving the cut (a slider
 * drag) only changes four numbers: no material is rebuilt and nothing is allocated. Material and
 * cap work runs at scene-change rate, from the body controller's paint pass.
 *
 * Clipping is per **material**, and the body materials are shared (the palette materials, the
 * colour cache, the x-ray tints). With scope `selected` a clipped and an unclipped body can ask for
 * the very same material, so a clipped mesh never gets the shared one: it gets a **clipped twin
 * material**, one per source material, kept in step with it on every pass (colour, emissive,
 * opacity, transparency) and freed once no mesh uses it. The shared materials are never clipped.
 *
 * @module render/sectionPlane
 */

import { BackSide, FrontSide, Group, Mesh, MeshStandardMaterial, Plane, Vector3 } from 'three'

/** @typedef {'x' | 'y' | 'z'} SectionAxis */

/**
 * What a section is: the axis it is perpendicular to, the offset along that axis, which half is
 * kept and which bodies it cuts. `flipped` and `scope` default to `false` and `all`.
 *
 * @typedef {object} SectionState
 * @property {SectionAxis} axis
 * @property {number} offsetMm Document millimetres along the axis.
 * @property {boolean} [flipped] Keep the half above the offset instead of below it.
 * @property {'all' | 'selected'} [scope] Cut every body, or only the selected ones.
 */

/**
 * What the e2e hook reports about the active section: the state, the plane as three.js holds it,
 * and how many cap meshes are attached.
 *
 * @typedef {object} SectionInfo
 * @property {SectionAxis} axis
 * @property {number} offsetMm
 * @property {boolean} flipped
 * @property {'all' | 'selected'} scope
 * @property {[number, number, number]} normal
 * @property {number} constant
 * @property {number} caps
 */

/**
 * How far past the plane a point must be, in millimetres, before it counts as cut away. A point on
 * the plane is kept: a click exactly on the cut face must not fall through it.
 */
export const SECTION_TOLERANCE_MM = 1e-9

/**
 * Write a section into a plane in place, with no allocation.
 *
 * @param {Plane} plane Mutated.
 * @param {Readonly<SectionState>} state
 * @returns {Plane} `plane`
 */
export function writeSectionPlane(plane, state) {
  // `+ 0` turns a `-0` into `0`, so a zero offset reads the same either way round.
  const offsetMm = Number.isFinite(state.offsetMm) ? state.offsetMm + 0 : 0
  const sign = state.flipped ? 1 : -1
  const axis = state.axis === 'x' || state.axis === 'y' ? state.axis : 'z'
  plane.normal.set(axis === 'x' ? sign : 0, axis === 'y' ? sign : 0, axis === 'z' ? sign : 0)
  plane.constant = state.flipped ? 0 - offsetMm : offsetMm
  return plane
}

/**
 * A new plane for a section: what the capture builds per request.
 *
 * @param {Readonly<SectionState>} state
 * @returns {Plane}
 */
export function createSectionPlane(state) {
  return writeSectionPlane(new Plane(new Vector3(0, 0, -1), 0), state)
}

/**
 * Whether a world point (millimetres) is on the cut-away side of a plane, beyond
 * {@link SECTION_TOLERANCE_MM}. Allocation-free; takes any `{ x, y, z }`.
 *
 * @param {Plane} plane
 * @param {{ x: number, y: number, z: number }} pointWorld
 * @returns {boolean}
 */
export function isClippedAway(plane, pointWorld) {
  const { normal } = plane
  return normal.x * pointWorld.x + normal.y * pointWorld.y + normal.z * pointWorld.z + plane.constant < -SECTION_TOLERANCE_MM
}

/**
 * Put a section plane on a material, in place: front faces only, so the cap is what shows inside.
 *
 * @template {import('three').Material} M
 * @param {M} material
 * @param {Plane} plane
 * @returns {M} `material`
 */
export function clipMaterial(material, plane) {
  material.clippingPlanes = [plane]
  material.side = FrontSide
  return material
}

/**
 * The cut faces' material: back faces in one flat colour, clipped by the same plane.
 *
 * The polygon offset draws a cap over a surface lying in its own plane, such as the board under a
 * part's floor (`TODO/testing-080`). The cap stands for the cut body's cross-section, so whatever
 * shares that plane is behind it; left tied, depth rounding shows patches of either.
 *
 * @param {number} color `0xrrggbb`, the theme's `section`.
 * @param {Plane} plane
 * @returns {MeshStandardMaterial}
 */
export function createSectionCapMaterial(color, plane) {
  return new MeshStandardMaterial({
    color,
    side: BackSide,
    clippingPlanes: [plane],
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
}

/**
 * A copy of an object's meshes at their world transforms, sharing their geometry, with another
 * material: the capture's caps, for meshes it builds, draws once and throws away. The caller
 * updates `object`'s world matrices first.
 *
 * @param {import('three').Object3D} object
 * @param {import('three').Material} material
 * @returns {Group}
 */
export function createSectionTwin(object, material) {
  const twin = new Group()
  object.traverse((child) => {
    if (child instanceof Mesh) {
      const mesh = new Mesh(child.geometry, material)
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(child.matrixWorld)
      twin.add(mesh)
    }
  })
  return twin
}

/** A cap is never picked: a ray through it must reach whatever is really there. */
const noRaycast = () => {}

/**
 * Keep a clipped twin material in step with its source, in place. Only what the body controller
 * changes on a live material: colour, the emissive glows, opacity and transparency.
 *
 * @param {any} variant
 * @param {any} source
 * @returns {void}
 */
function syncVariant(variant, source) {
  variant.color.copy(source.color)
  if (variant.emissive && source.emissive) {
    variant.emissive.copy(source.emissive)
    variant.emissiveIntensity = source.emissiveIntensity
  }
  variant.opacity = source.opacity
  variant.depthWrite = source.depthWrite
  variant.visible = source.visible
  if (variant.transparent !== source.transparent) {
    variant.transparent = source.transparent
    variant.needsUpdate = true
  }
}

/**
 * @typedef {object} SectionView
 * @property {Plane} plane The one plane every clipped material and cap shares.
 * @property {boolean} on Whether a section is active.
 * @property {(next: Readonly<SectionState> | null) => boolean} set Turn the section on, move it, or
 *   (`null`) turn it off. Returns whether materials need an {@link SectionView#apply} pass: a move
 *   along the same axis with the same scope only rewrites the plane, so it returns `false`.
 * @property {(bodies: ReadonlyMap<string, import('three').Object3D>, isSelected: (id: string) => boolean) => void} apply
 *   Put clipped materials and caps on every body the section cuts, and take them off every other;
 *   drop caps and twin materials nothing uses any more. Run after the body materials are painted.
 * @property {(object: import('three').Object3D, pointWorld: { x: number, y: number, z: number }) => boolean} isHitClipped
 *   Whether a raycast hit is on a clipped body's cut-away side, so a pick should skip it.
 * @property {(color: number) => void} setCapColor Recolour the cut faces (a theme switch).
 * @property {() => SectionInfo | null} info
 * @property {() => void} dispose Take every cap off and free the twin and cap materials. The view
 *   stays usable.
 */

/**
 * The live viewport's section: one plane, the caps, and the clipped twin materials.
 *
 * @param {{ capColor: number }} options
 * @returns {SectionView}
 */
export function createSectionView({ capColor }) {
  const plane = new Plane(new Vector3(0, 0, -1), 0)
  /** One array for every clipped material: three.js reads it, never writes it. */
  const planes = [plane]
  const capMaterial = createSectionCapMaterial(capColor, plane)
  capMaterial.clippingPlanes = planes
  /** The current section, copied field by field so a move allocates nothing. */
  const state = { on: false, axis: /** @type {SectionAxis} */ ('z'), offsetMm: 0, flipped: false, scope: /** @type {'all' | 'selected'} */ ('all') }

  /** Source material → its clipped twin. @type {Map<import('three').Material, import('three').Material>} */
  const variants = new Map()
  /** Clipped twin → its source. @type {Map<import('three').Material, import('three').Material>} */
  const sources = new Map()
  /** Twins asked for in the current pass. @type {Set<import('three').Material>} */
  const usedVariants = new Set()
  /** Body mesh → its cap. @type {Map<import('three').Object3D, Mesh>} */
  const caps = new Map()
  let pass = 0

  /**
   * The material a mesh should wear: its source when not clipped, the source's clipped twin when it is.
   *
   * @param {import('three').Material} material
   * @param {boolean} clipped
   * @returns {import('three').Material}
   */
  function materialFor(material, clipped) {
    const source = sources.get(material) ?? material
    if (!clipped) return source
    let variant = variants.get(source)
    if (variant) {
      syncVariant(variant, source)
    } else {
      variant = source.clone()
      variant.clippingPlanes = planes
      variants.set(source, variant)
      sources.set(variant, source)
    }
    usedVariants.add(variant)
    return variant
  }

  /**
   * @param {Mesh} mesh A body mesh: a bare body, or one part of a group.
   * @param {boolean} clipped
   * @returns {void}
   */
  function applyMesh(mesh, clipped) {
    mesh.userData.sectionClipped = clipped
    if (!Array.isArray(mesh.material)) mesh.material = materialFor(mesh.material, clipped)
    // Its x-ray, hover and Repeat twins, or a selected cut-away body draws its whole outline through the cut.
    for (let index = 0; index < mesh.children.length; index += 1) {
      const child = /** @type {Mesh} */ (mesh.children[index])
      if (child.userData.sectionCap || !(child instanceof Mesh) || Array.isArray(child.material)) continue
      child.material = materialFor(child.material, clipped)
    }
    // A shown hidden part or a hover's transient is a translucent helper: clipped, never capped.
    if (!clipped || mesh.userData.hiddenPart || mesh.userData.hoverTransient) return
    let cap = caps.get(mesh)
    if (!cap) {
      cap = new Mesh(mesh.geometry, capMaterial)
      cap.name = 'section-cap'
      cap.userData.sectionCap = true
      cap.raycast = noRaycast
      caps.set(mesh, cap)
    }
    // A move swaps a body's geometry in place (`updateBodyObject`): the cap follows it.
    if (cap.geometry !== mesh.geometry) cap.geometry = mesh.geometry
    if (cap.parent !== mesh) mesh.add(cap)
    cap.visible = !(/** @type {any} */ (mesh.material).transparent)
    cap.userData.sectionPass = pass
  }

  return {
    plane,

    get on() {
      return state.on
    },

    set(next) {
      if (next === null) {
        const wasOn = state.on
        state.on = false
        return wasOn
      }
      const axis = next.axis === 'x' || next.axis === 'y' ? next.axis : 'z'
      const scope = next.scope === 'selected' ? 'selected' : 'all'
      const needsPass = !state.on || state.scope !== scope
      state.on = true
      state.axis = axis
      state.offsetMm = Number.isFinite(next.offsetMm) ? next.offsetMm : 0
      state.flipped = next.flipped === true
      state.scope = scope
      writeSectionPlane(plane, state)
      return needsPass
    },

    apply(bodies, isSelected) {
      // Nothing on and nothing left over from the last section: nothing to walk.
      if (!state.on && caps.size === 0 && sources.size === 0) return
      pass += 1
      usedVariants.clear()
      for (const [id, object] of bodies) {
        const clipped = state.on && (state.scope === 'all' || isSelected(id))
        if (object instanceof Mesh) {
          applyMesh(object, clipped)
          continue
        }
        for (let index = 0; index < object.children.length; index += 1) {
          const child = object.children[index]
          if (child instanceof Mesh) applyMesh(child, clipped)
        }
      }
      for (const [mesh, cap] of caps) {
        if (cap.userData.sectionPass === pass) continue
        cap.removeFromParent()
        caps.delete(mesh)
      }
      for (const [variant, source] of sources) {
        if (usedVariants.has(variant)) continue
        variant.dispose()
        sources.delete(variant)
        variants.delete(source)
      }
    },

    isHitClipped(object, pointWorld) {
      return state.on && object.userData.sectionClipped === true && isClippedAway(plane, pointWorld)
    },

    setCapColor(color) {
      capMaterial.color.setHex(color)
    },

    info() {
      if (!state.on) return null
      return {
        axis: state.axis,
        offsetMm: state.offsetMm,
        flipped: state.flipped,
        scope: state.scope,
        normal: [plane.normal.x, plane.normal.y, plane.normal.z],
        constant: plane.constant,
        caps: caps.size,
      }
    },

    dispose() {
      for (const cap of caps.values()) cap.removeFromParent()
      caps.clear()
      for (const variant of sources.keys()) variant.dispose()
      sources.clear()
      variants.clear()
      usedVariants.clear()
      capMaterial.dispose()
    },
  }
}
