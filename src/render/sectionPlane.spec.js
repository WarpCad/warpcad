// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'
import { BackSide, BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Plane, Vector3 } from 'three'

import { add, createGroup } from '../core/kernel/group.js'
import { createMarqueeRect } from './annotate.js'
import { createBodyCounts, createBodyMeshes } from './bodyMeshes.js'
import { createOrbitCamera } from './camera.js'
import { createPicking } from './picking.js'
import {
  SECTION_TOLERANCE_MM,
  clipMaterial,
  createSectionCapMaterial,
  createSectionPlane,
  createSectionTwin,
  isClippedAway,
  writeSectionPlane,
} from './sectionPlane.js'
import { SCENE_THEMES } from './theme.js'

const { primitives } = modeling

/**
 * `TODO/FIND-render-010`: the section plane, shared by the live viewport and `capture_view`.
 *
 * Everything here is plain three.js objects and materials: a renderer is what uploads them, so
 * the WebGL boundary is never crossed (as in `bodyMeshes.spec.js`). The live path is driven
 * through the real `createBodyMeshes`, with the stores as plain objects.
 */

/** @param {number} [z] Height of the cube's centre. */
function cube(z = 10) {
  return primitives.cuboid({ size: [20, 20, 20], center: [0, 0, z] })
}

/**
 * @param {string} id
 * @param {object} [extra]
 */
function body(id, extra = {}) {
  return { id, recordId: `${id}-r1`, geometry: cube(), colorOverrides: undefined, ...extra }
}

/** A two-part group, the shape a recipe builds. */
function twoPartGroup() {
  let group = createGroup('pair')
  group = add(group, cube(10), 'lower')
  group = add(group, cube(40), 'upper')
  return group
}

/** @param {{ bodies?: any[] }} [options] */
function setup({ bodies = [] } = {}) {
  const state = { bodies }
  const selection = {
    /** @type {string[]} */
    ids: [],
    /** @param {string} id */
    has(id) {
      return this.ids.includes(id)
    },
  }
  const hoverHighlight = { target: /** @type {any} */ (null), many: /** @type {string[] | null} */ (null) }
  const repeatSession = { seed: /** @type {any} */ (null), outlined: /** @type {string[]} */ ([]) }
  const colorPreview = { bodyId: /** @type {string | null} */ (null), color: 0, subPart: /** @type {string | undefined} */ (undefined) }
  const scheduleRender = vi.fn()
  const alignReference = { originOnly: false }
  const controller = createBodyMeshes({
    bodies: () => state.bodies,
    isHiddenShown: () => false,
    isSketched: () => false,
    selection,
    alignReference,
    hoverHighlight,
    repeatSession,
    colorPreview,
    scheduleRender,
    counts: createBodyCounts(),
  })
  controller.createMaterials('dark')
  controller.syncBodies()
  return { controller, state, selection, alignReference, hoverHighlight, scheduleRender }
}

/**
 * Every object and material under a body, so a spec can tell "reused" from "rebuilt".
 *
 * @param {import('three').Object3D} root
 */
function inventory(root) {
  /** @type {Set<unknown>} */
  const objects = new Set()
  /** @type {Set<unknown>} */
  const materials = new Set()
  root.traverse((child) => {
    objects.add(child)
    if (child instanceof Mesh) materials.add(child.material)
  })
  return { objects, materials }
}

/** @param {import('three').Object3D} root */
function capsUnder(root) {
  /** @type {Mesh[]} */
  const caps = []
  root.traverse((child) => {
    if (child.userData.sectionCap) caps.push(/** @type {Mesh} */ (child))
  })
  return caps
}

/** @param {any} material */
function clipsWith(material) {
  return Array.isArray(material.clippingPlanes) && material.clippingPlanes.length > 0
}

