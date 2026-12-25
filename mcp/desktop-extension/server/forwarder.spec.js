// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CALL_TIMEOUT_MS as HOST_TIMEOUT_MS, LONG_CALL_TIMEOUT_MS as HOST_LONG_TIMEOUT_MS } from '../../../src/ai/bridge/protocol.js'
import * as limits from './forwarder.js'
import {
  CALL_TIMEOUT_MS,
  FIRST_PORT,
  NOT_REACHABLE,
  PROBE_TIMEOUT_MS,
  createForwarder,
  parseReply,
  settingOrUndefined,
} from './forwarder.js'

const INIT = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }
const WARPCAD_INIT = { jsonrpc: '2.0', id: 1, result: { serverInfo: { name: 'warpcad-native' } } }

/**
 * A fake `fetch` driven by a handler.
 *
 * @param {(url: string, init: RequestInit) => Response} handler Throws to simulate a closed port.
 * @returns {{ fetch: typeof fetch, calls: { url: string, init: RequestInit }[] }}
 */
function fakeFetch(handler) {
  /** @type {{ url: string, init: RequestInit }[]} */
  const calls = []
  return {
    calls,
    fetch: /** @type {typeof fetch} */ (
      async (url, init = {}) => {
        calls.push({ url: String(url), init })
        return handler(String(url), init)
      }
    ),
  }
}

/**
 * @param {unknown} body
 * @param {Record<string, string>} [headers]
 * @returns {Response}
 */
const json = (body, headers = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json', ...headers } })

/** @returns {never} */
function refused() {
  throw new TypeError('ECONNREFUSED')
}

/**
 * @param {RequestInit} init
 * @returns {Record<string, string>}
 */
const headersOf = (init) => /** @type {Record<string, string>} */ (init.headers)

/**
 * A listener that accepts a request and never answers it: only the request's own signal ends it,
 * as with the real `fetch`.
 *
 * @param {RequestInit} init
 * @returns {Response}
 */
const hang = (init) =>
  /** @type {Response} */ (
    /** @type {unknown} */ (
      new Promise((_resolve, reject) =>
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason)),
      )
    )
  )

describe('parseReply', () => {
  it('reads a JSON body as one message', () => {
    expect(parseReply('application/json', '{"id":1,"result":{}}')).toEqual([{ id: 1, result: {} }])
  })
  it('reads an event stream, skipping the empty priming event', () => {
    const body = 'data: \nid: 0\nretry: 3000\n\ndata: {"id":2,"result":{"ok":true}}\n\n'
    expect(parseReply('text/event-stream', body)).toEqual([{ id: 2, result: { ok: true } }])
  })
  it('returns nothing for an empty body (a 202 reply)', () => {
    expect(parseReply('', '')).toEqual([])
  })
  it('skips an event that is not JSON', () => {
    expect(parseReply('text/event-stream', 'data: nope\n\ndata: {"id":3}\n\n')).toEqual([{ id: 3 }])
  })
})

describe('settingOrUndefined', () => {
  it('treats empty and unfilled placeholders as unset', () => {
    expect(settingOrUndefined('')).toBeUndefined()
    expect(settingOrUndefined('  ')).toBeUndefined()
    expect(settingOrUndefined('${user_config.endpoint}')).toBeUndefined()
    expect(settingOrUndefined(undefined)).toBeUndefined()
    expect(settingOrUndefined(' http://x/mcp ')).toBe('http://x/mcp')
  })
})

