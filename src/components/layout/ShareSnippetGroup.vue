<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Share sheet's **GitLab snippet** group (`TODO/io-045`), under the GitHub gist group. It binds
 * to `stores/snippetPublish.js` and the snippet store; every call to GitLab is the answer to a tap.
 *
 * - **Not connected**: **Connect GitLab for snippets** (`share-snippet-connect`), which opens
 *   `SnippetConnectDialog.vue` over the sheet.
 * - **Connected, not saved from this account**: **Public** (`share-snippet-public`, unticked) with
 *   the note that says what each choice means (`share-snippet-disclosure`), and **Save as a
 *   snippet** (`share-snippet-publish`). The sheet's Name is the snippet's title.
 * - **Saved**: the status (`share-snippet-status`). A **public** snippet shows its link
 *   (`share-snippet-link-text`) and **Copy snippet link** (`share-snippet-copy`); a **private** one
 *   has no link, and says why (`share-snippet-private-note`). **Save to snippet**
 *   (`share-snippet-update`), **Open on GitLab** (`share-snippet-page`) and **Delete snippet**
 *   (`share-snippet-stop`), which asks first.
 * - **While GitLab is being talked to** every action is disabled and says so (`share-snippet-busy`).
 *   Failures are `snippetMessages.js`'s fixed sentences (`share-snippet-error`).
 *
 * The provider's own choices sit inside its group, so the sheet needs no provider picker: both
 * groups stack in one column at every width (no horizontal scroll at 390 px). Feedback that
 * outlives the sheet is a toast, emitted to `ShareSheet.vue` (`toast`).
 */
import { computed, ref, watch } from 'vue'

import { PRIVATE_NO_LINK_MESSAGE, PRIVATE_SNIPPET_NOTE, PUBLIC_SNIPPET_NOTE } from '../../core/snippetMessages.js'
import { useSnippetMenuStore } from '../../stores/snippetMenu.js'
import { useSnippetStore } from '../../stores/snippet.js'
import { createSnippetPublisher } from '../../stores/snippetPublish.js'
import ExternalLink from '../controls/ExternalLink.vue'
import BaseButton from '../controls/BaseButton.vue'

const props = defineProps({
  /** The Share sheet's Name: the snippet's title and file name on the first save. */
  name: { type: String, default: '' },
})
const emit = defineEmits(['toast'])

const snippet = useSnippetStore()
const menu = useSnippetMenuStore()
const publisher = createSnippetPublisher()

/** **Public**, before the first save only. Private unless ticked. */
const makePublic = ref(false)
const confirmingStop = ref(false)

const published = computed(() => publisher.published.value)
const busy = computed(() => publisher.busy.value)
const field = computed(() => publisher.snippetField.value)
/** A snippet field, no account connected: offer to connect, saying so. */
const unconnectedOwner = computed(() => field.value !== null && !snippet.connected)
/** A snippet another account saved (a file someone sent). */
const otherOwner = computed(() => field.value !== null && snippet.connected && !published.value)

const disclosure = computed(() => {
  if (published.value) return field.value?.public ? PUBLIC_SNIPPET_NOTE : PRIVATE_SNIPPET_NOTE
  return makePublic.value ? PUBLIC_SNIPPET_NOTE : PRIVATE_SNIPPET_NOTE
})

