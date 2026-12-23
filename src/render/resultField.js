// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Colouring one body by an analysis result (`TODO/FIND-render-012`): blue where it is idle, red
 * where it is most stressed, with the field's cells read at each vertex of the body's own mesh.
 *
 * ## How it is drawn: vertex colours on a display mesh
 *
 * Each mesh of the field's body gets a **display mesh** as a child: the body's triangles split until
 * no edge is longer than one field cell ({@link subdivideTriangles}), so the colours follow the
 * cells rather than only the corners (a box is 12 triangles; coloured at its 8 corners alone, a red
 * end and a blue end blend through purple, which is on no part of the scale, and the bend would only
 * skew it), a `color` attribute painted from the field at each vertex, and, when the field carries
 * displacement, one relative morph target holding the exaggerated bend. **Deflection** sets the
 * morph influence to 1; nothing is rebuilt and nothing is allocated. Vertex colours and morph targets are core WebGL 2
 * features every engine draws the same way; the other route the task names, a 3D texture looked up
 * per fragment, needs a custom shader and a `Data3DTexture` and is the route to take only when the
 * inside of a cut must show the field (see "Section plane" below).
 *
 * The body mesh keeps its place and stays visible to picking (`pick.js`'s `isDrawn` reads
 * `object.visible`, never the material), but wears a material that draws nothing, so a click on the
 * coloured part selects the body as before. The display mesh is never a raycast target. With
 * **Deflection** on, the body wears a faint see-through copy of the theme's body colour instead, so
 * the unbent shape shows behind the bent one. Every other body that is not selected is dimmed; a
 * selected one keeps its highlight.
 *
 * ## The paint pass
 *
 * {@link ResultFieldView#paint} runs inside the body controller's paint pass (`bodyMeshes.js`),
 * after the selection and colour materials are chosen and before the section plane's pass. Closing
 * the field is one more paint pass with no field: every body gets back exactly the material its
 * selection role and its own colour override say (ACCEPTANCE 13, `TODO/core-054`).
 *
 * ## Section plane
 *
 * The section (`TODO/FIND-render-010`, `sectionPlane.js`) gives each child of a cut body mesh a
 * clipped twin of its material, so the display mesh is cut with the body at no extra cost. The cut
 * face is the section's cap colour, not the field: the inside of the part is not coloured.
 *
 * ## Spaces and performance
 *
 * Body vertices are world millimetres (a committed body's transform is baked into its vertices).
 * The field's arrays are plain `Float32Array`s held in plain variables, never reactive. Building a
 * display mesh allocates its colour and bend arrays once, at show rate; the frame path does nothing
 * here at all.
 *
 * @module render/resultField
 */

import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'

import { cellIndexAt, deflectionScale, fieldStats } from '../core/analysis/resultField.js'
import { sceneThemeOf } from './theme.js'

/** @typedef {import('../core/analysis/resultField.js').ResultField} ResultField */
/** @typedef {import('../core/analysis/resultField.js').FieldStats} FieldStats */

/** Entries in a palette's lookup table, low to high. */
export const FIELD_LUT_SIZE = 256

/**
 * A colour scale ready for the vertex-colour attribute: {@link FIELD_LUT_SIZE} entries of linear
 * RGB (three.js treats vertex colours as linear), and the neutral colour for a cell with no value.
 *
 * @typedef {object} FieldPalette
 * @property {Float32Array} lut `FIELD_LUT_SIZE * 3` components, each 0..1.
 * @property {Float32Array} neutral Three components.
 */

/**
 * The sRGB transfer curve, inverted: an sRGB component (0..1) to linear light.
 *
 * @param {number} component
 * @returns {number}
 */
export function srgbToLinear(component) {
  return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4
}

/**
 * @param {number} hex `0xrrggbb`
 * @param {number} shift 16, 8 or 0
 * @returns {number} the channel, 0..1
 */
const channel = (hex, shift) => ((hex >> shift) & 255) / 255

/**
 * Build a palette from evenly spaced sRGB stops, interpolated in sRGB (as the legend's CSS gradient
 * is, so the bar and the part agree) and stored in linear light.
 *
 * @param {readonly number[]} stops `0xrrggbb`, low to high.
 * @param {number} neutral `0xrrggbb`, for a cell with no value.
 * @returns {FieldPalette}
 * @throws {Error} with fewer than two stops.
 */
export function createFieldPalette(stops, neutral) {
  if (stops.length < 2) throw new Error('createFieldPalette: a scale needs at least two stops')
  const lut = new Float32Array(FIELD_LUT_SIZE * 3)
  const segments = stops.length - 1
  for (let entry = 0; entry < FIELD_LUT_SIZE; entry += 1) {
    const at = (entry / (FIELD_LUT_SIZE - 1)) * segments
    const segment = Math.min(segments - 1, Math.floor(at))
    const f = at - segment
    const from = stops[segment]
    const to = stops[segment + 1]
    for (let c = 0; c < 3; c += 1) {
      const shift = 16 - 8 * c
      lut[entry * 3 + c] = srgbToLinear(channel(from, shift) * (1 - f) + channel(to, shift) * f)
    }
  }
  const none = new Float32Array([srgbToLinear(channel(neutral, 16)), srgbToLinear(channel(neutral, 8)), srgbToLinear(channel(neutral, 0))])
  return { lut, neutral: none }
}

/**
 * The palette a scene theme's result tokens describe (`--result-scale-0` to `-4`, `--result-none`).
 *
 * @param {Readonly<import('./theme.js').SceneTheme>} theme
 * @returns {FieldPalette}
 */
export function fieldPaletteOf(theme) {
  return createFieldPalette([theme.result0, theme.result1, theme.result2, theme.result3, theme.result4], theme.resultNone)
}

/**
 * Write one value's colour into `out` at `offset`. A value outside the range is drawn as the end it
 * is past. A constant field (`min === max`) is drawn in the middle of the scale: there is no high or
 * low to show. A value that is not finite, or a range that is not (an empty field), is drawn in the
 * neutral colour. Allocation-free.
 *
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @param {FieldPalette} palette
 * @param {Float32Array} out
 * @param {number} offset
 * @returns {void}
 */
export function writeFieldColor(value, min, max, palette, out, offset) {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) {
    out[offset] = palette.neutral[0]
    out[offset + 1] = palette.neutral[1]
    out[offset + 2] = palette.neutral[2]
    return
  }
  let t = max > min ? (value - min) / (max - min) : 0.5
  if (t < 0) t = 0
  else if (t > 1) t = 1
  const entry = Math.round(t * (FIELD_LUT_SIZE - 1)) * 3
  out[offset] = palette.lut[entry]
  out[offset + 1] = palette.lut[entry + 1]
  out[offset + 2] = palette.lut[entry + 2]
}

/**
 * Colour every vertex by the field cell it reads (`cellIndexAt`): three components per vertex.
 *
 * @param {ArrayLike<number>} positionsMm Flat `x, y, z` per vertex, world millimetres.
 * @param {ResultField} field
 * @param {Pick<FieldStats, 'min' | 'max'>} range
 * @param {FieldPalette} palette
 * @param {Float32Array} out Written; at least as long as `positionsMm`.
 * @returns {void}
 */
export function paintFieldColors(positionsMm, field, range, palette, out) {
  for (let offset = 0; offset + 2 < positionsMm.length; offset += 3) {
    const cell = cellIndexAt(field, positionsMm[offset], positionsMm[offset + 1], positionsMm[offset + 2])
    writeFieldColor(cell < 0 ? Number.NaN : field.values[cell], range.min, range.max, palette, out, offset)
  }
}

/**
 * Write every vertex its cell's displacement times `scale`, three components per vertex; a vertex
 * with no cell, or a field with no displacement, stays where it is.
 *
 * @param {ArrayLike<number>} positionsMm Flat `x, y, z` per vertex, world millimetres.
 * @param {ResultField} field
 * @param {number} scale From `deflectionScale`.
 * @param {Float32Array} out Written; at least as long as `positionsMm`.
 * @returns {void}
 */
export function writeFieldDisplacements(positionsMm, field, scale, out) {
  const displacement = field.displacementMm
  for (let offset = 0; offset + 2 < positionsMm.length; offset += 3) {
    const cell = displacement === null ? -1 : cellIndexAt(field, positionsMm[offset], positionsMm[offset + 1], positionsMm[offset + 2])
    if (cell < 0 || displacement === null) {
      out[offset] = 0
      out[offset + 1] = 0
      out[offset + 2] = 0
      continue
    }
    for (let c = 0; c < 3; c += 1) {
      const value = displacement[cell * 3 + c] * scale
      out[offset + c] = Number.isFinite(value) ? value : 0
    }
  }
}

/** How opaque a dimmed body is while a field is shown. */
export const DIM_OPACITY = 0.22
/** How opaque the unbent body is behind the bent one. */
export const GHOST_OPACITY = 0.2

/** The most triangles one display mesh is split into; past it the split coarsens. */
export const MAX_DISPLAY_TRIANGLES = 400_000

/**
 * Split triangles (flat, non-indexed `x, y, z` per vertex) so no edge is longer than `targetMm`:
 * each triangle into `n²` smaller ones on a barycentric grid, `n` from its longest edge, keeping its
 * winding. Normals are interpolated across the triangle and normalised. When the split would pass
 * {@link MAX_DISPLAY_TRIANGLES} the target is raised until it does not. A degenerate triangle
 * (coincident corners) is passed through unsplit. Runs at show time, not per frame.
 *
 * @param {ArrayLike<number>} positionsMm
 * @param {ArrayLike<number>} normals Same length as `positionsMm`.
 * @param {number} targetMm The longest edge wanted, millimetres (the field's cell size).
 * @returns {{ positions: Float32Array, normals: Float32Array }}
 */
export function subdivideTriangles(positionsMm, normals, targetMm) {
  const triangles = Math.floor(positionsMm.length / 9)
  const steps = new Int32Array(triangles)
  const longest = new Float64Array(triangles)
  for (let t = 0; t < triangles; t += 1) {
    const o = t * 9
    let edge = 0
    for (let a = 0; a < 3; a += 1) {
      const p = o + a * 3
      const q = o + ((a + 1) % 3) * 3
      const length = Math.hypot(positionsMm[p] - positionsMm[q], positionsMm[p + 1] - positionsMm[q + 1], positionsMm[p + 2] - positionsMm[q + 2])
      if (length > edge) edge = length
    }
    longest[t] = Number.isFinite(edge) ? edge : 0
  }
  let target = targetMm > 0 && Number.isFinite(targetMm) ? targetMm : Number.POSITIVE_INFINITY
  let total = 0
  for (let attempt = 0; attempt < 16; attempt += 1) {
    total = 0
    for (let t = 0; t < triangles; t += 1) {
      const n = longest[t] > target ? Math.ceil(longest[t] / target) : 1
      steps[t] = n
      total += n * n
    }
    if (total <= MAX_DISPLAY_TRIANGLES) break
    target *= Math.sqrt(total / MAX_DISPLAY_TRIANGLES) * 1.01
  }
  const outPositions = new Float32Array(total * 9)
  const outNormals = new Float32Array(total * 9)
  let w = 0
  /**
   * @param {number} o The source triangle's first component.
   * @param {number} u Weight of the second corner.
   * @param {number} v Weight of the third corner.
   */
  const vertex = (o, u, v) => {
    const a = 1 - u - v
    let nx = 0
    let ny = 0
    let nz = 0
    for (let c = 0; c < 3; c += 1) {
      outPositions[w + c] = positionsMm[o + c] * a + positionsMm[o + 3 + c] * u + positionsMm[o + 6 + c] * v
    }
    nx = normals[o] * a + normals[o + 3] * u + normals[o + 6] * v
    ny = normals[o + 1] * a + normals[o + 4] * u + normals[o + 7] * v
    nz = normals[o + 2] * a + normals[o + 5] * u + normals[o + 8] * v
    const length = Math.hypot(nx, ny, nz)
    const scale = length > 0 ? 1 / length : 0
    outNormals[w] = nx * scale
    outNormals[w + 1] = ny * scale
    outNormals[w + 2] = nz * scale
    w += 3
  }
  for (let t = 0; t < triangles; t += 1) {
    const o = t * 9
    const n = steps[t]
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; i + j < n; j += 1) {
        vertex(o, i / n, j / n)
        vertex(o, (i + 1) / n, j / n)
        vertex(o, i / n, (j + 1) / n)
        if (i + j < n - 1) {
          vertex(o, (i + 1) / n, j / n)
          vertex(o, (i + 1) / n, (j + 1) / n)
          vertex(o, i / n, (j + 1) / n)
        }
      }
    }
  }
  return { positions: outPositions, normals: outNormals }
}

