<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **Open link…** (`TODO/ui-191`): one field for a WarpCad link someone sent.
 *
 * - **Precondition**: none; `fileMenu.openLinkOpen`.
 * - **Trigger**: File ▾ → Open link….
 * - **Feedback**: the Shared view's opening screen, then the project; a refusal line in the dialog (`open-link-error`)
 *   for what cannot be read.
 *
 * **Paste** is there only where the browser can read the clipboard. A refused read says so and leaves the field to
 * paste into. Full width at phone size (`BaseDialog`). What the link means is `stores/fileMenu.js`'s
 * `submitOpenLink`; nothing here navigates to it.
 */
import { nextTick, ref, watch } from 'vue'

import { useFileMenuStore } from '../../stores/fileMenu.js'
import BaseButton from '../controls/BaseButton.vue'
import BaseDialog from '../layout/BaseDialog.vue'
import TextInput from '../controls/TextInput.vue'
import FieldLabel from '../controls/FieldLabel.vue'
import ErrorLine from '../display/ErrorLine.vue'

const menu = useFileMenuStore()

const text = ref('')
/** The clipboard could not be read. */
const pasteFailed = ref('')
const field = ref(/** @type {{ focus(): void } | null} */ (null))
const canPaste = typeof navigator.clipboard?.readText === 'function'

watch(
  () => menu.openLinkOpen,
  async (open) => {
    if (!open) return
    text.value = ''
    pasteFailed.value = ''
    await nextTick()
    field.value?.focus()
  },
  { immediate: true },
)

watch(text, () => {
  pasteFailed.value = ''
  menu.clearOpenLinkError()
})

async function paste() {
  try {
    text.value = (await navigator.clipboard.readText()).trim()
  } catch {
    pasteFailed.value = "Couldn't read the clipboard. Paste into the field instead."
    field.value?.focus()
  }
}

function submit() {
  if (text.value.trim() !== '') void menu.submitOpenLink(text.value)
}
</script>

<template>
  <BaseDialog
    :open="menu.openLinkOpen"
    testid="open-link-dialog"
    title="Open link"
    help-topic="open-link"
    @backdrop="menu.closeOpenLink()"
  >
    <form class="open-link__form" novalidate @submit.prevent="submit()">
      <FieldLabel class="open-link__field">
        WarpCad link
        <TextInput
          ref="field"
          v-model="text"
          class="open-link__input"
          type="text"
          mono
          inputmode="url"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder="https://app.warpcad.com/#/…"
          data-testid="open-link-input"
        />
      </FieldLabel>
      <ErrorLine v-if="menu.openLinkError || pasteFailed" class="open-link__error" data-testid="open-link-error" :text="menu.openLinkError || pasteFailed" />
      <div class="open-link__actions">
        <BaseButton v-if="canPaste" class="open-link__paste" data-testid="open-link-paste" @click="paste()">Paste</BaseButton>
        <BaseButton data-testid="open-link-cancel" @click="menu.closeOpenLink()">Cancel</BaseButton>
        <BaseButton type="submit" variant="primary" data-testid="open-link-submit" :disabled="menu.openLinkBusy || text.trim() === ''">
          Open
        </BaseButton>
      </div>
    </form>
  </BaseDialog>
</template>

<style scoped>
.open-link__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4h);
}

.open-link__input {
  width: 100%;
}

.open-link__error {
  font-size: var(--text-size-md);
  line-height: 1.4;
}

.open-link__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  justify-content: flex-end;
}

.open-link__paste {
  margin-right: auto;
}
</style>
