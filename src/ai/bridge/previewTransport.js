// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The tab side of the live bridge under `npm run preview` (`docs/decisions/ai-partner.md`,
 * Decision 11, amended 2026-11-06): the same `on` / `send` surface `import.meta.hot` gives the dev
 * server, carried over Server-Sent Events (host → tab) and `POST` (tab → host) on the preview
 * server's own origin. No WebSocket, no dependency, no new CSP source.
 *
 * - `on(event, fn)` — `warpcad:bridge` delivers each host message; `vite:ws:disconnect` fires
 *   once when the stream drops, and `warpcad:bridge-reconnect` once it is open again. The stream
 *   reopens on its own (`TODO/ai-059`), so restarting `npm start` needs nothing done in the tab:
 *   the page says `hello` again on reconnect and the host grants access again.
 * - `send(event, data)` — posts one tab message. Only `warpcad:bridge` is sent; other events are
 *   ignored, so the caller cannot use this as an arbitrary channel.
 *
 * Framework-free and injectable (`EventSource`, `fetch`, the tab id), so the spec runs in Node.
 * `src/composables/useLiveBridge.js` creates one only in a build made with `VITE_LIVE_BRIDGE=1`.
 *
 * @module ai/bridge/previewTransport
 */

import { BRIDGE_EVENT, PREVIEW_BRIDGE_PATH } from './protocol.js'

/**
 * Present in a bundle only when the preview transport was compiled in. `scripts/assert-release-bundle.mjs`
 * searches for it, so a build that ships cannot carry the bridge unnoticed.
 */
export const PREVIEW_TRANSPORT_MARKER = 'x-warpcad-preview-transport'

/** The event `useLiveBridge` listens for when the stream drops (the dev host's own name). */
export const PREVIEW_DISCONNECT = 'vite:ws:disconnect'

/** The event `useLiveBridge` listens for when a dropped stream is open again. */
export const PREVIEW_RECONNECT = 'warpcad:bridge-reconnect'

/** Waits before each reopen attempt, in milliseconds; the last repeats. */
export const RECONNECT_DELAYS_MS = [500, 1000, 2000, 5000]

/**
 * A tab id: 32 random hex characters from `crypto.getRandomValues`, which exists on every origin
 * (`crypto.randomUUID` needs a secure context, and the preview is sometimes opened over plain
 * http on another device).
 *
 * @param {{ getRandomValues: (array: Uint8Array) => Uint8Array }} crypto
 * @returns {string}
 */
export function newPreviewTabId(crypto) {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * @param {object} options
 * @param {string} options.tabId From {@link newPreviewTabId}.
 * @param {string} [options.origin] The page's origin; empty to use same-origin relative URLs.
 * @param {new (url: string) => any} options.EventSourceImpl
 * @param {(url: string, init: { method: string, headers: Record<string, string>, body: string, keepalive: boolean }) => Promise<unknown>} options.fetchImpl
 * @param {(fn: () => void, ms: number) => unknown} [options.setTimer] `setTimeout` by default.
 * @returns {{ on: (event: string, handler: (data: unknown) => void) => void, send: (event: string, data?: unknown) => void, close: () => void }}
 */
export function createPreviewTransport({ tabId, origin = '', EventSourceImpl, fetchImpl, setTimer = (fn, ms) => setTimeout(fn, ms) }) {
  const query = `?tab=${encodeURIComponent(tabId)}`
  const base = `${origin}${PREVIEW_BRIDGE_PATH}`
  /** @type {Map<string, Set<(data: unknown) => void>>} */
  const handlers = new Map()
  /** @param {string} event @param {unknown} data */
  const emit = (event, data) => {
    for (const handler of handlers.get(event) ?? []) handler(data)
  }

  /** Posts made before the stream is open wait here: the host only knows a tab once its stream is. */
  /** @type {unknown[]} */
  const queued = []
  let ready = false
  let open = true
  /** @param {unknown} data */
  const post = (data) => {
    // A failed post means the host has gone; the stream's own error reports that to the user.
    fetchImpl(`${base}/message${query}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [PREVIEW_TRANSPORT_MARKER]: '1' },
      body: JSON.stringify(data),
      keepalive: false,
    }).catch(() => {})
  }

  let attempts = 0
  let dropped = false
  /** @type {any} */
  let stream = null

  function connect() {
    const current = new EventSourceImpl(`${base}/events${query}`)
    stream = current
    let failed = false
    current.onopen = () => {
      if (!open || stream !== current) return
      ready = true
      attempts = 0
      for (const data of queued.splice(0)) post(data)
      if (dropped) {
        dropped = false
        emit(PREVIEW_RECONNECT, undefined)
      }
    }
    /** @param {{ data: string }} event */
    current.onmessage = (event) => {
      if (!open || stream !== current) return
      let data
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }
      emit(BRIDGE_EVENT, data)
    }
    current.onerror = () => {
      if (!open || stream !== current || failed) return
      failed = true
      // Close it and open a new one ourselves: the browser gives up for good on an HTTP error
      // (a restarting server), and the host only knows a stream once the page says hello on it.
      ready = false
      current.close()
      if (!dropped) {
        dropped = true
        emit(PREVIEW_DISCONNECT, undefined)
      }
      const delay = RECONNECT_DELAYS_MS[Math.min(attempts, RECONNECT_DELAYS_MS.length - 1)]
      attempts += 1
      setTimer(() => {
        if (open && stream === current) connect()
      }, delay)
    }
  }
  connect()

  return {
    on(event, handler) {
      const set = handlers.get(event) ?? new Set()
      set.add(handler)
      handlers.set(event, set)
    },
    send(event, data) {
      if (event !== BRIDGE_EVENT || !open) return
      if (ready) post(data)
      else queued.push(data)
    },
    close() {
      open = false
      stream?.close()
    },
  }
}
