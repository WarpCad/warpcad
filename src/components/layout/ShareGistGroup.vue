<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Share sheet's **Short link with GitHub** group (`TODO/io-017`, Stage 2), under the long-link
 * controls. It binds to `useGistPublish()` and the gist store; every call to GitHub is the answer
 * to a tap here — nothing is uploaded on its own.
 *
 * - **Not connected**: **Connect GitHub for short links** (`share-gist-connect`), which opens
 *   `GistConnectDialog.vue` over the sheet.
 * - **Connected, not published from this account**: **Make it public** (`share-gist-public`,
 *   unticked; GitHub cannot change it later) and **Publish to a gist** (`share-gist-publish`),
 *   full width in the thumb zone. The short link goes on the clipboard: the write is started
 *   *inside the tap* with the link to follow (a `ClipboardItem` holding a promise), because Safari
 *   refuses a clipboard write that comes after two network calls. Where that is not possible and
 *   the copy is refused, the link is shown selected and **Copy gist link** copies it in a new tap.
 * - **Published**: the status (`share-gist-status`, *Published · 14:05*), **Copy gist link**
 *   (`share-gist-copy`), **Update gist** (`share-gist-update`), **Open on GitHub**
 *   (`share-gist-page`) and **Stop sharing** (`share-gist-stop`), which asks first: the link stops
 *   working and cached copies may remain.
 * - **The disclosure** (`share-gist-disclosure`) is always visible: a secret gist is not private.
 * - **While GitHub is being talked to** every action is disabled and the reason is on screen
 *   (`share-gist-busy`). Failures are `gistMessages.js`'s fixed sentences (`share-gist-error`).
 * - **`tooBig`**: the long link cannot carry this project, so the gist's button is the sheet's
 *   primary action — the way to share it.
 * - **Include STL files** (`TODO/FIND-io-048`, `GistStlOption.vue`, `share-gist-stl-*`): one ASCII STL
 *   per visible body at a chosen Quality, remembered per project. A level too large for GitHub
 *   disables Publish and Update before the tap; after a publish the result row
 *   (`share-gist-stl-result`) names each STL written and any hidden body left out.
 *
 * Feedback that outlives the sheet is a toast, emitted to `ShareSheet.vue` (`toast`).
 */
import { computed, nextTick, ref, watch } from 'vue'

import { hiddenNoStlWords } from '../../core/gistExtras.js'
import { MAX_PROMPT_CHARS } from '../../core/gistReadme.js'
import { resolutionLabel } from '../../core/kernel/tessellation.js'

import { useGistPublish } from '../../composables/useGistPublish.js'
import { useFileMenuStore } from '../../stores/fileMenu.js'
import { useGistStore } from '../../stores/gist.js'
import { useGistStlChoiceStore } from '../../stores/gistStlChoice.js'
import GistStlOption from '../storage/GistStlOption.vue'
import ExternalLink from '../controls/ExternalLink.vue'
import BaseButton from '../controls/BaseButton.vue'

const props = defineProps({
  /** The long link is over its ceiling: the gist is the way to share this project. */
  tooBig: { type: Boolean, default: false },
  /** The Share sheet's Name: the gist's title, file name and README heading (`TODO/io-020`). */
  name: { type: String, default: '' },
})
const emit = defineEmits(['toast'])

const SECRET_DISCLOSURE =
  'A secret gist is not private: anyone with the link can read it, including this project\'s notes and instructions. Publishing sends the whole project to GitHub.'
const PUBLIC_DISCLOSURE =
  'Anyone can find this. A public gist is listed on GitHub for anyone to read, including this project\'s notes and instructions. Publishing sends the whole project to GitHub.'

const gist = useGistStore()
const menu = useFileMenuStore()
const publisher = useGistPublish()

/** **Make it public**, before the first publish only. */
const makePublic = ref(false)
/**
 * **Include prompts in the README** (`TODO/io-022`), on by default. Unticked, the README leaves the
 * prompts out — the request and, `TODO/io-023`, the agent's reply; the description and the
 * variables stay. The project file keeps them all either way.
 */
