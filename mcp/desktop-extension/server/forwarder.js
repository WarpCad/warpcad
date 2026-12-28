// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The stdio → HTTP forwarder inside the WarpCad Claude Desktop extension (`.mcpb`).
 *
 * Claude Desktop starts MCP servers as child processes and talks to them in newline-delimited
 * JSON-RPC over stdin/stdout. The WarpCad Mac app serves MCP over HTTP on loopback
 * (`http://127.0.0.1:5184/mcp`, `docs/mcp.md` "From the iOS app"). This module is the translation,
 * with no dependencies, so it runs on the Node that ships inside Claude Desktop — the user needs
 * no npm and no Node of their own.
 *
 * Kept free of `process` and stdio so a unit test can drive it with a fake `fetch`;
 * `index.js` wires it to stdin and stdout.
 *
 * ## What it does
 *
 * - **Finds the app.** The app serves on 5184 or the next free port, so the forwarder tries
 *   5184…5199 and keeps the first that answers `initialize` as a WarpCad server. An explicit
 *   `endpoint` (the extension's optional setting) skips the search.
 * - **Sends the token only to the configured `endpoint`** (`TODO/ai-071`, `TODO/ai-075`). Any program
 *   may hold one of those ports, so nothing found by search ever gets it. The app on this computer
 *   asks a loopback client for none.
 * - **Carries the session.** The `mcp-session-id` the app returns is sent on every later call.
 *   When the app restarts and forgets it (HTTP 404), the forwarder initialises again and retries
 *   once, so the user need not restart Claude Desktop.
 * - **Finds the app again** (`TODO/ai-066`). Claude Desktop sends `initialize` once, so a call made
 *   while WarpCad is closed, or before it was opened, re-runs that `initialize` (searching the ports
 *   again) and sends the call. After a refused connection the call is sent once more; after any other
 *   failure it is not, because it may have landed.
 * - **Never calls a call unsent when it may have landed** (`TODO/ai-097`). *WarpCad is not reachable*
 *   alone is said only when no send can have reached the app. A send, first or repeated, that breaks
 *   any other way is answered as possibly done, whether or not the app can then be reached.
 * - **Reads both reply shapes.** The app answers a POST as JSON or as an event stream; both
 *   come out as one JSON-RPC message per line.
 * - **Passes notifications on as they arrive** (`TODO/ai-095`). While a call is running the app sends
 *   `notifications/progress` on its event stream; each notification goes to `onNotification` when
 *   its event is complete, not with the answer. Replies (and anything else with an id) are returned
 *   together when the stream ends, as before. Progress does not lengthen a call's time limit. A
 *   stream that ends without the answer is answered as possibly done.
 * - **Says what is wrong in plain words** when WarpCad is not open or access is off, as a
 *   JSON-RPC error the model can relay.
 * - **Never waits for ever** (`TODO/ai-075`). Every request has a time limit: a silent port is passed
 *   over by the search, and a call that gets no answer is reported as possibly done and not re-sent.
 *   A long tool's call has a longer one ({@link LONG_CALL_TIMEOUT_MS}).
 * - **Ends its session when Claude Desktop lets go** (`TODO/ai-067`): `close` sends DELETE, with a
 *   short timeout that also covers a search still running, so the app forgets the link at once instead of at its five-minute idle sweep.
 *
 * @module mcp/desktop-extension/server/forwarder
 */

/** First port the Mac app tries (`docs/mcp.md`). */
export const FIRST_PORT = 5184
/** How many ports from {@link FIRST_PORT} the app may have moved up. */
export const PORT_SPAN = 16

/** JSON-RPC error code for "the app is not reachable" (server-defined range). */
export const NOT_REACHABLE = -32001

/** How long the search waits for one port to answer `initialize` (`TODO/ai-075`). */
export const PROBE_TIMEOUT_MS = 1_500
/** How long `initialize` waits for the configured address, which may be a phone on Wi-Fi. */
export const FIXED_INIT_TIMEOUT_MS = 10_000
/** How long a forwarded message waits for its reply; longer than the host's own 60 s limit. */
export const CALL_TIMEOUT_MS = 70_000
/**
 * The tool calls that wait longer, by tool name (`TODO/ai-089`): past the host's limit for the same
 * tool (`src/ai/bridge/protocol.js`, which this file cannot import: the extension is packed alone).
 * A spec compares the two.
 */
export const LONG_CALL_TIMEOUT_MS = Object.freeze(/** @type {Record<string, number>} */ ({ lighten_part: 340_000 }))

/** How long `close` waits for the app, DELETE and any search in progress together (`TODO/ai-067`). */
export const CLOSE_TIMEOUT_MS = 1_000

const NOT_OPEN_MESSAGE =
  'WarpCad is not reachable. Open the WarpCad app on this computer, then turn on Assistant → Live MCP access, and try again.'
/** A call broke partway and the app answers again. */
const DROPPED_MESSAGE =
  'WarpCad dropped the connection during this call and has been reconnected. The call may or may not have completed; check before repeating it.'
/** A call broke partway and the app does not answer now. */
const LOST_MESSAGE =
  'WarpCad cannot be reached, and this call got no answer. The call may or may not have completed. Open the WarpCad app on this computer, then turn on Assistant → Live MCP access, and check before repeating it.'

/**
 * @typedef {object} JsonRpcMessage
 * @property {string} [jsonrpc]
 * @property {string|number|null} [id]
 * @property {string} [method]
 * @property {unknown} [params]
 * @property {any} [result]
 * @property {{ code: number, message: string }} [error]
 */

/**
 * Read the JSON-RPC messages out of an HTTP reply body, JSON or event stream.
 *
 * @param {string} contentType The reply's `content-type` header.
 * @param {string} body The reply body.
 * @returns {JsonRpcMessage[]} The messages, in order; an empty array for an empty body.
 */
export function parseReply(contentType, body) {
  if (!body.trim()) return []
  if (contentType.includes('text/event-stream')) {
    /** @type {JsonRpcMessage[]} */
    const messages = []
    for (const event of body.split(/\r?\n\r?\n/)) {
      const data = event
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).replace(/^ /, ''))
        .join('\n')
      if (!data.trim()) continue
      try {
        messages.push(JSON.parse(data))
      } catch {
        // A partial or non-JSON event carries no message; skip it.
      }
    }
    return messages
  }
  const parsed = JSON.parse(body)
  return Array.isArray(parsed) ? parsed : [parsed]
}

