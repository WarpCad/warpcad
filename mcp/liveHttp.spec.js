// SPDX-License-Identifier: AGPL-3.0-or-later
import { CLIENT_CAPABILITIES_META_KEY, CLIENT_INFO_META_KEY, Client, PROTOCOL_VERSION_META_KEY, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { once } from 'node:events'
import { Agent, createServer, request as httpRequest } from 'node:http'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { guideFor } from '../src/ai/prompt.js'
import { devAllowList } from './bridge.js'
import { LIVE_SERVER_INSTRUCTIONS, PROGRESS_EVERY_MS, createLiveHttpHandler, sessionlessLinkId } from './liveHttp.js'

/**
 * Session lifetime on the dev host's `/mcp` (`TODO/ai-023`): a client that vanishes without the
 * protocol's DELETE must not stay counted, because the bridge refuses every call while more than
 * one client is connected.
 */

/** @type {import('node:http').Server} */
let http
let port = 0
let clock = 0
/** @type {string[]} */
let opened
/** @type {string[]} */
let closed
/** @type {{ linkId: string, call: { name: string, input: unknown, request?: string } }[]} */
let calls
/** @type {{ handle: Function, close: () => Promise<void> }} */
let handler
/** @type {import('node:net').Socket[]} */
const held = []
/** The host's running progress tickers: a test fires them by hand (`TODO/ai-091`). @type {Set<() => void>} */
let tickers
/** When set, the bridge's answer to every call waits on it, as a long `lighten_part` does. @type {Promise<void> | undefined} */
let answer

beforeEach(async () => {
  clock = 1_000
  opened = []
  closed = []
  calls = []
  answer = undefined
  tickers = new Set()
  /** @type {any} */
  const bridge = {
    openLink: (/** @type {string} */ id) => opened.push(id),
    closeLink: (/** @type {string} */ id) => closed.push(id),
    call: async (/** @type {string} */ linkId, /** @type {any} */ call) => {
      calls.push({ linkId, call })
      await answer
      return { kind: 'result', result: { ran: call.name } }
    },
  }
  http = createServer((req, res) => void (req.headers['x-test-gone'] === undefined ? handler.handle(req, res) : handleGone(req, res)))
  await new Promise((resolve) => http.listen(0, '127.0.0.1', () => resolve(undefined)))
  port = /** @type {import('node:net').AddressInfo} */ (http.address()).port
  handler = createLiveHttpHandler({ bridge, allow: () => devAllowList(port), now: () => clock, idleMs: 60_000, endedMs: 10_000, sweepEveryMs: 20, every })
})

/** A stand-in for the host's progress interval. @param {() => void} fn @param {number} ms */
function every(fn, ms) {
  expect(ms).toBe(PROGRESS_EVERY_MS)
  const ticker = () => fn()
  tickers.add(ticker)
  return () => void tickers.delete(ticker)
}

/** One progress period passes. */
const tick = () => tickers.forEach((ticker) => ticker())

afterEach(async () => {
  await handler.close()
  for (const socket of held) socket.destroy()
  held.length = 0
  http.closeAllConnections()
  await new Promise((resolve) => http.close(() => resolve(undefined)))
})

/**
 * Hand the host a request whose connection is already gone: the body has arrived, and the response
 * has closed before the host could listen for that.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 */
async function handleGone(req, res) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const { headers, method, url, socket } = req
  const closing = once(res, 'close')
  socket.destroy()
  await closing
  await handler.handle(/** @type {any} */ (Object.assign(Readable.from(chunks), { headers, method, url, socket })), res)
}

/** Hold the bridge's answers until the returned function is called. */
function holdAnswers() {
  /** @type {() => void} */
  let release = () => {}
  answer = new Promise((resolve) => (release = () => resolve()))
  return release
}

