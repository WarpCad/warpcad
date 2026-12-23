// SPDX-License-Identifier: AGPL-3.0-or-later
// `TODO/FIND-render-012`: colouring one body from an analysis field. The colour scale (from the
// theme tokens, in linear light for the vertex-colour attribute), a value's colour, the per-vertex
// paint, and the view that puts a coloured display mesh on the body and dims the rest.
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'

import { createResultField, fieldStats } from '../core/analysis/resultField.js'
import {
  FIELD_LUT_SIZE,
  MAX_DISPLAY_TRIANGLES,
  createFieldPalette,
  createResultFieldView,
  fieldPaletteOf,
  paintFieldColors,
  srgbToLinear,
  subdivideTriangles,
  writeFieldColor,
  writeFieldDisplacements,
} from './resultField.js'
import { SCENE_THEMES } from './theme.js'

/** Five stops a test can tell apart: pure channels and greys. */
const STOPS = [0x0000ff, 0x00ffff, 0x808080, 0xffff00, 0xff0000]
const NEUTRAL = 0x404040
const palette = createFieldPalette(STOPS, NEUTRAL)

/** @param {number} hex @returns {[number, number, number]} linear RGB */
const linear = (hex) => [srgbToLinear(((hex >> 16) & 255) / 255), srgbToLinear(((hex >> 8) & 255) / 255), srgbToLinear((hex & 255) / 255)]

/** @param {number} value @param {number} min @param {number} max @returns {number[]} */
function colorOf(value, min, max) {
  const out = new Float32Array(3)
  writeFieldColor(value, min, max, palette, out, 0)
  return [...out]
}

/** @param {number[]} actual @param {number[]} expected */
function expectColor(actual, expected, digits = 3) {
  expect(actual[0]).toBeCloseTo(expected[0], digits)
  expect(actual[1]).toBeCloseTo(expected[1], digits)
  expect(actual[2]).toBeCloseTo(expected[2], digits)
}

/** 2 × 1 × 1 cells of 10 mm: x 0..10 reads `values[0]`, x 10..20 reads `values[1]`. */
const field = (values = [0, 10], extra = {}) =>
  createResultField({ bodyId: 'c1', quantity: 'von Mises stress', unit: 'MPa', originMm: [0, 0, 0], cellMm: 10, dims: [2, 1, 1], values, ...extra })

describe('srgbToLinear', () => {
  it('follows the sRGB transfer curve', () => {
    expect(srgbToLinear(0)).toBe(0)
    expect(srgbToLinear(1)).toBeCloseTo(1, 9)
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214041, 5)
    expect(srgbToLinear(0.04)).toBeCloseTo(0.04 / 12.92, 9)
  })
})

describe('writeFieldColor', () => {
  it('maps the minimum to the first stop and the maximum to the last', () => {
    expectColor(colorOf(2, 2, 12), linear(STOPS[0]))
    expectColor(colorOf(12, 2, 12), linear(STOPS[4]))
  })

  it('maps the middle of the range to the middle stop', () => {
    expectColor(colorOf(7, 2, 12), linear(STOPS[2]), 2)
  })

  it('is monotonic in red across the upper half of the scale', () => {
    let last = -1
    for (let value = 7; value <= 12; value += 0.5) {
      const red = colorOf(value, 2, 12)[0]
      expect(red).toBeGreaterThanOrEqual(last - 1e-6)
      last = red
    }
  })

  it('clamps a value outside the range to the end stops', () => {
    expectColor(colorOf(-5, 2, 12), linear(STOPS[0]))
    expectColor(colorOf(99, 2, 12), linear(STOPS[4]))
  })

  it('draws a constant field (minimum equals maximum) in the middle stop', () => {
    expectColor(colorOf(5, 5, 5), linear(STOPS[2]), 2)
  })

  it('draws a cell with no value in the neutral colour, never a scale colour', () => {
    expectColor(colorOf(Number.NaN, 2, 12), linear(NEUTRAL))
    expectColor(colorOf(Number.POSITIVE_INFINITY, 2, 12), linear(NEUTRAL))
    // And an empty field's range (NaN to NaN) draws every value neutral.
    expectColor(colorOf(3, Number.NaN, Number.NaN), linear(NEUTRAL))
  })

  it('writes at the offset it is given and nowhere else', () => {
    const out = new Float32Array(9).fill(-1)
    writeFieldColor(12, 2, 12, palette, out, 3)
    expect([...out.slice(0, 3)]).toEqual([-1, -1, -1])
    expect([...out.slice(6)]).toEqual([-1, -1, -1])
    expectColor([...out.slice(3, 6)], linear(STOPS[4]))
  })
})

