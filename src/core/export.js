// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Export: kernel solids → STL / OBJ / 3MF file bytes (`TODO/io-003`, `TODO/io-066`).
 *
 * Pure serialization. Nothing here touches the DOM, starts a download or reads
 * selection state from a store: it takes evaluated bodies and a format, and hands back
 * bytes plus the filename and mime type a downloader needs. The trigger control
 * (File ▾ → Export…) and the download itself belong to `TODO/ui-034`.
 *
 * ## Why STL and OBJ are serialized from the kernel, not the render mesh
 *
 * `docs/decisions/persistence-export.md` (sub-decision 4) measured three.js's
 * `STLExporter`, fed by `src/render/mesh.js`, emitting a **non-watertight** solid for a
 * cube minus a Ø6 bore — 100 of 362 edges with no second face — because the mesh bridge
 * fan-triangulates boolean output and keeps the T-junctions BSP splitting leaves
 * behind. `@jscad/stl-serializer` and `@jscad/obj-serializer` call
 * `modifiers.generalize({ snap: true, triangulate: true })` first, which repairs those,
 * so a slicer gets a closed manifold. glTF has no kernel-side serializer at all
 * (`@jscad/io` ships none) and lives in `src/render/export.js`.
 *
 * That repair turned out to be **partial**, which is `TODO/io-004`: it snaps to a
 * bounding-box-derived grid and only then tests collinearity, against a fixed 1e-5 mm,
 * so it misses every T-junction its own snap moved further than that — 6 open edges on
 * a plain Union placed away from the origin, 40 on a placed bolt, 0 on the two shapes
 * `io-003` happened to measure. Solids go through {@link makeWatertight} here before
 * being serialized, which inserts the missing vertices without moving any coordinate.
 * `src/core/kernel/watertight.js` carries the measurements and the rejected candidates.
 *
 * ## Decisions this module owns (`TODO/io-003`)
 *
 * - **Several bodies are ONE file**, not one file each. "Export these" in every slicer
 *   and mesh viewer means one plate / one scene; the suggested name says so
 *   (`warpcad-scene.<ext>`). Per-body files would be a loop the UI can add on top of
 *   this without any change here, whereas the reverse is not true.
 * - **A Group-valued body exports as its combined solid** — the visible parts unioned,
 *   holes subtracted, i.e. exactly `combine()`. That is the object a person would
 *   print, and it is what every other consumer of a Group-as-geometry already gets. A
 *   hidden part stays out, as it does everywhere else.
 * - **Except an assembly whose parts never interpenetrate** (`TODO/FIND-core-088`): a group the
 *   fold marked `separateParts` (a gear pair, a planetary set — see `group.js`'s
 *   `hasSeparateParts` and `exportSolidsOf`) exports as **one shell per visible part**, in
 *   part order, in the same file. Measured on the Library's gear sets, the union left 196-704 open edges after repair and
 *   fused zero-backlash gears that touch into one shell (a planetary set came out as 6 shells, not
 *   9), while each part on its own closes. The mark is a recipe's declaration, not a geometric
 *   test: an exact pairwise intersection cost 0.1-0.35 s a body and still found a 0.0017 mm³
 *   tessellation sliver on the default planetary set, the very body that needs the fix. Every
 *   other group is still unioned, except as below.
 * - **A set merged with other bodies, or given a hole** (`TODO/FIND-core-089`) keeps the set's
 *   parts as a clear set (`group.js`'s `clearSets`), and exports as the fewest unions that keep
 *   every pair of parts whose boxes overlap, and are not in one set, together: a plate flush
 *   under a planetary set is ten shells, a cube through the drive gear is the drive-and-cube
 *   union beside the pinion. Each piece loses the holes that reach it. Boxes are the test because
 *   they are cheap and cannot miss an overlap. Parts that only meet are joined when neither is in
 *   a set (as the union always joined them), or when they share a side, which two separate shells
 *   would write twice: a gear stacked on its twin is one taller gear, while a gear standing on a
 *   larger plate stays its own shell. A Subtract hands back one solid, so its set is unioned;
 *   `watertight.js` closes it.
 * - **3MF keeps colours, so it is the one format that does not fuse a body's parts** (`TODO/io-066`):
 *   the visible parts of one colour are one solid, and parts of different colours are separate
 *   solids sharing no volume ({@link coloredSolidsForExport}, `group.js`'s `colorShellsOf`), under
 *   one parent object. A part's colour is `paintColorOf`'s, the viewport's own rule, written
 *   opaque; one with no colour gets {@link NEUTRAL_PART_COLOR}, not the theme's body colour, so a
 *   model exports the same file in light and dark. The file itself is `io/meshFormats/threeMfWrite.js`.
 * - **Nothing is silently empty.** No bodies, or a body that tessellates to zero
 *   triangles, is refused with an {@link ExportError} that names the body; so is a
 *   body whose geometry cannot be reduced to a solid.
 *
 * Units are millimetres, Z-up, straight from the document: STL and OBJ carry no unit
 * of their own, and mm / Z-up is what slicers assume.
 *
 * Framework-free per CLAUDE.md: no Vue, no DOM, no three.js. Runs in plain Node.
 *
 * ## Who calls this, since `TODO/perf-001`
 *
 * {@link exportBodies} is still the one implementation, but the **UI no longer calls it
 * directly**: `stores/exportDialog.js` goes through `src/core/exportClient.js`, which runs
 * this same function inside `src/core/export.worker.js` so the main thread does not freeze
 * for a third of a second on a phone. This module is synchronous but for {@link exportThreeMf}
 * (the platform's compressor is a stream, `TODO/io-068`) — it is
 * what the worker runs, what the fallback runs when a `Worker` cannot be constructed, and
 * what every unit test here measures.
 *
 * @module core/export
 */

import modeling from '@jscad/modeling'
import stlSerializer from '@jscad/stl-serializer'
import objSerializer from '@jscad/obj-serializer'

import { writeThreeMf } from '../io/meshFormats/threeMfWrite.js'
import { paintColorOf } from './colorOverride.js'
import { colorShellsOf, exportSolidsOf, isGroup } from './kernel/group.js'
import { makeWatertight } from './kernel/watertight.js'

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('./kernel/group.js').Group} KernelGroup */

/** @typedef {'stl' | 'obj' | 'glb' | '3mf'} ExportFormat */

/**
 * The part of a document `Body` (`document.bodies()`) that export needs. A real `Body`
 * satisfies this structurally, so the UI passes `bodies()` entries straight in.
 *
 * @typedef {object} ExportBody
 * @property {string} id Lineage-root id — what a selection holds.
 * @property {string} name Display name, e.g. `"Union 1"`.
 * @property {Geom3 | KernelGroup} geometry Evaluated solid, or a composite's Group.
 * @property {import('./document.js').ColorOverride[]} [colorOverrides] The user's colours, which
 *   only 3MF writes.
 */

/**
 * @typedef {object} ExportFormatInfo
 * @property {string} label What the format picker says.
 * @property {string} extension Filename extension, no dot.
 * @property {string} mimeType Blob type for the download.
 */

/**
 * The formats, in the picker's order. glTF is binary `.glb` — one file, with no sidecar `.bin` to
 * lose in a downloads folder (`docs/decisions/interaction-model-qa.md` §12 proposed it,
 * `TODO/io-003` confirmed it). 3MF is the one that carries colours (`TODO/io-066`).
 *
 * @type {Readonly<Record<ExportFormat, ExportFormatInfo>>}
 */
export const EXPORT_FORMATS = Object.freeze({
  stl: Object.freeze({ label: 'STL', extension: 'stl', mimeType: 'model/stl' }),
  obj: Object.freeze({ label: 'OBJ', extension: 'obj', mimeType: 'model/obj' }),
  glb: Object.freeze({ label: 'glTF (.glb)', extension: 'glb', mimeType: 'model/gltf-binary' }),
  '3mf': Object.freeze({ label: '3MF', extension: '3mf', mimeType: 'model/3mf' }),
})

/** What a part with no colour of its own is in a 3MF: one light grey, whatever the theme (`TODO/io-066`). */
export const NEUTRAL_PART_COLOR = 0xb0b0b0

/** Filename stem for several bodies, or the whole scene. */
export const SCENE_FILENAME_STEM = 'warpcad-scene'

/**
 * Why an export was refused. `code` is for the UI to branch on; `message` is already
 * a sentence a person can read and names the body where one is to blame.
 *
 * - `nothing-to-export` — no bodies to write.
 * - `empty-geometry` — a body tessellates to zero triangles.
 * - `evaluation-failed` — a body's geometry could not be reduced to a solid.
 * - `unsupported-format` — a format this module does not serialize (`glb`).
 * - `stale-selection` — a selection that matches no body in the scene.
 * - `not-watertight` — a print piece still has open edges after repair (`TODO/io-007`).
 */
export class ExportError extends Error {
  /**
   * @param {'nothing-to-export' | 'empty-geometry' | 'evaluation-failed' | 'unsupported-format' | 'stale-selection' | 'not-watertight'} code
   * @param {string} message
   * @param {string} [bodyName] The offending body, when there is one.
   */
  constructor(code, message, bodyName) {
    super(message)
    this.name = 'ExportError'
    this.code = code
    this.bodyName = bodyName
  }
}

/**
 * @param {string} format
 * @returns {ExportFormatInfo}
 */
function formatInfo(format) {
  const info = /** @type {Record<string, ExportFormatInfo>} */ (EXPORT_FORMATS)[format]
  if (!info) {
    throw new Error(`unknown export format "${format}" — expected one of ${Object.keys(EXPORT_FORMATS).join(', ')}`)
  }
  return info
}

/**
 * A display name as a filename stem: lowercased, every run of characters outside
 * `a-z 0-9 . _` collapsed to one hyphen, leading/trailing hyphens and dots trimmed.
 * The character class is deliberately narrow — it is what keeps `../../etc/passwd` and
 * `a:b*c` from becoming path fragments — and falls back to `body` when nothing is left.
 *
 * @param {string | undefined} name
 * @returns {string}
 */
export function slugifyName(name) {
  const slug = String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  return slug === '' ? 'body' : slug
}

/**
 * The suggested download filename: `union-1.stl` for one body, `warpcad-scene.stl` for
 * several bodies or the whole scene.
 *
 * @param {readonly ExportBody[]} bodies What will be exported.
 * @param {ExportFormat} format
 * @returns {string}
 */
export function exportFilename(bodies, format) {
  const { extension } = formatInfo(format)
  const stem = bodies.length === 1 ? slugifyName(bodies[0].name) : SCENE_FILENAME_STEM
  return `${stem}.${extension}`
}

/**
 * Decide which bodies an export covers: **nothing selected → the whole scene;
 * something selected → just that selection**, in scene order.
 *
 * `selectedIds` are body ids as the selection store holds them. A drilled-in sub-part
 * selection keeps its parent body's id there, so it exports the whole parent body —
 * the part is not an export unit anywhere else. An id that is not a body (a sketch
 * entity, a body a boolean has since consumed) is ignored, but a non-empty selection
 * that matches **nothing** is refused rather than widened: the user asked for "just
 * this", and quietly handing them the whole scene is worse than an error.
 *
 * @param {readonly ExportBody[]} bodies Every body in the scene, in scene order.
 * @param {readonly string[]} selectedIds
 * @returns {{ scope: 'scene' | 'selection', bodies: ExportBody[] }}
 */
export function resolveExportScope(bodies, selectedIds) {
  if (selectedIds.length === 0) return { scope: 'scene', bodies: [...bodies] }
  const wanted = new Set(selectedIds)
  const chosen = bodies.filter((body) => wanted.has(body.id))
  if (chosen.length === 0) {
    throw new ExportError(
      'stale-selection',
      'The selection no longer matches anything in the scene — reselect what you want to export'
    )
  }
  return { scope: 'selection', bodies: chosen }
}

/**
 * @param {Geom3 | undefined} solid
 * @returns {boolean} It has a polygon with at least three corners.
 */
function hasTriangles(solid) {
  return solid !== undefined && Array.isArray(solid.polygons) && solid.polygons.some((polygon) => polygon.vertices.length >= 3)
}

/**
 * Reduce each body to the solids it exports as and validate them, in order: one combined solid per
 * body, or one per part of an assembly whose parts never interpenetrate (`group.js`'s
 * `exportSolidsOf`, `TODO/FIND-core-088`), named `"<body> / <part>"`. Shared with `src/render/export.js` so glTF
 * refuses exactly what STL and OBJ refuse, and writes the same shells.
 *
 * An assembly's part with no triangles is left out, as the union would have absorbed it; an
 * assembly with none at all is refused like any empty body.
 *
 * @param {readonly ExportBody[]} bodies
 * @returns {{ name: string, solid: Geom3 }[]}
 * @throws {ExportError} `nothing-to-export`, `evaluation-failed` or `empty-geometry`.
 */
export function solidsForExport(bodies) {
  return validShells(bodies, (body) => exportSolidsOf(body.geometry)).flatMap(({ body, shells }) =>
    shells.map(({ part, solid }) => ({ name: part === undefined ? body.name : `${body.name} / ${part}`, solid }))
  )
}

/**
 * {@link solidsForExport} for the format that keeps colours (`TODO/io-066`): each body with its
 * closed-to-be shells, no two of different colours sharing any volume. Refuses exactly what
 * `solidsForExport` refuses, in the same words.
 *
 * @param {readonly ExportBody[]} bodies
 * @returns {{ name: string, parts: { name: string, color: number, solid: Geom3 }[] }[]}
 * @throws {ExportError} See {@link solidsForExport}.
 */
export function coloredSolidsForExport(bodies) {
  return validShells(bodies, (body) => colorShellsOf(body.geometry, (part) => partColorOf(body, part))).map(({ body, shells }) => ({
    name: body.name,
    parts: shells.map(({ part, color, solid }) => ({ name: part ?? body.name, color, solid })),
  }))
}

/**
 * The colour a 3MF gives one part: what the viewport paints it (`paintColorOf`), without its
 * opacity, or {@link NEUTRAL_PART_COLOR} where the viewport uses the theme's.
 *
 * @param {ExportBody} body
 * @param {string | undefined} part A part's name, or `undefined` for a bare solid.
 * @returns {number} `0xRRGGBB`.
 */
function partColorOf(body, part) {
  const recipeColors = isGroup(body.geometry) ? body.geometry.colors : undefined
  return paintColorOf(body.colorOverrides, recipeColors, part)?.color ?? NEUTRAL_PART_COLOR
}

/**
 * The distinct colours a 3MF of these bodies holds, for the Export popover's line. No geometry is
 * computed, so a part that another colour swallows whole is still counted.
 *
 * @param {readonly ExportBody[]} bodies
 * @returns {number[]} In order of first use.
 */
export function exportColorsOf(bodies) {
  const parts = bodies.flatMap((body) => (isGroup(body.geometry) ? body.geometry.names : [undefined]).map((part) => partColorOf(body, part)))
  return [...new Set(parts)]
}

/**
 * Every body's shells, checked: the refusals all the formats share.
 *
 * @template {{ part?: string, solid: Geom3 }} Shell
 * @param {readonly ExportBody[]} bodies
 * @param {(body: ExportBody) => Shell[]} shellsOf
 * @returns {{ body: ExportBody, shells: Shell[] }[]}
 * @throws {ExportError} See {@link solidsForExport}.
 */
function validShells(bodies, shellsOf) {
  if (bodies.length === 0) {
    throw new ExportError('nothing-to-export', 'Nothing to export — the scene has no bodies')
  }
  return bodies.map((body) => {
    /** @type {Shell[]} */
    let shells
    try {
      shells = shellsOf(body)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw new ExportError('evaluation-failed', `Cannot export "${body.name}": ${reason}`, body.name)
    }
    if (shells.some(({ solid }) => !solid || !Array.isArray(solid.polygons))) {
      throw new ExportError('evaluation-failed', `Cannot export "${body.name}": it has no solid geometry`, body.name)
    }
    const written = shells.filter(({ solid }) => hasTriangles(solid))
    if (written.length === 0) {
      throw new ExportError(
        'empty-geometry',
        `Cannot export "${body.name}": it has no triangles, so the file would be empty`,
        body.name
      )
    }
    return { body, shells: written }
  })
}

/**
 * Concatenate serializer chunks (an `ArrayBuffer`, or a string) into one `Uint8Array`.
 *
 * @param {ReadonlyArray<ArrayBuffer | string>} chunks
 * @returns {Uint8Array}
 */
function toBytes(chunks) {
  const encoder = new TextEncoder()
  const parts = chunks.map((chunk) => (typeof chunk === 'string' ? encoder.encode(chunk) : new Uint8Array(chunk)))
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0)
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.byteLength
  }
  return bytes
}