async function connect() {
  const client = new Client({ name: 'live-http-spec', version: '0.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
  return client
}

describe('live /mcp session lifetime', () => {
  it('closes a session that has been silent for longer than the idle window, on the next request', async () => {
    const gone = await connect()
    expect(opened).toHaveLength(1)
    await gone.close() // no DELETE: the host cannot tell this client from a quiet one

    clock += 59_000
    const stillThere = await connect()
    expect(closed).toEqual([])
    await stillThere.close()

    clock += 61_000
    const next = await connect()
    expect(closed).toHaveLength(2)
    expect(closed).toEqual(expect.arrayContaining(opened.slice(0, 2)))
    expect(closed).not.toContain(opened[2])
    await next.close()
  })

  it('keeps a session alive while it keeps making requests', async () => {
    const client = await connect()
    for (let i = 0; i < 3; i += 1) {
      clock += 40_000
      await client.listTools()
    }
    expect(closed).toEqual([])
    await client.close()
  })

  it('closes a session at once when the client sends the protocol DELETE', async () => {
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`))
    const client = new Client({ name: 'live-http-spec', version: '0.0.0' })
    await client.connect(transport)
    await transport.terminateSession()
    expect(closed).toEqual(opened)
    await client.close()
  })
})

const HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }

/**
 * Initialize a session over a raw HTTP request. `keepAlive: false` sends `Connection: close`, as a
 * one-shot `claude -p` effectively does when it exits: the socket is gone once the reply is read.
 *
 * @param {boolean} keepAlive
 * @returns {Promise<{ id: string, socket: import('node:net').Socket }>}
 */
function rawInitialize(keepAlive) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '0' } } })
    const req = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: HEADERS, agent: keepAlive ? new Agent({ keepAlive: true }) : false }, (res) => {
      res.resume()
      res.on('end', () => {
        const id = String(res.headers['mcp-session-id'])
        if (keepAlive) resolve({ id, socket: /** @type {any} */ (req.socket) })
        else res.socket.once('close', () => resolve({ id, socket: /** @type {any} */ (req.socket) }))
      })
    })
    if (!keepAlive) req.setHeader('connection', 'close')
    else req.setHeader('connection', 'keep-alive')
    req.on('error', reject)
    req.end(body)
  })
}

/** @param {() => boolean} test */
async function until(test) {
  for (let i = 0; i < 100 && !test(); i += 1) await new Promise((resolve) => setTimeout(resolve, 20))
}

describe('live /mcp ended sessions stop counting (TODO/ai-038)', () => {
  it('drops a session whose socket closed with no DELETE once the short ended window passes, before the idle window', async () => {
    const gone = await rawInitialize(false)
    clock += 5_000 // inside the ended window: still counted, the client may be about to reconnect
    const early = await connect()
    expect(closed).toEqual([])
    await early.close()

    clock += 6_000 // 11 s silent, socket closed, far short of the 60 s idle window
    const next = await connect()
    expect(closed).toContain(gone.id)
    expect(closed).not.toContain(opened[opened.length - 1])
    await next.close()
  })

  it('drops an ended session on the sweep timer, with no further request', async () => {
    const gone = await rawInitialize(false)
    clock += 11_000
    await until(() => closed.includes(gone.id))
    expect(closed).toEqual([gone.id])
  })

  it('still counts a live second client: its socket is open, so a silent window does not end it', async () => {
    const live = await rawInitialize(true)
    held.push(live.socket)
    clock += 30_000 // past the ended window, inside the idle window
    const other = await connect()
    expect(closed).not.toContain(live.id)
    expect(opened).toContain(live.id)
    await other.close()
  })

  it('still counts a client that holds an open SSE stream even when the request sockets are gone', async () => {
    const first = await rawInitialize(false)
    const stream = await new Promise((resolve, reject) => {
      const req = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'GET', agent: false, headers: { accept: 'text/event-stream', 'mcp-session-id': first.id, 'mcp-protocol-version': '2025-06-18' } }, (res) => {
        held.push(/** @type {any} */ (res.socket))
        resolve(res)
      })
      req.on('error', reject)
      req.end()
    })
    expect(/** @type {any} */ (stream).statusCode).toBe(200)
    clock += 30_000
    const other = await connect()
    expect(closed).not.toContain(first.id)
    await other.close()
  })
})

describe('live /mcp on a kept-alive connection (TODO/ai-094)', () => {
  it('listens once for the socket closing, however many requests of a session it carries', async () => {
    /** The host's end of each connection, with the `close` listeners Node itself put there. @type {{ socket: import('node:net').Socket, own: number }[]} */
    const connections = []
    http.on('connection', (socket) => connections.push({ socket, own: socket.listenerCount('close') }))
    const agent = new Agent({ keepAlive: true, maxSockets: 1 })
    /** @param {Record<string, string>} headers @param {object} message @returns {Promise<import('node:http').IncomingMessage>} */
    const post = (headers, message) =>
      new Promise((resolve, reject) => {
        const req = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers, agent }, (res) => {
          res.resume()
          res.on('end', () => resolve(res))
        })
        req.on('error', reject)
        req.end(JSON.stringify(message))
      })
    const first = await post(HEADERS, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '0' } } })
    const id = String(first.headers['mcp-session-id'])
    for (let n = 2; n <= 12; n += 1) {
      const res = await post(sessionHeaders(id), { jsonrpc: '2.0', id: n, method: 'tools/list' })
      expect(res.statusCode).toBe(200)
    }

    expect(connections).toHaveLength(1)
    const [{ socket, own }] = connections
    expect(socket.listenerCount('close') - own).toBe(1)
    agent.destroy()
  })
})

/** @param {string} id A session's `Mcp-Session-Id`. */
const sessionHeaders = (id) => ({ ...HEADERS, 'mcp-session-id': id, 'mcp-protocol-version': '2025-06-18' })

const TOOL_CALL = JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'describe_scene', arguments: {} } })

/**
 * Open the session's standalone SSE stream and keep it.
 *
 * @param {string} id
 */
async function openStream(id) {
  const res = await new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'GET', agent: false, headers: { ...sessionHeaders(id), accept: 'text/event-stream' } }, (response) => {
      held.push(/** @type {any} */ (response.socket))
      resolve(response)
    })
    req.on('error', reject)
    req.end()
  })
  expect(/** @type {any} */ (res).statusCode).toBe(200)
}

/** Let the sweep timer (every 20 ms) run a few times. */
const sweeps = () => new Promise((resolve) => setTimeout(resolve, 100))

describe('live /mcp never closes a session mid-call (TODO/ai-090)', () => {
  it('keeps a session whose call is 6 minutes old, answers it, and counts the idle time from the answer', async () => {
    const client = await connect()
    const release = holdAnswers()
    const running = client.callTool({ name: 'describe_scene', arguments: {} })
    await until(() => calls.length === 1)

    clock += 6 * 60_000
    await sweeps()
    const other = await connect() // a request sweeps too
    expect(closed).toEqual([])

    release()
    const result = /** @type {any} */ (await running)
    expect(result.isError).not.toBe(true)
    expect(result.content[0].text).toContain('describe_scene')

    await sweeps() // let the response close be seen
    clock += 59_000
    await sweeps()
    expect(closed).not.toContain(opened[0])
    clock += 2_000
    await until(() => closed.includes(opened[0]))
    expect(closed).toContain(opened[0])
    await client.close()
    await other.close()
  })

  it('still idles out a session that holds only a GET stream', async () => {
    const session = await rawInitialize(false)
    await openStream(session.id)
    clock += 61_000
    await until(() => closed.includes(session.id))
    expect(closed).toEqual([session.id])
  })

  it('idles out a session whose client dropped the connection during a POST', async () => {
    const session = await rawInitialize(false)
    await openStream(session.id) // so only the idle rule can end it
    const release = holdAnswers()
    const post = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', agent: false, headers: sessionHeaders(session.id) })
    post.on('error', () => {})
    post.end(TOOL_CALL)
    await until(() => calls.length === 1)
    post.destroy()
    await sweeps()

    clock += 61_000
    await until(() => closed.includes(session.id))
    expect(closed).toEqual([session.id])
    release()
  })

  it('does not count a POST whose response closed before the host was listening', async () => {
    const session = await rawInitialize(false)
    const post = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', agent: false, headers: { ...sessionHeaders(session.id), 'x-test-gone': '1' } })
    post.on('error', () => {})
    post.end(TOOL_CALL)
    await until(() => calls.length === 1)

    clock += 11_000 // no socket and nothing unanswered: the ended rule applies
    await until(() => closed.includes(session.id))
    expect(closed).toEqual([session.id])
  })

  it('does not leave a 2026-07-28 link busy when its response closed before the host was listening', async () => {
    const meta = { [PROTOCOL_VERSION_META_KEY]: MODERN, [CLIENT_CAPABILITIES_META_KEY]: {} }
    const headers = { ...HEADERS, 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/call', 'mcp-name': 'describe_scene', 'x-test-gone': '1' }
    const post = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', agent: false, headers })
    post.on('error', () => {})
    post.end(JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'describe_scene', arguments: {}, _meta: meta } }))
    await until(() => opened.length === 1)

    clock += 61_000
    await until(() => closed.length === 1)
    // A destroyed socket no longer says where it came from, so compare with what was opened.
    expect(closed).toEqual(opened)
  })
})

describe('live /mcp initialize', () => {
  it('carries the composed instructions (TODO/ai-027)', async () => {
    const client = await connect()
    expect(client.getInstructions()).toBe(LIVE_SERVER_INSTRUCTIONS)
    await client.close()
  })
})

describe('live /mcp guide resource (TODO/ai-028)', () => {
  it('lists and reads warpcad://guide with no lease, touching neither the bridge nor the tab', async () => {
    const client = await connect()
    const { resources } = await client.listResources()
    expect(resources.map((resource) => resource.uri)).toEqual(['warpcad://guide'])
    expect(resources[0]).toMatchObject({ name: 'guide', mimeType: 'text/markdown', annotations: { audience: ['assistant'], priority: 1 } })

    // The read never reaches the bridge, so it needs no lease and no tab.
    const guide = /** @type {any} */ (await client.readResource({ uri: 'warpcad://guide' }))
    expect(calls).toEqual([])
    expect(guide.contents[0].text).toBe(guideFor({ live: true }))
    expect(guide.contents[0].text).toMatch(/get_selection/)
    expect(guide.contents[0].text).not.toMatch(/^<document_data/)
    await client.close()
  })

  it('refuses a resource that is not the guide', async () => {
    const client = await connect()
    await expect(client.readResource({ uri: 'warpcad://scene' })).rejects.toThrow()
    await client.close()
  })
})

describe('live /mcp prompts (TODO/ai-029)', () => {
  it('lists and gets the recipes with no lease, the live guide embedded and get_selection named', async () => {
    const client = await connect()
    const { prompts } = await client.listPrompts()
    expect(prompts.map((prompt) => prompt.name)).toEqual(['start', 'build', 'check-print'])
    const got = /** @type {any} */ (await client.getPrompt({ name: 'build', arguments: { request: 'make this taller' } }))
    expect(got.messages[0].content.resource.text).toBe(guideFor({ live: true }))
    expect(got.messages[1].content.text).toMatch(/get_selection/)
    await client.close()
  })
})

/**
 * `TODO/FIND-ai-062`: MCP 2026-07-28 has no `initialize` and no `Mcp-Session-Id`. Each POST
 * carries its version in `_meta` and names its method in `Mcp-Method`. The host routes it with
 * the SDK's `isLegacyRequest` to a per-request server, and counts the client as one link per
 * `peer:<address>` plus its `clientInfo.name`, as the native app's host does.
 */
const MODERN = '2026-07-28'
/** A list or fixed text is cacheable by anyone for at least an hour: it changes only with a new build. */
const LONG_LIVED = { cacheScope: 'public', ttlMs: expect.toSatisfy((/** @type {number} */ ttl) => Number.isInteger(ttl) && ttl >= 3_600_000) }

/**
 * A 2026-07-28 client, pinned so that a host which cannot speak it fails the connect instead of
 * falling back to `initialize`. `sent` collects every request's headers, to show no session id.
 *
 * @param {string} [name] Its `clientInfo.name`.
 */
async function connectModern(name = 'live-http-spec') {
  /** @type {Headers[]} */
  const sent = []
  /** @type {typeof fetch} */
  const spy = async (input, init) => {
    sent.push(new Headers(init?.headers))
    return fetch(input, init)
  }
  const client = new Client({ name, version: '0.0.0' }, { versionNegotiation: { mode: { pin: MODERN } } })
  const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { fetch: spy })
  await client.connect(transport)
  expect(client.getNegotiatedProtocolVersion()).toBe(MODERN)
  return { client, transport, sent }
}

/**
 * One hand-built 2026-07-28 POST, so a header can be left out on purpose.
 *
 * @param {{ method?: string, name?: string, clientName?: string }} [options] `method` defaults to
 *   `tools/list`; leave `name` out to send no `Mcp-Method` header.
 */
async function rawModern({ method = 'tools/list', name = method, clientName } = {}) {
  /** @type {Record<string, unknown>} */
  const meta = { [PROTOCOL_VERSION_META_KEY]: MODERN, [CLIENT_CAPABILITIES_META_KEY]: {} }
  if (clientName !== undefined) meta[CLIENT_INFO_META_KEY] = { name: clientName, version: '0' }
  /** @type {Record<string, string>} */
  const headers = { ...HEADERS, 'mcp-protocol-version': MODERN }
  if (name !== '') headers['mcp-method'] = name
  const response = await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 7, method, params: { _meta: meta } }) })
  return { status: response.status, body: /** @type {any} */ (await response.json().catch(() => null)) }
}

describe('live /mcp over 2026-07-28, sessionless (TODO/FIND-ai-062)', () => {
  it('serves server/discover, tools/list, a read call and a write call with no session id, one link per peer and client name', async () => {
    const { client, transport, sent } = await connectModern()
    const link = 'peer:127.0.0.1 live-http-spec'

    const discovered = /** @type {any} */ (client.getDiscoverResult())
    expect(discovered.supportedVersions).toContain(MODERN)
    expect(discovered.instructions).toBe(LIVE_SERVER_INSTRUCTIONS)
    expect(await client.discover()).toMatchObject(LONG_LIVED)

    const listed = /** @type {any} */ (await client.listTools())
    expect(listed.tools.map((/** @type {any} */ tool) => tool.name)).toEqual(expect.arrayContaining(['describe_scene', 'create', 'get_selection']))
    expect(listed).toMatchObject(LONG_LIVED)

    const read = /** @type {any} */ (await client.callTool({ name: 'describe_scene', arguments: {} }))
    expect(read.isError).not.toBe(true)
    expect(read.content[0].text).not.toMatch(/not finished initialising/)
    const write = /** @type {any} */ (await client.callTool({ name: 'create', arguments: { op: 'primitive.cuboid', request: 'a cube' } }))
    expect(write.isError).not.toBe(true)

    expect(calls).toEqual([
      { linkId: link, call: { name: 'describe_scene', input: {} } },
      { linkId: link, call: { name: 'create', input: { op: 'primitive.cuboid' }, request: 'a cube' } },
    ])
    expect(opened).toEqual([link])
    expect(transport.sessionId).toBeUndefined()
    expect(sent.length).toBeGreaterThan(0)
    for (const headers of sent) expect(headers.get('mcp-session-id')).toBeNull()
    await client.close()
    expect(closed).toEqual([]) // no DELETE in 2026-07-28: only the idle sweep ends it
  })

  it('serves the guide and the prompt list as public, cacheable for at least an hour', async () => {
    const { client } = await connectModern()
    const guide = /** @type {any} */ (await client.readResource({ uri: 'warpcad://guide' }))
    expect(guide.contents[0].text).toBe(guideFor({ live: true }))
    expect(guide).toMatchObject(LONG_LIVED)
    expect(await client.listResources()).toMatchObject(LONG_LIVED)
    expect(await client.listPrompts()).toMatchObject(LONG_LIVED)
    await client.close()
  })

  it('serves a 2025-11-25 client alongside, on its own session, and its DELETE closes only that session', async () => {
    const modern = await connectModern()
    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`))
    const legacy = new Client({ name: 'live-http-spec', version: '0.0.0' })
    await legacy.connect(transport)
    expect(legacy.getNegotiatedProtocolVersion()).toBe('2025-11-25')

    await modern.client.callTool({ name: 'describe_scene', arguments: {} })
    await legacy.callTool({ name: 'describe_scene', arguments: {} })
    const result = /** @type {any} */ (await legacy.listTools())
    expect(result.ttlMs).toBeUndefined()
    expect(result.cacheScope).toBeUndefined()

    const sessionId = String(transport.sessionId)
    expect(opened).toEqual(expect.arrayContaining(['peer:127.0.0.1 live-http-spec', sessionId]))
    expect(opened).toHaveLength(2)
    expect(calls.map((entry) => entry.linkId)).toEqual(['peer:127.0.0.1 live-http-spec', sessionId])

    await transport.terminateSession()
    expect(closed).toEqual([sessionId])
    await legacy.close()
    await modern.client.close()
  })

  it('tells two clients on one address apart by clientInfo.name, and counts a client that sends none by its address', async () => {
    const first = await connectModern('claude-code')
    const second = await connectModern('another-agent')
    await first.client.callTool({ name: 'describe_scene', arguments: {} })
    await second.client.callTool({ name: 'describe_scene', arguments: {} })
    expect((await rawModern()).status).toBe(200)
    expect(opened).toEqual(['peer:127.0.0.1 claude-code', 'peer:127.0.0.1 another-agent', 'peer:127.0.0.1'])
    await first.client.close()
    await second.client.close()
  })

  it('answers a modern request missing Mcp-Method with the SDK’s error, not a 500, and counts no client for it', async () => {
    const control = await rawModern({ clientName: 'raw' })
    expect(control.status).toBe(200)
    expect(control.body.result.tools.length).toBeGreaterThan(0)
    opened.length = 0

    const refused = await rawModern({ name: '', clientName: 'unnamed-method' })
    expect(refused.status).toBeGreaterThanOrEqual(400)
    expect(refused.status).toBeLessThan(500)
    expect(refused.body).toMatchObject({ jsonrpc: '2.0', error: { code: expect.any(Number), message: expect.stringMatching(/mcp-method/i) } })
    expect(opened).toEqual([])
  })

  it('closes a sessionless link on the idle sweep, not on the short ended window, and reopens it on the next request', async () => {
    const { client } = await connectModern()
    await client.callTool({ name: 'describe_scene', arguments: {} })
    const link = 'peer:127.0.0.1 live-http-spec'
    expect(opened).toEqual([link])

    clock += 30_000 // past the 10 s ended window: a sessionless client holds no connection to lose
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(closed).toEqual([])

    clock += 31_000 // 61 s silent, past the 60 s idle window
    await until(() => closed.includes(link))
    expect(closed).toEqual([link])

    await client.callTool({ name: 'describe_scene', arguments: {} })
    expect(opened).toEqual([link, link])
    expect(calls.at(-1)?.linkId).toBe(link)
    await client.close()
  })

  it('keeps a sessionless link while it keeps making requests', async () => {
    const { client } = await connectModern()
    for (let i = 0; i < 3; i += 1) {
      clock += 40_000
      await client.callTool({ name: 'describe_scene', arguments: {} })
    }
    expect(closed).toEqual([])
    await client.close()
  })

  it('still refuses a foreign page on the modern path (the Origin/Host gate runs first)', async () => {
    const response = await fetch(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST',
      headers: { ...HEADERS, origin: 'http://evil.example', 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/list' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { [PROTOCOL_VERSION_META_KEY]: MODERN, [CLIENT_CAPABILITIES_META_KEY]: {} } } }),
    })
    expect(response.status).toBe(403)
    expect(opened).toEqual([])
  })
})

