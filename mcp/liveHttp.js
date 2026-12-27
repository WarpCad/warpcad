// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The live bridge's MCP face under `npm start` and `npm run dev` (`TODO/ai-012`, Decision 11 "Two
 * hosts, one bridge core"): Streamable HTTP at `/mcp`, served by `@modelcontextprotocol/server` 2.5.0
 * (Request in, Response out) — no new dependency.
 *
 * Two protocol revisions (`TODO/FIND-ai-062`), told apart per request by the SDK's
 * `isLegacyRequest`, after the Origin/Host gate (`createRequestGate`) has passed it:
 *
 * - **2025-11-25** (`initialize`, then `Mcp-Session-Id`): one `WebStandardStreamableHTTPServerTransport`
 *   per session. The link is the session id; it ends on DELETE, on the idle sweep, or once its
 *   connections are gone (`TODO/ai-023`, `TODO/ai-038`).
 * - **2026-07-28** (no handshake, no session; version and client info in each request's `_meta`):
 *   `createMcpHandler` with a fresh server per request. The link is {@link sessionlessLinkId},
 *   the same `peer:<address>` rule as the native app's host plus the client's name. It opens when
 *   its first request passes the SDK's checks and, with no DELETE in that revision, ends only on
 *   the idle sweep.
 *
 * The bridge (`mcp/bridge.js`) sees only links, so both kinds share its one queue and one tab.
 *
 * A `tools/call` that carries a `progressToken` gets `notifications/progress` every
 * {@link PROGRESS_EVERY_MS} while it is queued or running (`TODO/ai-091`): a client gives up on a
 * silent one, and SSE keep-alive comments don't count.
 *
 * The tools are the registry's `mcp` list with `{ live: true }` (the browser tool set on top) and
 * the same `request` property and `document_data` wrapping as the closed-file server
 * (`mcp/server.js`); this file adds no tool. A tool call is relayed to the enabled tab; nothing
 * here holds a document.
 *
 * Loaded by `mcp/liveBridge.js` with a dynamic `import()`, so a checkout without
 * `npm run mcp:install` still runs `npm run dev` (with the bridge off, and a line saying so).
 *
 * @module mcp/liveHttp
 */

import { CLIENT_INFO_META_KEY, ResourceNotFoundError, Server, WebStandardStreamableHTTPServerTransport, createMcpHandler, isLegacyRequest } from '@modelcontextprotocol/server'
import { randomUUID } from 'node:crypto'

import { guideFor } from '../src/ai/prompt.js'
import { LIVE_SERVER_INSTRUCTIONS, liveToolResult, mcpToolDefinitions, splitRequest } from '../src/ai/bridge/mcpSurface.js'
import { createToolRegistry } from '../src/ai/tools/index.js'
import { createRequestGate } from './bridge.js'
import { writeToolNames } from './projectFile.js'
import { BUILD_FIXED, CACHE_HINTS, GUIDE_ANNOTATIONS, GUIDE_URI, cacheFields, registerPromptHandlers } from './server.js'

/**
 * How long a session may be silent before the bridge stops counting it (see `createLiveHttpHandler`).
 * A 2026-07-28 client sends no DELETE, so this is also how long one shows as connected after its
 * last call.
 */
export const SESSION_IDLE_MS = 5 * 60_000

/**
 * How long a session whose connections are all gone (every socket that carried one of its requests
 * has closed, and no stream is open) may stay silent before the bridge stops counting it
 * (`TODO/ai-038`). A headless `claude -p` that exits normally sends no DELETE but its sockets die.
 * The window is a grace period for a client that reconnects between calls; a client with an open
 * socket or stream is never ended by it. (A live `claude -p` holds two to four connections open for
 * as long as it runs, and none once it has exited, measured with `lsof` in `TODO/ai-038`.)
 */
export const SESSION_ENDED_MS = 5_000

/** How often the host sweeps for ended sessions with no request arriving, so the chip clears itself. */
export const SWEEP_EVERY_MS = 2_000

/**
 * How often a call that asked for progress hears that it is still in hand (`TODO/ai-091`).
 * Claude Code gives a request 60 s to start answering (a 2026-07-28 response has no headers until
 * its first message) and then 5 minutes between messages, so this has to be well inside 60 s.
 */
export const PROGRESS_EVERY_MS = 30_000

/** `TODO/ai-026`: moved to the framework-free `src/ai/bridge/mcpSurface.js`, which the native app's page also uses. */
export { LIVE_SERVER_INSTRUCTIONS, liveToolResult }

/** The longest client name kept in a link id; the rest is dropped. */
const CLIENT_NAME_MAX = 64

/**
 * The link a 2026-07-28 client counts as (`TODO/FIND-ai-062`): it has no session, so it is named by
 * where it connects from, as the native app's host names one (`peer:<ip>`), plus the
 * `clientInfo.name` it sends in `_meta`, so two agents on one computer count as two. An
 * IPv4-mapped IPv6 address is written as plain IPv4, as the native host writes it.
 *
 * @param {string | undefined} remoteAddress The socket's peer address.
 * @param {unknown} clientName `_meta["io.modelcontextprotocol/clientInfo"].name`, if sent.
 * @returns {string} e.g. `peer:127.0.0.1 claude-code`, or `peer:127.0.0.1` with no name.
 */
export function sessionlessLinkId(remoteAddress, clientName) {
  const address = (remoteAddress ?? '').replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '') || 'unknown'
  const name = typeof clientName === 'string' ? clientName.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, CLIENT_NAME_MAX) : ''
  return name === '' ? `peer:${address}` : `peer:${address} ${name}`
}