describe('writeSectionPlane: normal and constant', () => {
  const cases = /** @type {const} */ ([
    ['x', [-1, 0, 0]],
    ['y', [0, -1, 0]],
    ['z', [0, 0, -1]],
  ])
  for (const [axis, normal] of cases) {
    it(`${axis}: the normal is -${axis} and the constant is the offset; flipped negates both`, () => {
      const plane = createSectionPlane({ axis, offsetMm: 12.5 })
      expect(plane.normal.x).toBeCloseTo(normal[0], 12)
      expect(plane.normal.y).toBeCloseTo(normal[1], 12)
      expect(plane.normal.z).toBeCloseTo(normal[2], 12)
      expect(plane.constant).toBeCloseTo(12.5, 12)

      const same = writeSectionPlane(plane, { axis, offsetMm: 12.5, flipped: true })
      expect(same).toBe(plane)
      expect(plane.normal.x).toBeCloseTo(-normal[0], 12)
      expect(plane.normal.y).toBeCloseTo(-normal[1], 12)
      expect(plane.normal.z).toBeCloseTo(-normal[2], 12)
      expect(plane.constant).toBeCloseTo(-12.5, 12)
    })
  }

  it('matches what the capture has always built: Plane(-axis, offset)', () => {
    const reference = new Plane(new Vector3(0, -1, 0), -7)
    const plane = createSectionPlane({ axis: 'y', offsetMm: -7 })
    expect(plane.equals(reference)).toBe(true)
  })

  it('reads a non-finite offset as zero rather than a NaN plane', () => {
    const plane = createSectionPlane({ axis: 'z', offsetMm: Number.NaN })
    expect(plane.constant).toBe(0)
  })
})

describe('isClippedAway', () => {
  it('keeps a point on the plane, within the tolerance, and cuts one just past it', () => {
    const plane = createSectionPlane({ axis: 'z', offsetMm: 10 })
    expect(isClippedAway(plane, { x: 0, y: 0, z: 10 })).toBe(false)
    expect(isClippedAway(plane, { x: 5, y: -3, z: 10 + SECTION_TOLERANCE_MM / 2 })).toBe(false)
    expect(isClippedAway(plane, { x: 0, y: 0, z: 10 + 1e-6 })).toBe(true)
    expect(isClippedAway(plane, { x: 0, y: 0, z: 9 })).toBe(false)
    expect(SECTION_TOLERANCE_MM).toBe(1e-9)
  })

  it('flipped keeps the other half', () => {
    const plane = createSectionPlane({ axis: 'z', offsetMm: 10, flipped: true })
    expect(isClippedAway(plane, { x: 0, y: 0, z: 9 })).toBe(true)
    expect(isClippedAway(plane, { x: 0, y: 0, z: 11 })).toBe(false)
    expect(isClippedAway(plane, { x: 0, y: 0, z: 10 })).toBe(false)
  })

  it('a degenerate zero offset cuts through the origin on every axis', () => {
    for (const axis of /** @type {const} */ (['x', 'y', 'z'])) {
      const plane = createSectionPlane({ axis, offsetMm: 0 })
      expect(isClippedAway(plane, { x: 0, y: 0, z: 0 })).toBe(false)
      const past = { x: 0, y: 0, z: 0 }
      past[axis] = 1e-6
      expect(isClippedAway(plane, past)).toBe(true)
      past[axis] = -1e-6
      expect(isClippedAway(plane, past)).toBe(false)
    }
  })
})

describe('the capture helpers', () => {
  it('clipMaterial puts the plane on a material and draws front faces only', () => {
    const plane = createSectionPlane({ axis: 'x', offsetMm: 1 })
    const material = new MeshBasicMaterial()
    material.side = BackSide
    expect(clipMaterial(material, plane)).toBe(material)
    expect(material.clippingPlanes).toEqual([plane])
    expect(material.clippingPlanes?.[0]).toBe(plane)
    expect(material.side).not.toBe(BackSide)
  })

  it('the cap material is back faces in the section colour, clipped by the same plane', () => {
    const plane = createSectionPlane({ axis: 'z', offsetMm: 1 })
    const cap = createSectionCapMaterial(SCENE_THEMES.dark.section, plane)
    expect(cap.side).toBe(BackSide)
    expect(cap.color.getHex()).toBe(SCENE_THEMES.dark.section)
    expect(cap.clippingPlanes?.[0]).toBe(plane)
  })

  it('the cap wins over a surface in its own plane, so depth rounding cannot decide (TODO/testing-080)', () => {
    const cap = createSectionCapMaterial(SCENE_THEMES.dark.section, createSectionPlane({ axis: 'z', offsetMm: 1 }))
    expect(cap.polygonOffset).toBe(true)
    // Negative pulls toward the camera: a part's floor beats the face it stands on.
    expect(cap.polygonOffsetFactor).toBeLessThan(0)
    expect(cap.polygonOffsetUnits).toBeLessThan(0)
  })

  it('createSectionTwin copies every mesh, sharing geometry, at its world matrix', () => {
    const outer = new Group()
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())
    mesh.position.set(3, 4, 5)
    outer.add(mesh)
    outer.updateMatrixWorld(true)
    const material = new MeshBasicMaterial()
    const twin = createSectionTwin(outer, material)
    expect(twin.children).toHaveLength(1)
    const copy = /** @type {Mesh} */ (twin.children[0])
    expect(copy.geometry).toBe(mesh.geometry)
    expect(copy.material).toBe(material)
    expect(copy.matrix.equals(mesh.matrixWorld)).toBe(true)
  })
})