/**
 * A hand-built `tools/call` carrying a progress token, its reply read as it arrives.
 *
 * @param {Record<string, string>} headers
 * @param {Record<string, unknown>} meta The request's `_meta`.
 * @param {number} [id] The JSON-RPC id, its own for each unanswered request of one session.
 */
function rawCall(headers, meta, id = 9) {
  const seen = { status: 0, type: '', text: '', done: false }
  const post = httpRequest({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', agent: false, headers }, (response) => {
    held.push(/** @type {any} */ (response.socket))
    seen.status = response.statusCode ?? 0
    seen.type = String(response.headers['content-type'])
    response.on('data', (chunk) => (seen.text += chunk))
    response.on('end', () => (seen.done = true))
  })
  post.on('error', () => {})
  post.end(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'describe_scene', arguments: {}, _meta: meta } }))
  const messages = () => seen.text.split('\n').filter((line) => line.startsWith('data: {')).map((line) => JSON.parse(line.slice(6)))
  return { post, seen, messages }
}

/** A 2026-07-28 `tools/call` by hand, with a progress token. @param {string} token */
function rawModernCall(token) {
  const headers = { ...HEADERS, 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/call', 'mcp-name': 'describe_scene' }
  return rawCall(headers, { [PROTOCOL_VERSION_META_KEY]: MODERN, [CLIENT_CAPABILITIES_META_KEY]: {}, progressToken: token })
}

describe.each([
  ['2025-11-25', async () => ({ client: await connect() })],
  [MODERN, async () => connectModern()],
])('live /mcp progress on a call that is queued or running, over %s (TODO/ai-091)', (_revision, open) => {
  it('sends a client that asked for it rising progress until the answer, and then no more', async () => {
    const { client } = await open()
    const release = holdAnswers()
    /** @type {number[]} */
    const progress = []
    const running = client.callTool({ name: 'describe_scene', arguments: {} }, { onprogress: (note) => progress.push(note.progress) })
    await until(() => calls.length === 1)
    expect(progress).toEqual([])

    tick()
    await until(() => progress.length === 1)
    tick()
    await until(() => progress.length === 2)
    expect(progress[1]).toBeGreaterThan(progress[0])

    release()
    const result = /** @type {any} */ (await running)
    expect(result.content[0].text).toContain('describe_scene')
    await until(() => tickers.size === 0)
    expect(tickers.size).toBe(0)
    await client.close()
  })

  it('stops when the client cancels the call', async () => {
    const { client } = await open()
    const release = holdAnswers()
    const abort = new AbortController()
    const running = client.callTool({ name: 'describe_scene', arguments: {} }, { onprogress: () => {}, signal: abort.signal })
    running.catch(() => {})
    await until(() => calls.length === 1)
    expect(tickers.size).toBe(1)

    abort.abort()
    await until(() => tickers.size === 0)
    expect(tickers.size).toBe(0)
    release()
    await client.close()
  })

  it('starts no ticker for a call that asked for none', async () => {
    const { client } = await open()
    const release = holdAnswers()
    const running = client.callTool({ name: 'describe_scene', arguments: {} })
    await until(() => calls.length === 1)
    expect(tickers.size).toBe(0)
    release()
    await running
    await client.close()
  })
})

describe('live /mcp progress on the wire (TODO/ai-091)', () => {
  it('goes to the request that carried the token, not to another or to the GET stream', async () => {
    const session = await rawInitialize(false)
    const release = holdAnswers()
    const mine = rawCall(sessionHeaders(session.id), { progressToken: 'mine' })
    const theirs = rawCall(sessionHeaders(session.id), {}, 10)
    await until(() => calls.length === 2)
    tick()
    await until(() => mine.messages().length === 1)
    release()
    await until(() => mine.seen.done && theirs.seen.done)
    expect(mine.messages().map((message) => message.params?.progressToken ?? message.id)).toEqual(['mine', 9])
    expect(theirs.messages().map((message) => message.method ?? message.id)).toEqual([10])
  })

  it('opens a 2026-07-28 response at the first tick, so the client is not left waiting for headers', async () => {
    const release = holdAnswers()
    const call = rawModernCall('wire')
    await until(() => calls.length === 1)
    expect(call.seen.status).toBe(0)

    tick()
    await until(() => call.messages().length === 1)
    expect(call.seen.status).toBe(200)
    expect(call.seen.type).toContain('text/event-stream')
    release()
    await until(() => call.seen.done)
    expect(call.messages().at(-1)?.id).toBe(9)
  })

  it.each([
    ['before the first tick', 0],
    ['after progress has gone out', 1],
  ])('stops a 2026-07-28 ticker when the connection drops %s', async (_when, ticks) => {
    const release = holdAnswers()
    const call = rawModernCall('gone')
    await until(() => calls.length === 1)
    if (ticks > 0) {
      tick()
      await until(() => call.messages().length === ticks)
    }
    call.post.destroy()
    await until(() => tickers.size === 0)
    expect(tickers.size).toBe(0)
    release()
  })

  it('stops a 2025-11-25 ticker when the connection drops', async () => {
    const session = await rawInitialize(false)
    const release = holdAnswers()
    const call = rawCall(sessionHeaders(session.id), { progressToken: 'gone' })
    await until(() => calls.length === 1)
    call.post.destroy()
    await until(() => tickers.size === 0)
    expect(tickers.size).toBe(0)
    release()
  })
})

describe('sessionlessLinkId', () => {
  it('is peer:<address>, plus the client name when one is sent, with IPv4-mapped addresses unwrapped', () => {
    expect(sessionlessLinkId('127.0.0.1', undefined)).toBe('peer:127.0.0.1')
    expect(sessionlessLinkId('::ffff:127.0.0.1', 'claude-code')).toBe('peer:127.0.0.1 claude-code')
    expect(sessionlessLinkId('::1', '  ')).toBe('peer:::1')
    expect(sessionlessLinkId(undefined, 'x')).toBe('peer:unknown x')
  })
})
