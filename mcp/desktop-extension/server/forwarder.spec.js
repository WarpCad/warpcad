// SPDX-License-Identifier: AGPL-3.0-or-later
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { resolve as resolvePath } from 'node:path'
import { createInterface } from 'node:readline'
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

describe('createForwarder passes notifications on as they arrive (ai-095)', () => {
  const CALL = { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'lighten_part', _meta: { progressToken: 1 } } }
  const ANSWER = { jsonrpc: '2.0', id: 9, result: { content: [{ type: 'text', text: 'Würfel · 20 g — 🎲' }] } }
  /** @param {number} progress */
  const note = (progress) => ({
    jsonrpc: '2.0',
    method: 'notifications/progress',
    params: { progressToken: 1, progress, message: 'still at it — ⏳' },
  })
  const sse = (/** @type {unknown} */ message, eol = '\n') => `event: message${eol}data: ${JSON.stringify(message)}${eol}${eol}`

  /**
   * An event-stream reply the test feeds by hand.
   *
   * @returns {{ response: Response, push: (chunk: string|Uint8Array) => void, end: () => void, fail: (error: unknown) => void }}
   */
  function stream(headers = {}) {
    /** @type {ReadableStreamDefaultController<Uint8Array>} */
    let controller
    const body = new ReadableStream({ start: (c) => void (controller = c) })
    return {
      response: new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream', ...headers } }),
      push: (chunk) => controller.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk),
      end: () => controller.close(),
      fail: (error) => controller.error(error),
    }
  }

  /**
   * A forwarder with a session, whose calls are answered by `onCall`.
   *
   * @param {(message: any, init: RequestInit) => Response} onCall
   */
  async function connected(onCall) {
    /** @type {any[]} */
    const relayed = []
    const { fetch, calls } = fakeFetch((url, init) => {
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 })
      return onCall(message, init)
    })
    const forwarder = createForwarder({
      fetch,
      endpoint: 'http://127.0.0.1:5184/mcp',
      onNotification: (message) => relayed.push(message),
    })
    await forwarder.forward(INIT)
    return { forwarder, relayed, calls }
  }

  /** Let the pending reads run. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

  /**
   * Run one call over a stream that delivers `chunks`.
   *
   * @param {(string|Uint8Array)[]} chunks
   */
  async function over(chunks) {
    const s = stream()
    const { forwarder, relayed } = await connected(() => s.response)
    for (const chunk of chunks) s.push(chunk)
    s.end()
    return { replies: await forwarder.forward(CALL), relayed }
  }

  it('relays progress before the app has answered', async () => {
    const s = stream()
    const { forwarder, relayed } = await connected(() => s.response)
    /** @type {unknown} */
    let replies
    const call = forwarder.forward(CALL).then((r) => (replies = r))
    s.push(sse(note(1)))
    await settle()
    expect(relayed).toEqual([note(1)])
    expect(replies).toBeUndefined()
    s.push(sse(ANSWER))
    s.end()
    await call
    expect(replies).toEqual([ANSWER])
    expect(relayed).toEqual([note(1)])
  })

  it('reads events split at any byte, inside a UTF-8 character and inside a CRLF', async () => {
    for (const eol of ['\n', '\r\n']) {
      const bytes = new TextEncoder().encode(sse(note(1), eol) + sse(note(2), eol) + sse(ANSWER, eol))
      for (let cut = 1; cut < bytes.length; cut += 1) {
        const { replies, relayed } = await over([bytes.slice(0, cut), bytes.slice(cut)])
        expect([relayed, replies], `cut at ${cut}`).toEqual([[note(1), note(2)], [ANSWER]])
      }
      const single = await over(Array.from(bytes, (byte) => new Uint8Array([byte])))
      expect([single.relayed, single.replies]).toEqual([[note(1), note(2)], [ANSWER]])
    }
  })

  it('reads several events in one chunk, multi-line data, comments and empty events', async () => {
    const { replies, relayed } = await over([
      ': keep-alive\n\n\n\ndata: \nid: 0\nretry: 3000\n\n' +
        'data: {"jsonrpc":"2.0",\ndata: "method":"notifications/message"}\n\ndata: nope\n\n' +
        sse(note(1)) +
        sse(ANSWER),
    ])
    expect(relayed).toEqual([{ jsonrpc: '2.0', method: 'notifications/message' }, note(1)])
    expect(replies).toEqual([ANSWER])
  })

  it('reads a last event that has no blank line after it, as before', async () => {
    const { replies } = await over([sse(note(1)), `data: ${JSON.stringify(ANSWER)}`])
    expect(replies).toEqual([ANSWER])
  })

  it('holds a request from the app with the reply: only notifications go early', async () => {
    const asked = { jsonrpc: '2.0', id: 'srv-1', method: 'roots/list' }
    const { replies, relayed } = await over([sse(asked) + sse(ANSWER)])
    expect(relayed).toEqual([])
    expect(replies).toEqual([asked, ANSWER])
  })

  it('answers a stream that breaks after progress once, and does not send the call again', async () => {
    for (const error of [new TypeError('terminated'), new TypeError('ECONNREFUSED')]) {
      const s = stream()
      const { forwarder, relayed, calls } = await connected(() => s.response)
      const call = forwarder.forward(CALL)
      s.push(sse(note(1)))
      await settle()
      s.fail(error)
      const replies = await call
      expect(relayed).toEqual([note(1)])
      expect(replies).toHaveLength(1)
      expect(replies[0]).toMatchObject({ id: 9, error: { code: NOT_REACHABLE } })
      expect(replies[0].error?.message).toMatch(/may or may not have completed/)
      expect(calls.filter((c) => String(c.init.body).includes('lighten_part'))).toHaveLength(1)
    }
  })

  it('answers a timeout in the middle of a stream as unanswered', async () => {
    const s = stream()
    const { forwarder, relayed } = await connected(() => s.response)
    const call = forwarder.forward(CALL)
    s.push(sse(note(1)))
    await settle()
    s.fail(new DOMException('timed out', 'TimeoutError'))
    const [reply] = await call
    expect(reply.error?.message).toMatch(/did not answer this call in time/)
    expect(relayed).toEqual([note(1)])
  })

  it('answers a request whose stream ends without its answer', async () => {
    const { replies, relayed } = await over([sse(note(1)), 'data: {"jsonrpc":"2.0","id":9,"res'])
    expect(relayed).toEqual([note(1)])
    expect(replies).toHaveLength(1)
    expect(replies[0]).toMatchObject({ id: 9, error: { code: NOT_REACHABLE } })
    expect(replies[0].error?.message).toMatch(/may or may not have completed/)
  })

  it('relays once what the retried call sends after the app forgot the session', async () => {
    let calls = 0
    const { forwarder, relayed } = await connected(() => {
      calls += 1
      if (calls === 1) return new Response(sse(note(1)), { status: 404, headers: { 'content-type': 'text/event-stream' } })
      return new Response(sse(note(2)) + sse(ANSWER), { status: 200, headers: { 'content-type': 'text/event-stream' } })
    })
    expect(await forwarder.forward(CALL)).toEqual([ANSWER])
    expect(relayed).toEqual([note(2)])
  })

  it('keeps notifications from initialize with its reply: initialize relays nothing', async () => {
    /** @type {any[]} */
    const relayed = []
    const { fetch } = fakeFetch(
      () => new Response(sse(note(1)) + sse(WARPCAD_INIT), { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    )
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp', onNotification: (m) => relayed.push(m) })
    expect(await forwarder.forward(INIT)).toEqual([note(1), WARPCAD_INIT])
    expect(relayed).toEqual([])
  })
})

