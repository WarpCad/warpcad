// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck — test doubles.
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'

// `TODO/perf-003`: count evaluations of the deferred modules. A mock factory runs on first import.
const loads = vi.hoisted(() => ({ agent: 0, reference: 0 }))
vi.mock('../ai/agent.js', async (importOriginal) => {
  loads.agent += 1
  return importOriginal()
})
vi.mock('../ai/reference.js', async (importOriginal) => {
  loads.reference += 1
  return importOriginal()
})

import { serializeProject } from '../core/project.js'
import { useAiChatStore } from '../stores/aiChat.js'
import { useDocumentStore } from '../stores/document.js'
import { useSelectionStore } from '../stores/selection.js'
import { useTimelineStore } from '../stores/timeline.js'
import { setAgentDependencies, useAgent } from './useAgent.js'

/**
 * `TODO/ai-006` — the chat's wiring over the real stores and a scripted provider (no network, no
 * key): send lands a turn and refreshes the viewport's inputs, Stop keeps nothing, Undo AI turn
 * takes exactly the last turn back and is switched off by anything newer.
 */

const CUBE = { op: 'primitive.cuboid', positionMm: [0, 0, 0], params: { size: [20, 20, 20] } }

/** @param {Array<{ text?: string, calls?: any[], gate?: Promise<void> }>} script */
function scripted(script) {
  let index = 0
  return {
    async *stream(request) {
      const step = script[index++]
      if (step.gate) await step.gate
      if (request.signal?.aborted) {
        yield { type: 'done', stopReason: 'aborted', content: [], model: 'scripted' }
        return
      }
      const content = []
      if (step.text) {
        content.push({ type: 'text', text: step.text })
        yield { type: 'text', text: step.text }
      }
      for (const [k, call] of (step.calls ?? []).entries()) {
        const id = `toolu_${index}_${k}`
        content.push({ type: 'tool_use', id, name: call.name, input: call.input })
        yield { type: 'tool_call', id, name: call.name, input: call.input }
      }
      yield { type: 'usage', usage: { input: 10, cacheRead: 0, cacheWrite: 0, output: 5 } }
      yield { type: 'done', stopReason: (step.calls ?? []).length > 0 ? 'tool_use' : 'end_turn', content, model: 'scripted' }
    },
  }
}

describe('useAgent loads the agent on first use (TODO/perf-003)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })
  afterEach(() => setAgentDependencies(null))

  it('importing the composable does not evaluate the agent or the reference sanitiser', () => {
    expect(loads.agent).toBe(0)
    expect(loads.reference).toBe(0)
  })

  it('undoTurn before any load is a no-op and does not load the agent', () => {
    const chat = useAiChatStore()
    chat.lastLanded = 'ai'
    chat.landedVersion = 0
    useAgent().undoTurn()
    expect(loads.agent).toBe(0)
    expect(chat.items).toEqual([])
  })

  it('attach from a cold module loads the sanitiser, then reports a refused file in the composer', async () => {
    const chat = useAiChatStore()
    await useAgent().attach(new Blob(['not an image'], { type: 'text/plain' }))
    expect(loads.reference).toBe(1)
    expect(chat.attaching).toBe(0)
    expect(chat.attachError).not.toBe('')
  })

  it('send from a cold module loads the agent on the first call and runs the turn', async () => {
    setAgentDependencies({ client: scripted([{ text: 'On it.', calls: [{ name: 'create', input: CUBE }] }, { text: 'Done.' }]) })
    const chat = useAiChatStore()
    chat.draft = 'a 20 mm cube'
    const pending = useAgent().send()
    await pending
    expect(loads.agent).toBe(1)
    expect(useDocumentStore().bodies).toHaveLength(1)
    expect(chat.running).toBe(false)
  })
})