const statusText = computed(() => {
  const kind = field.value?.public ? 'Public snippet' : 'Private snippet'
  if (snippet.lastPublishedAt === null) return `${kind} · saved`
  const date = new Date(snippet.lastPublishedAt)
  return `${kind} · saved ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
})

const busyText = computed(() => {
  if (snippet.publishState === 'publishing' || snippet.publishState === 'updating') return 'Saving to GitLab…'
  if (snippet.publishState === 'stopping') return 'Deleting the snippet on GitLab…'
  return ''
})

const errorText = computed(() => snippet.lastErrorMessage)

watch(published, (now) => {
  if (!now) confirmingStop.value = false
})

function openConnect() {
  menu.openConnect()
}

async function publish() {
  const result = await publisher.publish({ public: makePublic.value, ...(props.name.trim() === '' ? {} : { name: props.name }) })
  if (result.ok) emit('toast', result.public ? 'Saved as a public snippet' : 'Saved as a private snippet')
}

async function update() {
  const result = await publisher.update()
  if (result.ok) emit('toast', 'Saved to snippet')
}

async function stop() {
  const result = await publisher.stop()
  confirmingStop.value = false
  if (result.ok) emit('toast', result.alreadyGone ? 'The snippet was already gone' : 'Snippet deleted')
}

/** Select the whole link when the box takes focus, for a copy by hand. @param {FocusEvent} event */
function selectAll(event) {
  if (event.target instanceof HTMLInputElement) event.target.select()
}

async function copyLink() {
  const link = publisher.shortLink.value
  if (link === null) return
  try {
    await navigator.clipboard.writeText(link)
    emit('toast', 'Snippet link copied')
  } catch {
    emit('toast', 'Copy the link from the box above')
  }
}
</script>

<template>
  <section
    class="share-snippet"
    data-testid="share-snippet-group"
    :data-state="published ? 'published' : snippet.connected ? 'connected' : 'off'"
    aria-labelledby="share-snippet-heading"
  >
    <h3 id="share-snippet-heading" class="share-snippet__heading">GitLab snippet</h3>

    <template v-if="!snippet.connected">
      <p v-if="unconnectedOwner" class="share-snippet__note" data-testid="share-snippet-unconnected">
        This project is saved as a GitLab snippet. Connect GitLab to save to it or delete it.
      </p>
      <p v-else class="share-snippet__note">Save the project to a GitLab snippet, private or public.</p>
      <BaseButton size="large" fill data-testid="share-snippet-connect" @click="openConnect()">
        Connect GitLab for snippets
      </BaseButton>
    </template>

    <template v-else-if="!published">
      <p v-if="otherOwner" class="share-snippet__note" data-testid="share-snippet-other-owner">
        This project was saved from another GitLab account. Saving makes a new snippet of your own.
      </p>
      <label class="share-snippet__check">
        <input v-model="makePublic" type="checkbox" data-testid="share-snippet-public" :disabled="busy" />
        <span>Public</span>
      </label>
      <BaseButton size="large" class="share-snippet__wide" data-testid="share-snippet-publish" :disabled="!publisher.canPublish.value" @click="publish()">
        {{ snippet.publishState === 'publishing' ? 'Saving…' : 'Save as a snippet' }}
      </BaseButton>
    </template>

    <template v-else>
      <p class="share-snippet__status" data-testid="share-snippet-status">{{ statusText }}</p>
      <template v-if="publisher.shortLink.value !== null">
        <input
          class="share-snippet__manual"
          type="text"
          readonly
          aria-label="The snippet link"
          data-testid="share-snippet-link-text"
          :value="publisher.shortLink.value"
          @focus="selectAll"
        />
        <BaseButton size="large" class="share-snippet__wide" data-testid="share-snippet-copy" :disabled="busy" @click="copyLink()">
          Copy snippet link
        </BaseButton>
      </template>
      <p v-else class="share-snippet__note" data-testid="share-snippet-private-note">{{ PRIVATE_NO_LINK_MESSAGE }}</p>
      <div class="share-snippet__row">
        <BaseButton size="large" fill data-testid="share-snippet-update" :disabled="!publisher.canUpdate.value" @click="update()">
          {{ snippet.publishState === 'updating' ? 'Saving…' : 'Save to snippet' }}
        </BaseButton>
        <ExternalLink class="share-snippet__link" :href="publisher.pageUrl.value ?? undefined" data-testid="share-snippet-page">Open on GitLab</ExternalLink>
      </div>

      <div v-if="confirmingStop" class="share-snippet__confirm" role="alertdialog" aria-labelledby="share-snippet-stop-question" data-testid="share-snippet-stop-confirm">
        <p id="share-snippet-stop-question" class="share-snippet__confirm-text">
          Delete the snippet on GitLab? A public snippet's link stops working. Copies people already opened or saved may remain.
        </p>
        <div class="share-snippet__row">
          <BaseButton size="large" fill data-testid="share-snippet-stop-cancel" @click="confirmingStop = false">Keep it</BaseButton>
          <BaseButton variant="danger" size="large" fill data-testid="share-snippet-stop-yes" :disabled="busy" @click="stop()">Delete</BaseButton>
        </div>
      </div>
      <BaseButton v-else variant="link-danger" class="share-snippet__text-button" data-testid="share-snippet-stop" :disabled="busy" @click="confirmingStop = true">
        Delete snippet
      </BaseButton>
    </template>

    <p v-if="busyText" class="share-snippet__busy" role="status" data-testid="share-snippet-busy">{{ busyText }}</p>
    <p v-if="errorText" class="share-snippet__error" role="alert" data-testid="share-snippet-error">{{ errorText }}</p>
    <!-- A saved private snippet's note above already says this. -->
    <p v-if="snippet.connected && !(published && !field?.public)" class="share-snippet__disclosure" data-testid="share-snippet-disclosure">{{ disclosure }}</p>
    <BaseButton v-if="snippet.connected" variant="link" class="share-snippet__text-button" data-testid="share-snippet-manage" @click="openConnect()">
      {{ snippet.username === null ? 'GitLab account: connected' : `GitLab account: ${snippet.username}` }}
    </BaseButton>
  </section>
</template>

<style scoped>
.share-snippet {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-top: var(--space-4h);
  border-top: 1px solid var(--border);
}

.share-snippet__heading {
  margin: 0;
  font-size: var(--text-size-md);
  font-weight: var(--weight-bold);
  color: var(--text-1);
}

.share-snippet__note,
.share-snippet__status,
.share-snippet__busy,
.share-snippet__error,
.share-snippet__disclosure,
.share-snippet__confirm-text {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.share-snippet__status {
  align-self: flex-start;
  padding: var(--space-2) var(--space-4h);
  border: 1px solid var(--accent-secondary);
  border-radius: var(--radius-pill);
  color: var(--text-1);
  font-size: var(--text-size-sm);
}

.share-snippet__busy {
  color: var(--text-1);
}

.share-snippet__error {
  color: var(--danger);
}

.share-snippet__disclosure {
  font-size: var(--text-size-sm);
}

.share-snippet__check {
  display: flex;
  align-items: center;
  gap: var(--space-4h);
  min-height: var(--tap);
  font-size: var(--text-size-lg);
  color: var(--text-1);
  cursor: pointer;
}

.share-snippet__check input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--accent);
}

.share-snippet__row {
  display: flex;
  gap: var(--space-4);
}

.share-snippet__link {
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

.share-snippet__wide {
  width: 100%;
}

.share-snippet__text-button {
  align-self: flex-start;
}

.share-snippet__confirm {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4h);
  border: 1px solid var(--danger);
  border-radius: var(--radius-md);
  background: var(--surface-0);
}

.share-snippet__confirm-text {
  color: var(--text-1);
}

.share-snippet__manual {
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
