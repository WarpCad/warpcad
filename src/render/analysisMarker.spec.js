// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { captureMarkerPoint, captureOutlines, createAnalysisMarkerAnnotation, drawAnalysisMarker, drawAnalysisOutlines, updateAnalysisMarker } from './analysisMarker.js'
import { createOrbitCamera } from './camera.js'

describe('updateAnalysisMarker', () => {
  it('puts the camera target at the centre of the viewport', () => {
    const orbit = createOrbitCamera({ target: { x: 10, y: 0, z: 3 } })
    const out = updateAnalysisMarker(orbit, [10, 0, 3], 800, 600, createAnalysisMarkerAnnotation())
    expect(out.visible).toBe(true)
    expect(out.x).toBeCloseTo(400, 0)
    expect(out.y).toBeCloseTo(300, 0)
  })

  it('moves with the camera and hides with no point', () => {
    const orbit = createOrbitCamera()
    const out = createAnalysisMarkerAnnotation()
    updateAnalysisMarker(orbit, [30, 0, 3], 800, 600, out)
    const first = out.x
    orbit.state.azimuthDeg += 40
    updateAnalysisMarker(orbit, [30, 0, 3], 800, 600, out)
    expect(out.x).not.toBeCloseTo(first, 0)
    updateAnalysisMarker(orbit, null, 800, 600, out)
    expect(out.visible).toBe(false)
  })

  it('is not visible behind the camera', () => {
    const orbit = createOrbitCamera({ distanceMm: 100 })
    const out = updateAnalysisMarker(orbit, [1e6, 1e6, 1e6], 800, 600, createAnalysisMarkerAnnotation())
    expect(out.visible).toBe(false)
  })
})

describe('captureMarkerPoint and drawAnalysisMarker (TODO/ai-084)', () => {
  const framed = { azimuthDeg: 35, elevationDeg: 30, distanceMm: 200, target: { x: 0, y: 0, z: 5 } }

  /** A recording stand-in for a 2D context: the draw-call sequence is what a Node test can see. */
  function recorder() {
    /** @type {any[]} */
    const calls = []
    const state = { fillStyle: '', strokeStyle: '', lineWidth: 0, font: '', textAlign: '', textBaseline: '', globalAlpha: 1 }
    const context = new Proxy(state, {
      get: (target, key) => (key in target ? /** @type {any} */ (target)[key] : (/** @type {any[]} */ ...args) => {
        if (key === 'measureText') return { width: 50 }
        calls.push({ call: String(key), args, strokeStyle: target.strokeStyle, fillStyle: target.fillStyle, alpha: target.globalAlpha })
        return undefined
      }),
      set: (target, key, value) => ((/** @type {any} */ (target)[key] = value), true),
    })
    return { calls, context: /** @type {any} */ (context) }
  }

  it('projects the camera target to the picture centre, with the live marker’s own projection', () => {
    const point = captureMarkerPoint(framed, 45, [0, 0, 5], 768, 576)
    expect(point.visible).toBe(true)
    expect(point.x).toBeCloseTo(384, 3)
    expect(point.y).toBeCloseTo(288, 3)
  })

  it('is not visible behind the camera', () => {
    expect(captureMarkerPoint(framed, 45, [1e6, 1e6, 1e6], 768, 576).visible).toBe(false)
  })

  it('draws a ring in the danger colour centred on the point, and the label in a box above it', () => {
    const { calls, context } = recorder()
    drawAnalysisMarker(context, { x: 300, y: 250 }, '16.3 MPa', '#b3261e', 768, 576, '#101010')
    const arcs = calls.filter((entry) => entry.call === 'arc')
    expect(arcs.length).toBe(2)
    for (const arc of arcs) expect(arc.args.slice(0, 3)).toEqual([300, 250, 11])
    const stroke = calls.find((entry) => entry.call === 'stroke')
    expect(stroke?.strokeStyle).toBe('#b3261e')
    const text = calls.find((entry) => entry.call === 'fillText')
    expect(text?.args[0]).toBe('16.3 MPa')
    expect(text?.args[2]).toBeLessThan(250 - 11)
  })

  it('keeps a label inside the picture, below the ring when there is no room above', () => {
    const { calls, context } = recorder()
    drawAnalysisMarker(context, { x: 2, y: 4 }, '6.2 MPa', '#b3261e', 768, 576, '#101010')
    const text = calls.find((entry) => entry.call === 'fillText')
    expect(text?.args[1]).toBeGreaterThanOrEqual(2)
    expect(text?.args[2]).toBeGreaterThan(4)
  })

  it('draws no label box for an empty label', () => {
    const { calls, context } = recorder()
    drawAnalysisMarker(context, { x: 100, y: 100 }, '', '#b3261e', 768, 576, '#101010')
    expect(calls.some((entry) => entry.call === 'fillText')).toBe(false)
  })

  it('strokes an outline at its projected points, segment by segment', () => {
    const path = [[0, 0, 5], [20, 0, 5], [20, 10, 5]]
    const outlines = captureOutlines(framed, 45, [path], 768, 576)
    const at = path.map((point) => captureMarkerPoint(framed, 45, point, 768, 576))
    const { calls, context } = recorder()
    drawAnalysisOutlines(context, outlines, '#b3261e', 768)
    const drawn = calls.filter((entry) => entry.call === 'moveTo' || entry.call === 'lineTo')
    expect(drawn.map((entry) => entry.call)).toEqual(['moveTo', 'lineTo', 'lineTo'])
    drawn.forEach((entry, index) => {
      expect(entry.args[0]).toBeCloseTo(at[index].x, 6)
      expect(entry.args[1]).toBeCloseTo(at[index].y, 6)
    })
    const stroke = calls.find((entry) => entry.call === 'stroke')
    expect(stroke?.strokeStyle).toBe('#b3261e')
    expect(calls.some((entry) => entry.call === 'fill' || entry.call === 'closePath')).toBe(false)
  })

  it('draws nothing for no outlines and for a single point', () => {
    for (const paths of [[], [[[0, 0, 5]]]]) {
      const { calls, context } = recorder()
      drawAnalysisOutlines(context, captureOutlines(framed, 45, paths, 768, 576), '#b3261e', 768)
      expect(calls.some((entry) => entry.call === 'lineTo')).toBe(false)
    }
  })

  it('breaks the line at a point behind the camera instead of drawing a stray one', () => {
    const behind = [1e6, 1e6, 1e6]
    const path = [[0, 0, 5], [20, 0, 5], behind, [20, 10, 5], [0, 10, 5]]
    const { calls, context } = recorder()
    drawAnalysisOutlines(context, captureOutlines(framed, 45, [path], 768, 576), '#b3261e', 768)
    const drawn = calls.filter((entry) => entry.call === 'moveTo' || entry.call === 'lineTo')
    expect(drawn.map((entry) => entry.call)).toEqual(['moveTo', 'lineTo', 'moveTo', 'lineTo'])
    const gap = captureMarkerPoint(framed, 45, [20, 10, 5], 768, 576)
    expect(drawn[2].args[0]).toBeCloseTo(gap.x, 6)
  })
})