/**
 * Triangles actually written, read back from the finished bytes rather than
 * predicted from the input: the serializers snap vertices and triangulate, and it is
 * the file that has to be non-empty.
 *
 * @param {Uint8Array} bytes
 * @param {'stl' | 'obj'} format
 * @param {boolean} [ascii] The STL is the text form.
 * @returns {number}
 */
function countWrittenTriangles(bytes, format, ascii = false) {
  if (format === 'stl' && ascii) {
    // ASCII STL: one `facet normal` line per triangle.
    return new TextDecoder().decode(bytes).split('facet normal').length - 1
  }
  if (format === 'stl') {
    // Binary STL: 80-byte header, then a little-endian uint32 triangle count.
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true)
  }
  let triangles = 0
  for (const line of new TextDecoder().decode(bytes).split('\n')) {
    if (!line.startsWith('f ')) continue
    // A face with n corners is n - 2 triangles; the serializer triangulates by
    // default, so this is normally 1, but the count stays right if that changes.
    triangles += Math.max(0, line.trim().split(/\s+/).length - 3)
  }
  return triangles
}

/**
 * @typedef {object} ExportResult
 * @property {Uint8Array} bytes The file's contents.
 * @property {string} filename Suggested download name, e.g. `union-1.stl`.
 * @property {string} mimeType
 * @property {number} triangleCount Triangles in the file (never zero).
 */

