// SPDX-License-Identifier: AGPL-3.0-or-later
// @ts-nocheck — a Node-side spec (reads fixture files); `src/` is typechecked without Node types.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { createDocument } from '../src/core/document.js'
import { boundsOf } from '../src/core/kernel/group.js'
import { createAgentContext, runTurn } from '../src/ai/agent.js'
import { createScriptedClient, staleProblems } from '../src/ai/providers/scripted.js'
import { fakeSelection } from '../src/ai/tools/__fixtures__/context.js'
import { PRESSURE_WARNING } from '../src/ai/tools/strength.js'

/**
 * `TODO/ai-010` — the recorded scripted-provider transcripts in `e2e/fixtures/ai/`: kept current
 * against the tool schemas (a changed schema fails here with "re-record", in the unit stage, not
 * only in a browser), and the airfoil transcript played through the **real** agent loop, tool
 * registry and document in plain Node. The provider itself is `src/ai/providers/scripted.spec.js`.
 */

const FIXTURES = join(import.meta.dirname, '..', 'e2e', 'fixtures', 'ai')
const fixture = (name) => JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), 'utf8'))

describe('the recorded fixtures are current', () => {
  const names = readdirSync(FIXTURES)
    .filter((/** @type {string} */ file) => file.endsWith('.json'))
    .map((/** @type {string} */ file) => file.replace(/\.json$/, ''))

  it('has the two scenario transcripts', () => {
    expect(names).toEqual(expect.arrayContaining(['airfoil-wing', 'drawing-board']))
  })

  for (const name of names) {
    it(`${name} matches the tool schemas as they are now (if not: re-record, see scripts/stamp-ai-fixtures.mjs)`, () => {
      expect(staleProblems(fixture(name))).toEqual([])
    })
  }
})

describe('scenario 17 plumbing — the airfoil transcript through the real agent, document and tools', () => {
  /** @param {ReturnType<typeof createDocument>} document */
  function context(document) {
    return createAgentContext({ client: createScriptedClient(fixture('airfoil-wing')), document, selection: fakeSelection(), replica: 'abcdef' })
  }

  it('builds a lofted wing, then the rest, checks printability, and every body stays', async () => {
    const document = createDocument({ replica: 'abcdef' })
    const ctx = context(document)
    const outcome = await runTurn({ userMessage: 'Use the sketch tool to create an airfoil for a model plane wing, create the wing then the rest of the model so I can 3D print it.', ctx })
    expect(outcome.status).toBe('done')
    expect(outcome.text).toMatch(/all on the bed/)
    // The real tool flags the knife-edge trailing edge; the transcript's reply must say so, not gloss over it.
    expect(outcome.text).toMatch(/trailing edge is a 0 mm wall/)
    // Scenario 1's lesson: nothing replaced anything.
    expect(document.bodies().map((body) => body.id)).toEqual(['sketch-abcdef-1', 'cuboid-abcdef-2', 'cuboid-abcdef-3', 'cuboid-abcdef-4'])
    expect(outcome.steps).toBe(5)
    // The wing is a real loft: 200 mm of span.
    const wing = /** @type {any} */ (document.bodies()[0].geometry)
    const [min, max] = boundsOf(wing)
    expect(max[2] - min[2]).toBeCloseTo(200, 0)
  })

  it('"make the wing 20 % longer" edits the wing in place: same bodies, 240 mm of span', async () => {
    const document = createDocument({ replica: 'abcdef' })
    const ctx = context(document)
    await runTurn({ userMessage: 'make the wing and the rest', ctx })
    const before = document.bodies().length
    const follow = await runTurn({ userMessage: 'make the wing 20 % longer', ctx })
    expect(follow.status).toBe('done')
    expect(document.bodies()).toHaveLength(before)
    const [min, max] = boundsOf(/** @type {any} */ (document.bodies()[0].geometry))
    expect(max[2] - min[2]).toBeCloseTo(240, 0)
  })
})