/**
 * Read an event stream as it arrives, calling `onEvent` with each event's text as soon as its blank
 * line is in; text left at the end is one last event. Splits where `parseReply` does, however the
 * bytes are cut into chunks.
 *
 * @param {ReadableStream<Uint8Array>} stream The reply's body.
 * @param {(event: string) => void} onEvent
 * @returns {Promise<void>} Rejects as the stream does (broken, or out of time).
 */
async function readEvents(stream, onEvent) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  /** @type {string[]} The pieces of the event in hand. */
  let parts = []
  // Its last three characters, where a blank line cut in two by a chunk would begin. Searching only
  // these and the new chunk keeps a reply of many megabytes (a picture) from being scanned again and again.
  let tail = ''
  for (;;) {
    const { done, value } = await reader.read()
    let text = done ? decoder.decode() : decoder.decode(value, { stream: true })
    let blank
    while ((blank = /\r?\n\r?\n/.exec(tail + text))) {
      const taken = blank.index + blank[0].length - tail.length
      onEvent((parts.join('') + text.slice(0, taken)).replace(/\r?\n\r?\n$/, ''))
      text = text.slice(taken)
      parts = []
      tail = ''
    }
    parts.push(text)
    tail = (tail + text).slice(-3)
    if (done) break
  }
  onEvent(parts.join(''))
}

/**
 * @param {any} message
 * @returns {boolean} Whether it is a notification: a method and no id.
 */
function isNotification(message) {
  return typeof message?.method === 'string' && message.id === undefined
}

/**
 * Treat an unset setting as absent. Claude Desktop passes an unfilled optional setting through as
 * an empty string, or leaves the `${user_config.…}` placeholder as it was.
 *
 * @param {string|undefined} value
 * @returns {string|undefined} The trimmed value, or undefined when it is empty or a placeholder.
 */
export function settingOrUndefined(value) {
  const trimmed = (value ?? '').trim()
  if (!trimmed || trimmed.startsWith('${')) return undefined
  return trimmed
}

