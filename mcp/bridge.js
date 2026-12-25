// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The live bridge's host core (`TODO/ai-012`, `docs/decisions/ai-partner.md` Decision 11):
 * **a relay with no document.** An MCP client's `tools/call` arrives on a session; this
 * forwards it to the one WarpCad tab authorized by the active lease, which runs it through the real
 * registry on the live document (`src/ai/bridge/tabEndpoint.js`), and hands back the JSON. It
 * never parses a project and never writes a file.
 *
 * Framework-free and transport-free: no HTTP, no WebSocket, no Vite. A *link* is one MCP client:
 * a 2025-11-25 session (`openLink(sessionId)`), or for a sessionless 2026-07-28 client the host's
 * `peer:<address> <client name>` (`TODO/FIND-ai-062`; opening it again is a no-op). A *tab* is any
 * object with a `send(message)`. The Vite plugin
 * (`mcp/liveBridge.js`) is the thin host that connects these to Streamable HTTP and Vite's HMR
 * socket. The standalone `mcp/server.js --live` host Decision 11 also describes is reserved, not
 * built; it would reuse this core unchanged.
 *
 * ## Access
 *
 * Each tab holds a lease (15 minutes, 1 hour, this tab, unlimited, or off). On the local hosts
 * (`npm run dev`, `npm start`) a tab gets a `tab` lease the moment it connects (`TODO/ai-059`,
 * `autoAccess`), so nothing has to be done in the window; it can still turn access off, and
 * `WARPCAD_LIVE_ACCESS=explicit` restores the off-until-enabled default. Timed leases expire on
 * the host, and closing the tab revokes its lease.
 *
 * ## One writer, any number of clients
 *
 * Any number of MCP sessions may be open. Their calls share one queue and go one at a time, in
 * arrival order, to the enabled tab that said `hello` most recently (it does so on load, when it
 * gains focus, and when its stream reconnects). A call the tab does not answer within
 * {@link CALL_TIMEOUT_MS}, longer for a tool in `LONG_CALL_TIMEOUT_MS`, is refused in words (it may still have landed; the model is told to
 * check `get_timeline`), and a late answer is dropped. A tab whose socket drops fails its
 * in-flight call the same way; the next call goes to whichever enabled tab is left.
 *
 * ## The request gate
 *
 * {@link createRequestGate} is the Origin/Host allow-list the HTTP host puts in front of `/mcp`:
 * a request with no `Origin` (Claude Code, a CLI) or the app's own dev origin passes; any other
 * web page — including another local dev server — is refused, and so is a non-loopback `Host`
 * (DNS rebinding). The HMR socket has Vite's own gate (its Host allow-list and token); the
 * access lease is the gate behind both.
 *
 * @module mcp/bridge
 */

import {
  ACCESS_LEASES,
  CALL_TIMEOUT_MS,
  LONG_CALL_TIMEOUT_MS,
  parseTabMessage,
} from '../src/ai/bridge/protocol.js'

const LEASE_MS = { '15m': 15 * 60_000, '1h': 60 * 60_000 }

/**
 * Whether a local host grants access without the tab asking (`TODO/ai-059`). On unless
 * `WARPCAD_LIVE_ACCESS=explicit`, which restores the lease a person turns on in the tab.
 *
 * @param {string | undefined} raw The `WARPCAD_LIVE_ACCESS` setting.
 * @returns {boolean}
 */
export function autoAccessEnabled(raw) {
  return (raw ?? '').trim().toLowerCase() !== 'explicit'
}

/**
 * @typedef {object} BridgeTab
 * @property {(message: import('../src/ai/bridge/protocol.js').HostMessage) => void} send
 */

/**
 * @typedef {{ kind: 'result', result: Record<string, any> } | { kind: 'refused', text: string }} BridgeOutcome
 *   `refused` text is for the model, plain words, never `document_data`.
 */

/**
 * @typedef {object} BridgeCall
 * @property {string} name
 * @property {unknown} input
 * @property {string} [request]
 */

