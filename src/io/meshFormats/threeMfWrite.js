// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The 3MF writer (`TODO/io-066`): coloured solids to the bytes of a `.3mf`, for a multicolour print.
 *
 * ## The shape of the file, and why
 *
 * A zip of `[Content_Types].xml`, `_rels/.rels` and `3D/3dmodel.model`. A body with several parts is
 * one parent object made of `components`, so a slicer keeps the parts assembled; a body with one
 * part is that part's mesh, straight in the build. Coordinates are document millimetres, Z-up, with
 * no transform anywhere.
 *
 * **Colour is one `m:colorgroup` per colour**, each holding one `m:color`, and a mesh object names
 * its group with `pid` and `pindex="0"`. That exact form is deliberate (read from the slicers' own
 * source, `docs/decisions/persistence-export.md`): Bambu Studio reads any 3MF colour, OrcaSlicer
 * reads only elements spelled `m:colorgroup` / `m:color`, and keeps one colour per group, so a
 * shared group would give every part its last colour. The parent object carries no colour, as the
 * core specification requires of an object made of components.
 *
 * Names come from the document and are untrusted: see {@link xmlText}.
 *
 * The zip is deflated (`TODO/io-068`), which makes the writer asynchronous.
 *
 * Framework-free, and deterministic: no date, no random id.
 *
 * @module io/meshFormats/threeMfWrite
 */

import modeling from '@jscad/modeling'

import { colorIntToCssHex } from '../../core/colorOverride.js'
import { createCompressedZip } from '../../core/zip.js'

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

/**
 * @typedef {object} ThreeMfPart
 * @property {string} name Untrusted.
 * @property {number} color `0xRRGGBB`, written opaque.
 * @property {Geom3} solid Closed, in millimetres: the caller has run `makeWatertight`.
 */

/**
 * @typedef {object} ThreeMfBody
 * @property {string} name Untrusted.
 * @property {readonly ThreeMfPart[]} parts
 */

const XML = '<?xml version="1.0" encoding="UTF-8"?>\n'

const CONTENT_TYPES =
  `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'

const RELATIONSHIPS =
  `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'

const MODEL_OPEN =
  `${XML}<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"` +
  ' xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">\n<metadata name="Application">WarpCad</metadata>\n<resources>\n'

/**
 * Coordinates are written to a millionth of a millimetre: far below the grid the corners are
 * already snapped to, and half the text of a full double.
 */
const PER_MM = 1e6

/** @type {Readonly<Record<string, string>>} */
const ENTITIES = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })

/**
 * Untrusted text as an XML attribute's value: what XML 1.0 cannot hold at all is dropped (control
 * characters, half a surrogate pair, U+FFFE and U+FFFF), a tab or line break becomes a space, as a
 * reader would make it, and markup is escaped.
 *
 * @param {string} text
 * @returns {string}
 */
