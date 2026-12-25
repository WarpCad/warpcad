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

/** The ring's radius on a 768 px wide picture, in picture pixels; wider pictures scale it. */
export const CAPTURE_MARKER_RADIUS_PX = 11

/**
 * `TODO/ai-084`: where the marker falls in a `capture_view` picture. The capture frames its own
 * camera (`frameView`), so the point is projected with the same `worldToScreen` the live marker uses,
 * through an orbit-shaped view of that camera.
 *
 * @param {{ azimuthDeg: number, elevationDeg: number, distanceMm: number, target: { x: number, y: number, z: number } }} framed
 *   The capture's camera, as `frameView` returns it.
 * @param {number} fovDeg Vertical field of view.
 * @param {readonly number[]} pointMm `[x, y, z]`, world millimetres.
 * @param {number} widthPx The picture's width.
 * @param {number} heightPx The picture's height.
 * @returns {{ visible: boolean, x: number, y: number }} Picture pixels, y down; `visible` is false behind the camera.
 */
export function captureMarkerPoint(framed, fovDeg, pointMm, widthPx, heightPx) {
  const orbit = /** @type {any} */ ({ state: framed, fovDeg })
  const out = { x: 0, y: 0, depth: 0, visible: false }
  worldToScreen(orbit, pointMm[0], pointMm[1], pointMm[2], widthPx, heightPx, out)
  return { visible: out.visible, x: out.x, y: out.y }
}

/**
 * Draw the marker into a picture's 2D canvas: a ring in the danger colour and a pill with the label
 * above it, as `AnalysisMarker.vue` shows them on screen. Only plain 2D canvas calls are used
 * (`arc`, `fillRect`, `strokeRect`, `fillText`), because they behave the same in Chromium, Firefox
 * and WebKit, and `roundRect` is not in older WebKit. The label is kept inside the picture.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {{ x: number, y: number }} point Picture pixels.
 * @param {string} label Short text, drawn as given (a card's rounded figure and unit).
 * @param {string} danger CSS colour of the ring, the label's border and its text.
 * @param {number} widthPx The picture's width.
 * @param {number} heightPx The picture's height.
 * @param {string} background CSS colour behind the label (the picture's own ground, so the danger colour reads on it).
 * @returns {void}
 */
export function drawAnalysisMarker(context, point, label, danger, widthPx, heightPx, background) {
  const unit = Math.max(1, widthPx / 768)
  const radius = CAPTURE_MARKER_RADIUS_PX * unit
  context.save()
  context.globalAlpha = 0.25
  context.fillStyle = danger
  context.beginPath()
  context.arc(point.x, point.y, radius, 0, Math.PI * 2)
  context.fill()
  context.globalAlpha = 1
  context.lineWidth = 3 * unit
  context.strokeStyle = danger
  context.beginPath()
  context.arc(point.x, point.y, radius, 0, Math.PI * 2)
  context.stroke()
  if (label !== '') {
    context.font = `600 ${Math.round(14 * unit)}px system-ui, sans-serif`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    const padX = 8 * unit
    const boxWidth = context.measureText(label).width + padX * 2
    const boxHeight = 22 * unit
    const left = Math.min(Math.max(point.x - boxWidth / 2, 2), Math.max(2, widthPx - boxWidth - 2))
    const above = point.y - radius - 4 * unit - boxHeight
    const top = above >= 2 ? above : Math.min(point.y + radius + 4 * unit, Math.max(2, heightPx - boxHeight - 2))
    context.fillStyle = background
    context.fillRect(left, top, boxWidth, boxHeight)
    context.lineWidth = unit
    context.strokeRect(left, top, boxWidth, boxHeight)
    context.fillStyle = danger
    context.fillText(label, left + boxWidth / 2, top + boxHeight / 2)
  }
  context.restore()
}

/**
 * `TODO/ai-087`: the marker's outlines in picture pixels, each point projected as the marker's own
 * point is. A point behind the camera has no place in the picture, so the line stops there and starts
 * again at the next one in front.
 *
 * @param {Parameters<typeof captureMarkerPoint>[0]} framed The capture's camera.
 * @param {number} fovDeg
 * @param {readonly (readonly (readonly number[])[])[]} pathsMm World millimetres.
 * @param {number} widthPx
 * @param {number} heightPx
 * @returns {{ x: number, y: number }[][]} Runs of picture pixels to stroke, each of two or more.
 */
export function captureOutlines(framed, fovDeg, pathsMm, widthPx, heightPx) {
  /** @type {{ x: number, y: number }[][]} */
  const runs = []
  for (const path of pathsMm) {
    /** @type {{ x: number, y: number }[]} */
    let run = []
    for (const point of path) {
      const at = captureMarkerPoint(framed, fovDeg, point, widthPx, heightPx)
      if (at.visible) run.push({ x: at.x, y: at.y })
      else {
        if (run.length > 1) runs.push(run)
        run = []
      }
    }
    if (run.length > 1) runs.push(run)
  }
  return runs
}

/**
 * Stroke the outlines in the danger colour, as the viewport draws a waterline: over the model, 3 px
 * on a 768 px picture. Plain 2D canvas calls, like {@link drawAnalysisMarker}; draw these first, so
 * the ring and label sit on top.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {readonly (readonly { x: number, y: number }[])[]} runs From {@link captureOutlines}.
 * @param {string} danger CSS colour.
 * @param {number} widthPx The picture's width.
 * @returns {void}
 */
export function drawAnalysisOutlines(context, runs, danger, widthPx) {
  if (runs.length === 0) return
  context.save()
  context.lineWidth = 3 * Math.max(1, widthPx / 768)
  context.lineJoin = 'round'
  context.lineCap = 'round'
  context.strokeStyle = danger
  context.beginPath()
  for (const run of runs) {
    context.moveTo(run[0].x, run[0].y)
    for (let index = 1; index < run.length; index += 1) context.lineTo(run[index].x, run[index].y)
  }
  context.stroke()
  context.restore()
}