describe('createForwarder discovery', () => {
  it('finds WarpCad on a later port and keeps its session id', async () => {
    const { fetch, calls } = fakeFetch((url) =>
      url.includes(`:${FIRST_PORT + 1}/`) ? json(WARPCAD_INIT, { 'mcp-session-id': 's1' }) : refused(),
    )
    const forwarder = createForwarder({ fetch })
    expect(await forwarder.forward(INIT)).toEqual([WARPCAD_INIT])
    await forwarder.forward({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    const last = calls[calls.length - 1]
    expect(last.url).toBe(`http://127.0.0.1:${FIRST_PORT + 1}/mcp`)
    expect(headersOf(last.init)['mcp-session-id']).toBe('s1')
  })

  it('skips a server on the port that is not WarpCad', async () => {
    const { fetch } = fakeFetch((url) => {
      if (url.includes(`:${FIRST_PORT}/`)) {
        return json({ jsonrpc: '2.0', id: 1, result: { serverInfo: { name: 'something-else' } } })
      }
      return url.includes(`:${FIRST_PORT + 1}/`) ? json(WARPCAD_INIT) : refused()
    })
    expect(await createForwarder({ fetch }).forward(INIT)).toEqual([WARPCAD_INIT])
  })

  it('answers with a plain-words error when WarpCad is not open', async () => {
    const { fetch } = fakeFetch(refused)
    const [reply] = await createForwarder({ fetch }).forward(INIT)
    expect(reply.error?.code).toBe(NOT_REACHABLE)
    expect(reply.error?.message).toMatch(/Open the WarpCad app/)
    expect(reply.id).toBe(1)
  })

  it('does not search when an endpoint is given, and sends the token', async () => {
    const { fetch, calls } = fakeFetch(() => json(WARPCAD_INIT))
    const forwarder = createForwarder({ fetch, endpoint: 'http://192.168.1.20:5184/mcp', token: 'abc' })
    await forwarder.forward(INIT)
    expect(calls.map((c) => c.url)).toEqual(['http://192.168.1.20:5184/mcp'])
    expect(headersOf(calls[0].init).authorization).toBe('Bearer abc')
  })
})

describe('createForwarder messages', () => {
  it('returns no reply for an accepted notification', async () => {
    const { fetch } = fakeFetch((url, init) =>
      JSON.parse(String(init.body)).method === 'initialize' ? json(WARPCAD_INIT) : new Response(null, { status: 202 }),
    )
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp' })
    await forwarder.forward(INIT)
    expect(await forwarder.forward({ jsonrpc: '2.0', method: 'notifications/initialized' })).toEqual([])
  })

  it('re-initialises once when the app forgot the session (HTTP 404)', async () => {
    let initCount = 0
    const { fetch } = fakeFetch((url, init) => {
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') {
        initCount += 1
        return json(WARPCAD_INIT, { 'mcp-session-id': `s${initCount}` })
      }
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 })
      if (headersOf(init)['mcp-session-id'] === 's1') return new Response('gone', { status: 404 })
      return json({ jsonrpc: '2.0', id: message.id, result: { tools: [] } })
    })
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp' })
    await forwarder.forward(INIT)
    const reply = await forwarder.forward({ jsonrpc: '2.0', id: 7, method: 'tools/list' })
    expect(initCount).toBe(2)
    expect(reply).toEqual([{ jsonrpc: '2.0', id: 7, result: { tools: [] } }])
  })

  it('explains a missing token on HTTP 401', async () => {
    const { fetch } = fakeFetch((url, init) =>
      JSON.parse(String(init.body)).method === 'initialize' ? json(WARPCAD_INIT) : new Response('no', { status: 401 }),
    )
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp' })
    await forwarder.forward(INIT)
    const [reply] = await forwarder.forward({ jsonrpc: '2.0', id: 3, method: 'tools/list' })
    expect(reply.error?.message).toMatch(/access token/)
  })
})

