// SPDX-License-Identifier: AGPL-3.0-or-later
// `thread.hole` (TODO/core-074): the internal-thread cutter — the same thread as `thread.rod`
// with the same params, grown by `clearanceMm` (the one place the clearance is applied). Its
// fit proof against the rod, a subtract from a block through the export path, a save and
// reload, and core-064's rule (a Subtract with the cutter's part leaves the cutter in place).
import { describe, expect, it, vi } from 'vitest'
import modeling from '@jscad/modeling'

import { consumesOf, keepsToolBody } from '../../booleanConsumes.js'
import { createDocument } from '../../document.js'
import { parseProject, serializeProject } from '../../project.js'
import { DEFAULT_CLEARANCE_MM, threadDimensions } from '../../thread/profile.js'
import { exportSolidsOf, isGroup, volumeOf } from '../group.js'
import { evaluateOp, expand } from '../index.js'
import { drillPartsOf } from '../registry.js'
import { makeWatertight, openEdgesOf } from '../watertight.js'

// Booleans on twisted meshes: slow-but-correct under full-suite load (TODO/testing-004).
vi.setConfig({ testTimeout: 60_000 })

const { booleans, measurements, transforms } = modeling

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */

const LOCAL = Object.freeze({ origin: 'local' })

/** M6 × 1, coarse enough for booleans to be quick. */
const FIT = Object.freeze({ size: 'm6', lengthMm: 6, segmentsPerTurn: 24 })

/**
 * @param {string} op
 * @param {Record<string, unknown>} params
 * @param {string} part
 * @returns {Geom3}
 */
function partOf(op, params, part) {
  const value = evaluateOp(op, params)
  if (!isGroup(value)) throw new Error('expected a Group')
  expect(Object.keys(value.parts)).toEqual([part])
  return /** @type {Geom3} */ (value.parts[part])
}

/** @param {unknown} value */
function exportedOpenEdges(value) {
  let open = 0
  for (const { solid } of exportSolidsOf(/** @type {any} */ (value))) open += openEdgesOf(makeWatertight(solid)).openEdges
  return open
}

describe('thread.hole — the cutter', () => {
  it('expands to one named profile.thread record on the internal side, with the same params as the rod', () => {
    const params = { size: 'm6', lengthMm: 10, clearanceMm: 0.3 }
    const [hole] = expand('thread.hole', params)
    const [rod] = expand('thread.rod', params)
    expect(hole).toMatchObject({ id: 'hole', op: 'profile.thread', name: 'hole' })
    expect(hole.params).toEqual({ ...rod.params, side: 'internal' })
  })

  it('applies the clearance to the internal side only: the rod is the same at any clearance', () => {
    const rodA = partOf('thread.rod', { ...FIT, clearanceMm: 0 }, 'rod')
    const rodB = partOf('thread.rod', { ...FIT, clearanceMm: 0.4 }, 'rod')
    expect(measurements.measureVolume(rodB)).toBe(measurements.measureVolume(rodA))
    const tight = measurements.measureVolume(partOf('thread.hole', { ...FIT, clearanceMm: 0 }, 'hole'))
    const loose = measurements.measureVolume(partOf('thread.hole', { ...FIT, clearanceMm: 0.4 }, 'hole'))
    expect(loose).toBeGreaterThan(tight)
    expect(tight).toBeCloseTo(measurements.measureVolume(rodA), 9)
  })

  it('reaches major + clearance and minor + clearance', () => {
    const hole = partOf('thread.hole', { ...FIT, clearanceMm: 0.25 }, 'hole')
    const [min, max] = measurements.measureBoundingBox(hole)
    expect(max[0]).toBeCloseTo(3.25, 9)
    expect(max[2] - min[2]).toBeCloseTo(6, 9)
  })
})

