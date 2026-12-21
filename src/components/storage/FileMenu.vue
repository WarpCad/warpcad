<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Stays its own menu (ui-122): only three menus exist (this and two Library pop-outs), and they differ in anchoring and focus handling, so a BaseMenu has not earned its place. -->
<script setup>
/**
 * The header bar's **File ▾** menu (`TODO/ui-033`) — the one control surface for saving,
 * opening and sharing a project. Its contract is
 * `docs/decisions/interaction-model-qa.md` sections 8-11 (confirmed by the user), which win
 * over the task file's older wording.
 *
 * ## What it is
 *
 * - **Trigger** `file-menu-button` in the header's document-bar cluster (Undo, Redo, History,
 *   **File ▾**, chip); document-level, so never gated on selection, and it does not touch the
 *   selection when opened (a header click must not clear it — Export's scope depends on that).
 * - **Popover**, teleported to `<body>` (the `ui-026`/`ui-028` pattern) with a click-catching
 *   backdrop, at the z-index tier the Q&A fixes (popover 31 — above the Inspector sheet 11 and
 *   the Library sheet 20; dialogs 40).
 * - **Share…** (`TODO/io-016`) opens the header's Share sheet — the route where the Share button is
 *   not in the row (the dev host's phone header).
 * - **Two visibly separate groups**: this device (`Save`/`Save As…`/`Download copy`, `Open…`)
 *   and, below a divider, **Hosted storage** (`Connect repository…`, or once connected `Save
 *   to` / `Load from` / `Auto-push` / `Replace token…` / `Disconnect`).
 * - **The first line is the chip's text**, so a phone — where the chip is a 10px dot — can
 *   read the whole message from here (§8, Q16).
 * - **The status dot** on the button reports the hosted state with the menu closed.
 *
 * ## Labels are by capability, never by wish
 *
 * `persistence.fileCapabilities` decides: `Save` + `Save As…` where File System Access exists,
 * a single **`Download copy`** everywhere else — Firefox, Safari, every phone and tablet, where
 * it is the *primary* path. A control that only downloads is never called "Save".
 *
 * ## Shortcuts (additive; every one has an on-screen control)
 *
 * `Ctrl/Cmd+S` → the local Save / Download copy, **never a network write**; `Ctrl/Cmd+O` →
 * `Open…`; `Esc` → close the topmost thing this menu owns, and *only* then swallow the key, so
 * an Escape with nothing open still reaches the History strip's "leave preview".
 *
 * ## While History is previewing
 *
 * Save-family items stay **enabled** — they save the real document, not the preview (§14) —
 * and the menu says so, since "the viewport shows X, Save wrote Y" is the looks-live-but-isn't
 * defect this milestone is built against. `Open…` stays enabled too; the load ends the preview
 * (`stores/timeline.js`).
 *
 * ## `Export…` (`TODO/ui-034`)
 *
 * The last item of the "this device" group, after `Open…`: pressing it swaps this menu for the
 * export popover (`ExportPopover.vue`, `stores/exportDialog.js`). It is **dimmed with its reason
 * visible on the row** — `Nothing to export`, or `Return to the latest step to export` while
 * History previews — and uses `aria-disabled` rather than `disabled`, so it stays focusable
 * (a keyboard or screen-reader user can land on it and hear why), the reason is its accessible
 * description (`aria-describedby`), and on a phone — where a `title` tooltip never shows — the
 * reason is simply printed under the label. Pressing a dimmed item does nothing.
 *
 * ## `Open link…` (`TODO/ui-191`)
 *
 * Directly under `Open…`: a dialog that takes a pasted WarpCad link (`OpenLinkDialog.vue`), for where there is no
 * address bar.
 *
 * ## `Merge file…` (`TODO/ui-062`)
 *
 * Directly under `Open…`: the same picker, but nothing is replaced, so there is no
 * replace-confirm — the picked copy's changes are merged in (`stores/merge.js`). Dimmed with its
 * reason printed under it, exactly like `Export…`: `Nothing to merge into`, `Return to the
 * latest step to merge`, or `Wait for the Assistant to finish` while an AI turn is landing.
 * What came in is reported by the merge toast or banner (`MergeToast.vue`, `MergeBanner.vue`).
 *
 * ## `Import model…` and `Import part file…` (`TODO/ui-107`)
 *
 * Right after `Merge file…`. **Import model…** (`file-import-model`) opens the system picker for an
 * STL or 3MF (`acceptAttribute()`, no `capture`, so a phone offers Files) and brings the model into
 * the open project, placed in the view (`stores/modelImport.js`). **Import part file…**
 * (`file-import-part`) reads WarpCad's own part file into My parts (`library.importText`), and its
 * toast says so. Both are dimmed with their reason under the label while History previews, like
 * `Merge file…`. Their `<input type=file>`s live outside the teleported popover, so closing the
 * menu — which the click does first — never unmounts the input the click is about to open.
 *
 * ## `Resolution: Normal` (`TODO/core-035`)
 *
 * The one row of its own **Design** group, after `Export…`'s group. Its label **is** the current design resolution, so the setting
 * can be read without opening anything; pressing it swaps this menu for
 * `ResolutionPopover.vue` (`stores/resolutionDialog.js`), exactly as `Export…` does for
 * its popover.
 *
 * ## `Project settings…` (`TODO/ai-003`)
 *
 * The Design group's second row: opens `ProjectSettingsDialog.vue`, where the project's
 * standing instructions for the AI assistant are edited. Always enabled — it changes no
 * geometry, so neither a History preview nor an empty scene gates it.
 *
 * ## An Open in progress (`TODO/core-032`)
 *
 * Open, `Load from owner/repo` and the start-up restore fold on the main thread, which can
 * block for a few hundred milliseconds on a phone. They are announced first: while
 * `persistence.loading` is set the button reads **busy** (`aria-busy`, its label names the
 * file) and shows `file-open-pending` — a spinner and `Opening…`/`Restoring…` in place of the
 * caret; the spinner is a CSS `transform` animation, so it keeps turning on the compositor
 * while the fold holds the main thread. `Open…` and `Load from` are disabled until it lands.
 *
 * ## The opened file changed on disk (`TODO/ai-009`)
 *
 * A change to the file this session opened or saved natively is **merged in** by itself
 * (`TODO/io-010`). While `persistence.diskCanWatch`, the "This device" group has **`Reload from
 * disk…`** (`file-disk-reload`), the explicit "discard mine, take the file": it reads the file
 * and asks the three-answer question (also how a Cancelled different-project question comes
 * back, next to the chip). The dialog itself (`DiskChangeDialog.vue`) is
 * mounted here and deferred by the same `busy` rule as the hosted conflict, and it also waits
 * for a hosted conflict that is already showing.
 *
 * ## `Connect GitHub for gists…` (`TODO/io-017`)
 *
 * Its own **Short links** group under Hosted storage, because it is a second, separate GitHub
 * credential (Gists only; the repository token is Contents on one repository). It opens
 * `GistConnectDialog.vue`, the same dialog the Share sheet's gist group opens; once connected the
 * row names the account. The gist store's `start()` (a stored-credential read, no network) runs
 * when this menu mounts, so the Share sheet and the chip know the connection.
 *
 * ## `Save as snippet…` / `Save to snippet` and `Connect GitLab for snippets…` (`TODO/io-045`)
 *
 * Right after the gist item, `file-save-as-snippet` does the same for a GitLab snippet
 * (`stores/snippetMenu.js`, `SaveAsSnippetDialog.vue`): private unless **Public** is ticked. The
 * Short links group gains `snippet-connect-open`, which opens `SnippetConnectDialog.vue`.
 *
 * ## `Save as gist…` / `Save to gist` (`TODO/io-021`)
 *
 * Directly under `Save As…` (under the one `Download copy` where that is all there is):
 * `file-save-as-gist`. It reads `Save as gist…` and opens `SaveAsGistDialog.vue` (name, Secret /
 * Public, or the connect step) until the project has a gist from this account, then `Save to
 * gist` and saves to it at once. Dimmed with its reason printed under it, like `Export…`, when
 * there is nothing to save. Ctrl/Cmd+S is untouched by it: still the local save, never GitHub.
 *
 * Every real action is a call into `stores/fileMenu.js` (when to ask), `stores/persistence.js`
 * (the local file) or `stores/hosted.js` (the repository): no persistence logic lives here.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { NATIVE_OPENED_EVENT } from '../../native/shell.js'
import { useStatusSurface } from '../../composables/useStatusSurface.js'
import { acceptAttribute } from '../../io/meshFormats/index.js'
import { useLibraryStore } from '../../stores/library.js'
import { useModelImportStore } from '../../stores/modelImport.js'
import { useExportDialogStore } from '../../stores/exportDialog.js'
import { useFileMenuStore } from '../../stores/fileMenu.js'
import { useGistStore } from '../../stores/gist.js'
import { useAppearanceStore } from '../../stores/appearance.js'
import { useHelpStore } from '../../stores/help.js'
import { useHostedStore } from '../../stores/hosted.js'
import { useMergeStore } from '../../stores/merge.js'
import { useOverlaysStore } from '../../stores/overlays.js'
import { usePersistenceStore } from '../../stores/persistence.js'
import { usePlacementStore } from '../../stores/placement.js'
import { useSketchEditorStore } from '../../stores/sketchEditor.js'
import { useTimelineStore } from '../../stores/timeline.js'
import { useTransformPreviewStore } from '../../stores/transformPreview.js'
import BaseButton from '../controls/BaseButton.vue'
import HostedDot from '../display/HostedDot.vue'
import ConflictDialog from './ConflictDialog.vue'
import DiskChangeDialog from './DiskChangeDialog.vue'
import ConnectDialog from './ConnectDialog.vue'
import ExportPopover from './ExportPopover.vue'
import GistConnectDialog from './GistConnectDialog.vue'
import ProjectSettingsDialog from './ProjectSettingsDialog.vue'
import ReplaceConfirmDialog from './ReplaceConfirmDialog.vue'
import ResolutionPopover from './ResolutionPopover.vue'
import SaveAsGistDialog from './SaveAsGistDialog.vue'
import SaveAsSnippetDialog from './SaveAsSnippetDialog.vue'
import WriteTargetDialog from './WriteTargetDialog.vue'
import SnippetConnectDialog from './SnippetConnectDialog.vue'
import NativeOpenSheet from './NativeOpenSheet.vue'
import OpenLinkDialog from './OpenLinkDialog.vue'
import ProjectNameDialog from './ProjectNameDialog.vue'
import { useResolutionDialogStore } from '../../stores/resolutionDialog.js'
import { useDocumentStore } from '../../stores/document.js'
import { modalOpen } from '../../composables/useFocusTrap.js'
import { useOverlayStack } from '../../composables/useOverlayStack.js'
import { useShareStore } from '../../stores/share.js'
import { useSnippetStore } from '../../stores/snippet.js'
import { useSnippetMenuStore } from '../../stores/snippetMenu.js'
import FileInput from '../controls/FileInput.vue'

const menu = useFileMenuStore()
const merge = useMergeStore()
const exportDialog = useExportDialogStore()
const resolutionDialog = useResolutionDialogStore()
const hosted = useHostedStore()
const help = useHelpStore()
const appearance = useAppearanceStore()
const persistence = usePersistenceStore()
const timeline = useTimelineStore()
const overlays = useOverlaysStore()
const placement = usePlacementStore()
const transformPreview = useTransformPreviewStore()
const sketchEditor = useSketchEditorStore()
const surface = useStatusSurface()
const documentStore = useDocumentStore()
const share = useShareStore()
const gist = useGistStore()
const snippet = useSnippetStore()
const snippetMenu = useSnippetMenuStore()
/** `TODO/io-045`: the GitLab row's words; an account GitLab would not name reads as connected. */
const snippetConnectLabel = computed(() => {
  if (!snippet.connected) return 'Connect GitLab for snippets…'
  return snippet.username === null ? 'GitLab snippets: connected…' : `GitLab snippets: ${snippet.username}…`
})
const library = useLibraryStore()
const modelImport = useModelImportStore()

