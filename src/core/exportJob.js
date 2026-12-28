// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The export job, as one pure function (`TODO/perf-001`).
 *
 * This is what actually runs inside the export worker (`src/core/export.worker.js`),
 * kept in its own module so it can be unit-tested — and run as a fallback — with no
 * `Worker` involved at all. It takes packed geometry and gives back either finished
 * file bytes or prepared solids, and it never touches the DOM, a store or three.js.
 *
 * ## Why the split between `bytes` and `solids`
 *
 * STL, OBJ and 3MF are serialized kernel-side (`src/core/export.js`), so the worker can do
 * the whole job and return the file. glTF is serialized by three.js's `GLTFExporter`
 * over a `BufferGeometry` (`src/render/export.js`, and
 * `docs/decisions/persistence-export.md` sub-decision 4 for why there is no kernel-side
 * glTF serializer to use instead). Rather than drag three.js into the worker for the
 * one format, the worker does the expensive, kernel-shaped half of glTF's work too —
 * combining each body and repairing it, which `TODO/perf-001` measured at ~48 of the
 * ~54 ms a 24-body `.glb` costs — and hands the repaired solids back for the main
 * thread to mesh and serialize, which is the remaining ~5 ms.
 *
 * The important property either way: **the same `solidsForExport` and the same
 * `makeWatertight` run**, here as on the main thread. There is no second
 * implementation to drift, which is the failure `io-004` and `io-005` were both about.
 *
 * ## Exporting at another resolution (`TODO/core-035`)
 *
 * The Export popover can ask for a finer (or coarser) resolution than the design's, for
 * this file only. Packed bodies are already faceted at the design resolution, so such a
 * job carries the document's **records** instead ({@link refoldRequestOf}): the log, the
 * rollback marker, suppression and the scope's body ids. The job folds them itself, with
 * the same framework-free `createDocument` the app uses, at the export resolution — and
 * then runs the unchanged `solidsForExport` → `makeWatertight` → serialize path. So the
 * Print-resolution re-fold, the most expensive fold a user can ask for, happens here, in
 * the export worker, never on the main thread; and the design itself is never touched,
 * because the worker has only a copy of its records.
 *
 * @module core/exportJob
 */

import { createDocument } from './document.js'
import { EXPORT_FORMATS, ExportError, estimateAsciiStl, exportBodies, exportFilename, exportThreeMf, resolveExportScope, slugifyName, solidsForExport } from './export.js'
import { resolutionLabel } from './kernel/tessellation.js'
import { makeWatertight } from './kernel/watertight.js'
import { packSolids, unpackBodies } from './kernel/transport.js'
import { exportPrintPieces } from './printPrep.js'
import { userReason } from './userReason.js'
import { createZip } from './zip.js'

/** @typedef {import('./kernel/transport.js').PackedBody} PackedBody */
/** @typedef {import('./export.js').ExportFormat} ExportFormat */

/**
 * Everything a job needs to fold the document again at another resolution — plain,
 * structured-cloneable data, never geometry.
 *
 * @typedef {object} RefoldRequest
 * @property {{ record: import('./kernel/registry.js').OpRecord, origin: string, suppressed?: boolean, leftBroken?: boolean }[]} entries
 *   `leftBroken` (`TODO/ui-052`, `TODO/core-053`) travels with the row: the worker's fold skips a
 *   row the user chose to leave broken instead of failing the whole export on it.
 * @property {string[]} [mayFail] `TODO/core-204`: the rows the open project already can't build. Any
 *   other row that fails at this resolution refuses the export, so a file never silently misses a
 *   step the model on screen has.
 * @property {import('./userPart.js').UserPartDefinition[]} [userParts] The project's user-part
 *   definitions (`TODO/core-037`): the worker folds against its own registry, which has
 *   never seen them, so they travel with the records.
 * @property {number | null} rollbackAt
 * @property {string} resolution The export resolution.
 * @property {string[]} ids The selected body ids, or `[]` for the whole scene — resolved
 *   against the re-folded bodies by the same `resolveExportScope` the dialog uses.
 */