/**
 * @typedef {object} Bridge
 * @property {(linkId: string) => void} openLink A new MCP session.
 * @property {(linkId: string) => void} closeLink The session ended.
 * @property {(linkId: string, call: BridgeCall) => Promise<BridgeOutcome>} call
 * @property {(tab: BridgeTab, data: unknown) => void} tabMessage Anything the tab sent.
 * @property {(tab: BridgeTab) => void} tabDisconnected The tab's socket closed.
 * @property {(linkId: string) => 'waiting' | 'paired' | 'closed'} linkState
 * @property {() => void} close The host is going away: every call fails.
 */

/**
 * A link id as a log line shows it: a session id only by its first characters; a sessionless
 * link (`peer:<address> <client name>`, `TODO/FIND-ai-062`) whole, since it names no secret.
 *
 * @param {string} id
 */
const short = (id) => (id.startsWith('peer:') ? id : id.slice(0, 8))

/**
 * The sentence a call gets when no tab can take it.
 *
 * @param {'none' | 'off' | 'expired'} state
 * @param {string} tool
 */
function routeRefusal(state, tool) {
  if (state === 'none') return `WarpCad refused ${tool}: no WarpCad tab is connected. Open WarpCad in a browser on this computer (the address \`npm start\` printed), then retry.`
  if (state === 'expired') return `WarpCad refused ${tool}: live MCP access expired. Enable it again in WarpCad, then retry.`
  return `WarpCad refused ${tool}: live MCP access is off. In WarpCad, open Assistant → Live MCP access and enable it, then retry.`
}

const DROPPED =
  'The WarpCad tab closed, reloaded or disconnected while this call ran, so it is not known whether it landed. ' +
  'Once it is back, call get_timeline to check before retrying.'

/** What an enabled tab that is not taking calls is told. */
const STANDBY = 'Another WarpCad tab is taking the MCP calls. Click in this tab to take them here.'

/**
 * Build the bridge core.
 *
 * Any number of MCP sessions may be open (`TODO/ai-059`): every Claude Code session on the computer
 * holds one, so counting them refused everyone. Their calls share **one queue** and run one at a
 * time on **one tab**, the enabled tab that most recently said `hello` (on load, on focus, on
 * reconnect), so there is still exactly one writer.
 *
 * @param {object} [options]
 * @param {() => number} [options.now]
 * @param {boolean} [options.autoAccess] Give each tab a `tab` lease when it first says hello, unless
 *   it has chosen a lease itself. The local hosts pass {@link autoAccessEnabled}; off by default here.
 * @param {number} [options.callTimeoutMs] {@link CALL_TIMEOUT_MS} by default.
 * @param {(line: string) => void} [options.log] Diagnostics.
 * @param {(fn: () => void, ms: number) => unknown} [options.setTimer]
 * @param {(timer: unknown) => void} [options.clearTimer]
 * @returns {Bridge}
 */