describe('createForwarder reconnects (ai-066)', () => {
  const LIST = { jsonrpc: '2.0', id: 5, method: 'tools/list' }

  /**
   * A fake app that can be closed, reopened and moved between ports.
   *
   * @param {{ port: number|null }} app The port it listens on; null while closed.
   */
  function appOn(app) {
    let sessions = 0
    return fakeFetch((url, init) => {
      if (app.port === null || !url.includes(`:${app.port}/`)) return refused()
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') {
        sessions += 1
        return json(WARPCAD_INIT, { 'mcp-session-id': `s${sessions}` })
      }
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 })
      return json({ jsonrpc: '2.0', id: message.id, result: { tools: [] } })
    })
  }

  const ok = { jsonrpc: '2.0', id: 5, result: { tools: [] } }

  it('works again when the app is closed, then reopened on the same port', async () => {
    const app = { port: /** @type {number|null} */ (FIRST_PORT) }
    const { fetch } = appOn(app)
    const forwarder = createForwarder({ fetch })
    await forwarder.forward(INIT)
    expect(await forwarder.forward(LIST)).toEqual([ok])
    app.port = null
    const [failed] = await forwarder.forward(LIST)
    expect(failed.error?.code).toBe(NOT_REACHABLE)
    app.port = FIRST_PORT
    expect(await forwarder.forward(LIST)).toEqual([ok])
  })

  it('finds the app again when it reopens on another port', async () => {
    const app = { port: /** @type {number|null} */ (FIRST_PORT) }
    const { fetch, calls } = appOn(app)
    const forwarder = createForwarder({ fetch })
    await forwarder.forward(INIT)
    app.port = null
    await forwarder.forward(LIST)
    app.port = FIRST_PORT + 3
    expect(await forwarder.forward(LIST)).toEqual([ok])
    expect(calls[calls.length - 1].url).toBe(`http://127.0.0.1:${FIRST_PORT + 3}/mcp`)
  })

  it('connects on the first call when Claude started before the app', async () => {
    const app = { port: /** @type {number|null} */ (null) }
    const { fetch } = appOn(app)
    const forwarder = createForwarder({ fetch })
    const [failed] = await forwarder.forward(INIT)
    expect(failed.error?.code).toBe(NOT_REACHABLE)
    app.port = FIRST_PORT + 1
    expect(await forwarder.forward(LIST)).toEqual([ok])
  })

  it('makes one search for two concurrent calls', async () => {
    const app = { port: /** @type {number|null} */ (null) }
    const { fetch, calls } = appOn(app)
    const forwarder = createForwarder({ fetch })
    await forwarder.forward(INIT)
    app.port = FIRST_PORT + 2
    const before = calls.length
    const replies = await Promise.all([forwarder.forward(LIST), forwarder.forward({ ...LIST, id: 6 })])
    expect(replies[0]).toEqual([ok])
    expect(replies[1]).toEqual([{ ...ok, id: 6 }])
    const initializes = calls.slice(before).filter((c) => JSON.parse(String(c.init.body)).method === 'initialize')
    expect(initializes.filter((c) => c.url.includes(`:${FIRST_PORT + 2}/`))).toHaveLength(1)
  })

  it('does not resend a call that failed in a way that is not a refused connection', async () => {
    let listCalls = 0
    const { fetch } = fakeFetch((url, init) => {
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 })
      listCalls += 1
      throw new Error('The operation was aborted due to timeout')
    })
    const forwarder = createForwarder({ fetch })
    await forwarder.forward(INIT)
    const [failed] = await forwarder.forward(LIST)
    expect(failed.error?.code).toBe(NOT_REACHABLE)
    expect(listCalls).toBe(1)
  })

  it('lets a fixed endpoint retry without searching other ports', async () => {
    const app = { port: /** @type {number|null} */ (FIRST_PORT) }
    const { fetch, calls } = appOn(app)
    const forwarder = createForwarder({ fetch, endpoint: `http://127.0.0.1:${FIRST_PORT}/mcp` })
    await forwarder.forward(INIT)
    app.port = null
    await forwarder.forward(LIST)
    app.port = FIRST_PORT
    expect(await forwarder.forward(LIST)).toEqual([ok])
    expect(new Set(calls.map((c) => c.url))).toEqual(new Set([`http://127.0.0.1:${FIRST_PORT}/mcp`]))
  })
})

describe('createForwarder close (ai-067)', () => {
  it('ends the session with DELETE, carrying the session id and the token', async () => {
    const { fetch, calls } = fakeFetch((url, init) =>
      init.method === 'DELETE' ? new Response(null, { status: 200 }) : json(WARPCAD_INIT, { 'mcp-session-id': 's1' }),
    )
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp', token: 'abc' })
    await forwarder.forward(INIT)
    await forwarder.close()
    const last = calls[calls.length - 1]
    expect(last.init.method).toBe('DELETE')
    expect(last.url).toBe('http://127.0.0.1:5184/mcp')
    expect(headersOf(last.init)['mcp-session-id']).toBe('s1')
    expect(headersOf(last.init).authorization).toBe('Bearer abc')
  })

  it('sends nothing when there is no session to end', async () => {
    const { fetch, calls } = fakeFetch(refused)
    const forwarder = createForwarder({ fetch })
    await forwarder.close()
    expect(calls).toEqual([])
  })

  it('gives up on a DELETE that does not answer within the timeout', async () => {
    const { fetch } = fakeFetch((url, init) => {
      if (init.method !== 'DELETE') return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
      return /** @type {Response} */ (
        /** @type {unknown} */ (
          new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
        )
      )
    })
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp' })
    await forwarder.forward(INIT)
    const started = Date.now()
    await expect(forwarder.close({ timeoutMs: 50 })).resolves.toBeUndefined()
    expect(Date.now() - started).toBeLessThan(2_000)
  })

  it('swallows a refused DELETE: the app may already be gone', async () => {
    const { fetch } = fakeFetch((url, init) => (init.method === 'DELETE' ? refused() : json(WARPCAD_INIT, { 'mcp-session-id': 's1' })))
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp' })
    await forwarder.forward(INIT)
    await expect(forwarder.close()).resolves.toBeUndefined()
  })
})

