<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **Connect GitLab for snippets** — the GitLab token dialog (`TODO/io-045`;
 * `docs/decisions/snippet-storage.md`). Opened from **File ▾ → Connect GitLab for snippets…**
 * (`snippet-connect-open`), from the Save-as-snippet dialog's connect step and from the Share
 * sheet's GitLab group; all set `snippetMenu.connectOpen`.
 *
 * ## What it asks for
 *
 * A **fine-grained personal access token** with only the user **Snippet** permission. A legacy token
 * is refused (it would need the `api` scope, full access to the account), and the dialog says so in
 * `snippetMessages.js`'s words. It is a separate credential from the gist and repository tokens.
 *
 * ## Credential rules — `GistConnectDialog.vue`'s, enforced the same way
 *
 * - The field is **uncontrolled** (never a `ref` value or `v-model`); its value is read at submit,
 *   handed to `snippet.connect()` and nowhere else, and the field is wiped straight away.
 * - `type="password"`, `autocomplete="off"`, no autocapitalise, autocorrect or spellcheck.
 * - Never rendered back, never in a URL, a `data-*` attribute or a `console.*`. Every message is
 *   fixed wording, never GitLab's text.
 * - **Disconnect really deletes** the stored record.
 *
 * ## No username, no expiry
 *
 * GitLab may not tell a fine-grained token its account or expiry (`validateSnippetToken` answers
 * `null`). The connected view then reads *Connected to GitLab* and *no expiry date reported*.
 *
 * ## Phone
 *
 * A bottom sheet at 390px (`BaseDialog`'s `sheet`), the token field first; a dialog from 641px.
 * 16px inputs, 44px targets.
 */
import { computed, nextTick, ref, watch } from 'vue'

import { useSnippetMenuStore } from '../../stores/snippetMenu.js'
import { useSnippetStore } from '../../stores/snippet.js'
import { fromPlace, webStoragePlace } from '../../storage/secretPlace.js'
import ExternalLink from '../controls/ExternalLink.vue'
import BaseDialog from '../layout/BaseDialog.vue'
import BaseButton from '../controls/BaseButton.vue'

/** GitLab's personal access token page. */
const TOKEN_PAGE = 'https://gitlab.com/-/user_settings/personal_access_tokens'

const menu = useSnippetMenuStore()
const snippet = useSnippetStore()
/** Where the token is kept: web storage, which the native app calls "this app" (`TODO/ui-188`). */
const place = webStoragePlace()

/** @type {import('vue').Ref<'form' | 'connected'>} */
const mode = ref(/** @type {'form' | 'connected'} */ ('form'))
const busy = ref(false)
const error = ref('')
const note = ref('')
/** Whether the token field has anything in it — a flag about the field, never its value. */
const tokenFilled = ref(false)

/** @type {import('vue').Ref<HTMLInputElement | null>} */
const tokenInput = ref(null)

const canSubmit = computed(() => tokenFilled.value && !busy.value)
const title = computed(() => (mode.value === 'connected' ? 'GitLab for snippets' : 'Connect GitLab for snippets'))
/** `expires 1 Dec 2027`, or a plain statement when GitLab gave no date. */
const expiryText = computed(() => {
  if (snippet.expiresAt === null) return 'no expiry date reported'
  const date = new Date(`${snippet.expiresAt}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return 'no expiry date reported'
  return `expires ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`
})

function wipeToken() {
  if (tokenInput.value) tokenInput.value.value = ''
  tokenFilled.value = false
}

async function focusToken() {
  await nextTick()
  tokenInput.value?.focus()
}

watch(
  () => menu.connectOpen,
  async (open) => {
    if (!open) {
      wipeToken()
      return
    }
    error.value = ''
    note.value = ''
    busy.value = false
    tokenFilled.value = false
    await snippet.start().catch(() => {})
    mode.value = snippet.connected ? 'connected' : 'form'
    if (mode.value === 'form') await focusToken()
  },
)

function onTokenInput() {
  tokenFilled.value = (tokenInput.value?.value ?? '') !== ''
}

async function submit() {
  if (!canSubmit.value) return
  busy.value = true
  error.value = ''
  note.value = ''
  try {
    const result = await snippet.connect(tokenInput.value?.value ?? '')
    wipeToken()
    if (result.ok) mode.value = 'connected'
    else error.value = result.message
  } finally {
    busy.value = false
  }
}

async function disconnect() {
  busy.value = true
  try {
    await snippet.disconnect()
  } finally {
    busy.value = false
  }
  mode.value = 'form'
  note.value = `Disconnected. The token is deleted ${fromPlace(place)}. To cancel it on GitLab too, revoke it on its token page.`
  await focusToken()
}

async function replaceToken() {
  mode.value = 'form'
  error.value = ''
  note.value = ''
  await focusToken()
}

function close() {
  wipeToken()
  menu.closeConnect()
}
</script>

<template>
  <BaseDialog :open="menu.connectOpen" sheet testid="snippet-connect-dialog" :title="title" help-topic="snippet" @backdrop="close()">
    <template v-if="mode === 'form'">
      <form class="snippet-connect__form" novalidate @submit.prevent="submit()">
        <label class="snippet-connect__field">
          GitLab token
          <input
            ref="tokenInput"
            class="snippet-connect__input"
            type="password"
            autocomplete="off"
            autocapitalize="none"
            autocorrect="off"
            spellcheck="false"
            data-testid="snippet-connect-token"
            @input="onTokenInput"
          />
        </label>
        <p v-if="error" class="snippet-connect__error" role="alert" data-testid="snippet-connect-error">{{ error }}</p>
        <p v-if="note" class="snippet-connect__note" role="status" data-testid="snippet-connect-note">{{ note }}</p>
        <div class="snippet-connect__actions">
          <BaseButton data-testid="snippet-connect-cancel" @click="close()">Cancel</BaseButton>
          <BaseButton variant="primary" type="submit" data-testid="snippet-connect-submit" :disabled="!canSubmit">
            {{ busy ? 'Checking…' : 'Connect' }}
          </BaseButton>
        </div>
      </form>

      <div class="snippet-connect__help" data-testid="snippet-connect-help">
        <ExternalLink class="snippet-connect__link" :href="TOKEN_PAGE" data-testid="snippet-connect-gitlab-link">Open GitLab's token page</ExternalLink>
        <p>
          Create a <strong>fine-grained</strong> token with only the user <strong>Snippet</strong> permission
          (create, read, update and delete). Copy it and paste it above.
        </p>
        <p>A legacy token is refused: to write snippets it would need full access to your account.</p>
        <p>
          This token can create, change and delete any of your snippets. It is kept {{ place }} only,
          sent only to <code>gitlab.com</code>, and is separate from your GitHub tokens.
        </p>
      </div>
    </template>

    <template v-else>
      <div class="snippet-connect__status" role="status" data-testid="snippet-connect-status">
        <p class="snippet-connect__connected">
          <template v-if="snippet.username !== null">
            Connected as <strong data-testid="snippet-connect-username">{{ snippet.username }}</strong>
          </template>
          <template v-else>Connected to GitLab</template>
        </p>
        <p class="snippet-connect__meta" data-testid="snippet-connect-kind">Fine-grained token · {{ expiryText }}</p>
        <p v-if="snippet.username === null" class="snippet-connect__meta" data-testid="snippet-connect-no-username">
          This token may not read your account name, so WarpCad doesn't show it. Saving still works.
        </p>
        <p class="snippet-connect__meta">Token saved {{ place }}. It is never shown again.</p>
      </div>
      <div class="snippet-connect__actions snippet-connect__actions--wrap">
        <BaseButton class="snippet-connect__remove" variant="danger" data-testid="snippet-disconnect" :disabled="busy" @click="disconnect()">
          Disconnect
        </BaseButton>
        <BaseButton data-testid="snippet-connect-replace" :disabled="busy" @click="replaceToken()">Replace token</BaseButton>
        <BaseButton variant="primary" data-testid="snippet-connect-done" @click="close()">Done</BaseButton>
      </div>
    </template>
  </BaseDialog>
</template>

<style scoped>
.snippet-connect__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4h);
}

.snippet-connect__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.snippet-connect__input {
  box-sizing: border-box;
  width: 100%;
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  color: var(--text-1);
  font-family: inherit;
  /* 16px, deliberately: iOS Safari zooms the whole page on focus of any input below it. */
  font-size: var(--text-size-xl);
}

.snippet-connect__help {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-4);
  border-top: 1px solid var(--border);
}

.snippet-connect__help p,
.snippet-connect__meta {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.45;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.snippet-connect__help strong {
  color: var(--text-1);
}

.snippet-connect__link {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--accent);
  font-size: var(--text-size-lg);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.snippet-connect__status {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.snippet-connect__connected {
  margin: 0;
  font-size: var(--text-size-title);
  color: var(--text-1);
  overflow-wrap: anywhere;
}

.snippet-connect__error,
.snippet-connect__note {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.snippet-connect__error {
  color: var(--danger);
}

.snippet-connect__note {
  color: var(--text-2);
}

.snippet-connect__actions {
  display: flex;
  gap: var(--space-4);
  justify-content: flex-end;
}

.snippet-connect__actions--wrap {
  flex-wrap: wrap;
}

.snippet-connect__actions .snippet-connect__remove {
  margin-right: auto;
  border-color: transparent;
  background: transparent;
}

@media (max-width: 640px) {
  .snippet-connect__actions > :not(.snippet-connect__remove) {
    flex: 1;
  }
}
</style>