describe('createFieldPalette', () => {
  it(`holds ${FIELD_LUT_SIZE} entries in linear light`, () => {
    expect(palette.lut.length).toBe(FIELD_LUT_SIZE * 3)
    for (const component of palette.lut) {
      expect(component).toBeGreaterThanOrEqual(0)
      expect(component).toBeLessThanOrEqual(1)
    }
  })

  it('refuses fewer than two stops', () => {
    expect(() => createFieldPalette([0xff0000], NEUTRAL)).toThrow(/two stops/)
  })

  it('reads the five scale stops and the neutral from a scene theme', () => {
    const themed = fieldPaletteOf(SCENE_THEMES.dark)
    const theme = SCENE_THEMES.dark
    expectColor([...themed.lut.slice(0, 3)], linear(theme.result0))
    expectColor([...themed.lut.slice(-3)], linear(theme.result4))
    expectColor([...themed.neutral], linear(theme.resultNone))
  })
})

describe('the theme scale', () => {
  // The scale is the same in both themes and runs dark blue to dark red through a pale middle, so a
  // red-green colour-blind reader still sees the ends apart by lightness and by blue against
  // orange-red.
  /** @param {number} hex */
  const luminance = (hex) => {
    const [r, g, b] = linear(hex)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }

  it('is the same in dark and light', () => {
    for (const key of /** @type {const} */ (['result0', 'result1', 'result2', 'result3', 'result4', 'resultNone'])) {
      expect(SCENE_THEMES.light[key], key).toBe(SCENE_THEMES.dark[key])
    }
  })

  it('is lightest in the middle and darker towards both ends', () => {
    const { result0, result1, result2, result3, result4 } = SCENE_THEMES.dark
    expect(luminance(result2)).toBeGreaterThan(luminance(result1))
    expect(luminance(result1)).toBeGreaterThan(luminance(result0))
    expect(luminance(result2)).toBeGreaterThan(luminance(result3))
    expect(luminance(result3)).toBeGreaterThan(luminance(result4))
  })

  it('has a blue low end and a red high end', () => {
    const { result0, result4 } = SCENE_THEMES.dark
    expect(result0 & 255).toBeGreaterThan((result0 >> 16) & 255)
    expect((result4 >> 16) & 255).toBeGreaterThan(result4 & 255)
  })
})

describe('paintFieldColors', () => {
  it('colours each vertex by the cell it sits in', () => {
    const f = field([0, 10])
    // One vertex in each cell.
    const positions = new Float32Array([5, 5, 5, 15, 5, 5])
    const out = new Float32Array(6)
    paintFieldColors(positions, f, fieldStats(f), palette, out)
    expectColor([...out.slice(0, 3)], linear(STOPS[0]))
    expectColor([...out.slice(3)], linear(STOPS[4]))
  })

  it('draws vertices with no cell value near them neutral', () => {
    const f = createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [4, 1, 1], values: [1, 2, null, null] })
    const positions = new Float32Array([3.5, 0.5, 0.5])
    const out = new Float32Array(3)
    paintFieldColors(positions, f, fieldStats(f), palette, out)
    expectColor([...out], linear(NEUTRAL))
  })

  it('draws every vertex neutral for an empty field', () => {
    const f = createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 1, dims: [0, 0, 0], values: [] })
    const positions = new Float32Array([0, 0, 0, 1, 1, 1])
    const out = new Float32Array(6)
    paintFieldColors(positions, f, fieldStats(f), palette, out)
    expectColor([...out.slice(0, 3)], linear(NEUTRAL))
    expectColor([...out.slice(3)], linear(NEUTRAL))
  })
})