/**
 * Serialize bodies to a binary STL or an OBJ. Several bodies go into one file.
 *
 * @param {readonly ExportBody[]} bodies What to write — the caller has already applied
 *   the selection rule (see {@link resolveExportScope}).
 * @param {ExportFormat} format `'stl'` or `'obj'`. `'3mf'` is {@link exportThreeMf}'s and `'glb'`
 *   `src/render/export.js`'s job; both are refused here by name.
 * @param {{ ascii?: boolean }} [options] `ascii`: write an STL as text, not binary (`TODO/io-040`: a
 *   gist file is a JSON string, so only the text form can be published).
 * @returns {ExportResult}
 * @throws {ExportError} See {@link solidsForExport}; plus `unsupported-format` for glb and 3mf.
 */
export function exportBodies(bodies, format, options = {}) {
  const info = formatInfo(format)
  if (format === 'glb') {
    throw new ExportError(
      'unsupported-format',
      'glTF is exported from the rendered mesh — use exportGltf in src/render/export.js'
    )
  }
  if (format === '3mf') {
    throw new ExportError('unsupported-format', '3MF is compressed, so it is written asynchronously — use exportThreeMf')
  }
  // T-junction repair before serializing, not after: the serializer's own pass is the
  // thing that misses these (`TODO/io-004`, and `src/core/kernel/watertight.js` for why),
  // and by the time it has written bytes there is no topology left to repair. glTF does
  // NOT come through here — it is serialized from the render mesh in
  // `src/render/export.js`, which has the same T-junctions and worse; that is measured
  // and filed as `TODO/io-005`, not silently folded in.
  const solids = solidsForExport(bodies).map((entry) => makeWatertight(entry.solid))

  const chunks =
    format === 'stl'
      ? stlSerializer.serialize({ binary: options.ascii !== true }, ...solids)
      : objSerializer.serialize({ triangulate: true }, ...solids)
  const bytes = toBytes(chunks)

  const triangleCount = countWrittenTriangles(bytes, format, options.ascii === true)
  if (triangleCount === 0) {
    throw new ExportError('empty-geometry', 'Cannot export: the result has no triangles, so the file would be empty')
  }
  return { bytes, filename: exportFilename(bodies, format), mimeType: info.mimeType, triangleCount }
}