describe('createBodyMeshes: a live section', () => {
  it('is off until asked, and reports no plane', () => {
    const { controller } = setup({ bodies: [body('a')] })
    expect(controller.sectionInfo()).toBeNull()
    expect(capsUnder(controller.group)).toHaveLength(0)
    expect(clipsWith(/** @type {Mesh} */ (controller.meshes.get('a')).material)).toBe(false)
  })

  it('clips every body with one shared plane and gives each body mesh one cap', () => {
    const { controller, state } = setup({ bodies: [body('a'), body('b', { geometry: twoPartGroup() })] })
    expect(controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'all' })).toBe(true)
    const info = controller.sectionInfo()
    expect(info).toMatchObject({ axis: 'z', offsetMm: 10, flipped: false, scope: 'all', caps: 3 })
    expect(info?.normal).toEqual([0, 0, -1])
    expect(info?.constant).toBeCloseTo(10, 12)

    /** @type {Set<unknown>} */
    const planes = new Set()
    for (const object of controller.meshes.values()) {
      object.traverse((child) => {
        if (!(child instanceof Mesh)) return
        const material = /** @type {any} */ (child.material)
        expect(clipsWith(material)).toBe(true)
        for (const plane of material.clippingPlanes) planes.add(plane)
      })
    }
    expect(planes.size).toBe(1)
    const caps = capsUnder(controller.group)
    expect(caps).toHaveLength(3)
    for (const cap of caps) {
      expect(cap.geometry).toBe(/** @type {Mesh} */ (cap.parent).geometry)
      // A ray through a cap must reach whatever is really there.
      expect(cap.raycast).not.toBe(Mesh.prototype.raycast)
    }
    expect(state.bodies).toHaveLength(2)
  })

  it('moving the plane 100 times builds nothing: same objects, same materials, same plane', () => {
    const { controller } = setup({ bodies: [body('a'), body('b', { geometry: twoPartGroup() })] })
    controller.setSection({ axis: 'z', offsetMm: 0, flipped: false, scope: 'all' })
    const before = inventory(controller.group)
    const plane = /** @type {any} */ (/** @type {Mesh} */ (controller.meshes.get('a')).material).clippingPlanes[0]
    for (let step = 1; step <= 100; step += 1) {
      controller.setSection({ axis: 'z', offsetMm: step * 0.3, flipped: step % 2 === 0, scope: 'all' })
    }
    const after = inventory(controller.group)
    expect([...after.objects]).toEqual([...before.objects])
    expect([...after.materials]).toEqual([...before.materials])
    expect(/** @type {any} */ (/** @type {Mesh} */ (controller.meshes.get('a')).material).clippingPlanes[0]).toBe(plane)
    expect(plane.constant).toBeCloseTo(-30, 9)
    expect(capsUnder(controller.group)).toHaveLength(3)
  })

  it('scope selected clips only the selected body, never through a material an unclipped body shares', () => {
    const { controller, selection } = setup({ bodies: [body('a'), body('b'), body('c')] })
    selection.ids = ['a']
    controller.applySelectionMaterial()
    const red = [{ color: 0xff0000 }]
    // Two unselected bodies that would share one cached colour material, and one selected body.
    controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'selected' })
    const a = /** @type {Mesh} */ (controller.meshes.get('a'))
    const b = /** @type {Mesh} */ (controller.meshes.get('b'))
    const c = /** @type {Mesh} */ (controller.meshes.get('c'))
    expect(clipsWith(a.material)).toBe(true)
    expect(clipsWith(b.material)).toBe(false)
    expect(clipsWith(c.material)).toBe(false)
    expect(capsUnder(a)).toHaveLength(1)
    expect(capsUnder(b)).toHaveLength(0)

    // Align to origin on a 2-selection paints the second body with no role (`TODO/ui-060`), so a
    // selected and an unselected body both ask for the very same material: the palette one, and
    // the cache's `none`-role red. The clipped one must still get a material of its own.
    for (const colorOverrides of [undefined, red]) {
      const { controller: shared, selection: sharedSelection, alignReference } = setup({
        bodies: [body('a', { colorOverrides }), body('b', { colorOverrides }), body('c', { colorOverrides })],
      })
      alignReference.originOnly = true
      sharedSelection.ids = ['a', 'b']
      shared.applySelectionMaterial()
      shared.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'selected' })
      const sb = /** @type {Mesh} */ (shared.meshes.get('b'))
      const sc = /** @type {Mesh} */ (shared.meshes.get('c'))
      expect(shared.selectionRole('b')).toBe('none')
      expect(clipsWith(sb.material)).toBe(true)
      expect(clipsWith(sc.material)).toBe(false)
      expect(sb.material).not.toBe(sc.material)
      expect(/** @type {any} */ (sb.material).color.getHex()).toBe(/** @type {any} */ (sc.material).color.getHex())
    }
  })

  it('a selection change moves the cut with scope selected', () => {
    const { controller, selection } = setup({ bodies: [body('a'), body('b')] })
    controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'selected' })
    expect(capsUnder(controller.group)).toHaveLength(0)
    selection.ids = ['b']
    controller.applySelectionMaterial()
    expect(capsUnder(/** @type {Mesh} */ (controller.meshes.get('b')))).toHaveLength(1)
    expect(capsUnder(/** @type {Mesh} */ (controller.meshes.get('a')))).toHaveLength(0)
  })

  it('turning it off takes every cap away and puts the shared materials back', () => {
    const { controller } = setup({ bodies: [body('a'), body('b')] })
    const shared = /** @type {Mesh} */ (controller.meshes.get('a')).material
    controller.setSection({ axis: 'x', offsetMm: 0, flipped: false, scope: 'all' })
    expect(/** @type {Mesh} */ (controller.meshes.get('a')).material).not.toBe(shared)
    expect(controller.setSection(null)).toBe(false)
    expect(controller.sectionInfo()).toBeNull()
    expect(capsUnder(controller.group)).toHaveLength(0)
    expect(/** @type {Mesh} */ (controller.meshes.get('a')).material).toBe(shared)
    expect(/** @type {Mesh} */ (controller.meshes.get('b')).material).toBe(shared)
    expect(clipsWith(shared)).toBe(false)
  })

  it('x-ray selection twins and hover twins clip too', () => {
    const { controller, selection, hoverHighlight } = setup({ bodies: [body('a'), body('b')] })
    selection.ids = ['a']
    controller.applySelectionMaterial()
    hoverHighlight.target = { bodyId: 'b', partName: null }
    controller.applyHover()
    controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'all' })
    /** @type {Mesh[]} */
    const twins = []
    controller.group.traverse((child) => {
      if (child.name === 'xray-twin') twins.push(/** @type {Mesh} */ (child))
    })
    expect(twins).toHaveLength(2)
    for (const twin of twins) expect(clipsWith(twin.material)).toBe(true)

    // A hover that arrives while the section is on clips as well.
    hoverHighlight.target = { bodyId: 'a', partName: null }
    controller.applyHover()
    controller.group.traverse((child) => {
      if (child.name === 'xray-twin') expect(clipsWith(/** @type {Mesh} */ (child).material)).toBe(true)
    })
  })

  it('a translucent body takes the plane, and its solid cap stays hidden', () => {
    const { controller } = setup({ bodies: [body('a', { colorOverrides: [{ color: 0x00ff00, colorAlpha: 0.4 }] })] })
    controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'all' })
    const mesh = /** @type {Mesh} */ (controller.meshes.get('a'))
    const material = /** @type {any} */ (mesh.material)
    expect(material.transparent).toBe(true)
    expect(material.opacity).toBeCloseTo(0.4, 9)
    expect(clipsWith(material)).toBe(true)
    expect(capsUnder(mesh)[0].visible).toBe(false)
  })

  it('a body built or rebuilt while the section is on gets its cap, and a removed body loses it', () => {
    const { controller, state } = setup({ bodies: [body('a')] })
    controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'all' })
    state.bodies = [body('a'), body('b')]
    controller.syncBodies()
    expect(capsUnder(/** @type {Mesh} */ (controller.meshes.get('b')))).toHaveLength(1)
    expect(clipsWith(/** @type {Mesh} */ (controller.meshes.get('b')).material)).toBe(true)

    // A move swaps the geometry in place: the cap follows it rather than drawing the disposed one.
    state.bodies = [body('a', { recordId: 'a-r2', geometry: cube(50) }), body('b')]
    controller.syncBodies()
    const a = /** @type {Mesh} */ (controller.meshes.get('a'))
    expect(capsUnder(a)[0].geometry).toBe(a.geometry)

    state.bodies = [body('a')]
    controller.syncBodies()
    expect(controller.sectionInfo()?.caps).toBe(1)
  })

  it('a theme switch recolours the cut faces', () => {
    const { controller } = setup({ bodies: [body('a')] })
    controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'all' })
    const cap = capsUnder(controller.group)[0]
    expect(/** @type {any} */ (cap.material).color.getHex()).toBe(SCENE_THEMES.dark.section)
    controller.applyMaterialTheme('light')
    expect(/** @type {any} */ (cap.material).color.getHex()).toBe(SCENE_THEMES.light.section)
    // The body's own clipped material follows the theme's body colour too.
    expect(/** @type {any} */ (/** @type {Mesh} */ (controller.meshes.get('a')).material).color.getHex()).toBe(SCENE_THEMES.light.body)
  })

  it('isClippedHit drops a hit on the cut-away side of a clipped body only', () => {
    const { controller, selection } = setup({ bodies: [body('a'), body('b')] })
    const a = /** @type {Mesh} */ (controller.meshes.get('a'))
    const b = /** @type {Mesh} */ (controller.meshes.get('b'))
    const above = new Vector3(0, 0, 15)
    const below = new Vector3(0, 0, 5)
    expect(controller.isClippedHit(a, above)).toBe(false)
    selection.ids = ['a']
    controller.applySelectionMaterial()
    controller.setSection({ axis: 'z', offsetMm: 10, flipped: false, scope: 'selected' })
    expect(controller.isClippedHit(a, above)).toBe(true)
    expect(controller.isClippedHit(a, below)).toBe(false)
    expect(controller.isClippedHit(b, above)).toBe(false)
  })
})