describe('fit proof: a rod against the hole made from the same params', () => {
  // What is asserted, exactly. The hole is 2 pitches longer than the rod and centred on it, so
  // its thread is in phase with the rod's (the section repeats every pitch) and its end faces
  // are clear of the rod's. Then:
  // - at the default clearance, the rod minus the hole is ≈ 0 — the rod has no material outside
  //   the cutter, so it does not interfere with what a subtract of that cutter leaves standing;
  // - the same rod shifted half a pitch along Z (the control) has a large part of its thread
  //   outside the cutter — so the assertion above has teeth;
  // - at zero clearance the rod and the cutter intersect in the whole rod (the thread overlaps
  //   completely), and the cutter minus the rod is ≈ 0;
  // - at the default clearance, the cutter minus the rod is a real gap.
  const rod = partOf('thread.rod', FIT, 'rod')
  const rodVolume = measurements.measureVolume(rod)
  const dims = threadDimensions({ majorDiameterMm: 6, pitchMm: 1, lengthMm: 6 })
  const toothVolume = rodVolume - Math.PI * (dims.minorDiameterMm / 2) ** 2 * 6

  it(`default clearance (${DEFAULT_CLEARANCE_MM} mm): rod − hole ≈ 0, and there is a real gap`, () => {
    const hole = partOf('thread.hole', { ...FIT, lengthMm: 8 }, 'hole')
    expect(measurements.measureVolume(booleans.subtract(rod, hole))).toBeLessThan(1e-3 * rodVolume)
    // The hole's 2 mm beyond the rod's ends is not gap: its section is the same all the way
    // along (no chamfer), so that is 2/8 of its volume.
    const gap = measurements.measureVolume(booleans.subtract(hole, rod)) - (measurements.measureVolume(hole) * 2) / 8
    expect(gap).toBeGreaterThan(0.1 * toothVolume)
  })

  it('control: the rod half a pitch out of phase interferes with the hole by a large part of its thread', () => {
    const hole = partOf('thread.hole', { ...FIT, lengthMm: 8 }, 'hole')
    const shifted = transforms.translate([0, 0, 0.5], rod)
    expect(measurements.measureVolume(booleans.subtract(shifted, hole))).toBeGreaterThan(0.25 * toothVolume)
  })

  it('zero clearance: the rod and the hole overlap in the whole rod', () => {
    const hole = partOf('thread.hole', { ...FIT, lengthMm: 8, clearanceMm: 0 }, 'hole')
    expect(Math.abs(measurements.measureVolume(booleans.intersect(rod, hole)) / rodVolume - 1)).toBeLessThan(1e-3)
  })
})

// The thread solids are closed (every swept setting: 7 704 rod/hole/nut builds, every table size
// and option). A user's **Subtract** of one from a block is `@jscad/modeling`'s BSP boolean, which
// re-splits the block's caps by the cutter's thin triangles and now and then gets a cap fragment
// wrong: measured 2026-11-28, 21 of 80 swept block-minus-thread settings (M4-M20, every profile
// and hand, rod and hole, block 2d + 4 square and L − 2 tall) exported 3-94 open edges, e.g. an M6
// ISO right-hand hole 12 mm long through a 16 × 16 × 10 block (9). Since core-091 (2026-11-29) the
// export's repair closes them (watertight.js's closeLeftoverLoops): every one of the 80, and the
// three cuts the app's own parts met, reads 0 open edges with its box unchanged. Those cases are
// `../watertightThreadCut.spec.js`, the whole sweep `bench/thread-cut-sweep.mjs`. What it leaves:
// at a reader's coarser weld (1 µm, 10 µm) some cuts still fold a few sides, most of them never
// open in the file. The settings below are the ones this spec has always run.
describe('subtract from a block, through the export path', () => {
  /**
   * @param {string} op
   * @param {Record<string, unknown>} params
   */
  function blockMinus(op, params) {
    const document = createDocument()
    document.append({ id: 'block-1', op: 'primitive.cuboid', name: 'Block 1', params: { size: [14, 14, 8] } }, LOCAL)
    document.append({ id: 'tool-1', op, name: 'Thread 1', params }, LOCAL)
    document.append(
      { id: 'cut-1', op: 'boolean.subtract', name: 'Subtract 1', target: 'block-1', operands: ['tool-1'], consumes: ['block-1', 'tool-1'] },
      LOCAL,
    )
    return document
  }

  for (const [op, params] of /** @type {const} */ ([
    ['thread.hole', { size: 'm6', lengthMm: 10 }],
    ['thread.hole', { size: 'm6', lengthMm: 10, chamferMm: 0.5, profile: 'acme', hand: 'left' }],
    ['thread.rod', { size: 'm6', lengthMm: 10 }],
  ])) {
    it(`a block minus ${op} ${JSON.stringify(params)} is closed as exported, and lost the cutter’s volume inside it`, () => {
      const document = blockMinus(op, params)
      const bodies = document.bodies()
      expect(bodies.map((body) => body.id)).toEqual(['cut-1'])
      const cut = bodies[0].geometry
      expect(exportedOpenEdges(cut)).toBe(0)
      const tool = /** @type {Geom3} */ (/** @type {any} */ (evaluateOp(op, params)).parts[op === 'thread.hole' ? 'hole' : 'rod'])
      const inside = measurements.measureVolume(booleans.intersect(tool, modeling.primitives.cuboid({ size: [14, 14, 8] })))
      expect(volumeOf(/** @type {any} */ (cut))).toBeCloseTo(14 * 14 * 8 - inside, 3)
    })
  }

  it('saves and reloads: the thread record and the cut come back the same', () => {
    const document = blockMinus('thread.hole', { size: 'm6', lengthMm: 10, starts: 2 })
    const before = volumeOf(/** @type {any} */ (document.bodies()[0].geometry))
    const text = serializeProject(document)
    expect(text).toContain('"op":"thread.hole"')
    const parsed = parseProject(text)
    const reopened = createDocument()
    reopened.loadEntries(parsed.entries, parsed.rollbackAt, parsed.resolution, parsed)
    const bodies = reopened.bodies()
    expect(bodies.map((body) => body.id)).toEqual(['cut-1'])
    expect(volumeOf(/** @type {any} */ (bodies[0].geometry))).toBeCloseTo(before, 9)
    const record = parsed.entries.map((entry) => /** @type {any} */ (entry).record ?? entry).find((r) => r.id === 'tool-1')
    expect(record?.params).toEqual({ size: 'm6', lengthMm: 10, starts: 2 })
  })
})

