// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest'

import { observe } from './__fixtures__/documentObservation.js'
import { createDocument } from './document.js'
import * as kernelBooleans from './kernel/retessellate.js'
import { serializeProject } from './project.js'
import { foldProjectText, foldProjectTextWithBuild, runSharedBuildJob, sharedBuildTransferables } from './sharedBuild.js'

/**
 * `TODO/FIND-core-123`: a shared project is built in a worker, and the main thread's fold of the
 * same text then takes every value the worker built instead of building it again. These specs run
 * the job with no `Worker` (it is a plain function) and prove three things:
 *
 * - **Identical.** The seeded fold leaves exactly the document a plain, uncached fold of the same
 *   text leaves (`documentObservation.js`, the comparison `core-030`/`core-032` use).
 * - **No geometry here.** The seeded fold runs no boolean on this thread — counted, not timed.
 * - **Never stale.** A build made for other text is not served: the records that differ, and
 *   everything downstream of them, build here as before.
 */

const LOCAL = { origin: 'local' }

/** A project with a lineage, booleans, a composite, a move and a suppressed row. */
function projectText(sphereDiameter = 14) {
  const doc = createDocument({ mintProjectId: () => 'sharedbuild00001' })
  doc.append({ id: 'box', op: 'primitive.cuboid', name: 'Box', params: { size: [20, 20, 20], center: [0, 0, 10] } }, LOCAL)
  doc.append({ id: 's1', op: 'primitive.sphere', name: 'Sphere 1', params: { diameter: sphereDiameter, center: [10, 0, 14] } }, LOCAL)
  doc.append({ id: 'u1', op: 'boolean.union', name: 'Union 1', target: 'box', operands: ['s1'], consumes: ['box', 's1'] }, LOCAL)
  doc.append({ id: 'bolt-1', op: 'hardware.bolt', name: 'Bolt 1', params: { type: 'socket', spec: 'm3', length: 10, fit: 'loose' } }, LOCAL)
  doc.append({ id: 'cut', op: 'boolean.subtract', name: 'Cut 1', target: 'u1', operands: ['bolt-1'], consumes: ['u1', 'bolt-1'] }, LOCAL)
  doc.append({ id: 'cyl', op: 'primitive.cylinder', name: 'Cylinder 1', params: { height: 10, diameter: 8, center: [40, 0, 5] } }, LOCAL)
  doc.append({ id: 'cyl-move', op: 'transform.translate', target: 'cyl', supersedes: 'cyl', params: { vector: [5, 0, 0], rotation: [0, 0, 0] } }, LOCAL)
  doc.append({ id: 's2', op: 'primitive.sphere', name: 'Sphere 2', params: { diameter: 9, center: [45, 0, 10] } }, LOCAL)
  doc.append({ id: 'u2', op: 'boolean.union', name: 'Union 2', target: 'cyl-move', operands: ['s2'], consumes: ['cyl-move', 's2'] }, LOCAL)
  doc.append({ id: 'cut-move', op: 'transform.translate', target: 'cut', supersedes: 'cut', params: { vector: [0, 5, 0], rotation: [0, 0, 0] } }, LOCAL)
  doc.append({ id: 'cut-move-2', op: 'transform.translate', target: 'cut-move', supersedes: 'cut-move', params: { vector: [0, 0, 5], rotation: [0, 0, 0] } }, LOCAL)
  // A suppressed row: the body is shown as it stood before it.
  doc.setSuppressed('cut-move-2', true, LOCAL)
  return serializeProject(doc)
}

/**
 * Count the kernel's booleans while `run` runs.
 *
 * @template T
 * @param {() => T} run
 * @returns {{ value: T, booleans: number }}
 */
function countingBooleans(run) {
  const spies = ['union', 'subtract', 'intersect'].map((name) => vi.spyOn(/** @type {any} */ (kernelBooleans), name))
  try {
    const value = run()
    return { value, booleans: spies.reduce((sum, spy) => sum + spy.mock.calls.length, 0) }
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
}

afterEach(() => vi.restoreAllMocks())

describe('a shared project built off the main thread (TODO/FIND-core-123)', () => {
  it('the job builds the project and reports a value for every record it built', () => {
    const text = projectText()
    const build = runSharedBuildJob(text)
    expect(build.kind).toBe('sharedBuild')
    const ids = new Set(build.builds.map((entry) => entry.id))
    for (const id of ['box', 's1', 'u1', 'bolt-1', 'cut', 'cyl', 's2', 'u2']) expect(ids.has(id)).toBe(true)
    // Every value crossed as typed arrays, so the worker can hand them over without a copy.
    expect(sharedBuildTransferables(build).length).toBeGreaterThan(0)
  })

  it('the seeded fold leaves exactly what a plain fold of the same text leaves', () => {
    const text = projectText()
    const plain = foldProjectText(text, null)
    const seeded = foldProjectTextWithBuild(text, null, runSharedBuildJob(text))
    expect(observe(seeded)).toEqual(observe(plain))
  })

  it('runs no boolean on this thread when the build is for this text', () => {
    const text = projectText()
    const build = runSharedBuildJob(text)
    const plain = countingBooleans(() => foldProjectText(text, null))
    expect(plain.booleans).toBeGreaterThan(0)
    const seeded = countingBooleans(() => foldProjectTextWithBuild(text, null, build))
    expect(seeded.booleans).toBe(0)
  })

  it('never serves a build made for other text: what changed builds here, and the result matches', () => {
    const built = runSharedBuildJob(projectText(14))
    const other = projectText(18)
    const seeded = countingBooleans(() => foldProjectTextWithBuild(other, null, built))
    // `s1` differs, so `u1` and `cut` downstream of it build here; the rest is taken as built.
    expect(seeded.booleans).toBeGreaterThan(0)
    expect(observe(seeded.value)).toEqual(observe(foldProjectText(other, null)))
  })

  it('refuses text that is not a project, as Open would', () => {
    expect(() => runSharedBuildJob('not a project')).toThrow()
    expect(() => runSharedBuildJob(JSON.stringify({ id: 'x', op: 'no.such.op', name: 'X' }))).toThrow()
  })

  it('a long chain of unions is built by the job and costs this thread no boolean at all', () => {
    const lines = [JSON.stringify({ id: 's0', op: 'primitive.sphere', name: 'S0', params: { diameter: 20, center: [0, 0, 10] } })]
    let previous = 's0'
    for (let index = 1; index <= 6; index += 1) {
      lines.push(JSON.stringify({ id: `s${index}`, op: 'primitive.sphere', name: `S${index}`, params: { diameter: 20, center: [index * 7, 0, 10] } }))
      lines.push(JSON.stringify({ id: `u${index}`, op: 'boolean.union', name: `U${index}`, target: previous, operands: [`s${index}`], consumes: [previous, `s${index}`] }))
      previous = `u${index}`
    }
    const text = lines.join('\n')
    const build = runSharedBuildJob(text)
    const seeded = countingBooleans(() => foldProjectTextWithBuild(text, null, build))
    expect(seeded.booleans).toBe(0)
    expect(seeded.value.bodies().map((body) => body.id)).toEqual(['u6'])
  })
})
