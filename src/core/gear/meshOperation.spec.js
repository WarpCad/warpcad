// SPDX-License-Identifier: AGPL-3.0-or-later
import modeling from '@jscad/modeling'
import { describe, expect, it } from 'vitest'

import { createDocument } from '../document.js'
import { toGeom3 } from '../kernel/group.js'
import { recordsForDrop } from '../library.js'
import { buildNameIndex, describeRow } from '../timelineLabel.js'
import { rotateRecord } from '../transform.js'
import { centerDistanceMm, meshPhaseDeg } from './mesh.js'
import { MESH_DISABLED_HINT, isGearOp, meshLabel, meshRatioLabel, meshRecord, planMesh, readMeshGear } from './meshOperation.js'

/**
 * The Mesh operation's record builder (`TODO/ui-058`), against a real document and the real
 * kernel: every "it meshes" claim below is checked by intersecting the two built solids, not
 * by trusting the placement arithmetic that produced them.
 */

const { booleans, measurements } = modeling
const LOCAL = { origin: 'local' }
/** Below this the two solids only touch (tessellation slivers), mm³. */
const TOUCHING_MM3 = 0.05

/** @typedef {import('../document.js').WarpDocument} WarpDocument */

/**
 * Drop a Library row at a point, as the viewport does: the recipe record plus its translate.
 *
 * @param {WarpDocument} document
 * @param {string} op
 * @param {{ x: number, y: number }} pointMm
 * @param {Record<string, any>} [overrides]
 * @returns {string} The new body's id.
 */
function place(document, op, pointMm, overrides = {}) {
  const records = recordsForDrop(op, pointMm, document, overrides)
  document.appendAll(records, LOCAL)
  return /** @type {string} */ (records[0].id)
}

/**
 * @param {WarpDocument} document
 * @param {string} rootId
 * @param {string | null} [partName]
 */
function operand(document, rootId, partName = null) {
  const body = document.bodies().find((candidate) => candidate.id === rootId)
  const name = body?.name ?? rootId
  return { rootId, partName, label: partName === null ? name : `${name} › ${partName}` }
}

/**
 * The volume two bodies share, mm³ — their visible solids intersected by the kernel.
 *
 * @param {WarpDocument} document
 * @param {string} a
 * @param {string} b
 */
function overlapMm3(document, a, b) {
  const solid = (/** @type {string} */ id) => toGeom3(/** @type {any} */ (document.bodies().find((body) => body.id === id)).geometry)
  return measurements.measureVolume(booleans.intersect(solid(a), solid(b)))
}

/**
 * Commit the plan the way the popover does: one record, one local undo step.
 *
 * @param {WarpDocument} document
 * @param {ReturnType<typeof planMesh>} plan
 */
function commit(document, plan) {
  const record = meshRecord(document, plan)
  expect(record).not.toBeNull()
  document.appendAll([/** @type {any} */ (record)], { origin: 'local', label: meshLabel(plan) })
  return /** @type {any} */ (record)
}

/**
 * @param {WarpDocument} document
 * @param {string} id
 * @param {string | null} [part]
 */
const frameOf = (document, id, part = null) => {
  const reading = readMeshGear(document, operand(document, id, part))
  if (!reading.ok) throw new Error(reading.message)
  return /** @type {Required<import('./mesh.js').MeshFrame>} */ (reading.gear.frame)
}

/** @param {readonly number[]} a @param {readonly number[]} b */
const planarDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

describe('isGearOp and the disabled hint', () => {
  it('counts every gear.* op as a gear and nothing else', () => {
    expect(isGearOp('gear.spur')).toBe(true)
    expect(isGearOp('gear.pair')).toBe(true)
    expect(isGearOp('gear.bevel')).toBe(true)
    expect(isGearOp('primitive.cuboid')).toBe(false)
    expect(isGearOp(undefined)).toBe(false)
    expect(MESH_DISABLED_HINT).toBe('Select two gears')
  })
})

