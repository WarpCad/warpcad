// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { applyEvent, describeCall, formatCost, formatReadout, formatUsage, nextStepAfter } from './transcript.js'

/**
 * `TODO/ai-006` — the chat transcript is a pure reducer over the agent's events (`ai-005`), so
 * the panel only renders it and a spec can drive every shape without a browser or a model.
 */

const sceneOf = (/** @type {Array<[string, string]>} */ ...bodies) => ({
  count: bodies.length,
  bodies: bodies.map(([id, name]) => ({ id, name })),
})

/** @param {any[]} events */
const run = (events) => events.reduce((items, event) => applyEvent(items, event), /** @type {any[]} */ ([]))

describe('streamed text', () => {
  it('appends deltas to one assistant item', () => {
    const items = run([
      { type: 'text', text: 'Making a ' },
      { type: 'text', text: 'cube.' },
    ])
    expect(items).toEqual([{ kind: 'assistant', text: 'Making a cube.' }])
  })

  it('starts a new item after a tool call, so each reply reads on its own', () => {
    const items = run([
      { type: 'text', text: 'First.' },
      { type: 'tool_call', id: 't1', name: 'describe_scene', input: {} },
      { type: 'text', text: 'Second.' },
    ])
    expect(items.map((/** @type {any} */ item) => item.kind)).toEqual(['assistant', 'tool', 'assistant'])
  })

  it('never mutates the list it was given', () => {
    const before = run([{ type: 'text', text: 'a' }])
    const frozen = JSON.stringify(before)
    applyEvent(before, { type: 'text', text: 'b' })
    expect(JSON.stringify(before)).toBe(frozen)
  })
})

describe('tool rows', () => {
  it('opens running and closes with the result, labelled from the call and the scene it returned', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'create', input: { op: 'primitive.cuboid' } },
      {
        type: 'tool_result',
        id: 't1',
        name: 'create',
        isError: false,
        result: { applied: [{ batchStep: 1, tool: 'create', bodyId: 'b1', recordIds: ['r1'] }], scene: sceneOf(['b1', 'Cube 1']) },
      },
    ])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ kind: 'tool', id: 't1', status: 'ok', label: 'Created Cube 1', bodyIds: ['b1'] })
  })

  it('labels a boolean from the operand names', () => {
    const label = describeCall(
      'operate',
      { op: 'boolean.subtract', operands: [{ id: 'a' }, { id: 'b' }] },
      { applied: [{ bodyId: 'c' }], scene: sceneOf(['a', 'Cube 1'], ['b', 'Cylinder 2'], ['c', 'Result']) },
      (id) => ({ a: 'Cube 1', b: 'Cylinder 2' })[/** @type {'a' | 'b'} */ (id)]
    )
    expect(label).toBe('Subtract Cube 1 − Cylinder 2')
  })

  it('names the steps of an apply_records call by count', () => {
    expect(describeCall('apply_records', { steps: [{}, {}, {}] }, undefined)).toBe('Applied 3 steps')
    expect(describeCall('apply_records', { steps: [{}] }, undefined)).toBe('Applied 1 step')
  })

  it('treats a read tool as looking, not changing', () => {
    expect(describeCall('describe_scene', {}, undefined)).toBe('Looked at the scene')
    expect(describeCall('unheard_of_tool', {}, undefined)).toBe('Used unheard_of_tool')
  })

  it('marks an error row distinct and carries the tool’s own reason', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'create', input: { op: 'primitive.cuboid' } },
      { type: 'tool_result', id: 't1', name: 'create', isError: true, result: { error: 'size must be positive', step: 1 } },
    ])
    expect(items[0]).toMatchObject({ status: 'error', error: 'size must be positive' })
  })

  it('says what the agent did next after an error row', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'create', input: { op: 'primitive.cuboid' } },
      { type: 'tool_result', id: 't1', name: 'create', isError: true, result: { error: 'bad' } },
      { type: 'tool_call', id: 't2', name: 'describe_scene', input: {} },
    ])
    expect(nextStepAfter(items, 0)).toBe('Looked at the scene')
    expect(nextStepAfter(items, 1)).toBeUndefined()
  })

  it('falls back to text when the agent’s next move was a reply', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'create', input: {} },
      { type: 'tool_result', id: 't1', name: 'create', isError: true, result: { error: 'bad' } },
      { type: 'text', text: 'Let me try a smaller size.' },
    ])
    expect(nextStepAfter(items, 0)).toBe('Replied')
  })
})

