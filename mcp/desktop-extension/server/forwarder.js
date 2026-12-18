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
 * - **Keeps the token off the search** (`TODO/ai-071`). Any program may hold one of those ports, so a
 *   probe never carries the access token. The token goes to the configured `endpoint`, or to a
 *   found one that has shown it is WarpCad: it answered `initialize` as `warpcad…`, or it refused
 *   the probe with the app's own 401 ("this WarpCad server needs its access token"), after which
 *   the probe is repeated with the token. That 401 text is an identity claim, not a proof: a
 *   program that copies it would get the token, so the token is for an app you chose to run.
 * - **Carries the session.** The `mcp-session-id` the app returns is sent on every later call.
 *   When the app restarts and forgets it (HTTP 404), the forwarder initialises again and retries
 *   once, so the user need not restart Claude Desktop.
 * - **Finds the app again** (`TODO/ai-066`). Claude Desktop sends `initialize` once, so a call made
 *   while WarpCad is closed, or before it was opened, re-runs that `initialize` (searching the ports
 *   again) and sends the call. After a refused connection the call is sent once more; after any other
 *   failure it is not, because it may have landed.
 * - **Reads both reply shapes.** The app answers a POST as JSON or as a short event stream; both
 *   come out as one JSON-RPC message per line.
 * - **Says what is wrong in plain words** when WarpCad is not open or access is off, as a
 *   JSON-RPC error the model can relay.
 * - **Ends its session when Claude Desktop lets go** (`TODO/ai-067`): `close` sends DELETE, with a
 *   short timeout, so the app forgets the link at once instead of at its five-minute idle sweep.
 *
 * @module mcp/desktop-extension/server/forwarder
 */

/** First port the Mac app tries (`docs/mcp.md`). */
export const FIRST_PORT = 5184
/** How many ports from {@link FIRST_PORT} the app may have moved up. */
export const PORT_SPAN = 16

/** JSON-RPC error code for "the app is not reachable" (server-defined range). */
export const NOT_REACHABLE = -32001

/** How long `close` waits for the app to answer its DELETE (`TODO/ai-067`). */
export const CLOSE_TIMEOUT_MS = 1_000

/** The text of the Mac app's 401 for a missing token (`warpcad-native` `gate.rs`, `TOKEN_REFUSAL`). */
const HOST_TOKEN_REFUSAL = 'this WarpCad server needs its access token'

const NOT_OPEN_MESSAGE =
  'WarpCad is not reachable. Open the WarpCad app on this Mac, then turn on Assistant → Live MCP access, and try again.'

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
 *   Wi-Fi address).
 * @param {typeof fetch} [options.fetch] The HTTP client; a test passes a fake.
 * @param {(line: string) => void} [options.log] Diagnostics; Claude Desktop writes stderr to its log.
 * @returns {{ forward: (message: JsonRpcMessage) => Promise<JsonRpcMessage[]>, close: (options?: { timeoutMs?: number }) => Promise<void> }}
 *   `forward` sends one client message to the app and returns the replies to write back
 *   (none for a notification). `close` ends the session with DELETE, waiting at most
 *   `timeoutMs` ({@link CLOSE_TIMEOUT_MS} by default); it never throws, and sends nothing without
 *   a session.
 */
