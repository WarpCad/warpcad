<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **The one token-connect dialog** (`TODO/ui-187`), behind `GistConnectDialog.vue` (GitHub,
 * `TODO/io-017`) and `SnippetConnectDialog.vue` (GitLab, `TODO/io-045`). Each of those is a
 * {@link TokenProvider} description plus the words only it has (the help paragraphs and the
 * connected rows, as slots); everything that handles the token is here, once.
 *
 * ## Credential rules — `ConnectDialog.vue`'s, enforced the same way
 *
 * - The field is **uncontrolled** (`composables/useTokenField.js`: never a `ref` value or
 *   `v-model`); its value is read at submit, handed to `store.connect()` and nowhere else, and the
 *   field is wiped straight away. `tokenFilled` is a flag about the field, not its value.
 * - `type="password"`, `autocomplete="off"`, no autocapitalise, autocorrect or spellcheck.
 * - Never rendered back, never in a URL, a `data-*` attribute or a `console.*`. Every message on
 *   screen is fixed wording from the service's messages (through the store), never built from
 *   input or from the provider's text.
 * - **Disconnect really deletes** the stored record (`store.disconnect()`); other tokens are untouched.
 * - Where the token is kept reads from `storage/secretPlace.js`, so the native app says "this app".
 * - The expiry reads through `core/tokenExpiry.js`: the provider's day, in UTC, for both services.
 *
 * ## Phone
 *
 * A bottom sheet at 390px (`BaseDialog`'s `sheet`, lifted above the keyboard), the token field
 * first and the explanation under it; a dialog from 641px. 16px inputs, 44px targets.
 */
import { computed, ref, watch } from 'vue'

import { expiryText } from '../../core/tokenExpiry.js'
import { useTokenField } from '../../composables/useTokenField.js'
import { fromPlace, webStoragePlace } from '../../storage/secretPlace.js'
import ExternalLink from '../controls/ExternalLink.vue'
import BaseDialog from '../layout/BaseDialog.vue'
import BaseButton from '../controls/BaseButton.vue'
import TextInput from '../controls/TextInput.vue'
import FieldLabel from '../controls/FieldLabel.vue'

/**
 * What differs between two token services, as plain data.
 *
 * @typedef {object} TokenProvider
 * @property {string} id `gist` or `snippet`: the prefix of every `data-testid` (`gist-connect-token`).
 * @property {string} service `GitHub` or `GitLab`, for the field label and the disconnect note.
 * @property {string} noun What the service stores, in the titles: `short links`, `snippets`.
 * @property {string} helpTopic The Help topic the dialog's help button opens.
 * @property {string} tokenPage The service's page for a new token.
 * @property {string} tokenPageTestid The `data-testid` of the link to it.
 * @property {string} revokeVerb What to do to the token on the service's own page: `delete` or `revoke`.
 */

/**
 * The slice of a share store this dialog drives (`stores/gist.js`, `stores/snippet.js`).
 *
 * @typedef {object} TokenStore
 * @property {() => Promise<void>} start
 * @property {boolean} connected
 * @property {string | null} expiresAt
 * @property {(token: string) => Promise<{ ok: boolean, message?: string }>} connect
 * @property {() => Promise<void>} disconnect
 */

const props = defineProps({
  provider: { type: /** @type {import('vue').PropType<TokenProvider>} */ (Object), required: true },
  store: { type: /** @type {import('vue').PropType<TokenStore>} */ (Object), required: true },
  /** Whether the dialog is open: the file menu's flag for it. */
  open: { type: Boolean, default: false },
})
const emit = defineEmits(['close'])

/** Where the token is kept: web storage, which the native app calls "this app" (`TODO/ui-188`). */
const place = webStoragePlace()
const tid = (/** @type {string} */ part) => `${props.provider.id}-${part}`

/** `form` — asking for a token; `connected` — showing the connection. @type {import('vue').Ref<'form' | 'connected'>} */
const mode = ref(/** @type {'form' | 'connected'} */ ('form'))
const busy = ref(false)
const error = ref('')
/** A one-line note after an action (`Disconnected…`), fixed wording. */
const note = ref('')

const { tokenInput, tokenFilled, read, wipe, onInput, focus } = useTokenField()

const canSubmit = computed(() => tokenFilled.value && !busy.value)
const title = computed(() =>
  mode.value === 'connected'
    ? `${props.provider.service} for ${props.provider.noun}`
    : `Connect ${props.provider.service} for ${props.provider.noun}`,
)
/** `expires 27 Nov 2026`, or a plain statement when the service gave no date. */
const expiry = computed(() => expiryText(props.store.expiresAt))

watch(
  () => props.open,
  async (open) => {
    if (!open) {
      wipe()
      return
    }
    error.value = ''
    note.value = ''
    busy.value = false
    tokenFilled.value = false
    // Which account is connected here: the stored record, no network.
    await props.store.start().catch(() => {})
    mode.value = props.store.connected ? 'connected' : 'form'
    if (mode.value === 'form') await focus()
  },
)

async function submit() {
  if (!canSubmit.value) return
  busy.value = true
  error.value = ''
  note.value = ''
  try {
    const result = await props.store.connect(read())
    wipe()
    if (result.ok) mode.value = 'connected'
    else error.value = result.message ?? ''
  } finally {
    busy.value = false
  }
}

async function disconnect() {
  busy.value = true
  try {
    await props.store.disconnect()
  } finally {
    busy.value = false
  }
  mode.value = 'form'
  note.value = `Disconnected. The token is deleted ${fromPlace(place)}. To cancel it on ${props.provider.service} too, ${props.provider.revokeVerb} it on its token page.`
  await focus()
}

async function replaceToken() {
  mode.value = 'form'
  error.value = ''
  note.value = ''
  await focus()
}

function close() {
  wipe()
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" sheet :testid="tid('connect-dialog')" :title="title" :help-topic="provider.helpTopic" @backdrop="close()">
    <template v-if="mode === 'form'">
      <form class="token-connect__form" novalidate @submit.prevent="submit()">
        <FieldLabel class="token-connect__field">
          {{ provider.service }} token
          <TextInput
            ref="tokenInput"
            class="token-connect__input"
            type="password"
            autocomplete="off"
            autocapitalize="none"
            autocorrect="off"
            spellcheck="false"
            :data-testid="tid('connect-token')"
            @input="onInput"
          />
        </FieldLabel>
        <p v-if="error" class="token-connect__error" role="alert" :data-testid="tid('connect-error')">{{ error }}</p>
        <p v-if="note" class="token-connect__note" role="status" :data-testid="tid('connect-note')">{{ note }}</p>
        <div class="token-connect__actions">
          <BaseButton :data-testid="tid('connect-cancel')" @click="close()">Cancel</BaseButton>
          <BaseButton variant="primary" type="submit" :data-testid="tid('connect-submit')" :disabled="!canSubmit">
            {{ busy ? 'Checking…' : 'Connect' }}
          </BaseButton>
        </div>
      </form>

      <div class="token-connect__help" :data-testid="tid('connect-help')">
        <ExternalLink class="token-connect__link" :href="provider.tokenPage" :data-testid="provider.tokenPageTestid">
          Open {{ provider.service }}'s token page
        </ExternalLink>
        <slot name="help" :place="place" />
      </div>
    </template>

    <template v-else>
      <div class="token-connect__status" role="status" :data-testid="tid('connect-status')">
        <slot name="status" :expiry="expiry" />
        <p class="token-connect__meta">Token saved {{ place }}. It is never shown again.</p>
      </div>
      <slot name="warning" />
      <div class="token-connect__actions token-connect__actions--wrap">
        <BaseButton class="token-connect__remove" variant="danger" :data-testid="tid('disconnect')" :disabled="busy" @click="disconnect()">
          Disconnect
        </BaseButton>
        <BaseButton :data-testid="tid('connect-replace')" :disabled="busy" @click="replaceToken()">Replace token</BaseButton>
        <BaseButton variant="primary" :data-testid="tid('connect-done')" @click="close()">Done</BaseButton>
      </div>
    </template>
  </BaseDialog>
</template>

<style scoped>
.token-connect__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4h);
}

