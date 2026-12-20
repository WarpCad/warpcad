<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The one line under a field or an action that says what went wrong (`TODO/ui-197`). It announces itself, words a
 * kernel message for a person, and carries the tone colour, so no caller writes any of the three again. A boxed
 * message is `BaseBanner layout="box"` instead.
 *
 * - **`text`** the message, run through `userReason`; an unknown message is shown as it is.
 * - **`tone`** `danger` (the default) or `warn`.
 * - **`role`** `alert` by default. Pass `status` for a note, or `''` for a line that is read with its field
 *   (`aria-describedby`, using `id`) or that is there from the start.
 * - Every other attribute (`data-testid`, `class`, `hidden`) falls through to the `<p>`. The base style has no
 *   weight (`:where`), so a caller's class sets its own margin, size and grid placement.
 */
import { computed } from 'vue'

import { userReason } from '../../core/userReason.js'

const props = defineProps({
  text: { type: String, required: true },
  /** `danger | warn` */
  tone: { type: String, default: 'danger', validator: (/** @type {string} */ v) => ['danger', 'warn'].includes(v) },
  role: { type: String, default: 'alert' },
  /** For the field's `aria-describedby`. */
  id: { type: String, default: undefined },
})

const sentence = computed(() => userReason(props.text))
</script>

<template>
  <p :id="id" class="error-line" :class="`error-line--${tone}`" :role="role || undefined">{{ sentence }}</p>
</template>

<style scoped>
:where(.error-line) {
  margin: 0;
  font-size: var(--text-size-sm);
  color: var(--danger);
  overflow-wrap: anywhere;
}

:where(.error-line--warn) {
  color: var(--warn);
}
</style>
