<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A single-line text field (`TODO/ui-115`, adopted app-wide by `TODO/ui-185`): the rule every dialog repeated, once.
 * `v-model` is the string. `data-testid`, `placeholder`, `autocomplete`, `readonly`, `maxlength`, `inputmode` and the
 * rest pass straight through to the `<input>`, and so do `@keydown`, `@focus` and `@change`.
 *
 * **Uncontrolled mode.** Leave `modelValue` out and the component never sets or stores the text: the browser owns it.
 * That is how the token and key fields work on purpose, so a secret never enters a ref. Read it through the template
 * ref (`field.value.value`) at the moment of use, and clear it by assigning `''`.
 *
 * The ref is the component, not the element, so it exposes what callers did with the element: `focus()`, `select()`,
 * `value` (read and write) and `el`, the `<input>` itself (for `event.target === field.value.el`).
 *
 * The text is 16px on purpose. iOS Safari zooms the whole page when a field smaller than that gets
 * focus, so shrinking it in a restyle breaks the phone layout. Keep it. `dense` is the one exception, for the
 * read-only values the Inspector lists, which are never focused for typing.
 */
import { computed, ref } from 'vue'

import './fieldInvalid.css'

const props = defineProps({
  /** The text. Omit it for an uncontrolled field. */
  modelValue: { type: String, default: undefined },
  type: { type: String, default: 'text' },
  /** The monospace face, for a name, a formula or a link. */
  mono: { type: Boolean, default: false },
  /** The compact 34 px, 14 px variant for a read-only value in a list. */
  dense: { type: Boolean, default: false },
  /** Marks the field invalid: sets `aria-invalid`, which `fieldInvalid.css` draws from `--field-invalid-border`. */
  invalid: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const el = ref(/** @type {HTMLInputElement | null} */ (null))

const valueAttr = computed(() => (props.modelValue === undefined ? {} : { value: props.modelValue }))

defineExpose({
  el,
  focus: () => el.value?.focus(),
  select: () => el.value?.select(),
  get value() {
    return el.value?.value ?? ''
  },
  set value(next) {
    if (el.value) el.value.value = next
  },
})
</script>

<template>
  <input
    ref="el"
    class="text-input"
    :class="{ 'text-input--mono': mono, 'text-input--dense': dense }"
    :type="type"
    :aria-invalid="invalid ? 'true' : undefined"
    v-bind="valueAttr"
    @input="emit('update:modelValue', /** @type {HTMLInputElement} */ ($event.target).value)"
  />
</template>

<style scoped>
.text-input {
  box-sizing: border-box;
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  color: var(--text-1);
  font-family: inherit;
  /* 16px: iOS Safari zooms the page on focus of anything smaller. Do not restyle this down. */
  font-size: var(--text-size-xl);
}

.text-input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.text-input--mono {
  font-family: var(--font-mono);
}

/* A read-only value in a list, never typed into: 34px and 14px text. */
.text-input--dense {
  min-height: 34px;
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-size-sm);
}
</style>
