// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Assistant, as the UI sees it (`TODO/ai-004`): whether a key is stored, whether it works,
 * and which sheet is open. UI state and orchestration only — the chat itself is `ai-006`, the
 * agent `ai-005`; this store is what the header's **Assistant** button, the key sheet and the
 * minimal connected panel read.
 *
 * ## What it calls
 *
 * - `start()` — restore a stored key at boot. Idempotent.
 * - `open()` — the header button: the chat panel if a key is stored, the key sheet if not.
 * - `saveKey(pasted)` — store, then test (**Save and test**). A failed test keeps the key
 *   (the user may be offline) and says why.
 * - `test()` — re-check the stored key. A request that spends nothing (`count_tokens`).
 * - `forget()` — delete it, everywhere, and return to the empty key sheet.
 * - `client()` — the provider client for `ai-005`: it reads the key from this module's closure
 *   per call, so the agent never holds it.
 * - `scripted` (`TODO/ai-010`) — a developer-only mode: when a dev build is started with a
 *   transcript on `globalThis.__WARPCAD_SCRIPTED__`, `client()` is the scripted provider, the panel
 *   wears a "Scripted" badge, and the real key store is never read, written or forgotten.
 * - Getters: `hasKey`, `persisted`, `storageNote` (the visible "this session only" note),
 *   `dotState` (`none` | `saved` | `ok` | `failed`, shape-coded like `HostedDot`), `statusText`.
 *
 * **The key is never on this store.** It lives in `storage/aiKey.js`'s closure (which keeps
 * the session copy) and is handed to the client per call: not in `$state`, not in a getter,
 * nothing a dev-tools panel, an autosave or an error report can serialise.
 * `assistant.spec.js` serialises every surface and greps for it.
 *
 * @module stores/assistant
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { createAnthropicClient } from '../ai/client.js'
import { modelLabel } from '../ai/models.js'
import { BROWSER_DESCRIPTION, createAiKeyStore } from '../storage/aiKey.js'
import { useAiChatStore } from './aiChat.js'
import { useSettingsStore } from './settings.js'
import { hostWord, webStoragePlace } from '../storage/secretPlace.js'

/** Shown beside the key sheet whenever the key could not be written to browser storage. */
export const SESSION_ONLY_NOTE =
  'This browser blocked storage (a private window?), so the key is kept for this session only and will be gone after a reload.'

/** The same note in the native app, which has no browser to block anything (`TODO/ui-190`). */
const SESSION_ONLY_NOTE_IN_APP = "This app couldn't store the key, so it is kept for this session only and will be gone when you close the app."

/**
 * `TODO/ai-024`: the no-key line when **Browser agents** is on — the Assistant header and the
 * disabled composer both show it, word for word, from {@link useAssistantStore}'s `noKeyText`.
 * It must be true: an agent can drive the project, but *this* box needs a key, so the way to use
 * the agent is in the agent's own panel. Kept under about 120 characters so it wraps inside a
 * 390 px header.
 */
export const BROWSER_AGENT_NO_KEY =
  'A browser agent can drive this project. The box below needs an API key; to use your agent, ask it in its own panel.'

/** The same line on the dev host, where a local MCP agent (live mode) is a route too. */
export const BROWSER_AGENT_NO_KEY_DEV =
  'A browser or local MCP agent can drive this project. The box below needs an API key; ask your agent in its own panel.'

/**
 * @typedef {object} AssistantDependencies
 * @property {import('../storage/aiKey.js').AiKeyStore} keyStore
 * @property {typeof globalThis.fetch} [fetch]
 * @property {() => boolean} [isOnline]
 */

/** @type {AssistantDependencies | null} */
let dependencies = null

/**
 * Replace the boundary — for tests, which must never reach a real network or a real
 * IndexedDB. Pass `null` to go back to the real ones.
 *
 * @param {AssistantDependencies | null} next
 */
export function setAssistantDependencies(next) {
  dependencies = next
}

/** @returns {AssistantDependencies} */
function resolveDependencies() {
  dependencies ??= { keyStore: createAiKeyStore() }
  return dependencies
}