describe('createForwarder over a real socket (ai-095)', () => {
  /**
   * A loopback app whose call handler writes the response itself.
   *
   * @param {(res: import('node:http').ServerResponse) => void} onCall
   */
  async function app(onCall) {
    const server = createServer((req, res) => {
      let body = ''
      req.on('data', (d) => (body += d))
      req.on('end', () => {
        const message = JSON.parse(body || '{}')
        if (message.method === 'initialize') {
          res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 's1' })
          return res.end(JSON.stringify(WARPCAD_INIT))
        }
        if (message.method === 'notifications/initialized' || req.method === 'DELETE') return res.writeHead(202).end()
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        res.write('data: {"jsonrpc":"2.0","method":"notifications/progress","params":{"progress":1}}\n\n')
        onCall(res)
      })
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)))
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())
    return {
      endpoint: `http://127.0.0.1:${port}/mcp`,
      stop: () => {
        server.closeAllConnections()
        server.close()
      },
    }
  }

  it.each([
    ['the connection is cut', (/** @type {any} */ res) => setTimeout(() => res.destroy(), 30), /dropped the connection/, 70_000],
    ['the time runs out', () => {}, /did not answer this call in time/, 200],
  ])('relays progress, then answers once when %s', async (_name, onCall, words, callTimeoutMs) => {
    const host = await app(onCall)
    /** @type {any[]} */
    const relayed = []
    try {
      const forwarder = createForwarder({ endpoint: host.endpoint, callTimeoutMs, onNotification: (m) => relayed.push(m) })
      await forwarder.forward(INIT)
      const replies = await forwarder.forward({ jsonrpc: '2.0', id: 4, method: 'tools/list' })
      expect(relayed).toHaveLength(1)
      expect(replies).toHaveLength(1)
      expect(replies[0].error?.message).toMatch(words)
    } finally {
      host.stop()
    }
  })
})