/** A display mesh is never picked: a ray goes to the body mesh it belongs to. */
const noRaycast = () => {}

/**
 * @typedef {object} ResultFieldInfo What the e2e hook reports.
 * @property {string} bodyId
 * @property {number} meshes Display meshes attached.
 * @property {number} vertices Their vertices, summed.
 * @property {boolean} deflection
 * @property {number} deflectionScale 0 when the field has no displacement.
 * @property {number} min
 * @property {number} max
 */

/**
 * @typedef {object} ResultFieldView
 * @property {(field: ResultField) => void} show Show a field (replacing any other). The caller runs a
 *   paint pass next.
 * @property {() => void} hide Take every display mesh off and free its own buffers. The caller runs
 *   a paint pass next, which puts every body's own material back.
 * @property {(on: boolean) => void} setDeflection Ignored for a field with no displacement. The caller
 *   runs a paint pass next.
 * @property {(meshes: ReadonlyMap<string, import('three').Object3D>, role: (id: string) => string) => void} paint
 *   Put the display meshes and the field materials on, from inside the body paint pass.
 * @property {(theme: Readonly<import('./theme.js').SceneTheme> | string) => void} setTheme Recolour in
 *   place: the scale, the dim and the unbent-shape colours.
 * @property {() => ResultFieldInfo | null} info
 * @property {() => void} dispose
 */