const includePrompts = ref(true)
/**
 * **README text limit** (`TODO/io-041`): the characters of requests and replies the README carries in
 * all, as typed (a string, so a half-typed number is not clamped under the cursor). Remembered on this
 * device only, in `localStorage`; the sheet works without it. Core clamps what is sent.
 */
const PROMPT_LIMIT_KEY = 'warpcad.gistPromptChars'
/** @returns {string} */
function rememberedLimit() {
  try {
    const stored = localStorage.getItem(PROMPT_LIMIT_KEY)
    return stored !== null && /^\d{1,6}$/.test(stored) ? stored : String(MAX_PROMPT_CHARS)
  } catch {
    return String(MAX_PROMPT_CHARS)
  }
}
const promptLimitText = ref(rememberedLimit())
/** The limit as a number, or `undefined` (the default) while the field is blank or not a number. */
const promptChars = computed(() => (/^\d{1,7}$/.test(promptLimitText.value.trim()) ? Number(promptLimitText.value.trim()) : undefined))
const promptBudget = computed(() => publisher.promptBudgetFor(promptChars.value))
watch(promptLimitText, (value) => {
  try {
    localStorage.setItem(PROMPT_LIMIT_KEY, value.trim())
  } catch {
    /* private window or blocked storage: the limit just is not remembered */
  }
})
/**
 * Staged extra files the person **unticked** for this publish (`TODO/io-040`): by name, in memory
 * only. Nothing is written back to the document, so the next opening starts with them ticked.
 */
const unticked = ref(/** @type {string[]} */ ([]))
const extraFiles = computed(() => publisher.extraFiles.value)
/** The names to include, or `undefined` (all) when nothing is unticked. */
const chosenExtras = computed(() => (unticked.value.length === 0 ? undefined : extraFiles.value.map((file) => file.name).filter((name) => !unticked.value.includes(name))))
/** `TODO/FIND-io-048`: **Include STL files** — its refusal before the tap, for the ticked extras. */
const stlChoice = useGistStlChoiceStore()
const stlRefusal = computed(() => stlChoice.refusalFor(chosenExtras.value === undefined ? {} : { extras: chosenExtras.value }))
/** The last publish's STL files and level, for the result row; `''` before one. */
const stlResult = ref('')
/** @param {{ stlFiles?: string[], stlQuality?: string, stlHidden?: string[] }} result */
function noteStlResult(result) {
  const written =
    result.stlFiles !== undefined && result.stlFiles.length > 0 && result.stlQuality !== undefined
      ? `STL files at ${resolutionLabel(result.stlQuality)}: ${result.stlFiles.join(', ')}`
      : ''
  stlResult.value = `${written}${hiddenNoStlWords(result.stlHidden ?? [])}`.trim()
}
const confirmingStop = ref(false)
/** The last action's fixed-wording failure, for this opening of the sheet. */
const errorText = ref('')
/** The short link, shown selected when the clipboard refused it. */
const manualLink = ref('')
const manualField = ref(/** @type {HTMLInputElement | null} */ (null))

const field = computed(() => publisher.gistField.value)
const published = computed(() => publisher.published.value)
const busy = computed(() => publisher.busy.value)
const isPublic = computed(() => (published.value ? field.value?.public === true : makePublic.value))
const disclosure = computed(() => (isPublic.value ? PUBLIC_DISCLOSURE : SECRET_DISCLOSURE))
const promptNote = computed(() => {
  const count = publisher.promptCount.value
  const noun = count === 1 ? 'prompt' : 'prompts'
  return includePrompts.value
    ? `${count} ${noun} — the request and the reply — will be in the README. The project file has them either way.`
    : 'The request and the reply are left out of the README. The project file still has them.'
})