describe('readMeshGear — where a gear is, from its records', () => {
  it('reads a dropped spur gear: its params, its centre on the axis, flat in XY at phase 0', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'gear.spur', { x: 30, y: -10 })
    const reading = readMeshGear(document, operand(document, id))
    expect(reading.ok).toBe(true)
    if (!reading.ok) return
    expect(reading.gear.kind).toBe('external')
    expect(reading.gear.teeth).toBe(24)
    expect(reading.gear.moduleMm).toBe(2)
    expect(reading.gear.thicknessMm).toBe(8)
    // The bore is not a meshing param: it never reaches mesh.js.
    expect(reading.gear).not.toHaveProperty('boreMm')
    const frame = /** @type {any} */ (reading.gear.frame)
    expect(frame.pitchPlane).toBe('xy')
    expect(frame.phaseDeg).toBeCloseTo(0, 9)
    expect(frame.centerMm[0]).toBeCloseTo(30, 6)
    expect(frame.centerMm[1]).toBeCloseTo(-10, 6)
    expect(frame.centerMm[2]).toBeCloseTo(4, 6)
  })

  it('follows a gizmo turn about the gear’s own axis as a phase', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'gear.spur', { x: 0, y: 0 })
    document.append(rotateRecord(document, id, [0, 0, 30]), LOCAL)
    const frame = frameOf(document, id)
    expect(frame.pitchPlane).toBe('xy')
    expect(frame.phaseDeg).toBeCloseTo(30, 6)
    expect(frame.centerMm[0]).toBeCloseTo(0, 6)
    expect(frame.centerMm[1]).toBeCloseTo(0, 6)
  })

  it('stands a gear turned 90° about X in the XZ pitch plane, and knows one turned −90° is upside down', () => {
    const document = createDocument({ replica: 'abcdef' })
    const up = place(document, 'gear.spur', { x: 0, y: 0 })
    document.append(rotateRecord(document, up, [90, 0, 0]), LOCAL)
    const upReading = readMeshGear(document, operand(document, up))
    expect(upReading.ok && upReading.gear.frame?.pitchPlane).toBe('xz')
    expect(upReading.ok && upReading.flipped).toBe(false)

    const down = place(document, 'gear.spur', { x: 100, y: 0 })
    document.append(rotateRecord(document, down, [-90, 0, 0]), LOCAL)
    const downReading = readMeshGear(document, operand(document, down))
    expect(downReading.ok && downReading.gear.frame?.pitchPlane).toBe('xz')
    expect(downReading.ok && downReading.flipped).toBe(true)
  })

  it('refuses a gear tilted off the X, Y and Z axes, plainly', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'gear.spur', { x: 0, y: 0 })
    document.append(rotateRecord(document, id, [30, 0, 0]), LOCAL)
    const reading = readMeshGear(document, operand(document, id))
    expect(reading.ok).toBe(false)
    expect(!reading.ok && reading.message).toMatch(/axis.*X, Y or Z/)
  })

  it('refuses a body that is not a gear', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'primitive.cuboid', { x: 0, y: 0 })
    const reading = readMeshGear(document, operand(document, id))
    expect(reading.ok).toBe(false)
    expect(!reading.ok && reading.message).toBe('Cube 1 is not a gear.')
  })

  it('asks for one gear of a gear pair, and reads that part where the recipe put it', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'gear.pair', { x: 10, y: 20 })
    const whole = readMeshGear(document, operand(document, id))
    expect(whole.ok).toBe(false)
    expect(!whole.ok && whole.message).toMatch(/pick one of its gears/)

    const drive = frameOf(document, id, 'drive')
    const pinion = frameOf(document, id, 'pinion')
    const reading = readMeshGear(document, operand(document, id, 'pinion'))
    expect(reading.ok && reading.gear.teeth).toBe(18)
    const distanceMm = centerDistanceMm({ teeth: 24, moduleMm: 2 }, { teeth: 18, moduleMm: 2 })
    expect(pinion.centerMm[0] - drive.centerMm[0]).toBeCloseTo(distanceMm, 6)
    expect(pinion.centerMm[1] - drive.centerMm[1]).toBeCloseTo(0, 6)
    expect(pinion.phaseDeg).toBeCloseTo(meshPhaseDeg({ teeth: 24, moduleMm: 2 }, { teeth: 18, moduleMm: 2 }), 6)
  })

  it('names what Mesh does not place yet rather than guessing: a bevel gear and a worm', () => {
    const document = createDocument({ replica: 'abcdef' })
    const bevel = place(document, 'gear.bevel', { x: 0, y: 0 })
    const worm = place(document, 'gear.worm', { x: 80, y: 0 })
    const bevelReading = readMeshGear(document, operand(document, bevel))
    const wormReading = readMeshGear(document, operand(document, worm))
    expect(bevelReading.ok).toBe(false)
    expect(!bevelReading.ok && bevelReading.message).toMatch(/bevel gear.*Bevel pair/)
    expect(wormReading.ok).toBe(false)
    expect(!wormReading.ok && wormReading.message).toMatch(/worm.*Worm pair/)
  })
})