describe('createForwarder keeps the token off the port search (ai-071)', () => {
  /** What the Mac app answers a request without its token (`gate.rs` TOKEN_REFUSAL, 401 + `www-authenticate`). */
  const HOST_401_BODY = {
    jsonrpc: '2.0',
    id: null,
    error: {
      code: -32000,
      message:
        'Refused: this WarpCad server needs its access token. Copy it from Assistant → Live MCP access in WarpCad.',
    },
  }
  const hostRefusal = () =>
    new Response(JSON.stringify(HOST_401_BODY), {
      status: 401,
      headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer' },
    })
  /** @param {RequestInit} init */
  const hasToken = (init) => Boolean(headersOf(init).authorization)

  it('sends no probe the Authorization header when a token is set and the address is empty', async () => {
    // Every port answers, and none is WarpCad: a squatter on each.
    const { fetch, calls } = fakeFetch(() => new Response('nope', { status: 404 }))
    await createForwarder({ fetch, token: 'secret' }).forward(INIT)
    expect(calls.length).toBeGreaterThan(1)
    expect(calls.filter((c) => hasToken(c.init))).toEqual([])
  })

  it('finds WarpCad without the token and keeps it off every later call when the host needs none', async () => {
    const { fetch, calls } = fakeFetch(() => json(WARPCAD_INIT, { 'mcp-session-id': 's1' }))
    const forwarder = createForwarder({ fetch, token: 'secret' })
    await forwarder.forward(INIT)
    await forwarder.forward({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    await forwarder.close()
    expect(calls.filter((c) => hasToken(c.init))).toEqual([])
  })

  it('still sends the token to a configured address', async () => {
    const { fetch, calls } = fakeFetch(() => json(WARPCAD_INIT))
    await createForwarder({ fetch, endpoint: 'http://192.168.1.20:5184/mcp', token: 'secret' }).forward(INIT)
    expect(headersOf(calls[0].init).authorization).toBe('Bearer secret')
  })

  it('sends a searched port that answers with the app\'s own 401 no second request and no token (ai-075)', async () => {
    const { fetch, calls } = fakeFetch((url) => (url.includes(`:${FIRST_PORT + 2}/`) ? hostRefusal() : refused()))
    const [reply] = await createForwarder({ fetch, token: 'secret' }).forward(INIT)
    expect(reply.error?.code).toBe(NOT_REACHABLE)
    expect(calls.filter((c) => c.url.includes(`:${FIRST_PORT + 2}/`))).toHaveLength(1)
    expect(calls.filter((c) => hasToken(c.init))).toEqual([])
  })

  it('never sends the token to a 401 that does not identify itself as WarpCad', async () => {
    const { fetch, calls } = fakeFetch(() => new Response('Unauthorized', { status: 401 }))
    const [reply] = await createForwarder({ fetch, token: 'secret' }).forward(INIT)
    expect(reply.error?.code).toBe(NOT_REACHABLE)
    expect(calls.filter((c) => hasToken(c.init))).toEqual([])
  })

  it('never sends the token to a 401 whose JSON error is some other server', async () => {
    const other = () =>
      new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Unauthorized' } }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      })
    const { fetch, calls } = fakeFetch(other)
    await createForwarder({ fetch, token: 'secret' }).forward(INIT)
    expect(calls.filter((c) => hasToken(c.init))).toEqual([])
  })
})

describe('createForwarder gives up on a listener that never answers (ai-075)', () => {
  const LIST = { jsonrpc: '2.0', id: 5, method: 'tools/list' }

  it('moves the search on to the next port and finds the app there', async () => {
    const { fetch } = fakeFetch((url, init) => {
      if (url.includes(`:${FIRST_PORT}/`)) return hang(init)
      return url.includes(`:${FIRST_PORT + 1}/`) ? json(WARPCAD_INIT) : refused()
    })
    const started = Date.now()
    expect(await createForwarder({ fetch }).forward(INIT)).toEqual([WARPCAD_INIT])
    expect(Date.now() - started).toBeLessThan(PROBE_TIMEOUT_MS + 1_000)
  })

  it('keeps the limits under the host\'s patience: short for a probe, past 60 s for a call', () => {
    expect(PROBE_TIMEOUT_MS).toBe(1_500)
    expect(CALL_TIMEOUT_MS).toBe(70_000)
  })

  it('answers a hung call once with "may or may not have completed" and does not send it again', async () => {
    let listCalls = 0
    const { fetch } = fakeFetch((url, init) => {
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 })
      listCalls += 1
      return hang(init)
    })
    const forwarder = createForwarder({ fetch, callTimeoutMs: 40, probeTimeoutMs: 40 })
    await forwarder.forward(INIT)
    const replies = await forwarder.forward(LIST)
    expect(replies).toHaveLength(1)
    expect(replies[0].error?.message).toMatch(/may or may not have completed/)
    expect(listCalls).toBe(1)
  })

  it('still says the call may have completed when the app has stopped answering altogether', async () => {
    let hung = false
    const { fetch, calls } = fakeFetch((url, init) => {
      if (!url.includes(`:${FIRST_PORT}/`)) return refused()
      if (hung) return hang(init)
      return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
    })
    const forwarder = createForwarder({ fetch, callTimeoutMs: 40, probeTimeoutMs: 40 })
    await forwarder.forward(INIT)
    hung = true
    const [reply] = await forwarder.forward(LIST)
    expect(reply.error?.message).toMatch(/may or may not have completed/)
    expect(reply.error?.message).not.toMatch(/reconnected/)
    expect(calls.filter((c) => String(c.init.body).includes('tools/list'))).toHaveLength(1)
  })

  it('gives up on a hung call resent after the app forgot the session', async () => {
    let restarted = false
    const { fetch } = fakeFetch((url, init) => {
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') return json(WARPCAD_INIT, { 'mcp-session-id': restarted ? 's2' : 's1' })
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 })
      if (headersOf(init)['mcp-session-id'] === 's1') return new Response('gone', { status: 404 })
      return hang(init)
    })
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp', callTimeoutMs: 40 })
    await forwarder.forward(INIT)
    restarted = true
    const [reply] = await forwarder.forward(LIST)
    expect(reply.error?.message).toMatch(/may or may not have completed/)
  })

  it('answers initialize with the not-open error when a configured address never answers', async () => {
    const { fetch } = fakeFetch((url, init) => hang(init))
    const forwarder = createForwarder({ fetch, endpoint: 'http://192.168.1.20:5184/mcp', probeTimeoutMs: 40 })
    const [reply] = await forwarder.forward(INIT)
    expect(reply.error?.message).toMatch(/Open the WarpCad app on this computer/)
  })

  it('closes within its limit while a probe hangs', async () => {
    const { fetch, calls } = fakeFetch((url, init) => hang(init))
    const forwarder = createForwarder({ fetch, probeTimeoutMs: 5_000 })
    void forwarder.forward(INIT)
    const started = Date.now()
    await forwarder.close({ timeoutMs: 50 })
    expect(Date.now() - started).toBeLessThan(1_000)
    expect(calls.filter((c) => c.init.method === 'DELETE')).toEqual([])
  })
})