/**
 * @typedef {object} ExportJobRequest
 * @property {ExportFormat} format
 * @property {PackedBody[]} bodies The design's evaluated bodies. Ignored when `refold`
 *   is given.
 * @property {RefoldRequest} [refold] Export at another resolution: fold these records
 *   here instead (`TODO/core-035`).
 * @property {boolean} [ascii] An STL as text (`TODO/io-040`, the gist's extra files).
 */

/**
 * The records an export at `resolution` needs, copied out of `document` — so nothing the
 * job does can reach back into it.
 *
 * @param {Pick<import('./document.js').WarpDocument, 'entries' | 'rollbackAt'> & Partial<Pick<import('./document.js').WarpDocument, 'userParts' | 'brokenSteps'>>} document
 * @param {string} resolution
 * @param {readonly string[]} ids Selected body ids, `[]` for the whole scene.
 * @returns {RefoldRequest}
 */
export function refoldRequestOf(document, resolution, ids) {
  const mayFail = (document.brokenSteps?.() ?? []).map((step) => step.id).filter((id) => id !== '')
  return {
    // A JSON round trip rather than a reference: the records may be reactive proxies on
    // the main thread, and the request must be plain data to cross `postMessage`.
    entries: JSON.parse(
      JSON.stringify(
        document.entries.map((entry) => ({
          record: entry.record,
          origin: entry.origin,
          ...(entry.suppressed === true ? { suppressed: true } : {}),
          ...(entry.leftBroken === true ? { leftBroken: true } : {}),
        }))
      )
    ),
    // `TODO/core-037`: the worker's registry has never seen this project's user parts.
    userParts: JSON.parse(JSON.stringify(document.userParts?.() ?? [])),
    ...(mayFail.length > 0 ? { mayFail } : {}),
    rollbackAt: document.rollbackAt(),
    resolution,
    ids: [...ids],
  }
}

/**
 * Fold a {@link RefoldRequest} and pick the scope's bodies out of it.
 *
 * @param {RefoldRequest} refold
 * @returns {import('./export.js').ExportBody[]}
 * @throws {ExportError} `evaluation-failed` if the log does not fold at that resolution
 *   (a fillet that fitted a coarse rim may not fit a fine one), or `stale-selection`.
 */
function bodiesAtResolution(refold) {
  const document = createDocument({ resolution: refold.resolution, foldCache: null, restorableSteps: 0 })
  try {
    document.loadEntries(refold.entries, refold.rollbackAt, refold.resolution, {
      userParts: refold.userParts ?? [],
      mayFail: new Set(refold.mayFail ?? []),
    })
  } catch (error) {
    throw new ExportError(
      'evaluation-failed',
      `The design could not be re-evaluated at ${resolutionLabel(refold.resolution)} resolution: ` +
        `${userReason(error)}`
    )
  }
  return resolveExportScope(document.bodies(), refold.ids).bodies
}

/**
 * Either a finished file (STL, OBJ) or the prepared solids a `.glb` still needs meshing
 * from, plus the filename and mime type in both cases so the caller never re-derives
 * them.
 *
 * @typedef {object} ExportJobResult
 * @property {'bytes' | 'solids'} kind
 * @property {string} filename
 * @property {string} mimeType
 * @property {Uint8Array} [bytes] `kind: 'bytes'` only.
 * @property {number} [triangleCount] `kind: 'bytes'` only.
 * @property {{ name: string, polygons: import('./kernel/transport.js').PackedSolid }[]} [solids] `kind: 'solids'` only.
 */

/**
 * Run an export end to end from packed geometry.
 *
 * @param {ExportJobRequest} request
 * @returns {Promise<ExportJobResult>} A promise for every format: a 3MF is compressed (`TODO/io-068`).
 * @throws {ExportError} Exactly what the synchronous path throws — `nothing-to-export`,
 *   `evaluation-failed`, `empty-geometry`.
 */
