// SPDX-License-Identifier: AGPL-3.0-or-later
import { request as httpRequest, createServer } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'

import { autoAccessEnabled, createBridge, createRequestGate, devAllowList } from './bridge.js'

import { LONG_CALL_TIMEOUT_MS } from '../src/ai/bridge/protocol.js'
import { LIMITS } from '../src/ai/tools/limits.js'

/**
 * The live bridge's host core (`TODO/ai-012`, Decision 11): timed access, origin gate, the call queue,
 * timeouts, and the tab dropping mid-call. Framework-free and transport-free — the Vite plugin
 * (`mcp/liveBridge.js`) is the thin host that wires it to HTTP and Vite's HMR socket. Here a "tab"
 * is a plain object with a `send`, which is all the core ever sees of one.
 */

function harness(options = {}) {
  let t = 5_000_000
  /** @type {string[]} */
  const logs = []
  /** @type {Array<{ ms: number, fn: () => void, cleared: boolean }>} */
  const timers = []
  const bridge = createBridge({
    now: () => t,
    log: (line) => logs.push(line),
    setTimer: (fn, ms) => {
      const timer = { ms, fn, cleared: false }
      timers.push(timer)
      return timer
    },
    clearTimer: (timer) => {
      if (timer) /** @type {any} */ (timer).cleared = true
    },
    ...options,
  })
  return {
    bridge,
    logs,
    timers,
    advance: (/** @type {number} */ ms) => {
      t += ms
    },
    fireTimers: () => {
      for (const timer of timers.splice(0)) if (!timer.cleared) timer.fn()
    },
  }
}

/** A tab: records what the host sent it. */
function fakeTab() {
  /** @type {any[]} */
  const inbox = []
  return { inbox, send: (/** @type {any} */ message) => inbox.push(message) }
}

const flush = () => new Promise((resolve) => setImmediate(resolve))

/** @param {{ bridge: import('./bridge.js').Bridge }} h @param {ReturnType<typeof fakeTab>} tab @param {string} lease */
function enable(h, tab, lease = 'tab') {
  h.bridge.tabMessage(tab, { type: 'hello' })
  h.bridge.tabMessage(tab, { type: 'access', lease })
}

describe('createBridge: explicit access leases', () => {
  it('refuses calls while access is off and does not create or return a pairing code', async () => {
    const { bridge } = harness()
    bridge.openLink('s1')
    const tab = fakeTab()
    enable({ bridge }, tab)
    bridge.tabMessage(tab, { type: 'access', lease: 'off' })
    const outcome = await bridge.call('s1', { name: 'create', input: {} })
    expect(outcome).toMatchObject({ kind: 'refused', text: expect.stringMatching(/access is off/i) })
    expect(outcome.kind === 'refused' ? outcome.text : '').not.toMatch(/[A-Z2-9]{4}-[A-Z2-9]{4}/)
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'off' })
  })

  it.each(['15m', '1h', 'tab', 'unlimited'])('routes calls during the %s lease', async (lease) => {
    const h = harness()
    h.bridge.openLink('s1')
    const tab = fakeTab()
    enable(h, tab, lease)
    expect(h.bridge.linkState('s1')).toBe('paired')
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'enabled', connection: 'connected' })
    const pending = h.bridge.call('s1', { name: 'create', input: { op: 'primitive.cuboid' }, request: 'a cube' })
    await flush()
    const forwarded = tab.inbox.at(-1)
    expect(forwarded).toMatchObject({ type: 'call', name: 'create', input: { op: 'primitive.cuboid' }, request: 'a cube' })
    h.bridge.tabMessage(tab, { type: 'result', id: forwarded.id, result: { applied: [{ bodyId: 'cuboid-x-1' }] } })
    expect(await pending).toEqual({ kind: 'result', result: { applied: [{ bodyId: 'cuboid-x-1' }] } })
  })

  it('revokes timed access at expiry and reports the expired state', async () => {
    const h = harness()
    h.bridge.openLink('s1')
    const tab = fakeTab()
    enable(h, tab, '15m')
    h.advance(15 * 60_000)
    h.fireTimers()
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'expired', connection: 'idle' })
    expect(await h.bridge.call('s1', { name: 'create', input: {} })).toMatchObject({ kind: 'refused', text: expect.stringMatching(/expired/i) })
  })

  it('says no tab is connected when none is, rather than that access is off', async () => {
    const h = harness()
    h.bridge.openLink('s1')
    expect(await h.bridge.call('s1', { name: 'describe_scene', input: {} })).toMatchObject({ kind: 'refused', text: expect.stringMatching(/no WarpCad tab is connected/i) })
  })

  it('ignores a result from a tab that has not introduced itself', () => {
    const { bridge } = harness()
    const stranger = fakeTab()
    expect(() => bridge.tabMessage(stranger, { type: 'result', id: 1, result: {} })).not.toThrow()
    expect(() => bridge.tabMessage(stranger, 'garbage')).not.toThrow()
  })
})