describe('createForwarder waits longer for a long tool (ai-089)', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  /** `AbortSignal.timeout` on the fake clock, so minutes pass at once. */
  function fakeClock() {
    vi.useFakeTimers()
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController()
      setTimeout(() => controller.abort(new DOMException('timed out', 'TimeoutError')), ms)
      return controller.signal
    })
  }

  /**
   * A forwarder, initialised, whose app never answers a tool call; `replies` is set if it gives up.
   *
   * @param {string} tool
   */
  async function unanswered(tool) {
    fakeClock()
    const { fetch } = fakeFetch((url, init) => {
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 })
      return hang(init)
    })
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp' })
    await forwarder.forward(INIT)
    /** @type {{ replies?: import('./forwarder.js').JsonRpcMessage[] }} */
    const state = {}
    void forwarder
      .forward({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: tool, arguments: {} } })
      .then((replies) => (state.replies = replies))
    return state
  }

  it('still waits for lighten_part after the app would have refused it', async () => {
    const state = await unanswered('lighten_part')
    await vi.advanceTimersByTimeAsync(HOST_LONG_TIMEOUT_MS.lighten_part)
    expect(state.replies).toBeUndefined()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(state.replies?.[0].error?.message).toMatch(/may or may not have completed/)
  })

  it('gives up on another tool after 70 s', async () => {
    const state = await unanswered('create')
    await vi.advanceTimersByTimeAsync(69_000)
    expect(state.replies).toBeUndefined()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(state.replies?.[0].error?.message).toMatch(/may or may not have completed/)
  })

  it('outlasts the app on every limit, so the app answers first', () => {
    expect(limits.CALL_TIMEOUT_MS).toBeGreaterThan(HOST_TIMEOUT_MS)
    expect(Object.keys(limits.LONG_CALL_TIMEOUT_MS ?? {})).toEqual(Object.keys(HOST_LONG_TIMEOUT_MS))
    for (const [tool, ms] of Object.entries(HOST_LONG_TIMEOUT_MS)) {
      expect(limits.LONG_CALL_TIMEOUT_MS[tool]).toBeGreaterThan(ms)
    }
  })
})
