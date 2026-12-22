// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { createAnalysisMarkerAnnotation, updateAnalysisMarker } from './analysisMarker.js'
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
