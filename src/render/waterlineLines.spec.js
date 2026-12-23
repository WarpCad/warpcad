// SPDX-License-Identifier: AGPL-3.0-or-later
import { Raycaster, Scene } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createWaterlineLines, segmentPositionsOf } from './waterlineLines.js'

/** @typedef {[number, number, number]} Vec3 */
const square = /** @type {Vec3[]} */ ([
  [0, 0, 5],
  [10, 0, 5],
  [10, 10, 5],
  [0, 10, 5],
  [0, 0, 5],
])

describe('segmentPositionsOf (TODO/ai-083)', () => {
  it('turns each closed outline into one segment per edge, in order', () => {
    const positions = segmentPositionsOf([square])
    expect(positions.length).toBe(4 * 6)
    expect(Array.from(positions.slice(0, 6))).toEqual([0, 0, 5, 10, 0, 5])
    expect(Array.from(positions.slice(18, 24))).toEqual([0, 10, 5, 0, 0, 5])
  })

  it('takes several outlines and an empty list', () => {
    expect(segmentPositionsOf([square, square]).length).toBe(48)
    expect(segmentPositionsOf([]).length).toBe(0)
    expect(segmentPositionsOf([[[1, 2, 3]]]).length).toBe(0)
  })
})

describe('createWaterlineLines (TODO/ai-083)', () => {
  function make() {
    const scene = new Scene()
    const scheduleRender = vi.fn()
    const lines = createWaterlineLines({ scene: () => scene, color: () => 0xff0000, scheduleRender })
    return { scene, scheduleRender, lines }
  }

  it('adds one line to the scene, over the model, and takes it away again', () => {
    const { scene, lines, scheduleRender } = make()
    lines.show([square])
    const object = scene.getObjectByName('hull-waterline')
    expect(object).toBeDefined()
    expect(/** @type {any} */ (object).material.depthTest).toBe(false)
    expect(scheduleRender).toHaveBeenCalled()
    expect(lines.segmentCount()).toBe(4)
    lines.hide()
    expect(scene.getObjectByName('hull-waterline')).toBeUndefined()
    expect(lines.segmentCount()).toBe(0)
  })

  it('showing again replaces the line rather than stacking a second', () => {
    const { scene, lines } = make()
    lines.show([square])
    lines.show([square])
    expect(scene.children.filter((child) => child.name === 'hull-waterline')).toHaveLength(1)
  })

  it('is never a pick target', () => {
    const { scene, lines } = make()
    lines.show([square])
    const ray = new Raycaster()
    ray.set(/** @type {any} */ ({ x: 5, y: -5, z: 5 }), /** @type {any} */ ({ x: 0, y: 1, z: 0 }))
    expect(ray.intersectObjects(scene.children, true)).toEqual([])
  })

  it('recolours in place and does nothing with no scene or no outlines', () => {
    const { scene, lines } = make()
    lines.show([square])
    lines.recolor()
    const none = createWaterlineLines({ scene: () => null, color: () => 0, scheduleRender: () => {} })
    none.show([square])
    none.hide()
    lines.show([])
    expect(scene.getObjectByName('hull-waterline')).toBeUndefined()
  })
})