.token-connect__input {
  width: 100%;
}

.token-connect__help {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-4);
  border-top: 1px solid var(--border);
}

/* The words come in through slots, so their rules are `:slotted`. */
.token-connect__help :slotted(p),
.token-connect__meta,
.token-connect__status :slotted(.token-connect__meta) {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.45;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.token-connect__help :slotted(strong) {
  color: var(--text-1);
}

/* Its own row, a full 44px target: on a phone this is the step people tap. */
.token-connect__link {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--accent);
  font-size: var(--text-size-lg);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.token-connect__status {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.token-connect__status :slotted(.token-connect__connected) {
  margin: 0;
  font-size: var(--text-size-title);
  color: var(--text-1);
  overflow-wrap: anywhere;
}

.token-connect__error,
:slotted(.token-connect__warning),
.token-connect__note {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.token-connect__error {
  color: var(--danger);
}

:slotted(.token-connect__warning) {
  color: var(--warn);
}

.token-connect__note {
  color: var(--text-2);
}

.token-connect__actions {
  display: flex;
  gap: var(--space-4);
  justify-content: flex-end;
}

.token-connect__actions--wrap {
  flex-wrap: wrap;
}

/* Disconnect sits apart at the start of the row, as a quiet danger text button. */
.token-connect__actions .token-connect__remove {
  margin-right: auto;
  border-color: transparent;
  background: transparent;
}

@media (max-width: 640px) {
  /* Phone: the two main buttons share the row; full width is the thumb's. */
  .token-connect__actions > :not(.token-connect__remove) {
    flex: 1;
  }
}
</style>