export async function runExportJob({ format, bodies: packed, refold, ascii }) {
  const bodies = refold ? bodiesAtResolution(refold) : unpackBodies(packed)
  if (format === 'glb') {
    // Validate and prepare here; `src/render/export.js` meshes and serializes.
    const prepared = solidsForExport(bodies).map(({ name, solid }) => ({ name, solid: makeWatertight(solid) }))
    return {
      kind: 'solids',
      filename: exportFilename(bodies, 'glb'),
      mimeType: EXPORT_FORMATS.glb.mimeType,
      solids: packSolids(prepared),
    }
  }
  const result = format === '3mf' ? await exportThreeMf(bodies) : exportBodies(bodies, format, { ascii: ascii === true })
  return {
    kind: 'bytes',
    filename: result.filename,
    mimeType: result.mimeType,
    bytes: result.bytes,
    triangleCount: result.triangleCount,
  }
}

/**
 * @typedef {object} PrintPiecesJobResult
 * @property {'zip'} kind
 * @property {string} filename
 * @property {string} mimeType
 * @property {Uint8Array} bytes
 * @property {import('./printPrep.js').PrintPieceFile[]} files
 * @property {string} heuristic
 */

/**
 * Export → Print pieces (`TODO/io-007`) from packed geometry: one STL per top-level part,
 * laid flat, zipped. The same `exportPrintPieces` the main-thread fallback runs.
 *
 * @param {{ bodies: PackedBody[], refold?: RefoldRequest }} request `refold`: cut the pieces
 *   from a re-fold at another resolution instead (`TODO/ui-166`).
 * @returns {PrintPiecesJobResult}
 * @throws {ExportError} `nothing-to-export`, `evaluation-failed`, `empty-geometry` or
 *   `not-watertight`.
 */
export function runPrintPiecesJob({ bodies: packed, refold }) {
  const result = exportPrintPieces(refold ? bodiesAtResolution(refold) : unpackBodies(packed))
  return { kind: 'zip', ...result }
}

/** The longest file-name stem inside a zip: body names arrive from links and files. */
const MAX_STEM_LENGTH = 80

/**
 * @param {string} name Untrusted.
 * @returns {string} A slug short enough to unpack anywhere.
 */
function fileStem(name) {
  return slugifyName(slugifyName(name).slice(0, MAX_STEM_LENGTH))
}

/**
 * The name of the one-STL-per-part zip: `<project>-stl.zip`.
 *
 * @param {string} projectName Untrusted.
 * @returns {string}
 */
export function partsZipName(projectName) {
  return `${fileStem(projectName.trim() === '' ? 'warpcad' : projectName)}-stl.zip`
}

/**
 * @typedef {object} PartsJobResult
 * @property {'zip'} kind
 * @property {string} filename
 * @property {string} mimeType
 * @property {Uint8Array} bytes
 * @property {{ filename: string, bodyName: string, triangleCount: number }[]} files In zip order.
 * @property {number} triangleCount Of all the files together.
 */

/**
 * One binary STL per body, as it stands in the model, in a zip (`TODO/ui-166`). A `refold` is
 * folded **once** for all of them. All or nothing: a body that cannot be exported refuses the
 * whole zip, by name, as the one-file export does.
 *
 * @param {{ bodies: PackedBody[], refold?: RefoldRequest, zipStem: string }} request
 *   `zipStem`: the project's name, untrusted.
 * @returns {PartsJobResult}
 * @throws {ExportError} `nothing-to-export`, `evaluation-failed` or `empty-geometry`.
 */
export function runPartsJob({ bodies: packed, refold, zipStem }) {
  const bodies = refold ? bodiesAtResolution(refold) : unpackBodies(packed)
  if (bodies.length === 0) {
    throw new ExportError('nothing-to-export', 'Nothing to export — no part is chosen')
  }
  const used = new Set()
  const written = bodies.map((body) => {
    const result = exportBodies([body], 'stl')
    const stem = fileStem(body.name)
    let filename = `${stem}.stl`
    for (let n = 2; used.has(filename); n += 1) filename = `${stem}-${n}.stl`
    used.add(filename)
    return { filename, bodyName: body.name, bytes: result.bytes, triangleCount: result.triangleCount }
  })
  return {
    kind: 'zip',
    filename: partsZipName(zipStem),
    mimeType: 'application/zip',
    bytes: createZip(written.map((file) => ({ name: file.filename, bytes: file.bytes }))),
    files: written.map(({ bytes: _bytes, ...file }) => file),
    triangleCount: written.reduce((sum, file) => sum + file.triangleCount, 0),
  }
}