/**
 * Build a forwarder.
 *
 * @param {object} [options]
 * @param {string} [options.endpoint] A full MCP URL; skips the port search.
 * @param {string} [options.token] A bearer token, for an endpoint that needs one (a phone, or the
 *   Wi-Fi address). Sent only with `endpoint`.
 * @param {number} [options.probeTimeoutMs] The limit on `initialize` and the session notification;
 *   {@link PROBE_TIMEOUT_MS} for a searched port and {@link FIXED_INIT_TIMEOUT_MS} for `endpoint`.
 * @param {number} [options.callTimeoutMs] The limit on a forwarded message, {@link CALL_TIMEOUT_MS};
 *   a call of a tool in {@link LONG_CALL_TIMEOUT_MS} has at least that one.
 * @param {typeof fetch} [options.fetch] The HTTP client; a test passes a fake.
 * @param {(line: string) => void} [options.log] Diagnostics; Claude Desktop writes stderr to its log.
 * @param {(message: JsonRpcMessage) => void} [options.onNotification] Gets each notification on a
 *   forwarded message's event stream as it arrives, which `forward` then does not return. Without
 *   it they are returned with the replies.
 * @returns {{ forward: (message: JsonRpcMessage) => Promise<JsonRpcMessage[]>, close: (options?: { timeoutMs?: number }) => Promise<void> }}
 *   `forward` sends one client message to the app and returns the replies to write back
 *   (none for a notification), less what `onNotification` was given. `close` ends the session with DELETE, waiting at most
 *   `timeoutMs` ({@link CLOSE_TIMEOUT_MS} by default); it never throws, and sends nothing without
 *   a session.
 */