/** `TODO/ui-107`: the file types Import model… offers (`.stl`, `.3mf`). */
const modelAccept = acceptAttribute()
/** @type {import('vue').Ref<{ open: () => void } | null>} */
const modelInput = ref(null)
/** @type {import('vue').Ref<{ open: () => void } | null>} */
const partInput = ref(null)

/** **Import model…**: the picker, opened inside the click (the input needs the gesture). */
function requestImportModel() {
  if (menu.requestImport()) modelInput.value?.open()
}

/** **Import part file…**: the same, for WarpCad's own `.json` part file. */
function requestImportPart() {
  if (menu.requestImport()) partInput.value?.open()
}

/** @param {File[]} files the chosen files (`FileInput` has already cleared the picker) */
async function onModelFile(files) {
  const file = files[0]
  if (file) await modelImport.importFile(file)
}

/** @param {File[]} files the chosen files */
async function onPartFile(files) {
  const file = files[0]
  if (file) await library.importText(await file.text())
}

/** `TODO/io-016`: why **Share…** is dimmed — the Share button's own precondition — or `''`. */
const shareReason = computed(() => (documentStore.bodies.length === 0 ? 'Add a shape first' : ''))

/**
 * **Share…** (`TODO/io-016`): the header's Share sheet, for where that button is not in the row (the
 * dev host's phone header, which the Live MCP entry fills) and for anyone who looks here first.
 */