describe('variable rows (TODO/ai-014)', () => {
  it('says what each variable tool did, in words, naming the variable and the body', () => {
    const nameOf = (/** @type {string} */ id) => (id === 'pi-1' ? 'Raspberry Pi 1' : undefined)
    expect(describeCall('list_variables', {}, undefined)).toBe('Read the variables')
    expect(describeCall('define_variable', { name: 'piModel' }, undefined)).toBe('Defined piModel')
    expect(describeCall('set_variable', { name: 'piModel', value: 5 }, undefined)).toBe('Set piModel to 5')
    expect(describeCall('bind_param', { id: 'pi-1', path: 'model', name: 'piModel' }, undefined, nameOf)).toBe('Bound Raspberry Pi 1 model to piModel')
    expect(describeCall('unbind_param', { id: 'pi-1', path: 'model' }, undefined, nameOf)).toBe('Unbound Raspberry Pi 1 model')
    expect(describeCall('rename_variable', { from: 'piModel', to: 'boardModel' }, undefined)).toBe('Renamed piModel to boardModel')
    expect(describeCall('delete_variable', { name: 'wall' }, undefined)).toBe('Deleted variable wall')
  })

  it('a set_variable row carries the blast radius as its second line', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'set_variable', input: { name: 'piModel', value: 5 } },
      {
        type: 'tool_result',
        id: 't1',
        name: 'set_variable',
        isError: false,
        result: { name: 'piModel', from: 4, to: 5, summary: 'piModel Pi 4 → Pi 5 — 1 parameter on 1 part changed', breakages: [] },
      },
    ])
    expect(items[0]).toMatchObject({ status: 'ok', label: 'Set piModel to 5', summary: 'piModel Pi 4 → Pi 5 — 1 parameter on 1 part changed' })
  })

  it('names the formula tools (FIND-core-078); a set_formula row carries the blast radius too', () => {
    expect(describeCall('evaluate_formula', { formula: '1 + 1' }, undefined)).toBe('Worked out a formula')
    expect(describeCall('define_formula', { name: 'overhang' }, undefined)).toBe('Calculated overhang')
    expect(describeCall('set_formula', { name: 'overhang' }, undefined)).toBe('Changed formula overhang')
    const items = run([
      { type: 'tool_call', id: 't1', name: 'set_formula', input: { name: 'overhang', formula: 'Base.width' } },
      { type: 'tool_result', id: 't1', name: 'set_formula', isError: false, result: { summary: 'overhang 40 mm → 60 mm — 1 parameter on 1 part changed', breakages: [] } },
    ])
    expect(items[0]).toMatchObject({ status: 'ok', label: 'Changed formula overhang', summary: 'overhang 40 mm → 60 mm — 1 parameter on 1 part changed' })
  })
})

describe('turn ending', () => {
  it('adds a notice for a stopped, cancelled or failed turn and marks its rows discarded', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'create', input: { op: 'primitive.cuboid' } },
      { type: 'tool_result', id: 't1', name: 'create', isError: false, result: { applied: [], scene: sceneOf() } },
      { type: 'notice', kind: 'cancelled', message: 'Stopped. Nothing from this turn was kept.' },
      { type: 'turn_end', outcome: { status: 'cancelled', recordIds: [] } },
    ])
    expect(items[0]).toMatchObject({ status: 'discarded' })
    expect(items.at(-1)).toMatchObject({ kind: 'notice', level: 'cancelled', message: 'Stopped. Nothing from this turn was kept.' })
  })

  it('leaves a landed turn’s rows as they were', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'create', input: {} },
      { type: 'tool_result', id: 't1', name: 'create', isError: false, result: { applied: [], scene: sceneOf() } },
      { type: 'turn_end', outcome: { status: 'done', recordIds: ['r1'] } },
    ])
    expect(items[0].status).toBe('ok')
  })

  it('closes a row still running when the turn ends without its result', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'create', input: {} },
      { type: 'turn_end', outcome: { status: 'failed', recordIds: [] } },
    ])
    expect(items[0].status).toBe('discarded')
  })
})

