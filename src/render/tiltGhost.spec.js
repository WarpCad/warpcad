// SPDX-License-Identifier: AGPL-3.0-or-later
import modeling from '@jscad/modeling'
import { Matrix4, Raycaster, Scene, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { tiltPose } from '../core/tilt.js'
import { createTiltGhost } from './tiltGhost.js'

const cube = modeling.primitives.cuboid({ size: [10, 10, 10], center: [10, 0, 5] })
/** @typedef {[number, number, number]} Vec3 */
const edge = { fromMm: /** @type {Vec3} */ ([0, 10, 0]), toMm: /** @type {Vec3} */ ([0, -10, 0]) }
const centre = /** @type {Vec3} */ ([10, 0, 5])

function make() {
  const scene = new Scene()
  const scheduleRender = vi.fn()
  const ghost = createTiltGhost({ scene: () => scene, colors: () => ({ ghost: 0xffc46b, edge: 0xffffff }), scheduleRender })
  return { scene, scheduleRender, ghost }
}

describe('createTiltGhost', () => {
  it('draws a see-through copy and poses it from the matrix it is handed', () => {
    const { scene, ghost } = make()
    ghost.show([cube], edge, centre)
    const copy = scene.getObjectByName('tilt-ghost')
    expect(copy).toBeDefined()
    const material = /** @type {any} */ (copy?.children[0]).material
    expect(material.transparent).toBe(true)
    expect(material.depthWrite).toBe(false)

    const matrix = tiltPose(edge, 90, new Float64Array(16))
    ghost.pose(matrix)
    expect(copy?.matrix.equals(new Matrix4().fromArray(Array.from(matrix)))).toBe(true)
    // +X turned about −Y by +90° goes to +Z.
    const turned = new Vector3(10, 0, 0).applyMatrix4(/** @type {any} */ (copy).matrix)
    expect(turned.z).toBeCloseTo(10, 9)
  })

  it('draws the edge and an arrow that starts towards the body and turns upward', () => {
    const { scene, ghost } = make()
    ghost.show([cube], edge, centre)
    expect(scene.getObjectByName('tilt-edge')).toBeDefined()
    const arrow = /** @type {any} */ (scene.getObjectByName('tilt-arrow'))
    // A wide line's geometry holds its segments' two ends.
    const starts = arrow.geometry.getAttribute('instanceStart')
    const ends = arrow.geometry.getAttribute('instanceEnd')
    expect(ends.getZ(ends.count - 1)).toBeGreaterThan(starts.getZ(0))
  })

  it('never takes a click, and leaves nothing behind', () => {
    const { scene, ghost } = make()
    ghost.show([cube], edge, centre)
    const caster = new Raycaster(new Vector3(10, 0, 100), new Vector3(0, 0, -1))
    expect(caster.intersectObjects(scene.children, true)).toEqual([])
    ghost.hide()
    expect(scene.children).toEqual([])
    ghost.dispose()
  })
})