/**
 * Serialize bodies to one 3MF, each colour a part of its own (`TODO/io-066`). Asynchronous, unlike
 * {@link exportBodies}, because the package is compressed (`TODO/io-068`).
 *
 * @param {readonly ExportBody[]} bodies Scoped as for {@link exportBodies}.
 * @returns {Promise<ExportResult>}
 * @throws {ExportError} See {@link coloredSolidsForExport}; plus `empty-geometry`.
 */
export async function exportThreeMf(bodies) {
  const { bytes, triangleCount } = await writeThreeMf(
    coloredSolidsForExport(bodies).map(({ name, parts }) => ({
      name,
      parts: parts.map((part) => ({ ...part, solid: makeWatertight(part.solid) })),
    }))
  )
  if (triangleCount === 0) {
    throw new ExportError('empty-geometry', 'Cannot export: the result has no triangles, so the file would be empty')
  }
  return { bytes, filename: exportFilename(bodies, '3mf'), mimeType: formatInfo('3mf').mimeType, triangleCount }
}

/** `solid JSCAD\n` and `\nendsolid JSCAD\n`: the ASCII STL serializer's frame. */
const ASCII_STL_FRAME_BYTES = 'solid JSCAD\n'.length + '\nendsolid JSCAD\n'.length
/**
 * One ASCII facet's fixed text: `facet normal `, `\nouter loop\n`, three `vertex ` with the two breaks
 * between them, and `\nendloop\nendfacet` — everything but the four number triples.
 */