/**
 * The `clientInfo.name` a 2026-07-28 request carries in `params._meta`, if any.
 *
 * @param {unknown} body The parsed JSON-RPC body.
 * @returns {unknown}
 */
function clientNameOf(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return undefined
  const meta = /** @type {{ params?: { _meta?: Record<string, any> } }} */ (body).params?._meta
  return meta?.[CLIENT_INFO_META_KEY]?.name
}

/**
 * One MCP server instance: lists the live tools, relays calls through the bridge. A 2025-11-25
 * session keeps one for its lifetime; a 2026-07-28 request gets a fresh one.
 *
 * @param {import('./bridge.js').Bridge} bridge
 * @param {() => string | undefined} linkId The link the calls go out on: the session id once the
 *   transport has one, or the sessionless link, known from the start.
 * @param {(ctx: import('@modelcontextprotocol/server').ServerContext, name: string) => () => void} startProgress
 *   Starts telling a call's sender that it is still in hand; returns what stops it.
 * @param {'legacy' | 'modern'} [era] Which revision the instance serves: only 2026-07-28 results carry cache hints.
 * @returns {Server}
 */
function createLiveServer(bridge, linkId, startProgress, era = 'legacy') {
  const tools = createToolRegistry()
  const definitions = mcpToolDefinitions(tools, { live: true })
  const writers = writeToolNames(tools)
  // The tool, prompt and resource lists and the discover result are fixed per build (`TODO/FIND-ai-061`):
  // the SDK adds the hints on a 2026-07-28 result and never on a 2025-11-25 one.
  const server = new Server(
    { name: 'warpcad-live', version: '0.0.0' },
    { capabilities: { tools: {}, resources: {}, prompts: {} }, instructions: LIVE_SERVER_INSTRUCTIONS, cacheHints: CACHE_HINTS }
  )

  server.setRequestHandler('tools/list', async () => ({
    tools: definitions.map((definition) => ({
      ...definition,
      inputSchema: /** @type {{ type: 'object' } & Record<string, unknown>} */ (definition.inputSchema),
    })),
  }))

  // Only the guide (`TODO/ai-028`). Static text with no project data, so no lease is needed to
  // read it and a read never touches the tab; the scene and catalogue stay a tool call here.
  const guide = guideFor({ live: true })
  server.setRequestHandler('resources/list', async () => ({
    resources: [
      {
        uri: GUIDE_URI,
        name: 'guide',
        title: 'Modelling guide',
        description: 'How to model in WarpCad: conventions, operand rules, a worked example, printing defaults, the working method, and the live connection.',
        mimeType: 'text/markdown',
        annotations: { ...GUIDE_ANNOTATIONS },
      },
    ],
  }))
  server.setRequestHandler('resources/read', async (request) => {
    // -32602 with `data.uri`, as the file server answers (`TODO/FIND-ai-061`).
    if (request.params.uri !== GUIDE_URI) throw new ResourceNotFoundError(request.params.uri, `There is no resource ${JSON.stringify(request.params.uri)}.`)
    return { contents: [{ uri: GUIDE_URI, mimeType: 'text/markdown', text: guide }], ...cacheFields(era, BUILD_FIXED) }
  })

  // The recipes (`TODO/ai-029`): static text and the caller's arguments, so no lease either.
  registerPromptHandlers(server, { live: true })

  server.setRequestHandler('tools/call', async (request, ctx) => {
    const name = request.params.name
    const { input, request: userRequest, error } = writers.has(name)
      ? splitRequest(request.params.arguments ?? {})
      : { input: request.params.arguments ?? {} }
    if (error !== undefined) return liveToolResult({ kind: 'result', result: { error: 'invalid input', reason: error } })
    const id = linkId()
    if (id === undefined) return liveToolResult({ kind: 'refused', text: 'This MCP session has not finished initialising. Retry.' })
    const stopProgress = startProgress(ctx, name)
    try {
      return liveToolResult(await bridge.call(id, { name, input, ...(userRequest === undefined ? {} : { request: userRequest }) }))
    } finally {
      stopProgress()
    }
  })
  return server
}