describe('turn ending marks only its own rows (TODO/ai-088)', () => {
  /** A request and its turn, as the store builds it: `useAgent` pushes the `user` item first. */
  const turnOf = (/** @type {any[]} */ items, /** @type {string} */ id, /** @type {string} */ status) =>
    [
      { type: 'tool_call', id, name: 'analyse_stress', input: {} },
      { type: 'tool_result', id, name: 'analyse_stress', isError: false, result: { summary: 'peak 9.89 MPa', peak: { mpa: 9.89 } } },
      { type: 'turn_end', outcome: { status, recordIds: [] } },
    ].reduce((list, event) => applyEvent(list, /** @type {any} */ (event)), [...items, { kind: 'user', text: id, images: 0 }])
  const rows = (/** @type {any[]} */ items) => items.filter((item) => item.kind === 'tool')

  for (const ending of ['cancelled', 'failed', 'stopped']) {
    it(`leaves a landed turn’s row and result card when the next turn ends ${ending}`, () => {
      const [first, second] = rows(turnOf(turnOf([], 't1', 'done'), 't2', ending))
      expect(first).toMatchObject({ status: 'ok', analysis: { peak: { mpa: 9.89 } } })
      expect(second).toMatchObject({ status: 'discarded' })
    })
  }

  it('leaves an earlier turn’s discarded and error rows as they were, however later turns end', () => {
    let items = turnOf([], 't1', 'cancelled')
    items = [
      { type: 'tool_call', id: 'e1', name: 'create', input: {} },
      { type: 'tool_result', id: 'e1', name: 'create', isError: true, result: { error: 'no such op' } },
    ].reduce((list, event) => applyEvent(list, /** @type {any} */ (event)), /** @type {any[]} */ ([...items, { kind: 'user', text: 'x', images: 0 }]))
    items = applyEvent(items, /** @type {any} */ ({ type: 'turn_end', outcome: { status: 'done', recordIds: [] } }))
    for (const ending of ['done', 'failed']) {
      expect(rows(turnOf(items, 't3', ending)).slice(0, 2).map((row) => row.status)).toEqual(['discarded', 'error'])
    }
  })

  it('leaves the earlier turn alone when the next one ends before it calls a tool, and after an Undo AI turn', () => {
    const before = [...turnOf([], 't1', 'done'), { kind: 'notice', level: 'info', message: 'Took the last AI turn back.' }, { kind: 'user', text: 'again', images: 0 }]
    const after = applyEvent(/** @type {any} */ (before), /** @type {any} */ ({ type: 'turn_end', outcome: { status: 'cancelled', recordIds: [] } }))
    expect(rows(after).map((row) => row.status)).toEqual(['ok'])
  })
})

describe('formatUsage', () => {
  it('sums every kind of input and shows output separately', () => {
    expect(formatUsage({ input: 1200, cacheRead: 3000, cacheWrite: 800, output: 450 })).toBe('5.0k in · 450 out')
  })

  it('is empty for a turn that used nothing', () => {
    expect(formatUsage({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0 })).toBe('')
  })
})

describe('cost readout (TODO/ai-013)', () => {
  const usage = { input: 3000, cacheRead: 0, cacheWrite: 0, output: 1100 }

  it('formats money to cents and never shows a zero as free', () => {
    expect(formatCost(0.0612)).toBe('$0.06')
    expect(formatCost(0.3)).toBe('$0.30')
    expect(formatCost(0.002)).toBe('< $0.01')
    expect(formatCost(null)).toBe('')
  })

  it('shows tokens, the turn estimate and the session total on one line', () => {
    expect(formatReadout(usage, 0.0612, 0.31)).toBe('3.0k in · 1.1k out · ≈ $0.06 · session $0.31')
  })

  it('drops the money when the model has no price, and keeps the tokens', () => {
    expect(formatReadout(usage, null, 0.31)).toBe('3.0k in · 1.1k out')
  })

  it('is empty when nothing was used, whatever the session total is', () => {
    expect(formatReadout({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }, 0, 0.31)).toBe('')
  })
})