function requestShare() {
  if (shareReason.value !== '') return
  menu.closeMenu()
  share.requestSheet()
}

// Reactive: a refused in-place write flips this to the download shape mid-session (`TODO/io-008`).
const capabilities = computed(() => persistence.fileCapabilities)

/** @type {import('vue').Ref<InstanceType<typeof BaseButton> | null>} */
const buttonRef = ref(null)
/** @type {import('vue').Ref<HTMLElement | null>} */
const menuRef = ref(null)
const anchor = ref({ top: 60, left: 8, width: 320 })

/**
 * Anchor the popover under the button, clamped inside the viewport. Measured when the menu
 * opens (and on resize while it is open), never per frame: this is layout, not a gesture.
 */
function measure() {
  const button = buttonRef.value?.el
  if (!button) return
  const box = button.getBoundingClientRect()
  const viewportWidth = window.innerWidth
  const width = Math.min(320, viewportWidth - 16)
  const left = Math.max(8, Math.min(box.right - width, viewportWidth - width - 8))
  anchor.value = { top: Math.round(box.bottom + 6), left: Math.round(left), width }
}

const popoverStyle = computed(() => ({
  top: `${anchor.value.top}px`,
  left: `${anchor.value.left}px`,
  width: `${anchor.value.width}px`,
  maxHeight: `calc(100dvh - ${anchor.value.top + 12}px)`,
}))

