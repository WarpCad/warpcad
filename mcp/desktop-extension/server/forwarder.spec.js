// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'

import { FIRST_PORT, NOT_REACHABLE, createForwarder, parseReply, settingOrUndefined } from './forwarder.js'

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