export function createForwarder(options = {}) {
  const doFetch = options.fetch ?? fetch
  const log = options.log ?? (() => {})
  const fixedEndpoint = settingOrUndefined(options.endpoint)
  const token = settingOrUndefined(options.token)

  /** @type {string|undefined} */
  let endpoint = fixedEndpoint
  /** @type {string|undefined} */
  let sessionId
  /** @type {JsonRpcMessage|undefined} */
  let initializeMessage
  /** @type {string|undefined} A found URL that has shown it is WarpCad, so the token may go to it. */
  let trustedUrl
  /** @type {Promise<void>} Serialises initialize so concurrent calls wait for the session. */
  let sessionReady = Promise.resolve()

  /**
   * May the access token go to this URL? Only to the address the user set, or one that has shown it
   * is WarpCad (`TODO/ai-071`).
   *
   * @param {string} url
   * @returns {boolean}
   */
  function mayCarryToken(url) {
    return Boolean(token) && (Boolean(fixedEndpoint) || url === trustedUrl)
  }

  /** Forget an endpoint that was found by search, and with it the right to the token. */
  function forgetFoundEndpoint() {
    if (fixedEndpoint) return
    endpoint = undefined
    trustedUrl = undefined
  }

  /**
   * POST one message to one URL.
   *
   * @param {string} url
   * @param {JsonRpcMessage} message
   * @returns {Promise<{ status: number, headers: Headers, messages: JsonRpcMessage[], refusedAsWarpCad: boolean }>}
   *   `refusedAsWarpCad` is true for the app's own 401 for a missing token.
   */
  async function post(url, message) {
    /** @type {Record<string, string>} */
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    }
    if (sessionId) headers['mcp-session-id'] = sessionId
    if (mayCarryToken(url)) headers.authorization = `Bearer ${token}`
    const response = await doFetch(url, { method: 'POST', headers, body: JSON.stringify(message) })
    const body = await response.text()
    /** @type {JsonRpcMessage[]} */
    let messages = []
    try {
      messages = parseReply(response.headers.get('content-type') ?? '', body)
    } catch {
      messages = []
    }
    const refusedAsWarpCad =
      response.status === 401 &&
      typeof messages[0]?.error?.message === 'string' &&
      messages[0].error.message.includes(HOST_TOKEN_REFUSAL)
    // Only a success carries replies; an error body is read just to recognise the app's refusal.
    if (!response.ok) messages = []
    return { status: response.status, headers: response.headers, messages, refusedAsWarpCad }
  }

  /**
   * POST, and when the URL answers with the app's own "needs its access token" refusal and a token
   * is set, trust that URL and send the same message again with the token.
   *
   * @param {string} url
   * @param {JsonRpcMessage} message
   * @returns {ReturnType<typeof post>}
   */
  async function postEarningToken(url, message) {
    const reply = await post(url, message)
    if (reply.refusedAsWarpCad && token && !mayCarryToken(url)) {
      trustedUrl = url
      const again = await post(url, message)
      if (again.status === 401 || again.status === 403) trustedUrl = undefined
      return again
    }
    return reply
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
        const reply = await postEarningToken(url, message)
        const name = reply.messages[0]?.result?.serverInfo?.name
        if (reply.status === 200 && typeof name === 'string' && name.startsWith('warpcad')) {
          endpoint = url
          sessionId = reply.headers.get('mcp-session-id') ?? undefined
          log(`found WarpCad at ${url}`)
          return reply.messages
        }
        if (url === trustedUrl) trustedUrl = undefined
      } catch {
        if (url === trustedUrl) trustedUrl = undefined
        // Nothing listening on this port; try the next.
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
        const reply = await postEarningToken(endpoint, message)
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
          await post(endpoint, { jsonrpc: '2.0', method: 'notifications/initialized' }).catch(() => {})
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
    return e.cause?.code === 'ECONNREFUSED' || /ECONNREFUSED/.test(e.message ?? '')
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
      reply = await postEarningToken(endpoint, message)
    } catch (error) {
      forgetFoundEndpoint()
      if (retried) return errorReply(message, NOT_OPEN_MESSAGE)
      const back = await reconnect()
      // Resend only when the connection was refused: any other failure may have landed the call.
      if (back && isRefused(error)) return send(message, true)
      if (back) {
        return errorReply(
          message,
          'WarpCad dropped the connection during this call and has been reconnected. The call may or may not have completed; check before repeating it.',
        )
      }
      return errorReply(message, NOT_OPEN_MESSAGE)
    }
    if (reply.status === 404 && initializeMessage && message.method !== 'initialize') {
      // The app restarted and forgot the session: start another and retry once.
      // Whatever answers now may not be the app that earned the token; it must show it again.
      if (!fixedEndpoint) trustedUrl = undefined
      if (!(await reconnect()) || !endpoint) return errorReply(message, NOT_OPEN_MESSAGE)
      reply = await post(endpoint, message).catch(() => undefined)
      if (!reply) return errorReply(message, NOT_OPEN_MESSAGE)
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
      await sessionReady
      if (!endpoint || !sessionId) return
      /** @type {Record<string, string>} */
      const headers = { 'mcp-session-id': sessionId }
      if (mayCarryToken(endpoint)) headers.authorization = `Bearer ${token}`
      const controller = new AbortController()
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer
      const timedOut = new Promise((resolve) => {
        timer = setTimeout(() => {
          controller.abort()
          resolve(undefined)
        }, timeoutMs)
      })
      try {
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