watch(
  () => menu.menuOpen,
  async (open) => {
    if (open) {
      measure()
      window.addEventListener('resize', measure)
      await nextTick()
      const first = /** @type {HTMLElement | null} */ (menuRef.value?.querySelector('button:not(:disabled)') ?? null)
      first?.focus()
    } else {
      window.removeEventListener('resize', measure)
    }
  },
)

/**
 * §11 rule 5: the conflict dialog is deferred while a drag is in progress or anything else is
 * open. This is the one place that can see all of those, so it tells the hosted store.
 */
const busy = computed(
  () =>
    menu.anyOpen ||
    overlays.anyOpen ||
    placement.isPlacing ||
    help.isOpen ||
    transformPreview.bodyId !== '' ||
    sketchEditor.active,
)
watch(busy, (value) => hosted.setUiBusy(value), { immediate: true })
// One dialog at a time: the disk-change question also waits for a hosted conflict on screen.
watch(
  () => busy.value || hosted.conflictOpen,
  (value) => persistence.setUiBusy(value),
  { immediate: true },
)

/** **Appearance…** (`TODO/ui-151`): the theme and style sheet; the menu closes first. Nothing gates it. */
function openAppearance() {
  menu.closeMenu()
  // The menu item the click landed on is about to unmount; make the File button the opener the sheet returns focus to.
  buttonRef.value?.focus({ preventScroll: true })
  appearance.open()
}

/** **Help** (`TODO/ui-061`): the docs, opened at Getting started; the menu closes first. */
function openHelp() {
  menu.closeMenu()
  help.open('getting-started')
}

function reloadFromDisk() {
  menu.closeMenu()
  void persistence.askReloadFromDisk()
}

/** `Opening…` / `Restoring…` — the short form of `persistence.loading` the button can fit. */
const pendingLabel = computed(() => (persistence.loading === '' ? '' : `${persistence.loading.split(' ')[0]}…`))

const buttonLabel = computed(() => {
  if (persistence.loading) return `File menu — ${persistence.loading}`
  if (!hosted.connected) return 'File menu'
  return `File menu — ${hosted.repoLabel}: ${hosted.statusText}`
})

// Escape closes what the menu has open, topmost first (`TODO/ui-183`: through the overlay stack, so
// Section or the Assistant being on does not take the key from it).
useOverlayStack(() => menu.anyOpen, () => void menu.dismissTopmost())

/** @param {KeyboardEvent} event */
function onKeydown(event) {
  if (event.key === 'Escape') return
  if (!(event.ctrlKey || event.metaKey) || event.repeat) return
  // Ctrl/Cmd+Alt+N → New (`TODO/ui-054`). Plain Ctrl/Cmd+N is the browser's own "new window" and
  // cannot be intercepted reliably. Matched on `code`: Alt+N types `˜` on a Mac, so `key` lies.
  if (event.altKey) {
    if (event.code === 'KeyN' && !event.shiftKey) {
      event.preventDefault()
      // Not behind a modal dialog (`TODO/ui-196`); it works from inside a field.
      if (!modalOpen()) menu.requestNew()
    }
    return
  }
  const key = event.key.toLowerCase()
  if (key === 's' && !event.shiftKey) {
    // Works from inside a field too: the browser's own "Save Page" is never what was meant.
    event.preventDefault()
    menu.saveLocal()
  } else if (key === 'o' && !event.shiftKey) {
    event.preventDefault()
    // Not behind a modal dialog, so one already asking is not asked twice (`TODO/ui-196`).
    if (!modalOpen()) menu.requestOpen()
  }
}