/**
 * Flatten a thrown error into something `postMessage` can carry, keeping the `code` and
 * `bodyName` the popover branches on.
 *
 * @param {unknown} error
 * @returns {{ code: string | null, message: string, bodyName: string | undefined }}
 */
export function packError(error) {
  if (error instanceof ExportError) {
    return { code: error.code, message: error.message, bodyName: error.bodyName }
  }
  return { code: null, message: error instanceof Error ? error.message : String(error), bodyName: undefined }
}

/**
 * The inverse of {@link packError}: an `ExportError` again when it was one, so a
 * refusal that crossed the worker boundary is indistinguishable from one that did not.
 *
 * @param {{ code: string | null, message: string, bodyName?: string }} packedError
 * @returns {Error}
 */
export function unpackError(packedError) {
  if (packedError.code === null) return new Error(packedError.message)
  return new ExportError(
    /** @type {any} */ (packedError.code),
    packedError.message,
    packedError.bodyName
  )
}

/**
 * One gist STL file as {@link runGistStlJob} answers it: built (`text`, its exact `bytes`), measured
 * (`bytes` estimated, no `text`), or not buildable, with the reason.
 *
 * @typedef {{ name: string, ok: true, bytes: number, triangles: number, text?: string } | { name: string, ok: false, reason: string }} GistStlFile
 */

/**
 * The gist's ASCII STL files (`TODO/FIND-io-048`), built or measured in one job: each `group` is a
 * file name and the body ids it holds (`[]` = every body). A `refold` folds the records **once** at
 * the chosen quality for every file, here in the export worker, never on the main thread. `measure`
 * writes no text and returns each file's estimated size ({@link estimateAsciiStl}), for the Quality
 * picker's estimates and the refusal before the tap.
 *
 * Never throws: a group whose bodies are gone, or that has no solid, fails alone and is named; a
 * re-fold that cannot fold fails every group with its reason.
 *
 * @param {{ bodies: PackedBody[], refold?: RefoldRequest, groups: readonly { name: string, ids: readonly string[] }[], measure?: boolean }} request
 * @returns {{ kind: 'gist-stl', files: GistStlFile[] }}
 */
export function runGistStlJob({ bodies: packed, refold, groups, measure }) {
  const reasonOf = (/** @type {unknown} */ error) => (error instanceof Error ? error.message : String(error))
  /** @type {import('./export.js').ExportBody[]} */
  let bodies
  try {
    bodies = refold ? bodiesAtResolution(refold) : unpackBodies(packed)
  } catch (error) {
    const reason = reasonOf(error)
    return { kind: 'gist-stl', files: groups.map((group) => ({ name: group.name, ok: false, reason })) }
  }
  const files = groups.map((group) => {
    const here = group.ids.length === 0 ? bodies : bodies.filter((body) => group.ids.includes(body.id))
    if (here.length === 0) return { name: group.name, ok: /** @type {const} */ (false), reason: 'its bodies are no longer in the scene' }
    try {
      if (measure === true) return { name: group.name, ok: /** @type {const} */ (true), ...estimateAsciiStl(here) }
      const result = exportBodies(here, 'stl', { ascii: true })
      return { name: group.name, ok: /** @type {const} */ (true), text: new TextDecoder().decode(result.bytes), bytes: result.bytes.byteLength, triangles: result.triangleCount }
    } catch (error) {
      return { name: group.name, ok: /** @type {const} */ (false), reason: reasonOf(error) }
    }
  })
  return { kind: 'gist-stl', files }
}