describe('useAgent (TODO/ai-006)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })
  afterEach(() => setAgentDependencies(null))

  it('send runs a turn: the body lands, the document store refreshes, rows and usage are recorded', async () => {
    setAgentDependencies({ client: scripted([{ text: 'On it.', calls: [{ name: 'create', input: CUBE }] }, { text: 'Done.' }]) })
    const chat = useAiChatStore()
    chat.draft = 'a 20 mm cube'

    await useAgent().send()

    expect(useDocumentStore().bodies).toHaveLength(1)
    expect(chat.draft).toBe('')
    expect(chat.running).toBe(false)
    expect(chat.items.map((i) => i.kind)).toEqual(['user', 'assistant', 'tool', 'assistant'])
    expect(chat.items[2]).toMatchObject({ status: 'ok', bodyIds: [useDocumentStore().bodies[0].id] })
    expect(chat.usage.output).toBe(10)
    expect(chat.canUndoTurn).toBe(true)
  })

  it('prices each turn and keeps a session total across turns (TODO/ai-013)', async () => {
    const chat = useAiChatStore()
    setAgentDependencies({ client: scripted([{ text: 'One.' }]) })
    chat.draft = 'first'
    await useAgent().send()
    // 10 in + 5 out on Opus 5.5: 10 × $4/M + 5 × $20/M.
    const perTurn = (10 * 4 + 5 * 20) / 1e6
    expect(chat.turnCost).toBeCloseTo(perTurn, 9)
    expect(chat.sessionCost).toBeCloseTo(perTurn, 9)

    setAgentDependencies({ client: scripted([{ text: 'Two.' }]) })
    chat.draft = 'second'
    await useAgent().send()
    expect(chat.turnCost).toBeCloseTo(perTurn, 9)
    expect(chat.sessionCost).toBeCloseTo(perTurn * 2, 9)
  })

  it('refuses an empty send and a second send while running', async () => {
    let release
    const gate = new Promise((resolve) => (release = resolve))
    setAgentDependencies({ client: scripted([{ gate, text: 'ok' }]) })
    const chat = useAiChatStore()
    expect(chat.canSend).toBe(false)
    chat.draft = 'hello'
    const first = useAgent().send()
    expect(chat.running).toBe(true)
    chat.draft = 'again'
    expect(chat.canSend).toBe(false)
    release()
    await first
    expect(chat.canSend).toBe(true)
  })

  it('Stop keeps nothing from the turn and offers no Undo', async () => {
    let release
    const gate = new Promise((resolve) => (release = resolve))
    setAgentDependencies({ client: scripted([{ gate, calls: [{ name: 'create', input: CUBE }] }]) })
    const chat = useAiChatStore()
    chat.draft = 'a cube'
    const agent = useAgent()
    const turn = agent.send()
    agent.stop()
    release()
    await turn

    expect(useDocumentStore().bodies).toHaveLength(0)
    expect(chat.canUndoTurn).toBe(false)
    expect(chat.items.at(-1)).toMatchObject({ kind: 'notice', level: 'cancelled' })
  })

  it('Undo AI turn takes the last turn out, and only that turn', async () => {
    setAgentDependencies({
      client: scripted([
        { calls: [{ name: 'create', input: CUBE }] },
        { text: 'First.' },
        { calls: [{ name: 'create', input: { ...CUBE, positionMm: [60, 0, 0] } }] },
        { text: 'Second.' },
      ]),
    })
    const chat = useAiChatStore()
    const agent = useAgent()
    chat.draft = 'one'
    await agent.send()
    chat.draft = 'two'
    await agent.send()
    expect(useDocumentStore().bodies).toHaveLength(2)

    agent.undoTurn()

    expect(useDocumentStore().bodies).toHaveLength(1)
    expect(chat.canUndoTurn).toBe(false)
    expect(chat.items.at(-1)).toMatchObject({ kind: 'notice' })
  })

  // --- TODO/ai-092: a turn that keeps nothing leaves the turn before it takeable ----------------

  /** The provider of the next turn. Set once: replacing the dependencies would drop the context. */
  let provider
  const use = (next) => (provider = next)

  /** A turn that lands a cube, ready to be followed by one that keeps nothing. */
  async function landed(chat, agent) {
    setAgentDependencies({ client: { stream: (request) => provider.stream(request) } })
    use(scripted([{ calls: [{ name: 'create', input: CUBE }] }, { text: 'Done.' }]))
    chat.draft = 'a cube'
    await agent.send()
    expect(chat.canUndoTurn).toBe(true)
  }

  const SECOND = { ...CUBE, positionMm: [60, 0, 0] }

  /** One turn that keeps nothing, of each kind. The failed and capped ones had begun building. */
  const EMPTY_TURNS = {
    stopped: async (chat, agent) => {
      let release
      const gate = new Promise((resolve) => (release = resolve))
      use(scripted([{ gate, calls: [{ name: 'create', input: SECOND }] }]))
      chat.draft = 'another'
      const turn = agent.send()
      agent.stop()
      release()
      await turn
    },
    failed: async (chat, agent) => {
      // The script has no second step, so the provider throws after the first tool call ran.
      use(scripted([{ calls: [{ name: 'create', input: SECOND }] }]))
      chat.draft = 'another'
      await agent.send()
      expect(chat.items.at(-1)).toMatchObject({ kind: 'notice', level: 'failed' })
    },
    'cut off': async (chat, agent) => {
      const cut = {
        async *stream() {
          const content = [{ type: 'tool_use', id: 't', name: 'create', input: SECOND }]
          yield { type: 'tool_call', id: 't', name: 'create', input: SECOND }
          yield { type: 'done', stopReason: 'tool_use', content, model: 'scripted' }
        },
      }
      let calls = 0
      use({
        async *stream(request) {
          if (calls++ === 0) yield* cut.stream(request)
          else yield { type: 'done', stopReason: 'max_tokens', content: [], model: 'scripted' }
        },
      })
      chat.draft = 'another'
      await agent.send()
      expect(chat.items.at(-1)).toMatchObject({ kind: 'notice', level: 'stopped' })
    },
    question: async (chat, agent) => {
      use(scripted([{ text: 'It is 20 mm.' }]))
      chat.draft = 'how big is it?'
      await agent.send()
    },
  }

  it.each(Object.keys(EMPTY_TURNS))('a %s turn after a landed one leaves Undo AI turn on, and it takes the landed turn back', async (kind) => {
    const chat = useAiChatStore()
    const store = useDocumentStore()
    const agent = useAgent()
    await landed(chat, agent)

    await EMPTY_TURNS[kind](chat, agent)

    expect(store.bodies).toHaveLength(1)
    expect(chat.canUndoTurn).toBe(true)
    agent.undoTurn()
    expect(store.bodies).toHaveLength(0)
    expect(chat.canUndoTurn).toBe(false)
  })

  it('several empty turns in a row still leave the landed turn takeable', async () => {
    const chat = useAiChatStore()
    const agent = useAgent()
    await landed(chat, agent)
    await EMPTY_TURNS.failed(chat, agent)
    await EMPTY_TURNS.stopped(chat, agent)
    await EMPTY_TURNS['cut off'](chat, agent)
    await EMPTY_TURNS.question(chat, agent)
    expect(chat.canUndoTurn).toBe(true)
    agent.undoTurn()
    expect(useDocumentStore().bodies).toHaveLength(0)
  })

  it.each(Object.keys(EMPTY_TURNS))('a user edit before a %s turn still switches Undo AI turn off', async (kind) => {
    const chat = useAiChatStore()
    const store = useDocumentStore()
    const agent = useAgent()
    await landed(chat, agent)
    store.append({ id: 'mine', op: 'primitive.cuboid', name: 'Mine', params: { size: [5, 5, 5], center: [90, 0, 3] } })

    await EMPTY_TURNS[kind](chat, agent)

    expect(chat.canUndoTurn).toBe(false)
  })

  it('a user edit during a turn that fails still switches Undo AI turn off', async () => {
    const chat = useAiChatStore()
    const store = useDocumentStore()
    const agent = useAgent()
    await landed(chat, agent)
    const { gate, release } = gated()
    // Two steps and no third, so the provider throws once the gate is open.
    use(scripted([{ calls: [{ name: 'create', input: SECOND }] }, { gate, calls: [{ name: 'create', input: { ...CUBE, positionMm: [0, 60, 0] } }] }]))
    chat.draft = 'another'
    const turn = agent.send()
    await vi.waitFor(() => expect(chat.items.filter((i) => i.kind === 'tool' && i.status === 'ok')).toHaveLength(2))
    store.append({ id: 'mine', op: 'primitive.cuboid', name: 'Mine', params: { size: [5, 5, 5], center: [90, 0, 3] } })
    release()
    await turn
    expect(chat.items.at(-1)).toMatchObject({ kind: 'notice', level: 'failed' })
    expect(chat.canUndoTurn).toBe(false)
  })

  it('undoing the turn, or starting another project, switches it off and an empty turn does not bring it back', async () => {
    const chat = useAiChatStore()
    const store = useDocumentStore()
    const agent = useAgent()
    await landed(chat, agent)
    agent.undoTurn()
    await EMPTY_TURNS.failed(chat, agent)
    expect(chat.canUndoTurn).toBe(false)

    await landed(chat, agent)
    store.load([])
    expect(chat.canUndoTurn).toBe(false)
    await EMPTY_TURNS.failed(chat, agent)
    expect(chat.canUndoTurn).toBe(false)
  })

  it('a local edit after the turn switches Undo AI turn off', async () => {
    setAgentDependencies({ client: scripted([{ calls: [{ name: 'create', input: CUBE }] }, { text: 'Done.' }]) })
    const chat = useAiChatStore()
    chat.draft = 'a cube'
    await useAgent().send()
    expect(chat.canUndoTurn).toBe(true)

    useDocumentStore().append({ id: 'mine', op: 'primitive.cuboid', name: 'Mine', params: { size: [5, 5, 5], center: [90, 0, 3] } })

    expect(chat.canUndoTurn).toBe(false)
    useAgent().undoTurn()
    expect(useDocumentStore().bodies).toHaveLength(2)
  })

  it('a turn that only sets a variable can still be undone (TODO/ai-014)', async () => {
    const store = useDocumentStore()
    store.append({ id: 'var-1', op: 'var.define', params: { name: 'wall', kind: 'number', value: 2, unit: 'mm' } })
    store.append({ id: 'box-1', op: 'primitive.cuboid', name: 'Box 1', params: { size: [{ $var: 'wall' }, 10, 10], center: [0, 0, 5] } })
    const before = JSON.stringify(store.raw.records)
    setAgentDependencies({ client: scripted([{ calls: [{ name: 'set_variable', input: { name: 'wall', value: 4 } }] }, { text: 'Thicker.' }]) })
    const chat = useAiChatStore()
    chat.draft = 'thicker walls'
    const agent = useAgent()
    await agent.send()
    expect(store.raw.recordOf('var-1').params.value).toBe(4)
    expect(chat.canUndoTurn).toBe(true)

    agent.undoTurn()

    expect(JSON.stringify(store.raw.records)).toBe(before)
    expect(chat.canUndoTurn).toBe(false)
  })

  it('selectBodies selects only bodies that exist on screen, so a row from a discarded turn is inert', async () => {
    setAgentDependencies({ client: scripted([{ calls: [{ name: 'create', input: CUBE }] }, { text: 'Done.' }]) })
    const chat = useAiChatStore()
    chat.draft = 'a cube'
    const agent = useAgent()
    await agent.send()
    const [id] = chat.items.find((i) => i.kind === 'tool').bodyIds

    agent.selectBodies(['no-such-body'])
    expect(useSelectionStore().ids).toEqual([])
    agent.selectBodies([id])
    expect(useSelectionStore().ids).toEqual([id])
  })

  // --- TODO/ai-017: keep editing while the Assistant works; Watch shows its fork ---------------

  /** A gate the script waits on, so the turn is observably in progress. */
  function gated() {
    let release
    const gate = new Promise((resolve) => (release = resolve))
    return { gate, release: () => release() }
  }

  /** The turn's first tool call has run on the fork. */
  const firstResult = (chat) => vi.waitFor(() => expect(chat.items.some((i) => i.kind === 'tool' && i.status === 'ok')).toBe(true))

  it('Watch is offered only while a turn runs; on, the viewport shows the fork read-only and the live document is untouched; the turn ending returns to live', async () => {
    const { gate, release } = gated()
    setAgentDependencies({ client: scripted([{ calls: [{ name: 'create', input: CUBE }] }, { gate, text: 'Done.' }]) })
    const chat = useAiChatStore()
    const timeline = useTimelineStore()
    const store = useDocumentStore()
    const agent = useAgent()

    expect(chat.canWatch).toBe(false)
    agent.toggleWatch()
    expect(timeline.watching).toBe(false)

    chat.draft = 'a cube'
    const turn = agent.send()
    await firstResult(chat)
    expect(chat.canWatch).toBe(true)
    const before = serializeProject(toRaw(store.raw))
    const version = store.version

    agent.toggleWatch()
    expect(timeline.watching).toBe(true)
    expect(timeline.previewing).toBe(true)
    expect(timeline.previewText).toBe('Watching the Assistant — your project is unchanged')
    // The fork has the cube; the live project does not, and was not written to.
    expect(timeline.previewBodies).toHaveLength(1)
    expect(store.bodies).toHaveLength(0)
    expect(store.version).toBe(version)
    expect(serializeProject(toRaw(store.raw))).toBe(before)

    agent.toggleWatch()
    expect(timeline.watching).toBe(false)
    expect(timeline.previewing).toBe(false)
    agent.toggleWatch()
    expect(timeline.watching).toBe(true)

    release()
    await turn
    expect(timeline.watching).toBe(false)
    expect(timeline.previewDocument()).toBeNull()
    expect(chat.canWatch).toBe(false)
    expect(store.bodies).toHaveLength(1)
  })

  it('a local edit during the turn is kept; the transcript says the turn merged with it; Undo AI turn takes only the turn back', async () => {
    const { gate, release } = gated()
    setAgentDependencies({ client: scripted([{ calls: [{ name: 'create', input: CUBE }] }, { gate, text: 'Done.' }]) })
    const chat = useAiChatStore()
    const store = useDocumentStore()
    const agent = useAgent()
    chat.draft = 'a cube'
    const turn = agent.send()
    await firstResult(chat)

    // Nothing is locked while the turn runs: the user's own edit goes straight in.
    store.append({ id: 'mine', op: 'primitive.cuboid', name: 'Mine', params: { size: [5, 5, 5], center: [90, 0, 3] } })
    expect(store.bodies.map((body) => body.id)).toEqual(['mine'])
    release()
    await turn

    expect(store.bodies).toHaveLength(2)
    expect(chat.items.some((i) => i.kind === 'notice' && i.message === 'Merged with 1 change you made meanwhile')).toBe(true)
    expect(chat.canUndoTurn).toBe(true)
    agent.undoTurn()
    expect(store.bodies.map((body) => body.id)).toEqual(['mine'])
    // The header Undo still has the user's own step.
    expect(store.canUndo).toBe(true)
  })
})