/** Enable a fresh tab for link `s1` and return it. */
async function paired() {
  const h = harness()
  h.bridge.openLink('s1')
  const tab = fakeTab()
  enable(h, tab)
  tab.inbox.length = 0
  return { ...h, tab }
}

describe('createBridge: one call at a time', () => {
  it('sends the tab the next call only after it has answered the last, in order', async () => {
    const { bridge, tab } = await paired()
    const first = bridge.call('s1', { name: 'create', input: { n: 1 } })
    const second = bridge.call('s1', { name: 'create', input: { n: 2 } })
    await flush()
    expect(tab.inbox).toHaveLength(1)
    expect(tab.inbox[0].input).toEqual({ n: 1 })
    bridge.tabMessage(tab, { type: 'result', id: tab.inbox[0].id, result: { ok: 1 } })
    expect(await first).toEqual({ kind: 'result', result: { ok: 1 } })
    await flush()
    expect(tab.inbox).toHaveLength(2)
    expect(tab.inbox[1].input).toEqual({ n: 2 })
    bridge.tabMessage(tab, { type: 'result', id: tab.inbox[1].id, result: { ok: 2 } })
    expect(await second).toEqual({ kind: 'result', result: { ok: 2 } })
  })

  it('fails an in-flight call when the tab drops and requires a new explicit lease after reload', async () => {
    const { bridge, tab } = await paired()
    const pending = bridge.call('s1', { name: 'create', input: {} })
    await flush()
    bridge.tabDisconnected(tab)
    const outcome = await pending
    expect(outcome.kind).toBe('refused')
    expect(/** @type {any} */ (outcome).text).toMatch(/closed|reloaded|disconnected/i)
    expect(/** @type {any} */ (outcome).text).toMatch(/get_timeline/)
    expect(bridge.linkState('s1')).toBe('waiting')
    expect(await bridge.call('s1', { name: 'create', input: {} })).toMatchObject({ kind: 'refused', text: expect.stringMatching(/no WarpCad tab is connected/i) })
    const reloaded = fakeTab()
    bridge.tabMessage(reloaded, { type: 'hello' })
    expect(await bridge.call('s1', { name: 'create', input: {} })).toMatchObject({ kind: 'refused', text: expect.stringMatching(/access is off/i) })
    enable({ bridge }, reloaded)
    expect(bridge.linkState('s1')).toBe('paired')
  })

  it('times out a call the tab never answers, says so, and ignores a late answer', async () => {
    const { bridge, tab, fireTimers } = await paired()
    const pending = bridge.call('s1', { name: 'create', input: {} })
    await flush()
    fireTimers()
    const outcome = await pending
    expect(outcome.kind).toBe('refused')
    expect(/** @type {any} */ (outcome).text).toMatch(/did not answer/i)
    expect(() => bridge.tabMessage(tab, { type: 'result', id: tab.inbox[0].id, result: {} })).not.toThrow()
  })

  it('gives lighten_part longer than the other calls: it runs for minutes (TODO/ai-086)', async () => {
    const { bridge, timers } = await paired()
    bridge.call('s1', { name: 'lighten_part', input: {} })
    await flush()
    const waits = timers.filter((timer) => !timer.cleared).map((timer) => timer.ms)
    expect(waits).toContain(LONG_CALL_TIMEOUT_MS.lighten_part)
    expect(LONG_CALL_TIMEOUT_MS.lighten_part).toBeGreaterThan(LIMITS.lightenSolveMs)
  })

  it('takes calls from any number of MCP sessions, one at a time on the one tab', async () => {
    const { bridge, tab } = await paired()
    bridge.openLink('s2')
    bridge.openLink('s3')
    expect(bridge.linkState('s2')).toBe('paired')
    const fromS1 = bridge.call('s1', { name: 'create', input: { n: 1 } })
    const fromS2 = bridge.call('s2', { name: 'create', input: { n: 2 } })
    await flush()
    expect(tab.inbox.filter((m) => m.type === 'call')).toHaveLength(1)
    bridge.tabMessage(tab, { type: 'result', id: tab.inbox.at(-1).id, result: { ok: 1 } })
    expect(await fromS1).toEqual({ kind: 'result', result: { ok: 1 } })
    await flush()
    const second = tab.inbox.filter((m) => m.type === 'call').at(-1)
    expect(second.input).toEqual({ n: 2 })
    bridge.tabMessage(tab, { type: 'result', id: second.id, result: { ok: 2 } })
    expect(await fromS2).toEqual({ kind: 'result', result: { ok: 2 } })
  })

  it('ending one session fails only its own in-flight call', async () => {
    const { bridge, tab } = await paired()
    bridge.openLink('s2')
    const fromS2 = bridge.call('s2', { name: 'create', input: {} })
    await flush()
    bridge.closeLink('s2')
    expect(await fromS2).toMatchObject({ kind: 'refused', text: expect.stringMatching(/session ended/i) })
    const fromS1 = bridge.call('s1', { name: 'describe_scene', input: {} })
    await flush()
    bridge.tabMessage(tab, { type: 'result', id: tab.inbox.at(-1).id, result: { count: 0 } })
    expect(await fromS1).toEqual({ kind: 'result', result: { count: 0 } })
  })
})