export function createBridge(options = {}) {
  const now = options.now ?? Date.now
  const autoAccess = options.autoAccess ?? false
  const callTimeoutMs = options.callTimeoutMs ?? CALL_TIMEOUT_MS
  const log = options.log ?? (() => {})
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(/** @type {any} */ (timer)))
  /** @type {Set<string>} */
  const links = new Set()
  /**
   * @typedef {object} TabState
   * @property {'15m' | '1h' | 'tab' | 'unlimited' | null} lease
   * @property {number | null} expiresAt
   * @property {boolean} expired
   * @property {unknown} timer
   * @property {boolean} chosen The tab sent an access message itself; auto access never overrides it.
   * @property {number} seenAt Order of its last hello: the highest enabled one takes the calls.
   * @property {number} number For log lines.
   */
  /** @type {Map<BridgeTab, TabState>} */
  const tabs = new Map()
  /** @type {{ id: number, linkId: string, tab: BridgeTab, resolve: (outcome: BridgeOutcome) => void, timer: unknown } | null} */
  let inFlight = null
  /** @type {Promise<unknown>} One queue for every session: one writer. */
  let queue = Promise.resolve()
  let nextCallId = 1
  let nextSeen = 1
  let nextTabNumber = 1
  /** @type {BridgeTab | null} */
  let lastRouted = null
  let closed = false

  /** @param {TabState} state */
  const isEnabled = (state) => state.lease !== null && (state.expiresAt === null || now() < state.expiresAt)

  /** The tab calls go to: the enabled tab that said hello last. */
  function route() {
    if (closed) return null
    /** @type {BridgeTab | null} */
    let best = null
    let bestSeen = -1
    for (const [tab, state] of tabs) {
      if (isEnabled(state) && state.seenAt > bestSeen) {
        best = tab
        bestSeen = state.seenAt
      }
    }
    return best
  }

  /** @param {BridgeOutcome} outcome */
  function settle(outcome) {
    const flight = inFlight
    if (flight === null) return
    inFlight = null
    clearTimer(flight.timer)
    flight.resolve(outcome)
  }

  /** Fail the in-flight call if it went to `tab`. @param {BridgeTab} tab */
  function dropCallOn(tab) {
    if (inFlight?.tab === tab) settle({ kind: 'refused', text: DROPPED })
  }

  function refreshStatus() {
    const routed = route()
    if (routed !== lastRouted) {
      const state = routed === null ? undefined : tabs.get(routed)
      log(state === undefined ? 'no tab is taking calls' : `tab ${state.number} takes the calls`)
      lastRouted = routed
    }
    for (const [tab, state] of tabs) {
      const access = state.expired ? 'expired' : isEnabled(state) ? 'enabled' : 'off'
      const reason = access === 'expired' ? 'Live MCP access expired.' : access === 'off' ? 'Live MCP access is off.' : tab === routed ? '' : STANDBY
      try {
        tab.send({ type: 'status', access, expiresAt: state.expiresAt, connection: tab === routed && links.size > 0 ? 'connected' : 'idle', reason })
      } catch {
        // A disconnected client is removed by its socket's close event.
      }
    }
  }

  /**
   * @param {string} linkId
   * @param {BridgeCall} call
   * @returns {Promise<BridgeOutcome>}
   */
  function forward(linkId, call) {
    if (closed) return Promise.resolve({ kind: 'refused', text: 'The WarpCad server is shutting down.' })
    if (!links.has(linkId)) return Promise.resolve({ kind: 'refused', text: 'This MCP session ended before its call ran.' })
    const tab = route()
    if (tab === null) {
      const state = tabs.size === 0 ? 'none' : [...tabs.values()].some((candidate) => candidate.expired) ? 'expired' : 'off'
      return Promise.resolve({ kind: 'refused', text: routeRefusal(state, call.name) })
    }
    const id = nextCallId++
    const waitMs = Math.max(callTimeoutMs, LONG_CALL_TIMEOUT_MS[call.name] ?? 0)
    return new Promise((resolve) => {
      const timer = setTimer(() => {
        if (inFlight?.id !== id) return
        log(`session ${short(linkId)}: ${call.name} timed out`)
        settle({
          kind: 'refused',
          text: `WarpCad did not answer within ${Math.round(waitMs / 1000)} s, so it is not known whether ${call.name} landed. Call get_timeline to check before retrying.`,
        })
      }, waitMs)
      inFlight = { id, linkId, tab, resolve, timer }
      try {
        tab.send({ type: 'call', id, name: call.name, input: call.input, ...(call.request === undefined ? {} : { request: call.request }) })
      } catch {
        settle({ kind: 'refused', text: DROPPED })
      }
    })
  }

  /**
   * @param {BridgeTab} tab
   * @param {'15m' | '1h' | 'tab' | 'unlimited' | 'off'} lease
   * @param {boolean} chosen The tab asked for it (false: auto access).
   */
  function setAccess(tab, lease, chosen) {
    const state = tabs.get(tab)
    if (state === undefined || closed || !ACCESS_LEASES.includes(lease)) return
    clearTimer(state.timer)
    state.timer = null
    state.expired = false
    state.chosen = state.chosen || chosen
    state.lease = lease === 'off' ? null : lease
    state.expiresAt = lease === '15m' ? now() + LEASE_MS['15m'] : lease === '1h' ? now() + LEASE_MS['1h'] : null
    if (state.lease === null) dropCallOn(tab)
    if (state.expiresAt !== null) {
      const expectedExpiry = state.expiresAt
      state.timer = setTimer(() => {
        if (state.expiresAt !== expectedExpiry || now() < expectedExpiry) return
        state.lease = null
        state.expired = true
        state.timer = null
        dropCallOn(tab)
        refreshStatus()
      }, Math.max(0, state.expiresAt - now()))
    }
    log(`tab ${state.number} access ${state.lease === null ? 'off' : `on (${lease}${chosen ? '' : ', automatic'})`}`)
    refreshStatus()
  }

  return {
    openLink(linkId) {
      if (links.has(linkId)) return
      links.add(linkId)
      log(`session ${short(linkId)}: opened`)
      refreshStatus()
    },

    closeLink(linkId) {
      if (!links.delete(linkId)) return
      if (inFlight?.linkId === linkId) settle({ kind: 'refused', text: 'This MCP session ended while its call ran.' })
      log(`session ${short(linkId)}: closed`)
      refreshStatus()
    },

    call(linkId, call) {
      if (!links.has(linkId)) {
        return Promise.resolve({ kind: 'refused', text: 'This MCP session is not known to the WarpCad bridge. Reconnect the WarpCad MCP server.' })
      }
      const next = queue.then(() => forward(linkId, call))
      queue = next.catch(() => undefined)
      return next
    },

    tabMessage(tab, data) {
      const message = parseTabMessage(data)
      if (message === null) return
      if (message.type === 'hello') {
        let state = tabs.get(tab)
        if (state === undefined) {
          state = { lease: null, expiresAt: null, expired: false, timer: null, chosen: false, seenAt: 0, number: nextTabNumber++ }
          tabs.set(tab, state)
          log(`tab ${state.number} connected`)
        }
        state.seenAt = nextSeen++
        if (autoAccess && !state.chosen && state.lease === null && !state.expired) {
          setAccess(tab, 'tab', false)
          return
        }
        refreshStatus()
        return
      }
      if (message.type === 'access') {
        setAccess(tab, message.lease, true)
        return
      }
      if (message.type === 'result') {
        if (inFlight === null || inFlight.tab !== tab || inFlight.id !== message.id) return
        settle({ kind: 'result', result: message.result })
      }
    },

    tabDisconnected(tab) {
      const state = tabs.get(tab)
      if (state === undefined) return
      clearTimer(state.timer)
      tabs.delete(tab)
      log(`tab ${state.number} disconnected`)
      dropCallOn(tab)
      refreshStatus()
    },

    linkState(linkId) {
      if (!links.has(linkId)) return 'closed'
      return route() === null ? 'waiting' : 'paired'
    },

    close() {
      closed = true
      settle({ kind: 'refused', text: DROPPED })
      for (const state of tabs.values()) clearTimer(state.timer)
      tabs.clear()
      links.clear()
      log('bridge closed')
    },
  }
}

