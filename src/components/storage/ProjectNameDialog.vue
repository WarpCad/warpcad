<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The name sheet (`TODO/io-014`): what to call a project file in the native app's Documents
 * folder, asked by **Save** when the project has no file yet and by **Save As…**.
 *
 * - **Precondition**: running in the native app (`persistence.fileCapabilities.mode === 'native-app'`)
 *   and `fileMenu.nameRequest` set.
 * - **Trigger**: File ▾ → Save (no file yet) or Save As…, or Ctrl/Cmd+S.
 * - **Feedback**: the sheet closes and the chip reads `Saved to <name>.warpcad · 14:05`. A name
 *   already taken by another project stays in the sheet with the reason (`file-name-error`).
 *
 * A bottom sheet at phone width, lifted by the keyboard (`BaseDialog`'s `sheet`). Names only; the
 * write is `fileMenu.saveNamed`.
 */
import { nextTick, ref, watch } from 'vue'

import { useFileMenuStore } from '../../stores/fileMenu.js'
import BaseButton from '../controls/BaseButton.vue'
import BaseDialog from '../layout/BaseDialog.vue'
import TextInput from '../controls/TextInput.vue'
import FieldLabel from '../controls/FieldLabel.vue'
import ErrorLine from '../display/ErrorLine.vue'

const menu = useFileMenuStore()

const name = ref('')
const field = ref(/** @type {{ focus(): void, select(): void } | null} */ (null))

watch(
  () => menu.nameRequest,
  async (request) => {
    if (request === null) return
    name.value = request.name
    await nextTick()
    field.value?.select()
  },
  { immediate: true },
)

function submit() {
  void menu.saveNamed(name.value)
}
</script>

<template>
  <BaseDialog
    :open="menu.nameRequest !== null"
    sheet
    testid="file-name-dialog"
    :title="menu.nameRequest?.saveAs ? 'Save As' : 'Save'"
    help-topic="native-files"
    @backdrop="menu.cancelNamed()"
  >
    <form class="file-name__form" novalidate @submit.prevent="submit()">
      <FieldLabel class="file-name__field">
        Name
        <TextInput
          ref="field"
          v-model="name"
          class="file-name__input"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          maxlength="120"
          data-testid="file-name-input"
        />
      </FieldLabel>
      <p class="file-name__note">Saved in WarpCad's folder, which the Files app shows as On My iPhone › WarpCad.</p>
      <ErrorLine v-if="menu.nameError" class="file-name__error" data-testid="file-name-error" :text="menu.nameError" />
      <div class="file-name__actions">
        <BaseButton data-testid="file-name-cancel" @click="menu.cancelNamed()">Cancel</BaseButton>
        <BaseButton type="submit" variant="primary" data-testid="file-name-save" :disabled="menu.nameBusy || name.trim() === ''">
          Save
        </BaseButton>
      </div>
    </form>
  </BaseDialog>
</template>

<style scoped>
.file-name__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4h);
}

.file-name__input {
  width: 100%;
}

.file-name__note {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.file-name__error {
  font-size: var(--text-size-md);
  line-height: 1.4;
}

.file-name__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  justify-content: flex-end;
}
</style>