/**
 * The live viewport's result field.
 *
 * @param {Readonly<import('./theme.js').SceneTheme> | string} theme
 * @returns {ResultFieldView}
 */
export function createResultFieldView(theme) {
  let colors = sceneThemeOf(theme)
  let palette = fieldPaletteOf(colors)
  const fieldMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })
  fieldMaterial.name = 'result-field'
  const hiddenMaterial = new MeshBasicMaterial({ visible: false })
  hiddenMaterial.name = 'result-field-hidden'
  // Pushed back a little, so where the bent and the unbent surfaces coincide (at a fixed face) the
  // field's colours are not tinted by the ghost drawn over them.
  const ghostMaterial = new MeshStandardMaterial({
    color: colors.body,
    transparent: true,
    opacity: GHOST_OPACITY,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  ghostMaterial.name = 'result-field-ghost'
  const dimMaterial = new MeshStandardMaterial({ color: colors.body, transparent: true, opacity: DIM_OPACITY, depthWrite: false })
  dimMaterial.name = 'result-field-dim'

  /** @type {ResultField | null} */
  let field = null
  /** @type {FieldStats | null} */
  let stats = null
  let scale = 0
  let deflection = false
  /** Body mesh → its display mesh. @type {Map<Mesh, Mesh>} */
  const displays = new Map()
  /** Body meshes the current paint pass reached. @type {Set<Mesh>} */
  const reached = new Set()

  /**
   * An attribute's values, flat, three per vertex; zeros when it is missing.
   *
   * @param {BufferGeometry} geometry Non-indexed.
   * @param {string} name
   * @returns {ArrayLike<number>}
   */
  function flatOf(geometry, name) {
    const attribute = /** @type {any} */ (geometry.getAttribute(name))
    const count = geometry.getAttribute('position').count
    if (!attribute) return new Float32Array(count * 3)
    if (!attribute.isInterleavedBufferAttribute && attribute.itemSize === 3) return attribute.array
    const out = new Float32Array(count * 3)
    for (let index = 0; index < count; index += 1) {
      out[index * 3] = attribute.getX(index)
      out[index * 3 + 1] = attribute.getY(index)
      out[index * 3 + 2] = attribute.getZ(index)
    }
    return out
  }

  /**
   * @param {Mesh} source
   * @returns {Mesh}
   */
  function build(source) {
    const current = /** @type {ResultField} */ (field)
    const range = /** @type {FieldStats} */ (stats)
    const shared = source.geometry
    // `mesh.js` builds bodies non-indexed; an indexed one is expanded for the split.
    const flat = shared.index ? shared.toNonIndexed() : shared
    const split = subdivideTriangles(flatOf(flat, 'position'), flatOf(flat, 'normal'), current.cellMm)
    if (flat !== shared) flat.dispose()
    const positions = split.positions
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(split.normals, 3))
    const colorArray = new Float32Array(positions.length)
    paintFieldColors(positions, current, range, palette, colorArray)
    geometry.setAttribute('color', new BufferAttribute(colorArray, 3))
    if (scale > 0) {
      const bend = new Float32Array(positions.length)
      writeFieldDisplacements(positions, current, scale, bend)
      geometry.morphAttributes.position = [new BufferAttribute(bend, 3)]
      geometry.morphTargetsRelative = true
    }
    const display = new Mesh(geometry, fieldMaterial)
    display.name = 'result-field'
    display.userData.resultField = true
    display.userData.sourceGeometry = shared
    display.raycast = noRaycast
    if (scale > 0) display.updateMorphTargets()
    return display
  }

  /**
   * Take a display mesh off and free its geometry. It shares nothing with the body's.
   *
   * @param {Mesh} source
   * @param {Mesh} display
   * @returns {void}
   */
  function drop(source, display) {
    display.removeFromParent()
    display.geometry.dispose()
    displays.delete(source)
  }

  /**
   * @param {Mesh} mesh
   * @returns {void}
   */
  function paintFieldMesh(mesh) {
    let display = displays.get(mesh)
    // A move or an edit swaps a body's geometry in place (`updateBodyObject`).
    if (display && display.userData.sourceGeometry !== mesh.geometry) {
      drop(mesh, display)
      display = undefined
    }
    if (!display) {
      display = build(mesh)
      displays.set(mesh, display)
    }
    if (display.parent !== mesh) mesh.add(display)
    if (display.morphTargetInfluences) display.morphTargetInfluences[0] = deflection ? 1 : 0
    mesh.material = deflection ? ghostMaterial : hiddenMaterial
    reached.add(mesh)
  }

  /**
   * The meshes of a body object that draw it: a bare mesh, or a group's parts, without the
   * translucent helpers (a shown hidden part, a hover's transient).
   *
   * @param {import('three').Object3D} object
   * @param {(mesh: Mesh) => void} visit
   * @returns {void}
   */
  function eachBodyMesh(object, visit) {
    if (object instanceof Mesh) {
      visit(object)
      return
    }
    if (!(object instanceof Group)) return
    for (let index = 0; index < object.children.length; index += 1) {
      const child = object.children[index]
      if (!(child instanceof Mesh) || child.userData.hiddenPart || child.userData.hoverTransient) continue
      visit(child)
    }
  }

  /** @param {Mesh} mesh */
  const dim = (mesh) => {
    mesh.material = dimMaterial
  }

  function hide() {
    for (const [source, display] of [...displays]) drop(source, display)
    field = null
    stats = null
    scale = 0
    deflection = false
  }

  return {
    show(next) {
      hide()
      field = next
      stats = fieldStats(next)
      scale = deflectionScale(next, stats)
      deflection = false
    },

    hide,

    setDeflection(on) {
      deflection = on && scale > 0
    },

    paint(meshes, role) {
      if (field === null) return
      reached.clear()
      for (const [id, object] of meshes) {
        if (id === field.bodyId) eachBodyMesh(object, paintFieldMesh)
        else if (role(id) === 'none') eachBodyMesh(object, dim)
      }
      for (const [source, display] of [...displays]) if (!reached.has(source)) drop(source, display)
    },

    setTheme(next) {
      colors = sceneThemeOf(next)
      palette = fieldPaletteOf(colors)
      ghostMaterial.color.setHex(colors.body)
      dimMaterial.color.setHex(colors.body)
      if (field === null || stats === null) return
      for (const display of displays.values()) {
        const attribute = /** @type {BufferAttribute} */ (display.geometry.getAttribute('color'))
        paintFieldColors(display.geometry.getAttribute('position').array, field, stats, palette, /** @type {Float32Array} */ (attribute.array))
        attribute.needsUpdate = true
      }
    },

    info() {
      if (field === null || stats === null) return null
      let vertices = 0
      for (const display of displays.values()) vertices += display.geometry.getAttribute('color').count
      return { bodyId: field.bodyId, meshes: displays.size, vertices, deflection, deflectionScale: scale, min: stats.min, max: stats.max }
    },

    dispose() {
      hide()
      fieldMaterial.dispose()
      hiddenMaterial.dispose()
      ghostMaterial.dispose()
      dimMaterial.dispose()
    },
  }
}
