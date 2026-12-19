<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **Ask once** (`TODO/io-056`): the question before this browser's first write to, or delete of, a
 * gist or snippet the open project names. It shows the remote copy's **own** title and date, so a
 * received file that claims one of the person's gists is seen for what it is. The publishers ask
 * through `stores/targetConfirm.js`; this only shows and answers. Cancel has the focus.
 */
import { computed, nextTick, ref, watch } from 'vue'

import { useTargetConfirmStore } from '../../stores/targetConfirm.js'
import BaseButton from '../controls/BaseButton.vue'
import BaseDialog from '../layout/BaseDialog.vue'

const store = useTargetConfirmStore()
const question = computed(() => store.pending)

/** The wording of each service and action. */
const WORDS = {
  gist: {
    update: { title: 'Update this gist?', ask: 'Update it with this project?', yes: 'Update' },
    stop: { title: 'Delete this gist?', ask: 'Stop sharing deletes it on GitHub. Delete it?', yes: 'Stop sharing' },
  },
  snippet: {
    update: { title: 'Save over this snippet?', ask: 'Save this project over it?', yes: 'Save' },
    stop: { title: 'Delete this snippet?', ask: 'Delete it on GitLab?', yes: 'Delete snippet' },
  },
}
const words = computed(() => (question.value === null ? null : WORDS[question.value.kind][question.value.action]))

/** `, last updated 3 Dec 2026`, or nothing when the service gave no readable time. */
const updated = computed(() => {
  const at = new Date(question.value?.updatedAt ?? '')
  if (Number.isNaN(at.getTime())) return ''
  return `, last updated ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
})

/** @type {import('vue').Ref<InstanceType<typeof BaseButton> | null>} */
const cancelButton = ref(null)
watch(question, async (now) => {
  if (now === null) return
  await nextTick()
  cancelButton.value?.focus()
})
</script>

<template>
  <BaseDialog
    :open="question !== null"
    testid="write-target-confirm"
    :title="words?.title ?? ''"
    :tone="question?.action === 'stop' ? 'danger' : 'default'"
    escapable
    @escape="store.answer(false)"
    @backdrop="store.answer(false)"
  >
    <p class="write-target__text" data-testid="write-target-text">
      This project says it is your {{ question?.kind }} <strong>{{ question?.title }}</strong>{{ updated }}. {{ words?.ask }}
    </p>
    <div class="write-target__actions">
      <BaseButton ref="cancelButton" size="large" data-testid="write-target-cancel" @click="store.answer(false)">
        Cancel
      </BaseButton>
      <BaseButton
        size="large"
        :variant="question?.action === 'stop' ? 'danger' : 'primary'"
        data-testid="write-target-yes"
        @click="store.answer(true)"
      >
        {{ words?.yes }}
      </BaseButton>
    </div>
  </BaseDialog>
</template>

<style scoped>
.write-target__text {
  margin: 0;
  font-size: var(--text-size-lg);
  line-height: 1.45;
  color: var(--text-2);
  /* The title is untrusted and may be one long word. */
  overflow-wrap: anywhere;
}

.write-target__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  justify-content: flex-end;
}
</style>
