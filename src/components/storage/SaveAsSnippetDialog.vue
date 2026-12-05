<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **File ▾ → Save as snippet…** — the dialog behind the first save to a GitLab snippet
 * (`TODO/io-045`), and the reason when **Save to snippet** is refused. Layout only: what happens is
 * `stores/snippetMenu.js`'s `save()`, which calls `stores/snippetPublish.js`; every failure's wording
 * is `snippetMessages.js`'s. The pattern is `SaveAsGistDialog.vue`'s.
 *
 * - **No token** (`connect`): **Connect GitLab for snippets** (`save-snippet-connect`), which opens
 *   `SnippetConnectDialog.vue` over this one; once connected the form shows here.
 * - **The first save** (`create`): **Name** (`save-snippet-name`) and **Public** (`save-snippet-public`,
 *   unticked: private is the default). The note under it (`save-snippet-disclosure`) says what each
 *   means: a private snippet has no share link; GitLab lists public snippets for anyone to browse.
 * - **Save to snippet refused** (`update`): the reason and **Save to snippet** again.
 *
 * A bottom sheet at 390px, a dialog from 641px. 16px inputs, 44px targets.
 */
import { computed, ref, watch } from 'vue'

import { PRIVATE_SNIPPET_NOTE, PUBLIC_SNIPPET_NOTE } from '../../core/snippetMessages.js'
import { useSnippetMenuStore } from '../../stores/snippetMenu.js'
import DescriptionHint from '../layout/DescriptionHint.vue'
import BaseDialog from '../layout/BaseDialog.vue'
import BaseButton from '../controls/BaseButton.vue'

const menu = useSnippetMenuStore()

const name = ref('')
const makePublic = ref(false)

const title = computed(() => (menu.saveStep === 'update' ? 'Save to snippet' : 'Save as snippet'))
const note = computed(() => (makePublic.value ? PUBLIC_SNIPPET_NOTE : PRIVATE_SNIPPET_NOTE))

watch(
  () => menu.saveOpen,
  (open) => {
    if (!open) return
    name.value = menu.defaultName
    makePublic.value = false
  },
  { immediate: true },
)

function submit() {
  if (menu.busy) return
  void menu.save({ name: name.value, public: makePublic.value })
}
</script>

<template>
  <BaseDialog :open="menu.saveOpen" sheet testid="save-snippet-dialog" :title="title" help-topic="snippet" @backdrop="menu.closeSave()">
    <template v-if="menu.saveStep === 'connect'">
      <p class="save-snippet__note">Connect GitLab for snippets first. The token is kept in this browser only.</p>
      <div class="save-snippet__actions">
        <BaseButton data-testid="save-snippet-cancel" @click="menu.closeSave()">Cancel</BaseButton>
        <BaseButton variant="primary" data-testid="save-snippet-connect" @click="menu.openConnect()">
          Connect GitLab for snippets
        </BaseButton>
      </div>
    </template>

    <form v-else class="save-snippet__form" novalidate @submit.prevent="submit()">
      <template v-if="menu.saveStep === 'create'">
        <label class="save-snippet__field">
          Name
          <input v-model="name" class="save-snippet__input" type="text" autocomplete="off" maxlength="200" data-testid="save-snippet-name" />
        </label>
        <label class="save-snippet__check">
          <input v-model="makePublic" type="checkbox" data-testid="save-snippet-public" :disabled="menu.busy" />
          Public
        </label>
        <p class="save-snippet__note" data-testid="save-snippet-disclosure">{{ note }}</p>
      </template>
      <DescriptionHint @edit="menu.closeSave()" />
      <p v-if="menu.busy" class="save-snippet__note" role="status" data-testid="save-snippet-busy">Saving to GitLab…</p>
      <p v-if="menu.saveError" class="save-snippet__error" role="alert" data-testid="save-snippet-error">{{ menu.saveError }}</p>
      <div class="save-snippet__actions">
        <BaseButton data-testid="save-snippet-cancel" @click="menu.closeSave()">Cancel</BaseButton>
        <BaseButton variant="primary" type="submit" data-testid="save-snippet-submit" :disabled="menu.busy">
          {{ menu.saveStep === 'update' ? 'Save to snippet' : 'Save' }}
        </BaseButton>
      </div>
    </form>
  </BaseDialog>
</template>

<style scoped>
.save-snippet__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4h);
}

.save-snippet__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.save-snippet__input {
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

.save-snippet__check {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  min-height: var(--tap);
  font-size: var(--text-size-lg);
  color: var(--text-1);
  cursor: pointer;
}

.save-snippet__check input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--accent);
}

.save-snippet__note,
.save-snippet__error {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.save-snippet__error {
  color: var(--danger);
}

.save-snippet__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  justify-content: flex-end;
}
</style>