describe('writeFieldDisplacements', () => {
  it('writes each vertex its cell displacement times the scale', () => {
    const f = field([0, 10], { displacementMm: [0, 0, 0, 0, 0, -0.2] })
    const out = new Float32Array(6)
    writeFieldDisplacements(new Float32Array([5, 5, 5, 15, 5, 5]), f, 10, out)
    expect([...out.slice(0, 3)]).toEqual([0, 0, 0])
    expect(out[5]).toBeCloseTo(-2, 6)
  })

  it('leaves a vertex with no cell where it is', () => {
    const f = field([0, Number.NaN], { displacementMm: [0, 0, 1, 0, 0, 1] })
    const out = new Float32Array(3).fill(7)
    writeFieldDisplacements(new Float32Array([500, 5, 5]), f, 10, out)
    expect([...out]).toEqual([0, 0, 0])
  })
})

describe('subdivideTriangles', () => {
  /** @param {Float32Array} positions @returns {number} the longest edge */
  function longestEdge(positions) {
    let longest = 0
    for (let t = 0; t < positions.length; t += 9) {
      for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) {
        longest = Math.max(longest, Math.hypot(positions[t + a] - positions[t + b], positions[t + a + 1] - positions[t + b + 1], positions[t + a + 2] - positions[t + b + 2]))
      }
    }
    return longest
  }

  // One right triangle with 20 mm legs in the z = 0 plane, normal +Z.
  const triangle = new Float32Array([0, 0, 0, 20, 0, 0, 0, 20, 0])
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1])

  it('splits a triangle until no edge is longer than the target, so colours follow the cells rather than the corners', () => {
    const out = subdivideTriangles(triangle, normals, 5)
    expect(longestEdge(out.positions)).toBeLessThanOrEqual(5 + 1e-6)
    // The hypotenuse is 28.3 mm: 6 steps a side, 36 triangles.
    expect(out.positions.length / 9).toBe(36)
    expect(out.normals.length).toBe(out.positions.length)
  })

  it('keeps the triangle’s area and its facing', () => {
    const out = subdivideTriangles(triangle, normals, 5)
    let area = 0
    for (let t = 0; t < out.positions.length; t += 9) {
      const ux = out.positions[t + 3] - out.positions[t]
      const uy = out.positions[t + 4] - out.positions[t + 1]
      const vx = out.positions[t + 6] - out.positions[t]
      const vy = out.positions[t + 7] - out.positions[t + 1]
      const cross = ux * vy - uy * vx
      expect(cross).toBeGreaterThan(0)
      area += cross / 2
    }
    // Float32 vertices: 36 small areas summed are off by about 1e-5 mm².
    expect(area).toBeCloseTo(200, 3)
    expect(out.normals[2]).toBeCloseTo(1, 9)
  })

  it('leaves a triangle already smaller than the target as it is', () => {
    const out = subdivideTriangles(triangle, normals, 50)
    expect([...out.positions]).toEqual([...triangle])
  })

  it('coarsens the target rather than exceed the triangle cap', () => {
    const out = subdivideTriangles(triangle, normals, 0.001)
    expect(out.positions.length / 9).toBeLessThanOrEqual(MAX_DISPLAY_TRIANGLES)
    expect(out.positions.length / 9).toBeGreaterThan(MAX_DISPLAY_TRIANGLES / 4)
  })

  it('passes a degenerate (zero-area, coincident-corner) triangle through unsplit', () => {
    const flat = new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1])
    const out = subdivideTriangles(flat, new Float32Array(9), 1)
    expect(out.positions.length).toBe(9)
  })
})

// --- the view --------------------------------------------------------------------------------