// --- TODO/ai-007: what the assistant checked ----------------------------------------------

describe('check rows', () => {
  it('a capture row carries the image as a thumbnail the human can open', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'capture_view', input: { view: 'top' } },
      {
        type: 'tool_result',
        id: 't1',
        name: 'capture_view',
        isError: false,
        result: { view: 'top', widthPx: 768, heightPx: 576, image: { mediaType: 'image/png', data: 'AAAA' } },
      },
    ])
    expect(items[0]).toMatchObject({ kind: 'tool', status: 'ok', label: 'Looked at the top view', thumbnail: 'data:image/png;base64,AAAA' })
  })

  it('a measure row says the numbers', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'measure', input: { ids: ['c'] } },
      {
        type: 'tool_result',
        id: 't1',
        name: 'measure',
        isError: false,
        result: { bodies: [{ id: 'c', name: 'Cube 1', sizeMm: [214, 52, 18], volumeMm3: 64000.4, surfaceAreaMm2: 1 }] },
      },
    ])
    expect(items[0].label).toBe('Measured Cube 1')
    expect(items[0].summary).toBe('214 × 52 × 18 mm · 64000 mm³')
    expect(items[0].check).toBeUndefined()
  })

  it('a printability check with a problem is a failed check row, with the first problem', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'check_printability', input: { ids: ['w'] } },
      {
        type: 'tool_result',
        id: 't1',
        name: 'check_printability',
        isError: false,
        result: {
          bodies: [{ id: 'w', sizeMm: [214, 52, 18], fits: { asPlaced: true } }],
          issues: [
            { severity: 'info', message: 'Fits the build volume as placed.' },
            { severity: 'warning', message: 'Wall 1.2 mm at the trailing edge — below your 1.6 mm minimum.' },
          ],
        },
      },
    ])
    expect(items[0]).toMatchObject({ status: 'ok', check: 'fail', label: 'Checked printability' })
    expect(items[0].summary).toMatch(/1\.2 mm/)
  })

  it('a clean printability check passes, and a clearance overlap fails', () => {
    const clean = run([
      { type: 'tool_call', id: 't1', name: 'check_printability', input: { ids: ['w'] } },
      { type: 'tool_result', id: 't1', name: 'check_printability', isError: false, result: { bodies: [], issues: [{ severity: 'info', message: 'Fits.' }] } },
    ])
    expect(clean[0].check).toBe('pass')
    const overlap = run([
      { type: 'tool_call', id: 't1', name: 'check_clearance', input: { a: 'a', b: 'b' } },
      { type: 'tool_result', id: 't1', name: 'check_clearance', isError: false, result: { interpenetrating: true, message: 'They overlap by 12 mm³.' } },
    ])
    expect(overlap[0]).toMatchObject({ check: 'fail', summary: 'They overlap by 12 mm³.' })
  })

  it('ai-078: a strength row names the check and carries the peak, but never a pass mark', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'check_strength', input: { ids: ['w'], loadCase: 'cantilever' } },
      { type: 'tool_result', id: 't1', name: 'check_strength', isError: false, result: { summary: 'Peak stress 16.3 MPa, at the held end.' } },
    ])
    expect(items[0]).toMatchObject({ status: 'ok', label: 'Checked strength', summary: 'Peak stress 16.3 MPa, at the held end.' })
    // A margin is not a pass: a tick beside it would read as one.
    expect(items[0].check).toBeUndefined()
    expect(items[0].analysis).toBeUndefined()
  })

  it('ui-205: a strength result with a peak is kept on the row for its card; other tools keep nothing', () => {
    const result = { summary: 'Peak', peak: { stressMPa: 4, atMm: [0, 0, 0], where: 'here' } }
    const items = run([
      { type: 'tool_call', id: 't1', name: 'check_strength', input: { ids: ['w'], loadCase: 'cantilever' } },
      { type: 'tool_result', id: 't1', name: 'check_strength', isError: false, result },
      { type: 'tool_call', id: 't2', name: 'measure', input: { ids: ['w'] } },
      { type: 'tool_result', id: 't2', name: 'measure', isError: false, result: { peak: {} } },
    ])
    expect(items[0].analysis).toBe(result)
    expect(items[1].analysis).toBeUndefined()
  })
})