/**
 * Read a Node request into a web `Request`, and its body parsed as JSON when it is JSON.
 *
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<{ request: Request, parsed: unknown }>}
 */
async function toWebRequest(req) {
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue
    for (const item of Array.isArray(value) ? value : [value]) headers.append(key, item)
  }
  const method = req.method ?? 'GET'
  /** @type {Buffer[]} */
  const chunks = []
  if (method !== 'GET' && method !== 'HEAD') for await (const chunk of req) chunks.push(/** @type {Buffer} */ (chunk))
  // Connect strips the mount path from `url` and keeps the original as `originalUrl`.
  const url = new URL(/** @type {{ originalUrl?: string }} */ (req).originalUrl ?? req.url ?? '/mcp', `http://${req.headers.host ?? '127.0.0.1'}`)
  const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined
  /** @type {unknown} */
  let parsed
  try {
    parsed = body === undefined ? undefined : JSON.parse(body.toString('utf8'))
  } catch {
    // Not JSON: the SDK answers it (a parse error, or the legacy transport's own reply).
  }
  return { request: new Request(url, { method, headers, ...(body === undefined ? {} : { body }) }), parsed }
}

/**
 * Write a web `Response` back to Node, streaming (an SSE body stays open until either side ends).
 *
 * @param {import('node:http').ServerResponse} res
 * @param {Response} response
 * @param {import('node:http').IncomingMessage} req
 */
async function writeResponse(res, response, req) {
  /** @type {Record<string, string>} */
  const headers = {}
  response.headers.forEach((value, key) => {
    headers[key] = value
  })
  res.writeHead(response.status, headers)
  res.flushHeaders()
  if (response.body === null) {
    res.end()
    return
  }
  const reader = response.body.getReader()
  req.on('close', () => {
    void reader.cancel().catch(() => {})
  })
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      res.write(value)
    }
  } catch {
    // The client went away mid-stream.
  }
  res.end()
}

/**
 * @param {() => void} fn
 * @param {number} ms
 * @returns {() => void} Stops it.
 */
function everyInterval(fn, ms) {
  const timer = setInterval(fn, ms)
  timer.unref()
  return () => clearInterval(timer)
}

/**
 * Run `done` once the response is over, answered or dropped. It may be over already: a client can go
 * while the request is still being read, and `close` is not sent twice.
 *
 * @param {import('node:http').ServerResponse} res
 * @param {() => void} done
 */
function whenClosed(res, done) {
  if (res.closed) done()
  else res.once('close', done)
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {string} message
 */
function refuse(res, status, message) {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }))
}

/**
 * The `/mcp` middleware for the Vite dev server and the preview server (`npm start`).
 *
 * @param {object} options
 * @param {import('./bridge.js').Bridge} options.bridge
 * @param {() => import('./bridge.js').AllowList} options.allow Read per request (the port is known
 *   only once the server listens).
 * @param {(line: string) => void} [options.log]
 * @param {() => number} [options.now] Clock, injectable for tests.
 * @param {number} [options.idleMs] A link with no request for this long is closed, counted from its last
 *   answer and never while a POST is unanswered (`TODO/ai-090`). A 2025-11-25 client that dies without
 *   sending the protocol's DELETE would otherwise stay counted forever, and a 2026-07-28 client never
 *   sends one.
 * @param {number} [options.endedMs] A 2025-11-25 session with no open socket or stream, silent for this
 *   long, is closed (`TODO/ai-038`). A client that is still connected is never closed by this, only
 *   by `idleMs`. A 2026-07-28 link holds no connection between calls, so only `idleMs` ends it.
 * @param {number} [options.sweepEveryMs] Period of the background sweep.
 * @param {(fn: () => void, ms: number) => () => void} [options.every] Runs `fn` every `ms` until the
 *   returned function is called: the progress clock, injectable for tests.
 * @returns {{ handle: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>, close: () => Promise<void> }}
 */