export const useAssistantStore = defineStore('assistant', () => {
  const settings = useSettingsStore()
  const deps = resolveDependencies()

  /**
   * The key, **module-scope, non-reactive, never returned** — see the module note. Kept in
   * step with the key store so `client()` can read it synchronously.
   *
   * @type {string | null}
   */
  let key = null

  const hasKey = ref(false)
  const persisted = ref(true)
  /**
   * Where the key is kept, as the phrase every screen uses (`TODO/ui-188`). Refreshed after each load,
   * save and forget, because a native build that names no platform learns its store on first use.
   */
  const keyPlace = ref(deps.keyStore.place ?? webStoragePlace())
  const refreshKeyPlace = () => {
    keyPlace.value = deps.keyStore.place ?? webStoragePlace()
  }
  /** @type {import('vue').Ref<'none' | 'saved' | 'testing' | 'ok' | 'failed'>} */
  const status = ref('none')
  /** The last Test failure's own fixed wording, or ''. */
  const message = ref('')
  /** @type {import('vue').Ref<'closed' | 'key' | 'chat' | 'subscription' | 'connect'>} */
  const view = ref('closed')
  const loaded = ref(false)
  /** @type {Promise<void> | null} */
  let startPromise = null

  const model = computed(() => settings.aiModel)
  /** A recorded transcript stands in for the model (dev builds only, `TODO/ai-010`). */
  const scripted = ref(false)
  const scriptedName = ref('')
  /** @type {import('../ai/client.js').AiClient | null} */
  let scriptedClient = null

  const modelName = computed(() => (scripted.value ? 'Scripted' : modelLabel(settings.aiModel)))
  const storageNote = computed(() => (hasKey.value && !persisted.value ? (hostWord() === 'app' ? SESSION_ONLY_NOTE_IN_APP : SESSION_ONLY_NOTE) : ''))

  /**
  * `TODO/ai-020`: live MCP access is enabled and there is no key, so the panel is a status window,
  * not a place to type. Everything key-shaped (the
   * status line, the model row, the composer) must say so rather than ask for a key.
   */
  const mcpOnly = computed(
    () => !scripted.value && !hasKey.value && ['enabled', 'connected'].includes(useAiChatStore().bridge),
  )

  /**
   * `TODO/ai-021`, Decision 13's route table: this browser has WebMCP. The panel — where the
   * **Browser agents** switch lives — is then a way in without a key, on or off.
   */
  const webMcpPresent = computed(() => useAiChatStore().webMcp !== 'unavailable')

  /**
  * `TODO/ai-021`: no key, live MCP access not enabled, and browser agents may drive the project
  * over WebMCP. The composer is off with its reason because it needs a key.
   */
  const browserAgentOnly = computed(() => !scripted.value && !hasKey.value && !mcpOnly.value && webMcpPresent.value)

  /** The dev host, where the Claude Code bridge is a route too (Decision 11: dev host only). */
  const devHost = computed(() => useAiChatStore().bridge !== 'unavailable')

  /**
   * The no-key line, by route (Decision 13): the bare "paste one" only where a key is the only
   * way in — a built or hosted copy with no WebMCP. **One source** (`TODO/ai-024`): the header's
   * status line and the disabled composer's reason both read it.
   */
  const noKeyText = computed(() => {
    const webMcp = useAiChatStore().webMcp
    if (webMcp === 'on') return devHost.value ? BROWSER_AGENT_NO_KEY_DEV : BROWSER_AGENT_NO_KEY
    if (webMcp === 'off') {
      return devHost.value
        ? 'Browser agents are off: turn them on, enable live MCP access, or add a key.'
        : 'Browser agents are off: turn them on, or add a key.'
    }
    return devHost.value ? 'No key — paste one, or enable live MCP access' : 'No key — paste one to connect'
  })

  const dotState = computed(() => {
    if (mcpOnly.value) return 'ok'
    if (!hasKey.value) return 'none'
    if (status.value === 'ok') return 'ok'
    if (status.value === 'failed') return 'failed'
    return 'saved'
  })

  const statusText = computed(() => {
    if (scripted.value) return `Scripted transcript “${scriptedName.value}” — no model, no key`
    if (mcpOnly.value) {
      return useAiChatStore().bridge === 'connected'
        ? 'An MCP agent is connected — make requests in that agent'
        : 'Live MCP access is enabled — ask an MCP agent to use this project'
    }
    if (!hasKey.value) return noKeyText.value
    if (status.value === 'testing') return 'Testing the key…'
    if (status.value === 'ok') return `Connected — ${modelName.value}`
    if (status.value === 'failed') return message.value
    return `${(deps.keyStore.description ?? BROWSER_DESCRIPTION).replace(/\.$/, '')} — not tested yet`
  })

  /**
   * `TODO/ai-034`: a click on **Assistant** before the stored key has loaded is remembered, not
   * answered, so the view is chosen once the key is known. Any other view change clears it.
   */
  let openPending = false

  function settleOpen() {
    if (!openPending) return
    openPending = false
    chooseOpenView()
  }

  function chooseOpenView() {
    view.value = hasKey.value || mcpOnly.value || webMcpPresent.value ? 'chat' : 'key'
  }

  /** @returns {Promise<void>} */
  function start() {
    startPromise ??= (async () => {
      // The transcript is read only in a dev build: a production page cannot be switched onto it.
      const transcript = import.meta.env.DEV ? /** @type {any} */ (globalThis).__WARPCAD_SCRIPTED__ : undefined
      if (transcript !== undefined && transcript !== null) {
        // `TODO/perf-003`: dev-only, so a production build never fetches it.
        const { createScriptedClient } = await import('../ai/providers/scripted.js')
        scriptedClient = createScriptedClient(transcript)
        scripted.value = true
        scriptedName.value = String(transcript.name ?? 'unnamed')
        hasKey.value = true
        persisted.value = true
        status.value = 'ok'
        loaded.value = true
        settleOpen()
        return
      }
      try {
        const stored = await deps.keyStore.load()
        key = stored.key
        hasKey.value = key !== null
        persisted.value = stored.persisted
        status.value = hasKey.value ? 'saved' : 'none'
      } finally {
        // A failed load still answers "is there a key?" (no), so a waiting click is not stuck.
        refreshKeyPlace()
        loaded.value = true
        settleOpen()
      }
    })()
    return startPromise
  }

  /** @returns {import('../ai/client.js').AiClient} */
  function client() {
    if (scriptedClient !== null) return scriptedClient
    return createAnthropicClient({
      getKey: () => key,
      getModel: () => settings.aiModel,
      fetch: deps.fetch,
      isOnline: deps.isOnline,
    })
  }

  /** @returns {Promise<{ ok: true } | { ok: false, kind: string, message: string }>} */
  async function test() {
    if (scripted.value) return { ok: true }
    if (key === null) {
      return { ok: false, kind: 'no-key', message: 'No API key is stored. Paste one in the Assistant key sheet.' }
    }
    status.value = 'testing'
    message.value = ''
    const result = await client().test()
    if (result.ok) {
      status.value = 'ok'
      return { ok: true }
    }
    status.value = 'failed'
    message.value = result.message
    return { ok: false, kind: result.kind, message: result.message }
  }

  /**
   * Store a pasted key, then test it. The store's own `trim` handles phone-paste whitespace.
   *
   * @param {string} pasted
   */
  async function saveKey(pasted) {
    // Scripted mode never reaches the real key store, so a developer's own key is not touched.
    if (scripted.value) return { ok: true }
    const saved = await deps.keyStore.save(pasted)
    key = (await deps.keyStore.load()).key
    hasKey.value = key !== null
    persisted.value = saved.persisted
    refreshKeyPlace()
    return test()
  }

  async function forget() {
    if (scripted.value) return
    await deps.keyStore.forget()
    openPending = false
    key = null
    hasKey.value = false
    persisted.value = true
    status.value = 'none'
    message.value = ''
    view.value = 'key'
  }

  /**
  * The header button: chat if connected — by a key, by an enabled live MCP lease, or when the browser
   * has WebMCP (`TODO/ai-021`: the **Browser agents** switch is in the chat's header) — the key
   * sheet if there is nothing to connect with.
   */
  function open() {
    // Chat is the answer with or without a key on these routes, so only the "no key" outcome waits.
    if (!loaded.value && !mcpOnly.value && !webMcpPresent.value) {
      openPending = true
      return
    }
    chooseOpenView()
  }

  /** `TODO/ai-012`: live MCP access controls. */
  function openConnect() {
    openPending = false
    view.value = 'connect'
  }

  function openKeySheet() {
    openPending = false
    view.value = 'key'
  }

  /** `TODO/ai-013`: the no-key alternative — the Claude Code route, which uses a subscription. */
  function openSubscriptionRoute() {
    openPending = false
    view.value = 'subscription'
  }

  function close() {
    openPending = false
    view.value = 'closed'
  }

  /**
  * Leaving the key sheet: on to the chat if there is a key, live MCP access is enabled, or the
   * browser has WebMCP (`ai-021`); otherwise just away.
   */
  function doneWithKeySheet() {
    view.value = hasKey.value || mcpOnly.value || webMcpPresent.value ? 'chat' : 'closed'
  }

  return {
    hasKey,
    mcpOnly,
    browserAgentOnly,
    noKeyText,
    persisted,
    keyPlace,
    status,
    message,
    view,
    loaded,
    model,
    modelName,
    storageNote,
    dotState,
    statusText,
    scripted,
    scriptedName,
    start,
    client,
    test,
    saveKey,
    forget,
    open,
    openKeySheet,
    openSubscriptionRoute,
    openConnect,
    close,
    doneWithKeySheet,
  }
})