describe('the extension process (ai-095)', () => {
  it('writes each notification as it arrives, one whole message per line, with two calls in flight', async () => {
    /** @type {Map<number, () => void>} Answers each held call. */
    const held = new Map()
    const big = 'x'.repeat(300_000)
    const server = createServer((req, res) => {
      let body = ''
      req.on('data', (d) => (body += d))
      req.on('end', () => {
        if (req.method === 'DELETE') return res.writeHead(200).end()
        const message = JSON.parse(body)
        if (message.method === 'initialize') {
          res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 's1' })
          return res.end(JSON.stringify(WARPCAD_INIT))
        }
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        const note = { jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken: message.id, progress: 1 } }
        res.write(`data: ${JSON.stringify(note)}\n\n`)
        held.set(message.id, () => res.end(`data: ${JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { big } })}\n\n`))
      })
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)))
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())
    const child = spawn(process.execPath, [resolvePath(import.meta.dirname, 'index.js')], {
      env: { WARPCAD_MCP_ENDPOINT: `http://127.0.0.1:${port}/mcp` },
    })
    /** @type {any[]} */
    const out = []
    createInterface({ input: child.stdout }).on('line', (line) => out.push(JSON.parse(line)))
    const say = (/** @type {object} */ message) => child.stdin.write(`${JSON.stringify(message)}\n`)
    try {
      say(INIT)
      await vi.waitFor(() => expect(out).toHaveLength(1))
      say({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
      say({ jsonrpc: '2.0', id: 3, method: 'tools/list' })
      // Both notifications are out while neither call has been answered.
      await vi.waitFor(() => expect(out).toHaveLength(3))
      expect(out.slice(1).map((m) => m.params.progressToken).sort()).toEqual([2, 3])
      held.get(3)?.()
      held.get(2)?.()
      await vi.waitFor(() => expect(out).toHaveLength(5))
      expect(out.slice(3).map((m) => m.id).sort()).toEqual([2, 3])
      expect(out.slice(3).every((m) => m.result.big === big)).toBe(true)
    } finally {
      child.kill()
      server.closeAllConnections()
      server.close()
    }
  })
})

