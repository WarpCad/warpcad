// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one adapter between the sketch editor and the document (`TODO/sketch-001`).
 *
 * The editor edits a draft (`src/stores/sketchEditor.js`); this is where a session
 * starts and where it ends. **Done** turns the draft into exactly one document change:
 *
 * - a brand-new sketch → one `primitive.sketch` creation record, appended like any
 *   dropped primitive, and then selected;
 * - an existing sketch → one in-place revision of its creation record's `slices` and
 *   `extrusion`, through `useParamCommands`' replace path (`TODO/data-007`), so every
 *   later record — a move, a turn, a fillet — re-folds against the new solid and the pose
 *   survives. One editing session, one Undo step, either way.
 *
 * A reference photo added during the session (`TODO/sketch-003`) is an `asset.image` record
 * the slices name by id. Done appends it **in the same step** — before the new sketch, or
 * inside the edit's revision — so Undo takes both back together.
 *
 * **Cancel** changes nothing at all: for a new sketch that means no body is ever created.
 *
 * @module composables/useSketchEditorCommands
 */

import { toRaw } from 'vue'

import { frameAtOrigin, sketchFrameOf } from '../core/kernel/sketchFrame.js'
import { canEditParams, currentParamsOf } from '../core/paramEdit.js'
import { emptySketchParams } from '../sketch/profile.js'
import { useDocumentStore } from '../stores/document.js'
import { useSelectionStore } from '../stores/selection.js'
import { useSketchEditorStore } from '../stores/sketchEditor.js'
import { useParamCommands } from './useParamCommands.js'

export const SKETCH_OP = 'primitive.sketch'

/**
 * @returns {{
 *   openNew: (originMm: [number, number, number]) => void,
 *   canEdit: (bodyId: string) => { editable: boolean, reason: string },
 *   openEdit: (bodyId: string) => boolean,
 *   done: () => boolean,
 *   cancel: () => void,
 * }}
 */
export function useSketchEditorCommands() {
  const documentStore = useDocumentStore()
  const selection = useSelectionStore()
  const editor = useSketchEditorStore()
  const paramCommands = useParamCommands()

  /**
   * The body on screen that a sketch is in: itself, or the one a Subtract or a Union made with it
   * (`TODO/FIND-ai-086`), since a used sketch is no body a person can select.
   *
   * @param {string} id
   * @returns {string}
   */
  function bodyShowing(id) {
    const raw = toRaw(documentStore.raw)
    return raw.rootOf(raw.currentIdOf(id) ?? id) ?? id
  }

  /** @param {string} bodyId */
  function canEdit(bodyId) {
    const raw = toRaw(documentStore.raw)
    const root = raw.recordOf(bodyId)
    if (root?.op !== SKETCH_OP) return { editable: false, reason: 'Not a sketch' }
    const verdict = canEditParams(raw, bodyId)
    if (!verdict.editable) {
      return { editable: false, reason: `This sketch can't be rebuilt from its outlines — it is a ${verdict.blockedBy}` }
    }
    return { editable: true, reason: '' }
  }

  return {
    openNew(originMm) {
      // A sketch and a body selection are different modes of attention: entering with a
      // body selected would leave its gizmo floating over the drawing plane.
      selection.clear()
      editor.open({ bodyId: null, params: emptySketchParams(), frame: frameAtOrigin(originMm), originMm })
    },

    canEdit,

    openEdit(bodyId) {
      if (!canEdit(bodyId).editable) return false
      const raw = toRaw(documentStore.raw)
      const params = currentParamsOf(raw, bodyId)
      editor.open({ bodyId, params: /** @type {any} */ (params), frame: sketchFrameOf(raw.builtLineageOf(bodyId)) })
      selection.clear()
      return true
    },

    done() {
      if (!editor.active || editor.doneProblem) return false
      const draft = JSON.parse(JSON.stringify(toRaw(editor.draft)))
      try {
        if (editor.bodyId === null) {
          const raw = toRaw(documentStore.raw)
          const record = {
            id: raw.nextId('sketch'),
            op: SKETCH_OP,
            name: raw.nextName('Sketch'),
            params: { center: [...editor.originMm], slices: draft.slices, extrusion: draft.extrusion },
          }
          // May throw: the document's trial fold refuses a sketch the kernel can't build.
          // The session's photos go in first, in the same step (`TODO/sketch-003`): one
          // editing session stays one Undo, and the sketch never names a photo the log lacks.
          const assets = editor.assetsToCommit()
          documentStore.appendAll([...assets, record], { origin: 'local', label: `Place ${record.name}` })
          editor.close()
          selection.select(record.id)
          return true
        }
        const id = editor.bodyId
        if (editor.changed) {
          paramCommands.setParams(id, { slices: draft.slices, extrusion: draft.extrusion }, { append: editor.assetsToCommit() })
        }
        editor.close()
        selection.select(bodyShowing(id))
        return true
      } catch (error) {
        // Nothing was committed — `append` and `revise` are atomic. Say why, and stay open.
        editor.commitError = error instanceof Error ? error.message : String(error)
        return false
      }
    },

    cancel() {
      // An edit cancelled hands the selection back to the body it started from, so the
      // user is exactly where they were before Edit sketch; a new sketch leaves nothing.
      const id = editor.bodyId
      editor.close()
      if (id !== null) selection.select(bodyShowing(id))
    },
  }
}