describe('createBridge: sessionless links (TODO/FIND-ai-062)', () => {
  it('opens a peer link once however often it is named, routes its calls, and logs it whole', async () => {
    const h = harness()
    const link = 'peer:127.0.0.1 claude-code'
    h.bridge.openLink(link)
    h.bridge.openLink(link) // every 2026-07-28 request names the link again
    expect(h.logs.filter((line) => line.endsWith(': opened'))).toEqual([`session ${link}: opened`])
    const tab = fakeTab()
    enable(h, tab)
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', connection: 'connected' })
    const pending = h.bridge.call(link, { name: 'describe_scene', input: {} })
    await flush()
    const sent = tab.inbox.find((message) => message.type === 'call')
    h.bridge.tabMessage(tab, { type: 'result', id: sent.id, result: { bodies: [] } })
    expect(await pending).toEqual({ kind: 'result', result: { bodies: [] } })

    h.bridge.closeLink(link)
    expect(h.logs).toContain(`session ${link}: closed`)
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', connection: 'idle' })
  })

  it('still shortens a session id in its log lines', () => {
    const h = harness()
    h.bridge.openLink('0123456789abcdef-secretish')
    expect(h.logs).toContain('session 01234567: opened')
  })
})

describe('createBridge: several tabs', () => {
  it('sends calls to the enabled tab that said hello last, and tells the other it is on standby', async () => {
    const { bridge, tab } = await paired()
    const second = fakeTab()
    enable({ bridge }, second)
    expect(second.inbox.at(-1)).toMatchObject({ type: 'status', connection: 'connected', reason: '' })
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'enabled', connection: 'idle', reason: expect.stringMatching(/another WarpCad tab/i) })
    const pending = bridge.call('s1', { name: 'describe_scene', input: {} })
    await flush()
    expect(second.inbox.at(-1)).toMatchObject({ type: 'call' })
    bridge.tabMessage(second, { type: 'result', id: second.inbox.at(-1).id, result: { from: 'second' } })
    expect(await pending).toEqual({ kind: 'result', result: { from: 'second' } })
    // Focus returns to the first tab: it says hello again and takes the next call.
    bridge.tabMessage(tab, { type: 'hello' })
    const next = bridge.call('s1', { name: 'describe_scene', input: {} })
    await flush()
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'call' })
    bridge.tabMessage(tab, { type: 'result', id: tab.inbox.at(-1).id, result: { from: 'first' } })
    expect(await next).toEqual({ kind: 'result', result: { from: 'first' } })
  })

  it('a call already sent keeps its tab when another tab takes focus', async () => {
    const { bridge, tab } = await paired()
    const second = fakeTab()
    bridge.tabMessage(second, { type: 'hello' })
    bridge.tabMessage(second, { type: 'access', lease: 'tab' })
    const pending = bridge.call('s1', { name: 'create', input: {} })
    await flush()
    const sent = second.inbox.at(-1)
    bridge.tabMessage(tab, { type: 'hello' })
    bridge.tabMessage(second, { type: 'result', id: sent.id, result: { ok: true } })
    expect(await pending).toEqual({ kind: 'result', result: { ok: true } })
  })

  it('skips a tab whose access is off', async () => {
    const { bridge, tab } = await paired()
    const second = fakeTab()
    enable({ bridge }, second)
    bridge.tabMessage(second, { type: 'access', lease: 'off' })
    const pending = bridge.call('s1', { name: 'describe_scene', input: {} })
    await flush()
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'call' })
    bridge.tabMessage(tab, { type: 'result', id: tab.inbox.at(-1).id, result: {} })
    await pending
  })
})

