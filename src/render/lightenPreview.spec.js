// SPDX-License-Identifier: AGPL-3.0-or-later
import { Raycaster, Scene, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createLightenPreview } from './lightenPreview.js'

const mesh = {
  positions: Float32Array.from([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]),
  indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
}

function make() {
  const scene = new Scene()
  const scheduleRender = vi.fn()
  return { scene, scheduleRender, preview: createLightenPreview({ scene: () => scene, colors: () => ({ ghost: 0xb69cff }), scheduleRender }) }
}

describe('createLightenPreview (TODO/ui-210)', () => {
  it('draws the shape see-through and over the original it lies inside', () => {
    const { scene, preview, scheduleRender } = make()
    preview.show(mesh)
    const drawn = /** @type {any} */ (scene.getObjectByName('lighten-preview'))
    expect(drawn.geometry.getAttribute('position').count).toBe(12)
    expect(preview.triangles()).toBe(4)
    expect(drawn.material.transparent).toBe(true)
    expect(drawn.material.depthTest).toBe(false)
    expect(drawn.material.depthWrite).toBe(false)
    expect(scheduleRender).toHaveBeenCalled()
  })

  it('never takes a click, replaces the last shape, and frees what it drew', () => {
    const { scene, preview } = make()
    preview.show(mesh)
    const first = /** @type {any} */ (scene.getObjectByName('lighten-preview'))
    const freed = vi.fn()
    first.geometry.addEventListener('dispose', freed)
    first.material.addEventListener('dispose', freed)
    expect(new Raycaster(new Vector3(2, 2, 100), new Vector3(0, 0, -1)).intersectObjects(scene.children, true)).toEqual([])
    preview.show(mesh)
    expect(scene.children).toHaveLength(1)
    expect(freed).toHaveBeenCalledTimes(2)
    preview.hide()
    expect(scene.children).toEqual([])
    expect(preview.triangles()).toBe(0)
    preview.dispose()
  })
})