/**
 * Arrow-key roving over the menu's buttons — a small courtesy for keyboard users; the rows
 * themselves are ordinary buttons, so Tab and Enter already work.
 *
 * @param {KeyboardEvent} event
 */
function onMenuKeydown(event) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  const items = Array.from(menuRef.value?.querySelectorAll('button:not(:disabled)') ?? [])
  if (items.length === 0) return
  event.preventDefault()
  const current = items.indexOf(/** @type {any} */ (document.activeElement))
  let next = current
  if (event.key === 'ArrowDown') next = (current + 1) % items.length
  else if (event.key === 'ArrowUp') next = (current - 1 + items.length) % items.length
  else if (event.key === 'Home') next = 0
  else next = items.length - 1
  const target = /** @type {HTMLElement} */ (items[next])
  target.focus()
}

function dismissMessages() {
  persistence.dismissError()
  hosted.dismissError()
}

function toggleAutoPush() {
  menu.closeMenu()
  void hosted.setAutoPush(!hosted.autoPushEnabled)
}

function saveToRemote() {
  menu.closeMenu()
  void hosted.saveToRemote()
}

function disconnect() {
  menu.closeMenu()
  void hosted.disconnect()
}

/**
 * `TODO/io-014`: a project tapped in the Files app or Mail is queued by the shell. Ask for it when
 * this mounts, whenever the app comes back to the front, when the shell says it queued a file
 * (`TODO/io-063`, for a file that arrives with the app already in front), and once a pending load
 * has finished.
 */
function checkInbound() {
  if (document.visibilityState === 'hidden') return
  void menu.openInbound()
}
watch(
  () => persistence.loading,
  (loading) => {
    if (loading === '') checkInbound()
  },
)
onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('focus', checkInbound)
  window.addEventListener(NATIVE_OPENED_EVENT, checkInbound)
  document.addEventListener('visibilitychange', checkInbound)
  // `TODO/io-017`: restore a stored gist connection (no network) for the menu row and the Share sheet.
  void gist.start().catch(() => {})
  // `TODO/io-045`: and the GitLab one.
  void snippet.start().catch(() => {})
  checkInbound()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', measure)
  window.removeEventListener('focus', checkInbound)
  window.removeEventListener(NATIVE_OPENED_EVENT, checkInbound)
  document.removeEventListener('visibilitychange', checkInbound)
})
</script>