describe('planMesh and meshRecord — the second gear moves onto the first', () => {
  it('meshes two overlapping 24-tooth gears: 48 mm apart along the line it was pushed, teeth interleaved', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 })
    const moving = place(document, 'gear.spur', { x: 20, y: 12 })
    expect(overlapMm3(document, anchor, moving)).toBeGreaterThan(100)
    const anchorBefore = frameOf(document, anchor)
    const movingBefore = frameOf(document, moving)

    const plan = planMesh(document, operand(document, anchor), operand(document, moving))
    expect(plan.reasons).toEqual([])
    expect(plan.canMesh).toBe(true)
    expect(plan.centerDistanceMm).toBeCloseTo(48, 9)
    expect(plan.ratio).toBe(-1)
    expect(meshRatioLabel(plan.ratio)).toBe('−1 : 1')

    const record = commit(document, plan)
    expect(['transform.rotate', 'transform.translate']).toContain(record.op)
    expect(record.supersedes).toBe(document.lineageOf(moving).at(-2)?.id)
    expect(record.params.meshedTo).toBe(anchor)

    const anchorAfter = frameOf(document, anchor)
    const movingAfter = frameOf(document, moving)
    expect(anchorAfter.centerMm).toEqual(anchorBefore.centerMm)
    expect(anchorAfter.phaseDeg).toBeCloseTo(anchorBefore.phaseDeg, 9)
    expect(planarDistance(movingAfter.centerMm, anchorAfter.centerMm)).toBeCloseTo(48, 6)
    // Keep direction: the bearing it was pushed in is kept, and so is its height.
    const bearing = (/** @type {number[]} */ c) => Math.atan2(c[1] - anchorBefore.centerMm[1], c[0] - anchorBefore.centerMm[0])
    expect(bearing(movingAfter.centerMm)).toBeCloseTo(bearing(movingBefore.centerMm), 9)
    expect(movingAfter.centerMm[2]).toBeCloseTo(movingBefore.centerMm[2], 9)
    expect(overlapMm3(document, anchor, moving)).toBeLessThan(TOUCHING_MM3)

    // Meshed already: a second Mesh has nothing to do and writes nothing.
    const again = planMesh(document, operand(document, anchor), operand(document, moving))
    expect(again.canMesh).toBe(true)
    expect(again.alreadyMeshed).toBe(true)
    expect(meshRecord(document, again)).toBeNull()
  })

  it('is one undo step that puts the moved gear back where it was dropped', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 })
    const moving = place(document, 'gear.spur', { x: 20, y: 12 })
    const before = frameOf(document, moving)
    commit(document, planMesh(document, operand(document, anchor), operand(document, moving)))
    expect(frameOf(document, moving).centerMm).not.toEqual(before.centerMm)
    document.undo()
    const after = frameOf(document, moving)
    expect(after.centerMm[0]).toBeCloseTo(before.centerMm[0], 9)
    expect(after.centerMm[1]).toBeCloseTo(before.centerMm[1], 9)
    expect(after.phaseDeg).toBeCloseTo(before.phaseDeg, 9)
  })

  it('moves the second-picked gear, never the first: swapping the operands swaps which one moves', () => {
    const document = createDocument({ replica: 'abcdef' })
    const a = place(document, 'gear.spur', { x: 0, y: 0 })
    const b = place(document, 'gear.spur', { x: 25, y: -15 })
    const aBefore = frameOf(document, a)
    const bBefore = frameOf(document, b)
    const plan = planMesh(document, operand(document, b), operand(document, a))
    expect(plan.anchor.label).toBe('Spur gear 24T 2')
    expect(plan.moving.label).toBe('Spur gear 24T 1')
    commit(document, plan)
    expect(frameOf(document, b).centerMm).toEqual(bBefore.centerMm)
    expect(frameOf(document, a).centerMm).not.toEqual(aBefore.centerMm)
    expect(overlapMm3(document, a, b)).toBeLessThan(TOUCHING_MM3)
  })

  it('meshes gears dropped at an awkward angle and turned by hand first', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: -5, y: 7 })
    const moving = place(document, 'gear.spur', { x: -35, y: -31 }, { teeth: 12, boreMm: 4 })
    document.append(rotateRecord(document, anchor, [0, 0, 11]), LOCAL)
    document.append(rotateRecord(document, moving, [0, 0, -37]), LOCAL)
    const plan = planMesh(document, operand(document, anchor), operand(document, moving))
    expect(plan.canMesh).toBe(true)
    expect(plan.centerDistanceMm).toBeCloseTo(36, 9)
    expect(meshRatioLabel(plan.ratio)).toBe('−2 : 1')
    commit(document, plan)
    expect(planarDistance(frameOf(document, moving).centerMm, frameOf(document, anchor).centerMm)).toBeCloseTo(36, 6)
    expect(overlapMm3(document, anchor, moving)).toBeLessThan(TOUCHING_MM3)
  })

  it('needs the phase: with Align phase off a half-tooth-out gear moved to the same distance collides', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 })
    const moving = place(document, 'gear.spur', { x: 60, y: 0 })
    const first = planMesh(document, operand(document, anchor), operand(document, moving))
    // Turn it exactly half a tooth away from where it would mesh: tooth onto tooth.
    document.append(rotateRecord(document, moving, [0, 0, /** @type {number} */ (first.motion?.rotateDeg) + 7.5]), LOCAL)
    const plan = planMesh(document, operand(document, anchor), operand(document, moving), { alignPhase: false })
    expect(plan.motion?.rotateDeg).toBe(0)
    commit(document, plan)
    expect(planarDistance(frameOf(document, moving).centerMm, frameOf(document, anchor).centerMm)).toBeCloseTo(48, 6)
    expect(overlapMm3(document, anchor, moving)).toBeGreaterThan(1)
  })

  it('with Keep direction off puts the gear on the first gear’s +X side, V1’s GearSet layout', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 10, y: 10 })
    const moving = place(document, 'gear.spur', { x: -30, y: 40 })
    commit(document, planMesh(document, operand(document, anchor), operand(document, moving), { keepDirection: false }))
    const a = frameOf(document, anchor).centerMm
    const m = frameOf(document, moving).centerMm
    expect(m[0] - a[0]).toBeCloseTo(48, 6)
    expect(m[1] - a[1]).toBeCloseTo(0, 6)
    expect(overlapMm3(document, anchor, moving)).toBeLessThan(TOUCHING_MM3)
  })

  it('spreads the shafts for backlash beyond what the gears are cut with', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 })
    const moving = place(document, 'gear.spur', { x: 60, y: 0 })
    const plain = planMesh(document, operand(document, anchor), operand(document, moving))
    expect(plain.cutBacklashMm).toBe(0)
    const loose = planMesh(document, operand(document, anchor), operand(document, moving), { backlashMm: 0.2 })
    expect(loose.centerDistanceMm).toBeCloseTo(48 + 0.2 / (2 * Math.tan((20 * Math.PI) / 180)), 9)
    const tight = planMesh(document, operand(document, anchor), operand(document, moving), { backlashMm: -0.1 })
    expect(tight.canMesh).toBe(false)
    expect(tight.reasons.map((reason) => reason.message).join(' ')).toMatch(/cut with 0 mm of play/)
  })

  it('shows mesh.compatibility()’s reasons verbatim and refuses to move a mismatched pair', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 })
    const moving = place(document, 'gear.spur', { x: 60, y: 0 }, { moduleMm: 1.5 })
    const plan = planMesh(document, operand(document, anchor), operand(document, moving))
    expect(plan.canMesh).toBe(false)
    expect(plan.reasons.map((reason) => reason.message)).toContain('Module 2 mm and 1.5 mm differ — gears only mesh with the same module.')
    expect(plan.centerDistanceMm).toBeNull()
    expect(() => meshRecord(document, plan)).toThrow(/cannot mesh/)
  })

  it('explains two gears whose axes are not parallel instead of moving one', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 })
    const moving = place(document, 'gear.spur', { x: 60, y: 0 })
    document.append(rotateRecord(document, moving, [90, 0, 0]), LOCAL)
    const plan = planMesh(document, operand(document, anchor), operand(document, moving))
    expect(plan.canMesh).toBe(false)
    expect(plan.reasons.some((reason) => reason.code === 'helix-angle-mismatch')).toBe(true)
  })

  it('refuses two gears that are parts of one body: they already move together', () => {
    const document = createDocument({ replica: 'abcdef' })
    const id = place(document, 'gear.pair', { x: 0, y: 0 })
    const plan = planMesh(document, operand(document, id, 'drive'), operand(document, id, 'pinion'))
    expect(plan.canMesh).toBe(false)
    expect(plan.reasons[0].message).toMatch(/both parts of Gear pair 24:18 1/)
  })

  it('moves a whole gear pair so its pinion meshes with a lone gear', () => {
    const document = createDocument({ replica: 'abcdef' })
    // The lone gear on the pinion's side: meshed along that bearing, the pair's own drive gear
    // ends up beyond its pinion, clear of the lone gear.
    const lone = place(document, 'gear.spur', { x: 110, y: 0 })
    const set = place(document, 'gear.pair', { x: 30, y: 0 })
    const loneBefore = frameOf(document, lone)
    const drive = frameOf(document, set, 'drive')
    const pinion = frameOf(document, set, 'pinion')
    const plan = planMesh(document, operand(document, lone), operand(document, set, 'pinion'))
    expect(plan.canMesh).toBe(true)
    expect(plan.moving.label).toBe('Gear pair 24:18 1 › pinion')
    commit(document, plan)
    expect(frameOf(document, lone).centerMm).toEqual(loneBefore.centerMm)
    const pinionAfter = frameOf(document, set, 'pinion')
    const driveAfter = frameOf(document, set, 'drive')
    expect(planarDistance(pinionAfter.centerMm, loneBefore.centerMm)).toBeCloseTo(42, 6)
    // The pair moved as one: its own two gears are as far apart as the recipe put them.
    expect(planarDistance(pinionAfter.centerMm, driveAfter.centerMm)).toBeCloseTo(planarDistance(pinion.centerMm, drive.centerMm), 6)
    expect(overlapMm3(document, lone, set)).toBeLessThan(TOUCHING_MM3)
  })

  it('meshes a pinion inside a ring gear', () => {
    const document = createDocument({ replica: 'abcdef' })
    const ring = place(document, 'gear.ring', { x: 0, y: 0 })
    const pinion = place(document, 'gear.spur', { x: 4, y: 3 }, { teeth: 18 })
    const plan = planMesh(document, operand(document, ring), operand(document, pinion))
    expect(plan.canMesh).toBe(true)
    expect(plan.centerDistanceMm).toBeCloseTo(30, 9)
    // A ring and its pinion turn the same way: positive, pinion turns per ring turn.
    expect(plan.ratio).toBeCloseTo(48 / 18, 9)
    commit(document, plan)
    expect(planarDistance(frameOf(document, pinion).centerMm, frameOf(document, ring).centerMm)).toBeCloseTo(30, 6)
    expect(overlapMm3(document, ring, pinion)).toBeLessThan(TOUCHING_MM3)
  })

  it('meshes a pinion on a rack, which has no turns ratio', () => {
    const document = createDocument({ replica: 'abcdef' })
    const rack = place(document, 'gear.rack', { x: 0, y: 0 })
    const pinion = place(document, 'gear.spur', { x: 5, y: 40 })
    const plan = planMesh(document, operand(document, rack), operand(document, pinion))
    expect(plan.canMesh).toBe(true)
    expect(plan.pairType).toBe('rack')
    expect(plan.ratio).toBeNull()
    expect(meshRatioLabel(plan.ratio)).toBe('none (rack)')
    commit(document, plan)
    expect(overlapMm3(document, rack, pinion)).toBeLessThan(TOUCHING_MM3)
  })

  it('meshes a helical pair, and the same pair with one gear turned upside down', () => {
    const document = createDocument({ replica: 'abcdef' })
    const helical = { teeth: 16, helixAngleDeg: 20, boreMm: 4 }
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 }, { ...helical, handedness: 'right' })
    const moving = place(document, 'gear.spur', { x: 30, y: 5 }, { ...helical, handedness: 'left' })
    commit(document, planMesh(document, operand(document, anchor), operand(document, moving)))
    expect(overlapMm3(document, anchor, moving)).toBeLessThan(TOUCHING_MM3)

    const flipped = place(document, 'gear.spur', { x: -40, y: -30 }, { ...helical, handedness: 'left' })
    document.append(rotateRecord(document, flipped, [180, 0, 0]), LOCAL)
    const reading = readMeshGear(document, operand(document, flipped))
    expect(reading.ok && reading.flipped).toBe(true)
    commit(document, planMesh(document, operand(document, anchor), operand(document, flipped)))
    expect(overlapMm3(document, anchor, flipped)).toBeLessThan(TOUCHING_MM3)
  })
})

describe('the History row and the ratio wording', () => {
  it('reads "Mesh <moving> to <anchor>"', () => {
    const document = createDocument({ replica: 'abcdef' })
    const anchor = place(document, 'gear.spur', { x: 0, y: 0 })
    const moving = place(document, 'gear.spur', { x: 20, y: 12 })
    const plan = planMesh(document, operand(document, anchor), operand(document, moving))
    expect(meshLabel(plan)).toBe('Mesh Spur gear 24T 2 to Spur gear 24T 1')
    const record = commit(document, plan)
    expect(describeRow(record, buildNameIndex(document.records))).toBe('Mesh Spur gear 24T 2 to Spur gear 24T 1')
  })

  it('says the ratio as moving turns to anchor turns, signed', () => {
    expect(meshRatioLabel(-3)).toBe('−3 : 1')
    expect(meshRatioLabel(-1 / 3)).toBe('−1 : 3')
    expect(meshRatioLabel(2)).toBe('2 : 1')
    expect(meshRatioLabel(-1.5)).toBe('−1.5 : 1')
    expect(meshRatioLabel(null)).toBe('none (rack)')
  })
})