/**
 * @typedef {object} AllowList
 * @property {readonly string[]} origins Exact `Origin` values a browser may send.
 * @property {readonly string[]} hosts Exact `Host` values (name and port).
 */

/**
 * The dev host's allow-list: the Vite dev server's own origins on `port`.
 *
 * @param {number} port
 * @returns {AllowList}
 */
export function devAllowList(port) {
  const names = ['localhost', '127.0.0.1', '[::1]']
  return {
    origins: names.map((name) => `http://${name}:${port}`),
    hosts: names.map((name) => `${name}:${port}`),
  }
}

/**
 * The `/mcp` request gate (Decision 11 point 5a).
 *
 * @param {AllowList} allow
 * @returns {(headers: { origin?: string | string[], host?: string | string[] }) => string | null} The
 *   refusal reason, or `null` to let the request through.
 */
export function createRequestGate(allow) {
  return ({ origin, host }) => {
    const hostValue = Array.isArray(host) ? host[0] : host
    if (hostValue === undefined || !allow.hosts.includes(hostValue.toLowerCase())) {
      return 'Refused: the WarpCad bridge only answers on this computer’s loopback address.'
    }
    // No Origin: not a web page (Claude Code, curl). A page always sends one on a POST.
    if (origin === undefined) return null
    const originValue = Array.isArray(origin) ? origin[0] : origin
    return allow.origins.includes(originValue) ? null : 'Refused: this web page is not WarpCad.'
  }
}