export function createLiveHttpHandler({ bridge, allow, log = () => {}, now = Date.now, idleMs = SESSION_IDLE_MS, endedMs = SESSION_ENDED_MS, sweepEveryMs = SWEEP_EVERY_MS, every = everyInterval }) {
  /** 2025-11-25 sessions, by `Mcp-Session-Id`. @type {Map<string, { transport: WebStandardStreamableHTTPServerTransport, server: Server, lastSeen: number, sockets: Set<import('node:net').Socket>, inflight: number, posts: number }>} */
  const sessions = new Map()
  /** 2026-07-28 links ({@link sessionlessLinkId}): when each was last heard from. @type {Map<string, number>} */
  const peers = new Map()
  /** Requests still being answered, per 2026-07-28 link: the sweep never ends a link mid-call. @type {Map<string, number>} */
  const busy = new Map()
  /** The Node response each request is answered on. @type {WeakMap<Request, import('node:http').ServerResponse>} */
  const responseOf = new WeakMap()
  /** Which link each 2026-07-28 request is, for the per-request server the SDK builds. @type {WeakMap<Request, string>} */
  const linkOf = new WeakMap()

  /**
   * A 2026-07-28 request passed the SDK's checks and is about to be served: count its client.
   *
   * @param {string} link
   */
  function touchPeer(link) {
    if (!peers.has(link)) {
      bridge.openLink(link)
      log(`client ${link}: counted (MCP 2026-07-28, no session)`)
    }
    peers.set(link, now())
  }

  /**
   * Send a call's sender `notifications/progress` every {@link PROGRESS_EVERY_MS}, if it gave a
   * `progressToken`, until the call is answered (the returned function), cancelled, or its
   * connection drops (`TODO/ai-091`). The notification goes out on the call's own response.
   *
   * @param {import('@modelcontextprotocol/server').ServerContext} ctx
   * @param {string} name The tool.
   * @returns {() => void} Stops it.
   */
  function startProgress(ctx, name) {
    const progressToken = ctx.mcpReq._meta?.progressToken
    if (progressToken === undefined) return () => {}
    let progress = 0
    let stopped = false
    const cancel = every(() => {
      progress += 1
      // A client that has just gone loses the notice; its `close` stops the ticker.
      void ctx.mcpReq.notify({ method: 'notifications/progress', params: { progressToken, progress, message: `WarpCad still has ${name} in hand.` } }).catch(() => {})
    }, PROGRESS_EVERY_MS)
    const stop = () => {
      if (stopped) return
      stopped = true
      cancel()
    }
    ctx.mcpReq.signal.addEventListener('abort', stop, { once: true })
    // A dropped connection aborts no signal in either revision's transport.
    const res = ctx.http?.req === undefined ? undefined : responseOf.get(ctx.http.req)
    if (res !== undefined) whenClosed(res, stop)
    return stop
  }

  // Strict: 2025-era traffic is routed to the session path below by `isLegacyRequest` and never
  // reaches this handler. The SDK calls the factory only once a request has passed its checks
  // (version, `Mcp-Method`, capabilities), so a refused request counts no client.
  const modern = createMcpHandler(
    (context) => {
      const link = context.requestInfo === undefined ? undefined : linkOf.get(context.requestInfo)
      if (link !== undefined) touchPeer(link)
      return createLiveServer(bridge, () => link, startProgress, 'modern')
    },
    {
      legacy: 'reject',
      onerror: (error) => log(`a 2026-07-28 /mcp request was refused or failed: ${error.message}`),
    }
  )

  /** Close every link that has been quiet for `idleMs`, and every ended session, before the next request is routed. */
  function sweepIdle() {
    const cutoff = now() - idleMs
    for (const [id, entry] of sessions) {
      const ended = entry.sockets.size === 0 && entry.inflight === 0 && entry.lastSeen <= now() - endedMs
      // A held GET stream idles out; a POST waits for its call, however long that takes.
      const idle = entry.lastSeen <= cutoff && entry.posts === 0
      if (!idle && !ended) continue
      sessions.delete(id)
      bridge.closeLink(id)
      log(ended ? `session ${id.slice(0, 8)}: closed, its connection ended without a DELETE` : `session ${id.slice(0, 8)}: closed after ${Math.round(idleMs / 1000)}s without a request`)
      void entry.server.close().catch(() => {})
    }
    for (const [link, lastSeen] of peers) {
      if (lastSeen > cutoff || (busy.get(link) ?? 0) > 0) continue
      peers.delete(link)
      bridge.closeLink(link)
      log(`client ${link}: closed after ${Math.round(idleMs / 1000)}s without a request`)
    }
  }

  const timer = setInterval(sweepIdle, sweepEveryMs)
  timer.unref()

  /**
   * A 2025-11-25 request: the session path, unchanged since `TODO/ai-038`.
   *
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @param {Request} request
   */
  async function serveLegacy(req, res, request) {
    const sessionId = req.headers['mcp-session-id']
    const known = typeof sessionId === 'string' ? sessions.get(sessionId) : undefined
    if (typeof sessionId === 'string' && known === undefined) {
      refuse(res, 404, 'Session not found. Reconnect the warpcad server.')
      return
    }
    let entry = known
    if (entry === undefined) {
      /** @type {WebStandardStreamableHTTPServerTransport} */
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => {
          sessions.set(id, /** @type {any} */ (entry))
          bridge.openLink(id)
        },
        onsessionclosed: (id) => {
          sessions.delete(id)
          bridge.closeLink(id)
        },
      })
      const server = createLiveServer(bridge, () => transport.sessionId, startProgress)
      await server.connect(transport)
      entry = { transport, server, lastSeen: now(), sockets: new Set(), inflight: 0, posts: 0 }
    }
    entry.lastSeen = now()
    const live = entry
    const socket = req.socket
    // A kept-alive socket carries many requests: listen for its close only once (`TODO/ai-094`).
    if (!socket.destroyed && !live.sockets.has(socket)) {
      live.sockets.add(socket)
      socket.once('close', () => live.sockets.delete(socket))
    }
    const post = req.method === 'POST' ? 1 : 0
    live.inflight += 1
    live.posts += post
    whenClosed(res, () => {
      live.inflight -= 1
      live.posts -= post
      live.lastSeen = now()
    })
    await writeResponse(res, await entry.transport.handleRequest(request), req)
  }

  /**
   * A 2026-07-28 request: no session, so the link is where it came from and who it says it is.
   *
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @param {Request} request
   * @param {unknown} parsed
   */
  async function serveModern(req, res, request, parsed) {
    const link = sessionlessLinkId(req.socket.remoteAddress, clientNameOf(parsed))
    linkOf.set(request, link)
    busy.set(link, (busy.get(link) ?? 0) + 1)
    whenClosed(res, () => {
      const left = (busy.get(link) ?? 1) - 1
      if (left > 0) busy.set(link, left)
      else busy.delete(link)
      if (peers.has(link)) peers.set(link, now())
    })
    await writeResponse(res, await modern.fetch(request, parsed === undefined ? {} : { parsedBody: parsed }), req)
  }

  return {
    async handle(req, res) {
      const refused = createRequestGate(allow())({ origin: req.headers.origin, host: req.headers.host })
      if (refused !== null) {
        log(`refused a /mcp request (${refused.includes('page') ? 'foreign origin' : 'non-loopback host'})`)
        refuse(res, 403, refused)
        return
      }
      try {
        sweepIdle()
        const { request, parsed } = await toWebRequest(req)
        responseOf.set(request, res)
        // The SDK's own routing rule (`TODO/FIND-ai-062`): only a request with no 2026-07-28
        // `_meta` claim is legacy; everything else, its refusals included, is the modern path's.
        const legacy = parsed === undefined ? await isLegacyRequest(request) : await isLegacyRequest(request, parsed)
        if (legacy) await serveLegacy(req, res, request)
        else await serveModern(req, res, request, parsed)
      } catch (error) {
        log(`a /mcp request failed: ${error instanceof Error ? error.message : String(error)}`)
        if (!res.headersSent) refuse(res, 500, 'The WarpCad live bridge failed to handle this request.')
        else res.end()
      }
    },
    async close() {
      clearInterval(timer)
      for (const [id, { server }] of sessions) {
        sessions.delete(id)
        bridge.closeLink(id)
        await server.close().catch(() => {})
      }
      for (const link of peers.keys()) bridge.closeLink(link)
      peers.clear()
      await modern.close().catch(() => {})
    },
  }
}