function xmlText(text) {
  return text
    .replace(/[\t\n\r]/g, ' ')
    .replace(/[^\u{20}-\u{d7ff}\u{e000}-\u{fffd}\u{10000}-\u{10ffff}]/gu, '')
    .replace(/[&<>"']/g, (character) => ENTITIES[character])
}

/**
 * @param {string} name
 * @returns {string} ` name="…"`, or nothing when no character of it can be written.
 */
function nameAttribute(name) {
  const text = xmlText(name).trim()
  return text === '' ? '' : ` name="${text}"`
}

/**
 * A solid's `<mesh>`, with corners shared: a triangle names its corners by index, and a slicer reads
 * two triangles as neighbours only when they name the same two. `generalize` snaps and triangulates
 * exactly as the STL serializer does, so equal corners are equal numbers.
 *
 * @param {Geom3} solid
 * @returns {{ xml: string, triangles: number }}
 */
function meshXml(solid) {
  // The typings describe `modifiers.generalize` as its module; at run time it is the function.
  const generalize = /** @type {(options: object, solid: Geom3) => Geom3} */ (/** @type {any} */ (modeling.modifiers).generalize)
  /** @type {Map<string, number>} */
  const indexOf = new Map()
  /** @type {string[]} */
  const vertices = []
  /** @type {string[]} */
  const triangles = []
  /** @param {ArrayLike<number>} vertex @returns {number} */
  const cornerIndex = (vertex) => {
    const [x, y, z] = [0, 1, 2].map((axis) => Math.round(vertex[axis] * PER_MM) / PER_MM)
    const text = `<vertex x="${x}" y="${y}" z="${z}"/>`
    let index = indexOf.get(text)
    if (index === undefined) {
      index = vertices.length
      indexOf.set(text, index)
      vertices.push(text)
    }
    return index
  }
  // Checked before the snap, which quietly drops every face of a solid with one bad corner.
  for (const { vertices: corners } of modeling.geometries.geom3.toPolygons(solid)) {
    if (!corners.every((corner) => Number.isFinite(corner[0] + corner[1] + corner[2]))) throw new Error('a 3MF coordinate must be a finite number')
  }
  for (const { vertices: corners } of modeling.geometries.geom3.toPolygons(generalize({ snap: true, triangulate: true }, solid))) {
    const indices = corners.map(cornerIndex)
    for (let at = 2; at < indices.length; at += 1) {
      const [a, b, c] = [indices[0], indices[at - 1], indices[at]]
      // A triangle the snap closed to a line; its two long sides cancel, so nothing opens.
      if (a === b || b === c || c === a) continue
      triangles.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`)
    }
  }
  return {
    xml: `<mesh><vertices>\n${vertices.join('\n')}\n</vertices><triangles>\n${triangles.join('\n')}\n</triangles></mesh>`,
    triangles: triangles.length,
  }
}

/**
 * Write bodies as one 3MF. A part with no triangles is left out, and so is a body with no part.
 *
 * @param {readonly ThreeMfBody[]} bodies
 * @returns {Promise<{ bytes: Uint8Array, triangleCount: number }>}
 * @throws {Error} On a coordinate that is not a finite number.
 */
export async function writeThreeMf(bodies) {
  // Two steps, so the XML strings are free to be collected while the files are compressed.
  const { files, triangleCount } = threeMfFiles(bodies)
  return { bytes: await createCompressedZip(files), triangleCount }
}

/**
 * @param {readonly ThreeMfBody[]} bodies
 * @returns {{ files: { name: string, bytes: Uint8Array }[], triangleCount: number }} The package's files.
 */
function threeMfFiles(bodies) {
  const colors = [...new Set(bodies.flatMap((body) => body.parts.map((part) => part.color)))]
  // Property groups and objects share one id space: the colours first, so a colour's group id is
  // its place in the file, which is the filament slot a slicer gives it.
  const resources = colors.map(
    (color, index) => `<m:colorgroup id="${index + 1}"><m:color color="${colorIntToCssHex(color).toUpperCase()}"/></m:colorgroup>`
  )
  let nextId = colors.length + 1
  let triangleCount = 0
  /** @type {string[]} */
  const items = []
  for (const body of bodies) {
    const meshes = body.parts.map((part) => ({ part, ...meshXml(part.solid) })).filter((mesh) => mesh.triangles > 0)
    if (meshes.length === 0) continue
    const ids = meshes.map(({ part, xml, triangles }) => {
      const id = nextId
      nextId += 1
      triangleCount += triangles
      const name = nameAttribute(meshes.length === 1 ? body.name : part.name)
      resources.push(`<object id="${id}" type="model"${name} pid="${colors.indexOf(part.color) + 1}" pindex="0">${xml}</object>`)
      return id
    })
    let itemId = ids[0]
    if (ids.length > 1) {
      itemId = nextId
      nextId += 1
      const components = ids.map((id) => `<component objectid="${id}"/>`).join('')
      resources.push(`<object id="${itemId}" type="model"${nameAttribute(body.name)}><components>${components}</components></object>`)
    }
    items.push(`<item objectid="${itemId}"/>`)
  }
  const model = `${MODEL_OPEN}${resources.join('\n')}\n</resources>\n<build>${items.join('')}</build>\n</model>\n`
  const encoder = new TextEncoder()
  return {
    files: [
      { name: '[Content_Types].xml', bytes: encoder.encode(CONTENT_TYPES) },
      { name: '_rels/.rels', bytes: encoder.encode(RELATIONSHIPS) },
      { name: '3D/3dmodel.model', bytes: encoder.encode(model) },
    ],
    triangleCount,
  }
}