/** A body mesh: two triangles, one in each cell, as `mesh.js` builds them (non-indexed). */
function bodyMesh(material = new MeshStandardMaterial()) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([2, 2, 2, 8, 2, 2, 2, 8, 2, 12, 2, 2, 18, 2, 2, 12, 8, 2]), 3))
  geometry.computeVertexNormals()
  return new Mesh(geometry, material)
}

/** @param {any} mesh @returns {any} */
const displayOf = (mesh) => mesh.children.find((/** @type {any} */ child) => child.userData.resultField === true)

function scene() {
  const own = new MeshStandardMaterial()
  const other = new MeshStandardMaterial()
  const selected = new MeshStandardMaterial()
  const c1 = bodyMesh(own)
  const c2 = bodyMesh(other)
  const c3 = bodyMesh(selected)
  /** @type {Map<string, any>} */
  const meshes = new Map([['c1', c1], ['c2', c2], ['c3', c3]])
  const role = (/** @type {string} */ id) => (id === 'c3' ? 'base' : 'none')
  const view = createResultFieldView(SCENE_THEMES.dark)
  return { view, meshes, role, c1, c2, c3, own, other, selected }
}

describe('createResultFieldView', () => {
  it('does nothing to any body while no field is shown', () => {
    const { view, meshes, role, c1, c2, own, other } = scene()
    view.paint(meshes, role)
    expect(c1.material).toBe(own)
    expect(c2.material).toBe(other)
    expect(c1.children.length).toBe(0)
    expect(view.info()).toBeNull()
  })

  it('draws the field body through a coloured display mesh that is never picked, and dims the others', () => {
    const { view, meshes, role, c1, c2, c3, own, other, selected } = scene()
    view.show(field([0, 10]))
    view.paint(meshes, role)
    const display = displayOf(c1)
    expect(display).toBeDefined()
    // The body's two 6 mm triangles, split to the 10 mm cells: no split needed here.
    expect(display.geometry.getAttribute('color').count).toBe(6)
    expect(display.geometry.getAttribute('position').count).toBe(6)
    expect(display.material.vertexColors).toBe(true)
    // A ray goes to the body itself, so selection still works.
    const hits = /** @type {any[]} */ ([])
    display.raycast(/** @type {any} */ ({}), hits)
    expect(hits).toEqual([])
    // The body's own material is not drawn, but the mesh stays visible to picking.
    expect(c1.material).not.toBe(own)
    expect(c1.material.visible).toBe(false)
    expect(c1.visible).toBe(true)
    // An unselected other body is dimmed; a selected one keeps its highlight.
    expect(c2.material).not.toBe(other)
    expect(c2.material.transparent).toBe(true)
    expect(c2.material.opacity).toBeLessThan(0.5)
    expect(c3.material).toBe(selected)
    expect(view.info()).toMatchObject({ bodyId: 'c1', meshes: 1, vertices: 6, deflection: false })
  })

  it('colours the vertex in the high cell with the top of the scale and the low cell with the bottom', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field([0, 10]))
    view.paint(meshes, role)
    const colors = displayOf(c1).geometry.getAttribute('color').array
    const theme = SCENE_THEMES.dark
    expectColor([...colors.slice(0, 3)], linear(theme.result0))
    expectColor([...colors.slice(9, 12)], linear(theme.result4))
  })

  it('paints the same display mesh on a second pass rather than building another', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field())
    view.paint(meshes, role)
    const first = displayOf(c1)
    view.paint(meshes, role)
    expect(displayOf(c1)).toBe(first)
    expect(c1.children.filter((/** @type {any} */ child) => child.userData.resultField).length).toBe(1)
  })

  it('rebuilds the display mesh when the body geometry is swapped', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field())
    view.paint(meshes, role)
    const first = displayOf(c1)
    c1.geometry = bodyMesh().geometry
    view.paint(meshes, role)
    expect(displayOf(c1)).not.toBe(first)
    expect(displayOf(c1).userData.sourceGeometry).toBe(c1.geometry)
  })

  it('colours every part of a group body', () => {
    const view = createResultFieldView(SCENE_THEMES.dark)
    const group = new Group()
    const a = bodyMesh()
    const b = bodyMesh()
    a.userData.partName = 'a'
    b.userData.partName = 'b'
    group.add(a, b)
    view.show(field())
    view.paint(new Map([['c1', /** @type {any} */ (group)]]), () => 'none')
    expect(displayOf(a)).toBeDefined()
    expect(displayOf(b)).toBeDefined()
    expect(view.info()?.meshes).toBe(2)
  })

  it('bends the display mesh by the exaggerated displacement when Deflection is on, and shows the unbent body faintly', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field([0, 10], { displacementMm: [0, 0, 0, 0, 0, -0.1] }))
    view.paint(meshes, role)
    const display = displayOf(c1)
    expect(display.morphTargetInfluences).toEqual([0])
    expect(view.info()?.deflectionScale).toBeGreaterThan(1)
    view.setDeflection(true)
    view.paint(meshes, role)
    expect(display.morphTargetInfluences).toEqual([1])
    const bend = display.geometry.morphAttributes.position[0].array
    expect(bend[2]).toBe(0)
    expect(bend[11]).toBeLessThan(0)
    expect(c1.material.visible).toBe(true)
    expect(c1.material.transparent).toBe(true)
    view.setDeflection(false)
    view.paint(meshes, role)
    expect(display.morphTargetInfluences).toEqual([0])
    expect(c1.material.visible).toBe(false)
  })

  it('has no bend to show for a field with no displacement', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field())
    view.paint(meshes, role)
    expect(displayOf(c1).geometry.morphAttributes.position).toBeUndefined()
    expect(view.info()?.deflectionScale).toBe(0)
  })

  it('takes the display mesh off on hide and frees its geometry, never the body’s', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field())
    view.paint(meshes, role)
    const display = displayOf(c1)
    let displayFreed = false
    let bodyFreed = false
    display.geometry.addEventListener('dispose', () => {
      displayFreed = true
    })
    c1.geometry.addEventListener('dispose', () => {
      bodyFreed = true
    })
    view.hide()
    expect(displayOf(c1)).toBeUndefined()
    expect(displayFreed).toBe(true)
    expect(bodyFreed).toBe(false)
    expect(view.info()).toBeNull()
  })

  it('splits a large body triangle to the cell size, so a box face shows the field between its corners', () => {
    const view = createResultFieldView(SCENE_THEMES.dark)
    const geometry = new BufferGeometry()
    // One 40 mm triangle over 10 mm cells.
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 5, 40, 0, 5, 0, 40, 5]), 3))
    geometry.computeVertexNormals()
    const mesh = new Mesh(geometry, new MeshStandardMaterial())
    view.show(createResultField({ bodyId: 'c1', unit: 'MPa', originMm: [0, 0, 0], cellMm: 10, dims: [4, 4, 1], values: new Array(16).fill(1) }))
    view.paint(new Map([['c1', /** @type {any} */ (mesh)]]), () => 'none')
    expect(displayOf(mesh).geometry.getAttribute('position').count).toBeGreaterThan(3 * 16)
  })

  it('drops the display mesh of a body that is no longer in the scene', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field())
    view.paint(meshes, role)
    meshes.delete('c1')
    view.paint(meshes, role)
    expect(displayOf(c1)).toBeUndefined()
    expect(view.info()?.meshes).toBe(0)
  })

  it('recolours the shown field in place on a theme change', () => {
    const { view, meshes, role, c1 } = scene()
    view.show(field([0, 10]))
    view.paint(meshes, role)
    const attribute = displayOf(c1).geometry.getAttribute('color')
    const version = attribute.version
    view.setTheme({ ...SCENE_THEMES.dark, result0: 0x000000 })
    expect(attribute.version).toBeGreaterThan(version)
    expectColor([...attribute.array.slice(0, 3)], [0, 0, 0])
  })
})