export function createForwarder(options = {}) {
  const doFetch = options.fetch ?? fetch
  const log = options.log ?? (() => {})
  const fixedEndpoint = settingOrUndefined(options.endpoint)
  const token = settingOrUndefined(options.token)
  const probeTimeoutMs = options.probeTimeoutMs ?? PROBE_TIMEOUT_MS
  const initTimeoutMs = options.probeTimeoutMs ?? (fixedEndpoint ? FIXED_INIT_TIMEOUT_MS : PROBE_TIMEOUT_MS)
  const callTimeoutMs = options.callTimeoutMs ?? CALL_TIMEOUT_MS

  /** @type {string|undefined} */
  let endpoint = fixedEndpoint
  /** @type {string|undefined} */
  let sessionId
  /** @type {JsonRpcMessage|undefined} */
  let initializeMessage
  /** @type {Promise<void>} Serialises initialize so concurrent calls wait for the session. */
  let sessionReady = Promise.resolve()

  /** Errors from an event stream that had begun: the app had the call, whatever the error says. */
  const midStream = new WeakSet()

  /**
   * The `authorization` header: only for the address the user set, never one found by search
   * (`TODO/ai-071`, `TODO/ai-075`).
   *
   * @returns {Record<string, string>}
   */
  function authHeaders() {
    return token && fixedEndpoint ? { authorization: `Bearer ${token}` } : {}
  }

  /** Forget an endpoint that was found by search. */
  function forgetFoundEndpoint() {
    if (!fixedEndpoint) endpoint = undefined
  }

  /**
   * POST one message to one URL.
   *
   * @param {string} url
   * @param {JsonRpcMessage} message
   * @param {number} timeoutMs How long to wait for the whole reply.
   * @param {(message: JsonRpcMessage) => void} [relay] Gets an event stream's notifications as they
   *   arrive.
   * @returns {Promise<{ status: number, headers: Headers, messages: JsonRpcMessage[], streamed: boolean }>}
   *   `messages` is what `relay` was not given; `streamed` says the reply was an event stream.
   *   Rejects with a `TimeoutError` when no reply comes in time.
   */
  async function post(url, message, timeoutMs, relay) {
    /** @type {Record<string, string>} */
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...authHeaders(),
    }
    if (sessionId) headers['mcp-session-id'] = sessionId
    const signal = AbortSignal.timeout(timeoutMs)
    const response = await doFetch(url, { method: 'POST', headers, body: JSON.stringify(message), signal })
    const type = response.headers.get('content-type') ?? ''
    /** @type {JsonRpcMessage[]} */
    let messages = []
    // Only a success carries replies.
    const streamed = response.ok && type.includes('text/event-stream') && response.body !== null
    if (streamed) {
      await readEvents(/** @type {ReadableStream<Uint8Array>} */ (response.body), (event) => {
        for (const found of parseReply(type, event)) {
          if (relay && isNotification(found)) relay(found)
          else messages.push(found)
        }
      }).catch((error) => {
        if (typeof error === 'object' && error !== null) midStream.add(error)
        throw error
      })
    } else {
      const body = await response.text()
      try {
        if (response.ok) messages = parseReply(type, body)
      } catch {
        messages = []
      }
    }
    return { status: response.status, headers: response.headers, messages, streamed }
  }

  /**
   * @param {JsonRpcMessage} message The request being answered.
   * @param {string} text
   * @returns {JsonRpcMessage[]} One error reply, or none for a notification.
   */
  function errorReply(message, text) {
    if (message.id === undefined || message.id === null) return []
    return [{ jsonrpc: '2.0', id: message.id, error: { code: NOT_REACHABLE, message: text } }]
  }

  /**
   * Find the WarpCad endpoint by sending `initialize` to each candidate port.
   *
   * @param {JsonRpcMessage} message The client's `initialize`.
   * @returns {Promise<JsonRpcMessage[]|undefined>} The reply, or undefined when nothing answered.
   */
  async function discover(message) {
    for (let port = FIRST_PORT; port < FIRST_PORT + PORT_SPAN; port += 1) {
      const url = `http://127.0.0.1:${port}/mcp`
      try {
        const reply = await post(url, message, probeTimeoutMs)
        const name = reply.messages[0]?.result?.serverInfo?.name
        if (reply.status === 200 && typeof name === 'string' && name.startsWith('warpcad')) {
          endpoint = url
          sessionId = reply.headers.get('mcp-session-id') ?? undefined
          log(`found WarpCad at ${url}`)
          return reply.messages
        }
      } catch {
        // Nothing listening on this port, or nothing that answers; try the next.
      }
    }
    return undefined
  }

  /**
   * Initialise (or re-initialise) the session, then send `notifications/initialized`.
   *
   * @param {JsonRpcMessage} message The client's `initialize`.
   * @returns {Promise<JsonRpcMessage[]>}
   */
  async function initialize(message) {
    initializeMessage = message
    sessionId = undefined
    /** @type {JsonRpcMessage[]|undefined} */
    let messages
    if (endpoint) {
      try {
        const reply = await post(endpoint, message, initTimeoutMs)
        if (reply.status === 200) {
          sessionId = reply.headers.get('mcp-session-id') ?? undefined
          messages = reply.messages
        }
      } catch {
        messages = undefined
      }
      // A fixed endpoint is never re-searched; a found one may have moved to another port.
      if (!messages) forgetFoundEndpoint()
    }
    if (!messages && !endpoint && !fixedEndpoint) messages = await discover(message)
    return messages ?? errorReply(message, NOT_OPEN_MESSAGE)
  }

  /** @type {Promise<boolean>|undefined} The search in progress, shared by every call that needs it. */
  let reconnecting

  /**
   * Start a session again with the `initialize` Claude Desktop sent once (searching the ports unless
   * the endpoint is fixed), then send `notifications/initialized`. Concurrent callers share one run.
   *
   * @returns {Promise<boolean>} Whether the app answered.
   */
  function reconnect() {
    if (!initializeMessage) return Promise.resolve(false)
    if (!reconnecting) {
      const run = (async () => {
        try {
          const again = await initialize(/** @type {JsonRpcMessage} */ (initializeMessage))
          if (again[0]?.error || !endpoint) return false
          const ready = { jsonrpc: '2.0', method: 'notifications/initialized' }
          await post(endpoint, ready, initTimeoutMs).catch(() => {})
          return true
        } finally {
          reconnecting = undefined
        }
      })()
      reconnecting = run
      sessionReady = run.then(() => undefined, () => undefined)
    }
    return reconnecting
  }

  /**
   * Was the connection refused, so the call certainly never reached the app?
   *
   * @param {unknown} error
   * @returns {boolean}
   */
  function isRefused(error) {
    const e = /** @type {{ message?: string, cause?: { code?: string } }} */ (error ?? {})
    if (midStream.has(e)) return false
    return e.cause?.code === 'ECONNREFUSED' || /ECONNREFUSED/.test(e.message ?? '')
  }

  /**
   * Did the request run out of time, so it may have reached the app?
   *
   * @param {unknown} error
   * @returns {boolean}
   */
  function isTimeout(error) {
    return /** @type {{ name?: string }} */ (error ?? {}).name === 'TimeoutError'
  }

  /**
   * The answer to a call that got none: it must not be repeated blindly.
   *
   * @param {JsonRpcMessage} message
   * @returns {JsonRpcMessage[]}
   */
  function unansweredReply(message) {
    return errorReply(
      message,
      'WarpCad did not answer this call in time. The call may or may not have completed; check before repeating it.',
    )
  }

  /**
   * The answer to a send that broke and is not sent again (`TODO/ai-097`). Only a refused connection
   * says the app never had the call. After anything else it may have, so the app is looked for again
   * and the answer says to check.
   *
   * @param {JsonRpcMessage} message
   * @param {unknown} error What the send threw.
   * @returns {Promise<JsonRpcMessage[]>}
   */
  async function brokenReply(message, error) {
    forgetFoundEndpoint()
    if (isRefused(error)) return errorReply(message, NOT_OPEN_MESSAGE)
    const back = await reconnect()
    if (isTimeout(error)) return unansweredReply(message)
    return errorReply(message, back ? DROPPED_MESSAGE : LOST_MESSAGE)
  }

  /**
   * @param {JsonRpcMessage} message
   * @returns {number} How long to wait for the reply to it.
   */
  function limitFor(message) {
    if (message.method !== 'tools/call') return callTimeoutMs
    const name = /** @type {{ name?: string } | undefined} */ (message.params)?.name ?? ''
    return Object.hasOwn(LONG_CALL_TIMEOUT_MS, name) ? Math.max(callTimeoutMs, LONG_CALL_TIMEOUT_MS[name]) : callTimeoutMs
  }

  /**
   * @param {JsonRpcMessage} message
   * @param {boolean} [retried] True on the one automatic resend after a refused connection.
   * @returns {Promise<JsonRpcMessage[]>}
   */
  async function send(message, retried = false) {
    // No endpoint: the app was not open when the session began, or a failed call let it go.
    if (!endpoint && !(await reconnect())) return errorReply(message, NOT_OPEN_MESSAGE)
    if (!endpoint) return errorReply(message, NOT_OPEN_MESSAGE)
    let reply
    try {
      reply = await post(endpoint, message, limitFor(message), options.onNotification)
    } catch (error) {
      // Resend only a refused connection, once: any other failure may have landed the call.
      if (!retried && isRefused(error)) {
        forgetFoundEndpoint()
        return (await reconnect()) ? send(message, true) : errorReply(message, NOT_OPEN_MESSAGE)
      }
      return brokenReply(message, error)
    }
    if (reply.status === 404 && initializeMessage && message.method !== 'initialize') {
      // The app restarted and forgot the session: start another and retry once.
      if (!(await reconnect()) || !endpoint) return errorReply(message, NOT_OPEN_MESSAGE)
      try {
        reply = await post(endpoint, message, limitFor(message), options.onNotification)
      } catch (error) {
        return brokenReply(message, error)
      }
    }
    if (reply.status === 401 || reply.status === 403) {
      return errorReply(
        message,
        'WarpCad refused the request: it needs its access token. Copy it from Assistant → Live MCP access and set it in the extension settings.',
      )
    }
    if (reply.status >= 400 && reply.messages.length === 0) {
      return errorReply(message, `WarpCad answered HTTP ${reply.status}. Check Assistant → Live MCP access is on.`)
    }
    // A request is owed one answer, and an event stream can end cleanly without it.
    const isRequest = message.method !== undefined && message.id !== undefined && message.id !== null
    if (reply.streamed && isRequest && !reply.messages.some((m) => m?.id === message.id && m.method === undefined)) {
      return [
        ...reply.messages,
        ...errorReply(message, 'WarpCad ended this call without an answer. The call may or may not have completed; check before repeating it.'),
      ]
    }
    return reply.messages
  }

  return {
    async forward(message) {
      if (message.method === 'initialize') {
        const run = initialize(message)
        sessionReady = run.then(() => undefined, () => undefined)
        return run
      }
      await sessionReady
      return send(message)
    },

    async close({ timeoutMs = CLOSE_TIMEOUT_MS } = {}) {
      const controller = new AbortController()
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer
      // One limit for both waits: a search still running, then the DELETE.
      const timedOut = new Promise((resolve) => {
        timer = setTimeout(() => {
          controller.abort()
          resolve(undefined)
        }, timeoutMs)
      })
      try {
        await Promise.race([sessionReady, timedOut])
        if (controller.signal.aborted || !endpoint || !sessionId) return
        const headers = { 'mcp-session-id': sessionId, ...authHeaders() }
        await Promise.race([doFetch(endpoint, { method: 'DELETE', headers, signal: controller.signal }), timedOut])
        sessionId = undefined
      } catch {
        // The app may already be gone; its idle sweep forgets the session then.
      } finally {
        clearTimeout(timer)
      }
    },
  }
}
