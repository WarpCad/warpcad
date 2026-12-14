// SPDX-License-Identifier: AGPL-3.0-or-later
import modeling from '@jscad/modeling'
import { Raycaster, Scene, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createOverlapOverlay } from './overlapOverlay.js'

const cube = (/** @type {number} */ x) => modeling.primitives.cuboid({ size: [4, 4, 4], center: [x, 0, 0] })

function make() {
  const scene = new Scene()
  const colors = { overlap: 0xe06c75 }
  const overlay = createOverlapOverlay({ scene: () => scene, colors: () => colors, scheduleRender: vi.fn() })
  return { scene, colors, overlay }
}

/**
 * @param {Scene} scene
 * @param {string} name
 */
const meshes = (scene, name) => scene.children.filter((child) => child.name === name && child.visible)

describe('createOverlapOverlay', () => {
  it('tints whole parts, building each part’s mesh once and sharing the material', () => {
    const { scene, overlay } = make()
    const a = { key: 'pi\u0000ethernet', solid: cube(0), clearance: false }
    const b = { key: 'pi\u0000usb1', solid: cube(10), clearance: false }
    overlay.setTints([a, b])
    const first = meshes(scene, 'overlap-tint')
    expect(first).toHaveLength(2)
    expect(/** @type {any} */ (first[0]).material).toBe(/** @type {any} */ (first[1]).material)
    overlay.setTints([])
    expect(meshes(scene, 'overlap-tint')).toHaveLength(0)
    overlay.setTints([a])
    expect(meshes(scene, 'overlap-tint')[0]).toBe(first[0])
  })

  it('draws a clearance zone see-through', () => {
    const { scene, overlay } = make()
    overlay.setTints([{ key: 'z', solid: cube(0), clearance: true }])
    const material = /** @type {any} */ (meshes(scene, 'overlap-tint')[0]).material
    expect(material.transparent).toBe(true)
    expect(material.opacity).toBeLessThan(1)
  })

  it('draws the exact overlap through everything, after the see-through copy', () => {
    const { scene, overlay } = make()
    overlay.setSolids([cube(0)])
    const [solid] = meshes(scene, 'overlap-solid')
    const material = /** @type {any} */ (solid).material
    expect(material.depthTest).toBe(false)
    expect(material.transparent).toBe(true)
    expect(material.opacity).toBe(1)
    expect(material.color.getHex()).toBe(0xe06c75)
    expect(solid.renderOrder).toBeGreaterThan(9)
    overlay.setSolids([])
    expect(meshes(scene, 'overlap-solid')).toHaveLength(0)
  })

  it('recolours in place, takes no clicks, and disposes everything', () => {
    const { scene, colors, overlay } = make()
    overlay.setTints([{ key: 'a', solid: cube(0), clearance: false }])
    overlay.setSolids([cube(0)])
    colors.overlap = 0xb3261e
    overlay.recolor()
    for (const child of scene.children) expect(/** @type {any} */ (child).material.color.getHex()).toBe(0xb3261e)
    const caster = new Raycaster(new Vector3(0, 0, 100), new Vector3(0, 0, -1))
    expect(caster.intersectObjects(scene.children, true)).toEqual([])
    overlay.dispose()
    expect(scene.children).toEqual([])
  })
})

describe('createOverlapOverlay for the Overlap check (TODO/ui-176)', () => {
  function makeOutlined() {
    const scene = new Scene()
    const overlay = createOverlapOverlay({ scene: () => scene, colors: () => ({ overlap: 0xe06c75 }), scheduleRender: vi.fn() }, { fillOpacity: 0.6, outline: true })
    return { scene, overlay }
  }

  it('draws a lighter fill and a solid outline, both through everything, neither taking a click', () => {
    const { scene, overlay } = makeOutlined()
    overlay.setSolids([cube(0), cube(10)])
    const fills = meshes(scene, 'overlap-solid')
    const outlines = meshes(scene, 'overlap-outline')
    expect([fills.length, outlines.length]).toEqual([2, 2])
    for (const [object, opacity] of [[fills[0], 0.6], [outlines[0], 1]]) {
      const material = /** @type {any} */ (object).material
      expect(material.depthTest).toBe(false)
      expect(material.opacity).toBe(opacity)
      expect(material.clippingPlanes).toBeNull()
    }
    const caster = new Raycaster(new Vector3(0, 0, 100), new Vector3(0, 0, -1))
    expect(caster.intersectObjects(scene.children, true)).toEqual([])
    overlay.setSolids([])
    expect(scene.children).toEqual([])
  })

  it('dims while a newer answer is on its way, and comes back at full strength', () => {
    const { scene, overlay } = makeOutlined()
    overlay.setSolids([cube(0)])
    const opacity = () => [...meshes(scene, 'overlap-solid'), ...meshes(scene, 'overlap-outline')].map((object) => /** @type {any} */ (object).material.opacity)
    overlay.setDimmed(true)
    expect(opacity().every((value) => value < 0.5)).toBe(true)
    overlay.setDimmed(false)
    expect(opacity()).toEqual([0.6, 1])
  })

  it('flashes one overlap off and on, and leaves it shown', () => {
    vi.useFakeTimers()
    const { scene, overlay } = makeOutlined()
    overlay.setSolids([cube(0), cube(10)])
    const [first, second] = scene.children.filter((child) => child.name === 'overlap-solid')
    overlay.flash(1)
    vi.advanceTimersByTime(1)
    expect(second.visible).toBe(false)
    expect(first.visible).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(second.visible).toBe(true)
    vi.useRealTimers()
  })
})