describe('one thread.hole taps several bodies (core-064’s rule, re-run)', () => {
  it('declares its cutter as a drill part', () => {
    expect(drillPartsOf('thread.hole')).toEqual(['hole'])
    expect(drillPartsOf('thread.rod')).toEqual([])
    expect(drillPartsOf('thread.nut')).toEqual([])
  })

  /** Two plates stacked on Z and one M6 × 10 cutter through both. */
  function twoPlates() {
    const document = createDocument()
    document.append({ id: 'plate-1', op: 'primitive.cuboid', name: 'Plate 1', params: { size: [14, 14, 3], center: [0, 0, -2.5] } }, LOCAL)
    document.append({ id: 'plate-2', op: 'primitive.cuboid', name: 'Plate 2', params: { size: [14, 14, 3], center: [0, 0, 2.5] } }, LOCAL)
    document.append({ id: 'tap-1', op: 'thread.hole', name: 'Thread hole 1', params: { size: 'm6', lengthMm: 10, segmentsPerTurn: 24 } }, LOCAL)
    return document
  }

  /**
   * What the Operations toolbar writes for "the plate, then the cutter's `hole`, Subtract".
   *
   * @param {ReturnType<typeof createDocument>} document
   * @param {string} plate
   * @param {string} id
   */
  function tap(document, plate, id) {
    const operands = [
      { terminal: plate, ref: plate },
      { terminal: 'tap-1', ref: { id: 'tap-1', pieces: 'hole' } },
    ]
    const consumes = consumesOf(document, 'boolean.subtract', operands)
    document.append({ id, op: 'boolean.subtract', name: document.nextName('Subtract'), target: plate, operands: [operands[1].ref], consumes }, LOCAL)
    return consumes
  }

  it('Subtract with the cutter’s `hole` retires only the plate; the cutter stays, ready for the next plate', () => {
    const document = twoPlates()
    const full = 14 * 14 * 3
    expect(tap(document, 'plate-1', 'cut-1')).toEqual(['plate-1'])
    expect(document.bodies().map((body) => body.id)).toEqual(['plate-2', 'tap-1', 'cut-1'])
    expect(tap(document, 'plate-2', 'cut-2')).toEqual(['plate-2'])
    const bodies = document.bodies()
    expect(bodies.map((body) => body.id)).toEqual(['tap-1', 'cut-1', 'cut-2'])
    for (const body of bodies.filter((b) => b.id !== 'tap-1')) {
      const volume = volumeOf(/** @type {any} */ (body.geometry))
      expect(volume, body.id).toBeLessThan(full - 50)
      expect(exportedOpenEdges(body.geometry), body.id).toBe(0)
    }
  })

  it('the whole cutter (no part named), or the cutter as the base, is used up like any body', () => {
    const document = twoPlates()
    const plate = { terminal: 'plate-1', ref: 'plate-1' }
    const whole = { terminal: 'tap-1', ref: 'tap-1' }
    expect(consumesOf(document, 'boolean.subtract', [plate, whole])).toEqual(['plate-1', 'tap-1'])
    const part = { terminal: 'tap-1', ref: { id: 'tap-1', pieces: 'hole' } }
    expect(keepsToolBody(document, 'boolean.subtract', part, 0)).toBe(false)
    expect(consumesOf(document, 'boolean.union', [plate, part])).toEqual(['plate-1', 'tap-1'])
  })
})