describe('drawing rows (TODO/ai-008)', () => {
  it('says the scale it set and where from', () => {
    expect(describeCall('set_reference_scale', { distanceMm: 85, label: 'board length' }, { mmPerPx: 0.1 })).toBe('Set scale 85.0 mm from “board length”')
    expect(describeCall('set_reference_scale', { distanceMm: 56 }, { mmPerPx: 0.1 })).toBe('Set scale 56.0 mm')
  })

  it('names what it located, and what it looked at', () => {
    expect(describeCall('locate_in_image', { query: 'SD slot' })).toBe('Located “SD slot” on the drawing')
    expect(describeCall('get_reference_image', {})).toBe('Looked at the drawing')
    expect(describeCall('capture_view', { view: 'top', overlay: 'reference' })).toBe('Compared the top view with the drawing')
  })

  it('a save proposal is a proposal, not a save', () => {
    expect(describeCall('save_to_library', { name: 'Pi 7 board' }, { saved: false })).toBe('Proposed saving “Pi 7 board” to My parts')
  })

  it('a cross-check that disagrees is a failed check row', () => {
    const items = run([
      { type: 'tool_call', id: 't1', name: 'set_reference_scale', input: { distanceMm: 85, label: 'board length' } },
      { type: 'tool_result', id: 't1', name: 'set_reference_scale', isError: false, result: { mmPerPx: 0.1, warning: 'hole spacing is printed 49 mm but measures 58 mm' } },
    ])
    expect(items[0]).toMatchObject({ status: 'ok', check: 'fail', summary: 'hole spacing is printed 49 mm but measures 58 mm' })
  })
})

describe('a long read (TODO/ai-080)', () => {
  it('tool_progress sets the running row’s progress, and the result clears the running state', () => {
    let items = applyEvent([], { type: 'tool_call', id: 't1', name: 'analyse_stress', input: { mode: 'static' } })
    items = applyEvent(items, { type: 'tool_progress', id: 't1', name: 'analyse_stress', fraction: 0.4 })
    expect(items[0]).toMatchObject({ kind: 'tool', status: 'running', progress: 0.4, label: 'Analysed stress' })
    const result = { mode: 'static', body: { id: 'b1' }, peak: { stressMPa: 9.9, atMm: [0, 0, 0] }, field: 'field-1', summary: 'Peak von Mises 9.9 MPa.' }
    items = applyEvent(items, { type: 'tool_result', id: 't1', name: 'analyse_stress', result, isError: false })
    expect(items[0]).toMatchObject({ status: 'ok', summary: 'Peak von Mises 9.9 MPa.', analysis: result })
  })

  it('a vibration run reads Analysed vibration', () => {
    expect(describeCall('analyse_stress', { mode: 'modal' })).toBe('Analysed vibration')
  })
})

describe('analyse_wing (TODO/ai-082, ui-211)', () => {
  const answered = (/** @type {any} */ result) => {
    const items = applyEvent([], { type: 'tool_call', id: 't1', name: 'analyse_wing', input: { ids: ['b1'] } })
    return /** @type {any} */ (applyEvent(items, { type: 'tool_result', id: 't1', name: 'analyse_wing', result, isError: false })[0])
  }

  it('names the tool, carries the summary, and gives the card the whole wing result', () => {
    expect(describeCall('analyse_wing', {})).toBe('Analysed wing')
    const result = { summary: '4 g on 1 kg: lift 39.2 N.', body: { id: 'b1' }, lift: { totalN: 39.2 }, wing: {} }
    const item = answered(result)
    expect(item).toMatchObject({ status: 'ok', label: 'Analysed wing', summary: '4 g on 1 kg: lift 39.2 N.' })
    expect(item.analysis).toBe(result)
  })

  it('a result with no lift has a summary and no card', () => {
    expect(answered({ summary: 'x' }).analysis).toBeUndefined()
  })
})