<template>
  <div class="file-menu-root" data-testid="file-menu-root">
    <BaseButton
      ref="buttonRef"
      class="file-button header-button header-button--snug"
      data-testid="file-menu-button"
      aria-haspopup="menu"
      :aria-expanded="menu.menuOpen"
      :aria-label="buttonLabel"
      :aria-busy="persistence.loading ? 'true' : undefined"
      :title="hosted.connected || persistence.loading ? buttonLabel : 'File menu'"
      @click="menu.toggleMenu()"
    >
      <span class="file-button__label">File</span>
      <span v-if="persistence.loading" class="file-button__pending" data-testid="file-open-pending">
        <span class="file-button__spinner" aria-hidden="true" />
        <span class="file-button__pending-text visually-hidden-phone">{{ pendingLabel }}</span>
      </span>
      <span v-else class="file-button__caret" aria-hidden="true">▾</span>
      <HostedDot :state="hosted.dotState" />
    </BaseButton>

    <!-- Teleported to <body>, like the Operations popovers: this header cluster is a normal
         flex row, but a fixed-position popover inside any ancestor with a transform, filter or
         backdrop-filter resolves against that ancestor instead of the page. -->
    <Teleport to="body">
      <template v-if="menu.menuOpen">
        <div class="file-menu__backdrop" data-testid="file-menu-backdrop" @click="menu.closeMenu()" />
        <div
          ref="menuRef"
          class="file-menu"
          role="menu"
          aria-label="File"
          data-testid="file-menu"
          :style="popoverStyle"
          @keydown="onMenuKeydown"
        >
          <p
            class="file-menu__status"
            :data-tone="surface.tone.value"
            role="status"
            data-testid="file-menu-status"
          >
            {{ surface.text.value }}
          </p>
          <!-- A persistent error stays until the next success *or until dismissed*
               (`interaction-model-qa.md`, "The one status surface"). A refused Open… is a
               one-shot event, not an ongoing condition, and without this it would sit in
               the chip — and outrank a later hosted success — for the whole session. -->
          <button
            v-if="surface.tone.value === 'error'"
            type="button"
            role="menuitem"
            class="file-menu__item file-menu__item--dismiss"
            data-testid="file-menu-status-dismiss"
            @click="dismissMessages()"
          >
            Dismiss this message
          </button>
          <p v-if="timeline.previewing" class="file-menu__note" data-testid="file-menu-preview-note">
            You are previewing a past step. Save writes the current project, not the preview.
          </p>

          <div role="group" aria-label="This device">
            <button
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="file-new"
              :disabled="persistence.loading !== ''"
              @click="menu.requestNew()"
            >
              New
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="file-save"
              @click="menu.saveLocal()"
            >
              {{ capabilities.saveLabel }}
            </button>
            <button
              v-if="capabilities.saveAsLabel"
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="file-save-as"
              @click="menu.saveLocal({ saveAs: true })"
            >
              {{ capabilities.saveAsLabel }}
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-save-as-gist"
              :aria-disabled="menu.gistSaveReason !== '' ? 'true' : undefined"
              :aria-describedby="menu.gistSaveReason !== '' ? 'file-save-as-gist-reason' : undefined"
              @click="menu.requestSaveAsGist()"
            >
              <span>{{ menu.gistSaveLabel }}</span>
              <span v-if="menu.gistSaveReason !== ''" id="file-save-as-gist-reason" class="file-menu__reason" data-testid="file-save-as-gist-reason">
                {{ menu.gistSaveReason }}
              </span>
            </button>
            <!-- TODO/io-045: the same for a GitLab snippet (stores/snippetMenu.js). -->
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-save-as-snippet"
              :aria-disabled="snippetMenu.saveReason !== '' ? 'true' : undefined"
              :aria-describedby="snippetMenu.saveReason !== '' ? 'file-save-as-snippet-reason' : undefined"
              @click="menu.requestSaveAsSnippet()"
            >
              <span>{{ snippetMenu.saveLabel }}</span>
              <span v-if="snippetMenu.saveReason !== ''" id="file-save-as-snippet-reason" class="file-menu__reason" data-testid="file-save-as-snippet-reason">
                {{ snippetMenu.saveReason }}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-share"
              :aria-disabled="shareReason !== '' ? 'true' : undefined"
              :aria-describedby="shareReason !== '' ? 'file-share-reason' : undefined"
              @click="requestShare()"
            >
              <span>Share…</span>
              <span v-if="shareReason !== ''" id="file-share-reason" class="file-menu__reason" data-testid="file-share-reason">
                {{ shareReason }}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-export"
              :aria-disabled="exportDialog.unavailableReason !== '' ? 'true' : undefined"
              :aria-describedby="exportDialog.unavailableReason !== '' ? 'file-export-reason' : undefined"
              :title="exportDialog.unavailableReason !== '' ? exportDialog.unavailableReason : undefined"
              @click="menu.requestExport()"
            >
              <span>Export…</span>
              <span
                v-if="exportDialog.unavailableReason !== ''"
                id="file-export-reason"
                class="file-menu__reason"
                data-testid="file-export-reason"
              >
                {{ exportDialog.unavailableReason }}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="file-open"
              :disabled="persistence.loading !== ''"
              @click="menu.requestOpen()"
            >
              {{ capabilities.openLabel }}
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-open-link"
              :disabled="persistence.loading !== ''"
              :aria-disabled="menu.openLinkReason !== '' ? 'true' : undefined"
              :aria-describedby="menu.openLinkReason !== '' ? 'file-open-link-reason' : undefined"
              title="Open a WarpCad link someone sent you"
              @click="menu.requestOpenLink()"
            >
              <span>Open link…</span>
              <span v-if="menu.openLinkReason !== ''" id="file-open-link-reason" class="file-menu__reason" data-testid="file-open-link-reason">
                {{ menu.openLinkReason }}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-merge"
              :disabled="persistence.loading !== ''"
              :aria-disabled="merge.unavailableReason !== '' ? 'true' : undefined"
              :aria-describedby="merge.unavailableReason !== '' ? 'file-merge-reason' : undefined"
              :title="merge.unavailableReason !== '' ? merge.unavailableReason : 'Merge the changes from another copy of this project'"
              @click="menu.requestMerge()"
            >
              <span>Merge file…</span>
              <span
                v-if="merge.unavailableReason !== ''"
                id="file-merge-reason"
                class="file-menu__reason"
                data-testid="file-merge-reason"
              >
                {{ merge.unavailableReason }}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-import-model"
              :aria-disabled="menu.importReason !== '' ? 'true' : undefined"
              :aria-describedby="menu.importReason !== '' ? 'file-import-model-reason' : undefined"
              title="Bring an STL or 3MF model into this project, placed in the 3D view"
              @click="requestImportModel()"
            >
              <span>Import model…</span>
              <span v-if="menu.importReason !== ''" id="file-import-model-reason" class="file-menu__reason" data-testid="file-import-model-reason">
                {{ menu.importReason }}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item file-menu__item--stacked"
              data-testid="file-import-part"
              :aria-disabled="menu.importReason !== '' ? 'true' : undefined"
              :aria-describedby="menu.importReason !== '' ? 'file-import-part-reason' : undefined"
              title="Add the parts in a WarpCad part file to My parts"
              @click="requestImportPart()"
            >
              <span>Import part file…</span>
              <span v-if="menu.importReason !== ''" id="file-import-part-reason" class="file-menu__reason" data-testid="file-import-part-reason">
                {{ menu.importReason }}
              </span>
            </button>
            <button
              v-if="persistence.diskCanWatch"
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="file-disk-reload"
              :disabled="persistence.loading !== ''"
              @click="reloadFromDisk()"
            >
              Reload from disk…
            </button>
          </div>

          <!-- TODO/core-035: a property of the design itself, not of where it is stored, so it
               is its own group rather than a row of "This device" (whose last item stays
               Export…, ui-034's contract). -->
          <div class="file-menu__divider" role="separator">
            <span>Design</span>
          </div>
          <div role="group" aria-label="Design">
            <button
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="file-resolution"
              @click="menu.requestResolution()"
            >
              {{ resolutionDialog.menuLabel }}…
            </button>
            <button
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="project-settings"
              @click="menu.requestProjectSettings()"
            >
              Project settings…
            </button>
          </div>

          <div class="file-menu__divider" role="separator">
            <span>Hosted storage</span>
          </div>

          <div role="group" aria-label="Hosted storage">
            <button
              v-if="!hosted.connected"
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="hosted-connect"
              @click="menu.openConnect()"
            >
              Connect repository…
            </button>
            <template v-else>
              <button
                type="button"
                role="menuitem"
                class="file-menu__item"
                data-testid="hosted-save"
                @click="saveToRemote()"
              >
                Save to {{ hosted.repoLabel }}
              </button>
              <button
                type="button"
                role="menuitem"
                class="file-menu__item"
                data-testid="hosted-load"
                :disabled="persistence.loading !== ''"
                @click="menu.requestLoad()"
              >
                Load from {{ hosted.repoLabel }}
              </button>
              <button
                type="button"
                role="menuitemcheckbox"
                class="file-menu__item file-menu__item--check"
                data-testid="hosted-autopush"
                :aria-checked="hosted.autoPushEnabled"
                @click="toggleAutoPush()"
              >
                <span class="file-menu__check" aria-hidden="true">{{ hosted.autoPushEnabled ? '✓' : '' }}</span>
                <span>{{ hosted.autoPushLabel }}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="file-menu__item"
                data-testid="hosted-replace-token"
                @click="menu.openConnect()"
              >
                Replace token…
              </button>
              <button
                type="button"
                role="menuitem"
                class="file-menu__item file-menu__item--danger"
                data-testid="hosted-disconnect"
                @click="disconnect()"
              >
                Disconnect
              </button>
            </template>
          </div>

          <!-- TODO/io-017: a second GitHub credential, Gists only — its own group, so it is never
               mistaken for the repository token above. -->
          <div class="file-menu__divider" role="separator">
            <span>Short links</span>
          </div>
          <div role="group" aria-label="Short links">
            <button
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="gist-connect-open"
              @click="menu.openGistConnect()"
            >
              {{ gist.connected ? `GitHub gists: ${gist.login}…` : 'Connect GitHub for gists…' }}
            </button>
            <!-- TODO/io-045: the GitLab credential, its own row; GitLab may not say the username. -->
            <button
              type="button"
              role="menuitem"
              class="file-menu__item"
              data-testid="snippet-connect-open"
              @click="menu.openSnippetConnect()"
            >
              {{ snippetConnectLabel }}
            </button>
          </div>

          <div class="file-menu__divider" role="separator">
            <span>App</span>
          </div>
          <div role="group" aria-label="App">
            <button type="button" role="menuitem" class="file-menu__item" data-testid="file-appearance" @click="openAppearance()">
              Appearance…
            </button>
            <button type="button" role="menuitem" class="file-menu__item" data-testid="file-help" @click="openHelp()">
              Help and documentation
            </button>
          </div>
        </div>
      </template>
    </Teleport>

    <ExportPopover :anchor="buttonRef?.el ?? null" />
    <ResolutionPopover :anchor="buttonRef?.el ?? null" />
    <ProjectSettingsDialog />
    <ReplaceConfirmDialog />
    <ConnectDialog />
    <SaveAsGistDialog />
    <GistConnectDialog />
    <SaveAsSnippetDialog />
    <OpenLinkDialog />

    <WriteTargetDialog />
    <SnippetConnectDialog />
    <ConflictDialog />
    <DiskChangeDialog />
    <ProjectNameDialog />
    <NativeOpenSheet />

    <!-- TODO/ui-107: the pickers behind Import model… and Import part file…. Out here, not in the
         teleported menu, so closing the menu does not unmount them; visually hidden inside this
         positioned box (ui-055's lesson), so WebKit and Firefox do not grow the page. -->
    <FileInput ref="modelInput" :accept="modelAccept" data-testid="file-import-model-input" aria-hidden="true" @change="onModelFile" />
    <FileInput ref="partInput" accept=".json,application/json" data-testid="file-import-part-input" aria-hidden="true" @change="onPartFile" />
  </div>
</template>

<style scoped>
.file-menu-root {
  position: relative;
  display: flex;
}

.base-button.file-button {
  position: relative;
  height: var(--tap);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  background: var(--surface-1);
  color: var(--text-2);
  font-size: var(--text-size-md);
  line-height: 1;
}

.base-button.file-button:where(:hover, [aria-expanded='true']) {
  border-color: var(--accent);
  color: var(--accent);
}

.file-button__caret {
  font-size: var(--text-size-xs);
}

/* TODO/core-032: an Open in progress. */
.file-button__pending {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--accent);
  font-size: var(--text-size-sm);
}

/* A transform animation runs on the compositor, so it keeps turning while the fold holds the
   main thread — which is exactly when it is showing. */
.file-button__spinner {
  width: 10px;
  height: 10px;
  box-sizing: border-box;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: var(--radius-round);
  animation: file-button-spin 0.8s linear infinite;
}

@keyframes file-button-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .file-button__spinner {
    animation: none;
  }
}