describe('createForwarder says when a broken call may have landed (ai-097)', () => {
  const EDIT = { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'add_feature' } }
  const DONE = { jsonrpc: '2.0', id: 12, result: {} }
  const NOT_OPEN =
    'WarpCad is not reachable. Open the WarpCad app on this computer, then turn on Assistant → Live MCP access, and try again.'
  const RECONNECTED =
    'WarpCad dropped the connection during this call and has been reconnected. The call may or may not have completed; check before repeating it.'
  const NOT_BACK =
    'WarpCad cannot be reached, and this call got no answer. The call may or may not have completed. Open the WarpCad app on this computer, then turn on Assistant → Live MCP access, and check before repeating it.'
  const UNANSWERED =
    'WarpCad did not answer this call in time. The call may or may not have completed; check before repeating it.'

  /** @returns {Response} An event stream that delivers one notification, then breaks. */
  const breaksPartway = (error = new TypeError('terminated')) => {
    let sent = false
    const body = new ReadableStream({
      pull(controller) {
        if (sent) return controller.error(error)
        sent = true
        controller.enqueue(new TextEncoder().encode('data: {"jsonrpc":"2.0","method":"notifications/progress"}\n\n'))
      },
    })
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
  const forgotten = () => new Response('gone', { status: 404 })
  /** @returns {never} */
  const broken = () => {
    throw new TypeError('terminated')
  }
  /** @returns {never} */
  const timedOut = () => {
    throw new DOMException('timed out', 'TimeoutError')
  }
  const ok = () => json(DONE)

  /**
   * An app that answers the n-th send of the call with `sends[n]`. `gone` closes it after that send,
   * so no new session can be had.
   *
   * @param {(() => Response)[]} sends
   * @param {{ gone?: boolean }} [options]
   */
  async function appWith(sends, { gone = false } = {}) {
    let sent = 0
    const { fetch, calls } = fakeFetch((url, init) => {
      const message = JSON.parse(String(init.body))
      if (message.method === 'tools/call') return sends[sent++]()
      if (gone && sent === sends.length) return refused()
      if (message.method === 'initialize') return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
      return new Response(null, { status: 202 })
    })
    const forwarder = createForwarder({ fetch, endpoint: 'http://127.0.0.1:5184/mcp' })
    await forwarder.forward(INIT)
    return {
      forwarder,
      sends: () => calls.filter((c) => String(c.init.body).includes('add_feature')).length,
    }
  }

  /** @param {import('./forwarder.js').JsonRpcMessage[]} replies */
  const said = (replies) => replies.filter((r) => r.id === 12).map((r) => r.error?.message)

  it.each([
    ['the retry after a 404 breaks partway', [forgotten, breaksPartway], {}, RECONNECTED, 2],
    ['the retry after a 404 breaks before a reply', [forgotten, broken], {}, RECONNECTED, 2],
    ['the retry after a 404 breaks and the app is gone', [forgotten, broken], { gone: true }, NOT_BACK, 2],
    ['the stream of that retry breaks with a refusal', [forgotten, () => breaksPartway(new TypeError('ECONNREFUSED'))], {}, RECONNECTED, 2],
    ['the retry after a 404 times out', [forgotten, timedOut], {}, UNANSWERED, 2],
    ['the retry after a 404 is refused', [forgotten, refused], {}, NOT_OPEN, 2],
    ['the app is gone before the retry after a 404', [forgotten], { gone: true }, NOT_OPEN, 1],
    ['the resend after a refusal breaks partway', [refused, breaksPartway], {}, RECONNECTED, 2],
    ['the resend after a refusal breaks and the app is gone', [refused, broken], { gone: true }, NOT_BACK, 2],
    ['the resend after a refusal is refused', [refused, refused], {}, NOT_OPEN, 2],
    ['the resend after a refusal times out', [refused, timedOut], {}, UNANSWERED, 2],
    ['the first send breaks and the app is gone', [broken], { gone: true }, NOT_BACK, 1],
    ['the first send is refused and the app is gone', [refused], { gone: true }, NOT_OPEN, 1],
    ['the retry after a resend and a 404 breaks', [refused, forgotten, broken], {}, RECONNECTED, 3],
  ])('answers once when %s', async (_name, sends, options, words, count) => {
    const app = await appWith(sends, options)
    expect(said(await app.forwarder.forward(EDIT))).toEqual([words])
    expect(app.sends()).toBe(count)
  })

  it('gives the answer when the resend after a refusal works', async () => {
    const app = await appWith([refused, ok])
    expect(await app.forwarder.forward(EDIT)).toEqual([DONE])
  })

  it('writes nothing for a notification that broke', async () => {
    const app = await appWith([forgotten, broken], { gone: true })
    expect(await app.forwarder.forward({ jsonrpc: '2.0', method: 'tools/call', params: { name: 'add_feature' } })).toEqual([])
  })

  it.each([
    ['breaks', broken],
    ['times out', timedOut],
  ])('looks for the app again when the retry after a 404 %s', async (_name, fail) => {
    let port = FIRST_PORT
    let sent = 0
    const { fetch, calls } = fakeFetch((url, init) => {
      if (!url.includes(`:${port}/`)) return refused()
      const message = JSON.parse(String(init.body))
      if (message.method === 'initialize') return json(WARPCAD_INIT, { 'mcp-session-id': 's1' })
      if (message.method !== 'tools/call') return new Response(null, { status: 202 })
      sent += 1
      if (sent === 1) return forgotten()
      if (sent === 2) {
        port = FIRST_PORT + 2
        return fail()
      }
      return ok()
    })
    const forwarder = createForwarder({ fetch })
    await forwarder.forward(INIT)
    await forwarder.forward(EDIT)
    const before = calls.length
    expect(await forwarder.forward(EDIT)).toEqual([DONE])
    expect(calls.slice(before).map((c) => c.url)).toEqual([`http://127.0.0.1:${FIRST_PORT + 2}/mcp`])
  })
})