describe('createBridge: automatic access on the local hosts (TODO/ai-059)', () => {
  it('gives a tab a this-tab lease when it says hello, with nothing done in the window', async () => {
    const h = harness({ autoAccess: true })
    h.bridge.openLink('s1')
    const tab = fakeTab()
    h.bridge.tabMessage(tab, { type: 'hello' })
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'enabled', connection: 'connected' })
    const pending = h.bridge.call('s1', { name: 'describe_scene', input: {} })
    await flush()
    h.bridge.tabMessage(tab, { type: 'result', id: tab.inbox.at(-1).id, result: { count: 0 } })
    expect(await pending).toEqual({ kind: 'result', result: { count: 0 } })
  })

  it('keeps a tab off once it turned access off, through later hellos', async () => {
    const h = harness({ autoAccess: true })
    h.bridge.openLink('s1')
    const tab = fakeTab()
    h.bridge.tabMessage(tab, { type: 'hello' })
    h.bridge.tabMessage(tab, { type: 'access', lease: 'off' })
    h.bridge.tabMessage(tab, { type: 'hello' })
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'off' })
    expect(await h.bridge.call('s1', { name: 'create', input: {} })).toMatchObject({ kind: 'refused', text: expect.stringMatching(/access is off/i) })
  })

  it('does not replace a lease the tab chose', () => {
    const h = harness({ autoAccess: true })
    const tab = fakeTab()
    h.bridge.tabMessage(tab, { type: 'hello' })
    h.bridge.tabMessage(tab, { type: 'access', lease: '15m' })
    h.bridge.tabMessage(tab, { type: 'hello' })
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'enabled', expiresAt: expect.any(Number) })
  })

  it('is off without the option, so a fresh tab starts with access off', () => {
    const h = harness()
    const tab = fakeTab()
    h.bridge.tabMessage(tab, { type: 'hello' })
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'status', access: 'off' })
  })

  it.each([
    [undefined, true],
    ['', true],
    ['auto', true],
    ['explicit', false],
    [' EXPLICIT ', false],
  ])('autoAccessEnabled(%j) is %s', (raw, expected) => {
    expect(autoAccessEnabled(raw)).toBe(expected)
  })
})

describe('createBridge: no code handshake', () => {
  it('ignores legacy code-pair messages and never returns a pairing code', async () => {
    const { bridge, tab, logs } = await paired()
    const pending = bridge.call('s1', { name: 'describe_scene', input: {} })
    await flush()
    expect(tab.inbox[0]).toMatchObject({ type: 'call', name: 'describe_scene' })
    bridge.tabMessage(tab, { type: 'pair', code: 'K7Q4-FX2M' })
    expect(tab.inbox.at(-1)).toMatchObject({ type: 'call' })
    bridge.tabMessage(tab, { type: 'result', id: tab.inbox[0].id, result: { count: 0 } })
    const outcome = await pending
    bridge.tabDisconnected(tab)
    bridge.close()
    expect(logs.length).toBeGreaterThan(0)
    expect(JSON.stringify(outcome)).not.toMatch(/[A-Z2-9]{4}-[A-Z2-9]{4}/)
    expect(logs.join('\n')).not.toMatch(/[A-Z2-9]{4}-[A-Z2-9]{4}/)
  })
})

describe('createRequestGate (origin allow-list, over a real loopback socket)', () => {
  /** @type {import('node:http').Server | null} */
  let server = null
  afterEach(async () => {
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)))
    server = null
  })

  /**
   * @param {Record<string, string>} headers
   * @returns {Promise<number>}
   */
  async function statusFor(headers) {
    const port = /** @type {import('node:net').AddressInfo} */ (server?.address()).port
    return new Promise((resolve, reject) => {
      const req = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
        res.resume()
        resolve(res.statusCode ?? 0)
      })
      req.on('error', reject)
      req.end('{}')
    })
  }

  async function listen() {
    server = createServer()
    await new Promise((resolve) => /** @type {import('node:http').Server} */ (server).listen(0, '127.0.0.1', () => resolve(undefined)))
    const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port
    const gate = createRequestGate(devAllowList(port))
    server.on('request', (req, res) => {
      const refused = gate({ origin: req.headers.origin, host: req.headers.host })
      res.statusCode = refused ? 403 : 200
      res.end(refused ?? 'ok')
    })
    return port
  }

  it('lets Claude Code in (no Origin header) and the app’s own dev origins', async () => {
    const port = await listen()
    expect(await statusFor({})).toBe(200)
    expect(await statusFor({ origin: `http://localhost:${port}` })).toBe(200)
    expect(await statusFor({ origin: `http://127.0.0.1:${port}` })).toBe(200)
  })

  it('refuses a foreign Origin — any web page, including another local dev server', async () => {
    const port = await listen()
    expect(await statusFor({ origin: 'https://evil.example' })).toBe(403)
    expect(await statusFor({ origin: 'http://localhost:9999' })).toBe(403)
    expect(await statusFor({ origin: 'null' })).toBe(403)
    expect(port).toBeGreaterThan(0)
  })

  it('refuses a Host that is not loopback (DNS rebinding)', async () => {
    const port = await listen()
    expect(await statusFor({ host: `evil.example:${port}` })).toBe(403)
  })
})