/* The click-catcher: transparent, so the scene stays legible under the menu, and above the
   Library (20) and Inspector (11) sheets so nothing under it is reachable while it is open. */
.file-menu__backdrop {
  position: fixed;
  inset: 0;
  background: transparent;
  z-index: var(--z-popover);
}

.file-menu {
  position: fixed;
  box-sizing: border-box;
  overflow-y: auto;
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface-1);
  box-shadow: var(--shadow-overlay);
  z-index: var(--z-popover-frame);
}

.file-menu__status {
  margin: 0;
  padding: var(--space-4) var(--space-4h) var(--space-3);
  font-size: var(--text-size-sm);
  line-height: 1.35;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.file-menu__status[data-tone='error'] {
  color: var(--danger);
}

.file-menu__status[data-tone='warn'] {
  color: var(--warn);
}

.file-menu__note {
  margin: 0 4px 4px;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--warn) 14%, var(--surface-1));
  font-size: var(--text-size-xs);
  line-height: 1.35;
  color: var(--text-1);
}

.file-menu__item {
  width: 100%;
  min-height: var(--tap);
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: 0 var(--space-4h);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-1);
  font-family: inherit;
  font-size: var(--text-size-lg);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
  touch-action: manipulation;
}

.file-menu__item:hover:not(:disabled):not([aria-disabled='true']),
.file-menu__item:focus-visible {
  background: var(--surface-2);
}