const busyText = computed(() => {
  if (gist.publishState === 'publishing') return 'Publishing to GitHub…'
  if (gist.publishState === 'updating') return 'Updating the gist…'
  if (gist.publishState === 'stopping') return 'Stopping sharing…'
  return ''
})

/** Local `HH:MM`, 24 h — the save chip's format. @param {number} epochMs */
function clock(epochMs) {
  const date = new Date(epochMs)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

const statusText = computed(() => {
  const kind = field.value?.public === true ? 'public' : 'secret'
  return gist.lastPublishedAt === null ? `Published · ${kind}` : `Published · ${kind} · ${clock(gist.lastPublishedAt)}`
})

/** The project carries a gist this account did not publish (a file someone sent). */
const otherOwner = computed(() => field.value !== null && gist.connected && !published.value)
/** The project is published, but no account is connected here to manage it. */
const unconnectedOwner = computed(() => field.value !== null && !gist.connected)

function openConnect() {
  menu.openGistConnect()
}

/**
 * Start a clipboard write *now*, inside the tap, for text that arrives later. Resolves whether it
 * landed. `null` from `text` means there is nothing to copy (the publish failed).
 *
 * @param {Promise<string | null>} text
 * @returns {Promise<boolean>}
 */
function copyWhenReady(text) {
  const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
  try {
    if (typeof ClipboardItem === 'function' && typeof clipboard?.write === 'function') {
      const blob = text.then((value) => {
        if (value === null) throw new Error('nothing to copy')
        return new Blob([value], { type: 'text/plain' })
      })
      return clipboard.write([new ClipboardItem({ 'text/plain': blob })]).then(
        () => true,
        () => false,
      )
    }
  } catch {
    /* fall through to the plain write */
  }
  return text.then(async (value) => {
    if (value === null || typeof clipboard?.writeText !== 'function') return false
    try {
      await clipboard.writeText(value)
      return true
    } catch {
      return false
    }
  })
}

/** @param {string} link */
async function showManual(link) {
  manualLink.value = link
  await nextTick()
  manualField.value?.select()
}

/**
 * What the toast says about the extra files: ` Cable clip with 3 files` (the project file and the
 * README count), and any staged file left out (its bodies gone, or it would not build), named so
 * the person is not surprised on GitHub. Nothing extra: `''`, the toast as it always was.
 *
 * @param {{ name?: string, extras?: string[], dropped?: string[], stlHidden?: string[] }} result
 * @returns {string}
 */
function filesWords(result) {
  const count = result.extras?.length ?? 0
  const left = result.dropped ?? []
  const unseen = hiddenNoStlWords(result.stlHidden ?? [])
  if (count === 0 && left.length === 0) return unseen
  const words = count === 0 ? '' : ` ${result.name ?? ''} with ${count + 2} files`.replace('  ', ' ')
  return `${words}${unseen}${left.length === 0 ? '' : ` (left out: ${left.join(', ')})`}`
}

/** @param {number} bytes */
function sizeWords(bytes) {
  if (bytes >= 1_000_000) return `about ${(bytes / 1_000_000).toFixed(1)} MB`
  if (bytes >= 1000) return `about ${Math.round(bytes / 1000)} KB`
  return `${bytes} bytes`
}

/** @param {string} name */
function toggleExtra(name) {
  unticked.value = unticked.value.includes(name) ? unticked.value.filter((entry) => entry !== name) : [...unticked.value, name]
}

async function publish() {
  if (!publisher.canPublish.value || stlRefusal.value !== '') return
  errorText.value = ''
  stlResult.value = ''
  manualLink.value = ''
  /** @type {(value: string | null) => void} */
  let deliver = () => {}
  const copied = copyWhenReady(new Promise((resolve) => (deliver = resolve)))
  const result = await publisher.publish({ public: makePublic.value, name: props.name, prompts: includePrompts.value, promptChars: promptChars.value, extras: chosenExtras.value })
  deliver(result.ok ? result.link : null)
  if (!result.ok) {
    void copied.catch(() => {})
    errorText.value = result.message
    return
  }
  noteStlResult(result)
  const landed = await copied
  if (result.warning === 'project-changed') {
    emit('toast', 'Published, but another project is open now, so it is not marked as published here')
    return
  }
  const withFiles = filesWords(result)
  const readme = result.warning === 'readme' ? '. Its GitHub page is finished on the next update' : ''
  if (landed) {
    emit('toast', `Published${withFiles}. Link copied${readme}`)
  } else {
    emit('toast', `Published${withFiles}${readme}`)
    await showManual(result.link)
  }
}

async function update() {
  if (!publisher.canUpdate.value || stlRefusal.value !== '') return
  errorText.value = ''
  stlResult.value = ''
  const result = await publisher.update({ name: props.name, prompts: includePrompts.value, promptChars: promptChars.value, extras: chosenExtras.value })
  if (!result.ok) {
    errorText.value = result.message
    return
  }
  noteStlResult(result)
  emit('toast', result.warning === 'project-changed' ? 'Gist updated, but another project is open now' : `Gist updated${filesWords(result)}`)
}

async function copyLink() {
  const link = publisher.link()
  if (link === null) return
  errorText.value = ''
  manualLink.value = ''
  if (await copyWhenReady(Promise.resolve(link))) emit('toast', 'Gist link copied')
  else await showManual(link)
}

async function stop() {
  confirmingStop.value = false
  errorText.value = ''
  manualLink.value = ''
  const result = await publisher.stop()
  if (!result.ok) {
    errorText.value = result.message
    return
  }
  makePublic.value = false
  emit('toast', result.alreadyGone ? 'Stopped sharing. The gist was already gone from GitHub' : 'Stopped sharing. The link no longer works')
}
</script>

<template>
  <section class="share-gist" data-testid="share-gist-group" :data-state="published ? 'published' : gist.connected ? 'connected' : 'off'" aria-labelledby="share-gist-heading">
    <h3 id="share-gist-heading" class="share-gist__heading">Short link with GitHub</h3>

    <template v-if="!gist.connected">
      <p v-if="unconnectedOwner" class="share-gist__note" data-testid="share-gist-unconnected">
        This project is published as a gist. Connect GitHub to update it or stop sharing it.
      </p>
      <p v-else class="share-gist__note">
        Publish the project to a GitHub gist for a short link that works at any size.
      </p>
      <BaseButton
        :variant="props.tooBig ? 'primary' : 'default'"
        size="large"
        fill
        data-testid="share-gist-connect"
        @click="openConnect()"
      >
        Connect GitHub for short links
      </BaseButton>
    </template>

    <template v-else-if="!published">
      <p v-if="otherOwner" class="share-gist__note" data-testid="share-gist-other-owner">
        This project was published from another GitHub account. Publishing makes a new gist of your own.
      </p>
      <label class="share-gist__check">
        <input v-model="makePublic" type="checkbox" data-testid="share-gist-public" :disabled="busy" />
        <span>Make it public</span>
      </label>
      <BaseButton
        :variant="props.tooBig ? 'primary' : 'default'"
        size="large"
        class="share-gist__wide"
        data-testid="share-gist-publish"
        :disabled="!publisher.canPublish.value || stlRefusal !== ''"
        @click="publish()"
      >
        {{ gist.publishState === 'publishing' ? 'Publishing…' : 'Publish to a gist' }}
      </BaseButton>
    </template>

    <template v-else>
      <p class="share-gist__status" data-testid="share-gist-status">{{ statusText }}</p>
      <BaseButton
        :variant="props.tooBig ? 'primary' : 'default'"
        size="large"
        class="share-gist__wide"
        data-testid="share-gist-copy"
        :disabled="busy"
        @click="copyLink()"
      >
        Copy gist link
      </BaseButton>
      <div class="share-gist__row">
        <BaseButton size="large" fill data-testid="share-gist-update" :disabled="!publisher.canUpdate.value || stlRefusal !== ''" @click="update()">
          {{ gist.publishState === 'updating' ? 'Updating…' : 'Update gist' }}
        </BaseButton>
        <ExternalLink
          class="share-gist__link"
          :href="publisher.pageUrl.value ?? undefined"
          data-testid="share-gist-page"
        >Open on GitHub</ExternalLink>
      </div>

      <div v-if="confirmingStop" class="share-gist__confirm" role="alertdialog" aria-labelledby="share-gist-stop-question" data-testid="share-gist-stop-confirm">
        <p id="share-gist-stop-question" class="share-gist__confirm-text">
          Stop sharing? The gist is deleted and the link stops working. Copies people already opened or saved,
          and GitHub's caches for a few minutes, may remain.
        </p>
        <div class="share-gist__row">
          <BaseButton size="large" fill data-testid="share-gist-stop-cancel" @click="confirmingStop = false">
            Keep sharing
          </BaseButton>
          <BaseButton variant="danger" size="large" fill data-testid="share-gist-stop-yes" :disabled="busy" @click="stop()">
            Stop sharing
          </BaseButton>
        </div>
      </div>
      <BaseButton
        v-else
        variant="link-danger"
        class="share-gist__text-button"
        data-testid="share-gist-stop"
        :disabled="busy"
        @click="confirmingStop = true"
      >
        Stop sharing
      </BaseButton>
    </template>

    <!-- `TODO/FIND-ai-065`: where Include prompts would sit, said while the README cannot tell how the project was made. Blocks nothing. -->
    <p
      v-if="gist.connected && publisher.promptsMissing.value !== null"
      class="share-gist__note share-gist__note--warn"
      role="note"
      data-testid="share-gist-prompts-missing"
    >
      <template v-if="publisher.promptsMissing.value === 'no-prompt'">
        An agent made this project but its request isn't recorded, so the README won't say how it was made. Ask the
        agent to record the request and its reply in WarpCad.
      </template>
      <template v-else>
        The latest request has no reply recorded. Ask the agent to record its final message in WarpCad, or use
        Add reply… in the Inspector's Prompts view.
      </template>
    </p>
    <template v-if="gist.connected && publisher.promptCount.value > 0">
      <label class="share-gist__check">
        <input v-model="includePrompts" type="checkbox" data-testid="share-gist-prompts" :disabled="busy" />
        <span>Include prompts in the README</span>
      </label>
      <p class="share-gist__note" data-testid="share-gist-prompts-note">{{ promptNote }}</p>
      <template v-if="includePrompts">
        <label class="share-gist__limit">
          <span>README text limit</span>
          <input
            v-model="promptLimitText"
            class="share-gist__limit-input"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            data-testid="share-gist-prompt-limit"
            :disabled="busy"
            aria-describedby="share-gist-prompt-limit-note"
          />
          <span>characters</span>
        </label>
        <p
          id="share-gist-prompt-limit-note"
          class="share-gist__note"
          :class="{ 'share-gist__note--warn': !promptBudget.fits }"
          data-testid="share-gist-prompt-limit-note"
        >
          {{ promptBudget.note }}
        </p>
      </template>
    </template>

    <fieldset v-if="gist.connected && extraFiles.length > 0" class="share-gist__extras" data-testid="share-gist-extras">
      <legend class="share-gist__legend">Also include</legend>
      <label v-for="file in extraFiles" :key="file.name" class="share-gist__check" :data-testid="`share-gist-extra-${file.name}`">
        <input type="checkbox" :checked="!unticked.includes(file.name)" :disabled="busy" :data-testid="`share-gist-extra-check-${file.name}`" @change="toggleExtra(file.name)" />
        <span class="share-gist__extra-name">{{ file.name }} <span class="share-gist__extra-size">{{ sizeWords(file.approxBytes) }}</span></span>
      </label>
    </fieldset>

    <!-- TODO/FIND-io-048: a person's own STLs, no agent needed. Signed in, as publishing is. -->
    <GistStlOption v-if="gist.connected" testid-prefix="share-gist-stl" :disabled="busy" :extras="chosenExtras" :refusal="stlRefusal" />
    <p v-if="stlResult" class="share-gist__note" role="status" data-testid="share-gist-stl-result">{{ stlResult }}</p>

    <p v-if="busyText" class="share-gist__busy" role="status" data-testid="share-gist-busy">{{ busyText }}</p>
    <p v-if="errorText" class="share-gist__error" role="alert" data-testid="share-gist-error">{{ errorText }}</p>
    <input
      v-if="manualLink"
      ref="manualField"
      class="share-gist__manual"
      type="text"
      readonly
      aria-label="The gist link"
      data-testid="share-gist-link-text"
      :value="manualLink"
    />

    <p class="share-gist__disclosure" data-testid="share-gist-disclosure">{{ disclosure }}</p>

    <BaseButton
      v-if="gist.connected"
      variant="link"
      class="share-gist__text-button"
      data-testid="share-gist-manage"
      @click="openConnect()"
    >
      GitHub account: {{ gist.login }}
    </BaseButton>
  </section>
</template>

<style scoped>
.share-gist {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-top: var(--space-4h);
  border-top: 1px solid var(--border);
}

.share-gist__heading {
  margin: 0;
  font-size: var(--text-size-md);
  font-weight: var(--weight-bold);
  color: var(--text-1);
}

.share-gist__note,
.share-gist__status,
.share-gist__busy,
.share-gist__error,
.share-gist__disclosure,
.share-gist__confirm-text {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.share-gist__status {
  align-self: flex-start;
  padding: var(--space-2) var(--space-4h);
  border: 1px solid var(--accent-secondary);
  border-radius: var(--radius-pill);
  color: var(--text-1);
  font-size: var(--text-size-sm);
}

.share-gist__busy {
  color: var(--text-1);
}

.share-gist__error {
  color: var(--danger);
}

.share-gist__disclosure {
  font-size: var(--text-size-sm);
}

.share-gist__check {
  display: flex;
  align-items: center;
  gap: var(--space-4h);
  min-height: var(--tap);
  font-size: var(--text-size-lg);
  color: var(--text-1);
  cursor: pointer;
}

.share-gist__limit {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-4h);
  min-height: var(--tap);
  font-size: var(--text-size-lg);
  color: var(--text-1);
}

.share-gist__limit-input {
  width: 7ch;
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  box-sizing: content-box;
  font: inherit;
  text-align: right;
  color: var(--text-1);
  background: var(--surface-0);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
}

.share-gist__note--warn {
  color: var(--text-1);
}

.share-gist__check input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--accent);
}

.share-gist__extras {
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.share-gist__legend {
  padding: 0;
  font-size: var(--text-size-md);
  font-weight: var(--weight-bold);
  color: var(--text-1);
}

.share-gist__extra-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.share-gist__extra-size {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.share-gist__row {
  display: flex;
  gap: var(--space-4);
}

.share-gist__link {
  box-sizing: border-box;
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: max(48px, var(--tap));
  padding: 0 var(--space-5h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface-2);
  color: var(--text-1);
  font-family: inherit;
  font-size: var(--text-size-title);
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  touch-action: manipulation;
}

.share-gist__wide {
  width: 100%;
}

.share-gist__text-button {
  align-self: flex-start;
}

.share-gist__confirm {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4h);
  border: 1px solid var(--danger);
  border-radius: var(--radius-md);
  background: var(--surface-0);
}

.share-gist__confirm-text {
  color: var(--text-1);
}

.share-gist__manual {
  box-sizing: border-box;
  width: 100%;
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  color: var(--text-1);
  font-family: var(--font-mono);
  /* 16px: iOS Safari zooms the page on focus of anything smaller. */
  font-size: var(--text-size-xl);
}
</style>
