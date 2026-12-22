// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a strength check's marker sits on screen (`TODO/ui-205`): the critical point's world
 * millimetres, projected with the same camera the frame was rendered with (`annotate.js`'s
 * `worldToScreen`), written into an annotation the marker component draws. Framework-free and
 * allocation-free per frame, like the other overlay syncs; the marker never takes a pointer event.
 *
 * @module render/analysisMarker
 */

import { worldToScreen } from './annotate.js'

/**
 * @typedef {object} AnalysisMarkerAnnotation
 * @property {boolean} visible False with no marker, or when the point is behind the camera.
 * @property {number} x Screen x, CSS px in the viewport's frame.
 * @property {number} y Screen y.
 */

/** @returns {AnalysisMarkerAnnotation} */
export function createAnalysisMarkerAnnotation() {
  return { visible: false, x: 0, y: 0 }
}

const scratch = { x: 0, y: 0, depth: 0, visible: false }

/**
 * @param {import('./camera.js').OrbitCamera} orbit
 * @param {readonly number[] | null} pointMm `[x, y, z]` in world millimetres, or `null` for no marker.
 * @param {number} widthPx
 * @param {number} heightPx
 * @param {AnalysisMarkerAnnotation} out Mutated in place, and only when something changed.
 * @returns {AnalysisMarkerAnnotation} `out`.
 */
export function updateAnalysisMarker(orbit, pointMm, widthPx, heightPx, out) {
  if (pointMm === null) {
    if (out.visible) out.visible = false
    return out
  }
  worldToScreen(orbit, pointMm[0], pointMm[1], pointMm[2], widthPx, heightPx, scratch)
  const x = Math.round(scratch.x * 10) / 10
  const y = Math.round(scratch.y * 10) / 10
  if (out.visible !== scratch.visible) out.visible = scratch.visible
  if (out.x !== x) out.x = x
  if (out.y !== y) out.y = y
  return out
}