describe('createPicking with a section', () => {
  it('a click on the cut-away half of a body picks nothing', () => {
    const orbit = createOrbitCamera()
    orbit.snapTo('top')
    const bodiesGroup = new Group()
    const box = new Mesh(new BoxGeometry(20, 20, 20), new MeshBasicMaterial())
    box.name = 'b1'
    bodiesGroup.add(box)
    bodiesGroup.updateMatrixWorld(true)
    const camera = new PerspectiveCamera(orbit.fovDeg, 800 / 600, 0.1, 100000)
    const scratch = { x: 0, y: 0, z: 0 }
    orbit.getPosition(scratch)
    camera.position.set(scratch.x, scratch.y, scratch.z)
    orbit.getUp(scratch)
    camera.up.set(scratch.x, scratch.y, scratch.z)
    camera.lookAt(orbit.state.target.x, orbit.state.target.y, orbit.state.target.z)
    camera.updateMatrixWorld()
    const plane = createSectionPlane({ axis: 'z', offsetMm: 0 })
    let sectionOn = false
    const selection = { ids: [], clear: vi.fn(), toggle: vi.fn(), select: vi.fn(), drillInto: vi.fn(), selectMany: vi.fn() }
    const picking = createPicking({
      orbit,
      viewport: () => ({ graph: { camera } }),
      bodiesGroup,
      bodyMeshes: new Map([['b1', box]]),
      viewportRect: { left: 0, top: 0, width: 800, height: 600 },
      widthPx: () => 800,
      heightPx: () => 600,
      isSketching: () => false,
      isPreviewing: () => false,
      selection,
      documentBodies: () => [],
      marqueeRect: createMarqueeRect(),
      isClippedAway: (_object, pointWorld) => sectionOn && isClippedAway(plane, pointWorld),
    })
    expect(picking.hitsBodyAt(400, 300)).toBe(true)
    sectionOn = true
    expect(picking.hitsBodyAt(400, 300)).toBe(false)
    picking.pickAt(400, 300)
    expect(selection.select).not.toHaveBeenCalled()
    expect(selection.clear).toHaveBeenCalledTimes(1)
  })
})