/* Inset: the menu scrolls, and an outer ring would be clipped at its edges. */
.file-menu__item:focus-visible {
  outline: var(--focus-ring);
  outline-offset: -2px;
}

.file-menu__item:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}

/* A dimmed-but-focusable item: only the label is dimmed. Its reason is the whole point of the
   row, so it stays at full contrast rather than being dimmed along with what it explains. */
.file-menu__item[aria-disabled='true'] {
  cursor: default;
}

.file-menu__item[aria-disabled='true'] > span:first-child {
  opacity: var(--opacity-disabled);
}

/* A label with a reason printed under it (Export…, when dimmed). Padding rather than a fixed
   height keeps the 44px minimum from the base rule while letting a wrapped reason grow. */
.file-menu__item--stacked {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 0;
  padding-top: var(--space-3);
  padding-bottom: var(--space-3);
}

.file-menu__reason {
  font-size: var(--text-size-sm);
  line-height: 1.3;
  color: var(--text-2);
}

.file-menu__item--danger {
  color: var(--danger);
}

.file-menu__item--dismiss {
  color: var(--text-2);
  font-size: var(--text-size-md);
}

.file-menu__check {
  flex: none;
  width: 14px;
  color: var(--text-positive);
  font-weight: var(--weight-bold);
}

.file-menu__divider {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  margin: 6px 4px 2px;
  font-size: var(--text-size-xs);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-3);
}

.file-menu__divider::before,
.file-menu__divider::after {
  content: '';
  height: 1px;
  flex: 1;
  background: var(--border);
}

.file-menu__divider::before {
  flex: 0 0 8px;
}

@media (max-width: 640px) {
  /* The header is tight at phone width: the spinner stays, the word moves to the label. */
}
</style>