describe('analyse_hull (TODO/ai-083)', () => {
  it('names the tool, carries the summary, and gives the card the whole result so Show on part draws the waterline', () => {
    expect(describeCall('analyse_hull', {})).toBe('Analysed hull')
    const result = { summary: 'Floats level: draught 31.3 mm.', waterline: { bodyId: 'h1', loopsMm: [[[0, 0, 1], [1, 0, 1]]] } }
    let items = applyEvent([], { type: 'tool_call', id: 't1', name: 'analyse_hull', input: { ids: ['h1'] } })
    items = applyEvent(items, { type: 'tool_result', id: 't1', name: 'analyse_hull', result, isError: false })
    expect(items[0]).toMatchObject({ status: 'ok', label: 'Analysed hull', summary: 'Floats level: draught 31.3 mm.' })
    expect(/** @type {any} */ (items[0]).analysis).toBe(result)
  })

  it('a hull that sinks has a summary and no card', () => {
    let items = applyEvent([], { type: 'tool_call', id: 't1', name: 'analyse_hull', input: { ids: ['h1'] } })
    items = applyEvent(items, { type: 'tool_result', id: 't1', name: 'analyse_hull', result: { summary: 'It sinks.' }, isError: false })
    expect(/** @type {any} */ (items[0]).analysis).toBeUndefined()
  })
})

describe('analyse_tipping (TODO/ai-085)', () => {
  it('names the tool and carries the summary, with no result card (Show on part is not in this task)', () => {
    expect(describeCall('analyse_tipping', {})).toBe('Checked tipping')
    const result = { summary: 'It stands, and tips at 16.7° over its edge first.', verdict: 'stands', tipAngleDeg: 16.699 }
    let items = applyEvent([], { type: 'tool_call', id: 't1', name: 'analyse_tipping', input: { ids: ['b1'] } })
    items = applyEvent(items, { type: 'tool_result', id: 't1', name: 'analyse_tipping', result, isError: false })
    expect(items[0]).toMatchObject({ status: 'ok', label: 'Checked tipping', summary: 'It stands, and tips at 16.7° over its edge first.' })
    expect(/** @type {any} */ (items[0]).analysis).toBeUndefined()
  })
})

describe('a long write (TODO/ai-081)', () => {
  it('lighten_part names the body it lightens while it runs, and carries the grams and the peak when it lands', () => {
    const nameOf = (/** @type {string} */ id) => (id === 'b1' ? 'Bracket' : undefined)
    let items = applyEvent([], { type: 'tool_call', id: 't1', name: 'lighten_part', input: { ids: ['b1'] } }, nameOf)
    items = applyEvent(items, { type: 'tool_progress', id: 't1', name: 'lighten_part', fraction: 0.5 }, nameOf)
    expect(items[0]).toMatchObject({ kind: 'tool', status: 'running', progress: 0.5, label: 'Lightened Bracket' })
    items = applyEvent(items, { type: 'tool_progress', id: 't1', name: 'lighten_part', fraction: 0.6, stage: 'Laying out pockets along y' }, nameOf)
    expect(items[0]).toMatchObject({ progress: 0.6, stage: 'Laying out pockets along y' })
    const result = { body: { id: 'n1', name: 'Bracket lightened 1' }, summary: 'Bracket lightened from 49.6 g to 19.8 g (60 % lighter) in PLA; peak von Mises 12 MPa.' }
    items = applyEvent(items, { type: 'tool_result', id: 't1', name: 'lighten_part', result, isError: false }, nameOf)
    expect(items[0]).toMatchObject({ status: 'ok', summary: result.summary })
  })

  it('names the body from the result when the id the call carried is not one the document knows', () => {
    expect(describeCall('lighten_part', { ids: ['$last:cuboid'] }, { original: { id: 'b1', name: 'Cube 1' } }, () => undefined)).toBe('Lightened Cube 1')
  })

  it('reads Lightened a part when the id has no name', () => {
    expect(describeCall('lighten_part', { ids: [] })).toBe('Lightened a part')
  })
})