const ASCII_STL_FACET_FIXED_BYTES = 'facet normal '.length + '\nouter loop\n'.length + 3 * 'vertex '.length + 2 + '\nendloop\nendfacet'.length
/** Polygons formatted for the average facet length; the rest are counted, not formatted. */
const ASCII_SAMPLE_POLYGONS = 2000

/** @param {ArrayLike<number>} vector `x y z`, as the serializer writes it. */
const tripleLength = (vector) => `${vector[0]} ${vector[1]} ${vector[2]}`.length

/**
 * About how large the ASCII STL of `bodies` is, without writing it (`TODO/FIND-io-048`): the same
 * `solidsForExport` → `makeWatertight` → snap-and-triangulate the file goes through, every triangle
 * counted, and an evenly
 * spaced sample of polygons formatted exactly as `@jscad/stl-serializer` formats them (its own facet
 * normal, `poly3.plane`) for the average facet length. Under the sample size it is exact.
 *
 * @param {readonly ExportBody[]} bodies
 * @returns {{ bytes: number, triangles: number }}
 * @throws {ExportError} What {@link exportBodies} would throw for the same bodies.
 */
export function estimateAsciiStl(bodies) {
  // The serializer snaps and triangulates before it writes (`@jscad/stl-serializer`'s `generalize`),
  // which shortens most numbers: measure what it would write, not the repaired solid.
  // The typings describe `modifiers.generalize` as its module; at run time it is the function the
  // serializer calls.
  const generalize = /** @type {(options: object, solid: Geom3) => Geom3} */ (/** @type {any} */ (modeling.modifiers).generalize)
  const lists = solidsForExport(bodies).map((entry) =>
    modeling.geometries.geom3.toPolygons(generalize({ snap: true, triangulate: true }, makeWatertight(entry.solid)))
  )
  const polygonCount = lists.reduce((sum, list) => sum + list.length, 0)
  const step = Math.max(1, Math.ceil(polygonCount / ASCII_SAMPLE_POLYGONS))
  let triangles = 0
  let sampledTriangles = 0
  let sampledBytes = 0
  let index = 0
  for (const list of lists) {
    for (const polygon of list) {
      const count = Math.max(0, polygon.vertices.length - 2)
      triangles += count
      if (count > 0 && (index % step === 0 || sampledTriangles === 0)) {
        const normal = tripleLength(modeling.geometries.poly3.plane(polygon))
        const first = tripleLength(polygon.vertices[0])
        for (let i = 0; i < count; i += 1) {
          sampledBytes += ASCII_STL_FACET_FIXED_BYTES + normal + first + tripleLength(polygon.vertices[i + 1]) + tripleLength(polygon.vertices[i + 2])
        }
        sampledTriangles += count
      }
      index += 1
    }
  }
  if (triangles === 0) {
    throw new ExportError('empty-geometry', 'Cannot export: the result has no triangles, so the file would be empty')
  }
  // Facets are joined by one line break each.
  return { bytes: ASCII_STL_FRAME_BYTES + Math.round((sampledBytes / sampledTriangles) * triangles) + (triangles - 1), triangles }
}
