// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * **File ▾ → Save as snippet… / Save to snippet** and **Connect GitLab for snippets…**
 * (`TODO/io-045`): the two GitLab dialogs' open state, the save's error and the *Saved to snippet*
 * toast. The second entry point to `stores/snippetPublish.js` beside the Share sheet's GitLab group,
 * exactly as `stores/fileMenu.js`'s Save as gist… is to the gist publisher (`TODO/io-021`). Kept
 * out of `fileMenu.js`, which reads {@link anyOpen} and {@link dismissTopmost} from here so Escape
 * and the background-conflict deferral cover these dialogs too. The dependency is one way: this
 * store never imports `fileMenu.js`; its menu rows call `fileMenu`'s `requestSaveAsSnippet` and
 * `openSnippetConnect`, which close the menu first.
 *
 * - Until the project has a snippet this account saved, the item reads **Save as snippet…** and
 *   opens `SaveAsSnippetDialog.vue` (the connect step without a token; Name and **Public** —
 *   unticked, private — with one). After that it reads **Save to snippet** and saves at once,
 *   merging another device's save first; a refusal opens the dialog with the reason.
 * - The toast names the snippet. A public one carries **Copy link**; a private one has no link and
 *   the toast says so (`PRIVATE_NO_LINK_MESSAGE` is the Share sheet's longer reason).
 * - Ctrl/Cmd+S stays local, as for gists.
 *
 * @module stores/snippetMenu
 */

import { defineStore } from 'pinia'
import { computed, ref, shallowRef, toRaw } from 'vue'

import { hiddenNoStlWords } from '../core/gistExtras.js'
import { DEFAULT_SHARE_NAME } from '../core/shareLink.js'
import { useDocumentStore } from './document.js'
import { usePersistenceStore } from './persistence.js'
import { useSnippetStore } from './snippet.js'
import { createSnippetPublisher } from './snippetPublish.js'
import { useToastsStore } from './toasts.js'

/** How long the *Saved to snippet* toast stays: longer than the default, it may carry Copy link. */
const SNIPPET_TOAST_MS = 6000
/** The toast queue key of the *Saved to snippet* toast (`stores/toasts.js`). */
const SNIPPET_TOAST_KEY = 'snippet-save'

/** The token step, the first save's form, or **Save to snippet** refused. @typedef {'connect' | 'create' | 'update'} SnippetSaveStep */

export const useSnippetMenuStore = defineStore('snippetMenu', () => {
  const documentStore = useDocumentStore()
  const persistence = usePersistenceStore()
  const snippet = useSnippetStore()
  const toasts = useToastsStore()
  const publisher = createSnippetPublisher()

  /** `SnippetConnectDialog.vue` (from File ▾, the save dialog or the Share sheet). */
  const connectOpen = ref(false)
  /** `SaveAsSnippetDialog.vue`. */
  const saveOpen = ref(false)
  /** The last save's failure, in `snippetMessages.js`'s wording, for that dialog — or `''`. */
  const saveError = ref('')
  /** The short link the toast's **Copy link** copies (public snippets only). */
  const toastLink = shallowRef('')

  const anyOpen = computed(() => connectOpen.value || saveOpen.value)

  /** Why **Save as snippet…** is dimmed, or `''`. */
  const saveReason = computed(() => (documentStore.bodies.length === 0 ? 'Nothing to save yet' : ''))
  /**
   * The project's save target is a snippet: it has one saved by the connected account — or, with
   * no account connected yet, one the connect step may turn out to own.
   */
  const target = computed(() => {
    const field = publisher.snippetField.value
    return field !== null && (!snippet.connected || field.owner === snippet.username)
  })
  const saveLabel = computed(() => (target.value ? 'Save to snippet' : 'Save as snippet…'))
  /** @type {import('vue').ComputedRef<SnippetSaveStep>} */
  const saveStep = computed(() => {
    if (!snippet.connected) return 'connect'
    return target.value ? 'update' : 'create'
  })
  /** The dialog's Name pre-fill: the project's name, `Untitled` without one. */
  const defaultName = computed(() => {
    void documentStore.version
    const suggested = toRaw(documentStore.raw).name() || persistence.projectName
    return suggested.trim() === '' ? DEFAULT_SHARE_NAME : suggested
  })
  const busy = computed(() => publisher.busy.value)

  /**
   * **Save as snippet…** / **Save to snippet**. A no-op while dimmed. With a target and a connected
   * account it saves at once; otherwise it opens the dialog (connect, or the form).
   */
  function requestSave() {
    if (saveReason.value !== '') return
    saveError.value = ''
    if (target.value && snippet.connected) {
      void save()
      return
    }
    saveOpen.value = true
  }

  /**
   * Save the project to its snippet: `publish()` the first time (with the dialog's name and Public
   * tick), `update()` once it has one. A failure keeps — or opens — the dialog with the reason and
   * writes nothing; success closes it and raises the toast.
   *
   * @param {{ name?: string, public?: boolean }} [choice]
   * @returns {Promise<import('./snippetPublish.js').SnippetPublishOk | import('../core/snippetMessages.js').SnippetFailure>}
   */
  async function save(choice = {}) {
    saveError.value = ''
    const result = target.value
      ? await publisher.update()
      : await publisher.publish({ ...(choice.name === undefined ? {} : { name: choice.name }), public: choice.public === true })
    // `TODO/io-056`: the person's Cancel to the first-write question; nothing to report.
    if (!result.ok && result.kind === 'cancelled') {
      saveOpen.value = false
      return result
    }
    if (!result.ok) {
      saveError.value = result.message
      saveOpen.value = true
      return result
    }
    saveOpen.value = false
    const elsewhere = result.warning === 'project-changed' ? ', but another project is open now' : ''
    const extras = result.extras?.length ?? 0
    const files = extras === 0 ? '' : ` with ${extras + 1} files`
    const left = (result.dropped ?? []).length === 0 ? '' : ` (left out: ${(result.dropped ?? []).join(', ')})`
    const privately = result.link === null ? '. Private: no share link' : ''
    showToast(`Saved to snippet: ${result.name}${files}${hiddenNoStlWords(result.stlHidden ?? [])}${left}${elsewhere}${privately}`, result.link)
    return result
  }

  /** @param {string} text @param {string | null} link */
  function showToast(text, link) {
    toastLink.value = link ?? ''
    toasts.show({
      key: SNIPPET_TOAST_KEY,
      testid: 'save-snippet-toast',
      text,
      lingerMs: SNIPPET_TOAST_MS,
      ...(link === null ? {} : { action: { label: 'Copy link', testid: 'save-snippet-toast-copy', run: () => void copyLink(link) } }),
    })
  }

  /**
   * The toast's **Copy link**: a new tap, so the clipboard write has its own activation. If the
   * clipboard refuses, the link is shown to copy by hand.
   *
   * @param {string} link
   */
  async function copyLink(link) {
    try {
      await navigator.clipboard.writeText(link)
      toasts.update(SNIPPET_TOAST_KEY, { text: 'Snippet link copied', action: null, link: null, lingerMs: SNIPPET_TOAST_MS })
    } catch {
      toasts.update(SNIPPET_TOAST_KEY, {
        action: null,
        link: { value: link, label: 'The snippet link', testid: 'save-snippet-toast-link' },
        lingerMs: SNIPPET_TOAST_MS,
      })
    }
  }

  function closeSave() {
    saveOpen.value = false
    saveError.value = ''
  }

  /** Open the GitLab token dialog, from File ▾, the save dialog or the Share sheet. */
  function openConnect() {
    connectOpen.value = true
  }

  function closeConnect() {
    connectOpen.value = false
  }

  /**
   * Escape: close the topmost of ours, if any (the connect dialog opens over the save dialog).
   *
   * @returns {boolean} Whether anything was closed.
   */
  function dismissTopmost() {
    if (connectOpen.value) {
      connectOpen.value = false
      return true
    }
    if (saveOpen.value) {
      closeSave()
      return true
    }
    return false
  }

  return {
    connectOpen,
    saveOpen,
    saveError,
    anyOpen,
    saveReason,
    saveLabel,
    saveStep,
    defaultName,
    busy,
    requestSave,
    save,
    closeSave,
    openConnect,
    closeConnect,
    dismissTopmost,
  }
})