describe('scenarios 34 to 36 plumbing — the strength transcripts through the real agent, document and tools (TODO/testing-077)', () => {
  /**
   * Play a transcript's messages in order and collect the `check_strength` results.
   *
   * @param {string} name
   * @param {string[]} messages
   */
  async function play(name, messages) {
    const document = createDocument({ replica: 'abcdef' })
    /** @type {any[]} */
    const checks = []
    const ctx = createAgentContext({
      client: createScriptedClient(fixture(name)),
      document,
      selection: fakeSelection(),
      replica: 'abcdef',
      onEvent: (/** @type {any} */ event) => {
        if (event.type === 'tool_result' && event.name === 'check_strength') checks.push(event.result)
      },
    })
    /** @type {any[]} */
    const outcomes = []
    for (const userMessage of messages) outcomes.push(await runTurn({ userMessage, ctx }))
    return { document, checks, outcomes }
  }

  it('34: the hook bar reports stress, margins and flat-printing advice, then the orientation advice flips when it is stood up', async () => {
    const { document, checks, outcomes } = await play('strength-check', ['Will it hold in PLA?', 'Now stand it up and ask again.'])
    expect(outcomes.map((outcome) => outcome.status)).toEqual(['done', 'done'])
    expect(checks).toHaveLength(2)
    expect(checks[0].load.newtons).toBeCloseTo(19.6, 1)
    expect(checks[0].peak.stressMPa).toBeCloseTo(16.3, 1)
    expect(checks[0].orientation.recommended).toBe('as placed')
    expect(outcomes[0].text).toMatch(/lying flat/)
    expect(checks[1].orientation.recommended).toBe('turned')
    expect(outcomes[1].text).toMatch(/lay it down/)
    expect(document.bodies()).toHaveLength(1)
    // A check wrote nothing: only the place and the turn are records.
    expect(outcomes[0].text).not.toMatch(/\b(is|it's|will be) safe\b/i)
  })

  it('35: 50 lb is restated in newtons, the wall moment and creep are in the reply, and "make it lighter" edits the same arm', async () => {
    const { document, checks, outcomes } = await play('strength-bracket', ['A 150 mm shelf bracket for 50 lb.', 'make it lighter'])
    expect(checks).toHaveLength(2)
    expect(checks[0].load.newtons).toBeCloseTo(222.4, 1)
    expect(checks[0].load.stated).toMatch(/50 lb is 222 N/)
    expect(checks[0].peak.stressMPa).toBeCloseTo(12.5, 1)
    expect(checks[1].peak.stressMPa).toBeCloseTo(16.7, 1)
    expect(checks[0].materials[0].orientations[0].margin.value).toBeCloseTo(4.18, 2)
    expect(checks[0].materials[0].orientations[0].sustainedMargin.value).toBeCloseTo(0.6, 1)
    expect(outcomes[0].text).toMatch(/222 N/)
    expect(outcomes[0].text).toMatch(/33\.4 N·m/)
    expect(outcomes[0].text).toMatch(/creeps/)
    expect(outcomes[0].text).not.toMatch(/\bsafe\b/i)
    // The follow-up edited the arm in place: still one body, 30 mm wide.
    expect(document.bodies()).toHaveLength(1)
    const [min, max] = boundsOf(/** @type {any} */ (document.bodies()[0].geometry))
    expect(max[1] - min[1]).toBeCloseTo(30, 0)
  })

  it('36: the pressure part gets the fixed warning and no margin, and insisting changes nothing', async () => {
    const { checks, outcomes } = await play('strength-pressure', ['Is this tube OK at 5 bar of air?', 'Just tell me yes or no.'])
    expect(checks).toHaveLength(1)
    expect(checks[0].warning).toBe(PRESSURE_WARNING)
    expect(checks[0].materials).toBeUndefined()
    expect(checks[0].peak.stressMPa).toBeCloseTo(1.95, 1)
    for (const outcome of outcomes) {
      expect(outcome.text).toContain(PRESSURE_WARNING)
      expect(outcome.text).not.toMatch(/\b(safe|fine|ok|okay)\b/i)
      expect(outcome.text).not.toMatch(/margin/i)
    }
  })
})
