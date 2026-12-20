<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A multi-line text field (`TODO/ui-185`): `TextInput`'s look for a `<textarea>`, so a chosen style reaches both. It carries the
 * `.text-input` class the six styles restyle, plus `.text-area` for what only a text area needs. `v-model` is the string;
 * `rows`, `maxlength`, `placeholder`, `spellcheck`, `readonly`, `data-testid` and the listeners pass through to the element.
 * Leave `modelValue` out for an uncontrolled or `:value`-bound field, as `TextInput` does.
 *
 * Like `TextInput`, the ref is the component and exposes `focus()`, `select()`, `value` and `el`. The text is 16px so iOS
 * does not zoom on focus.
 */
import { computed, ref } from 'vue'

import './fieldInvalid.css'

const props = defineProps({
  /** The text. Omit it for a field bound with `:value`. */
  modelValue: { type: String, default: undefined },
  /** The monospace face, for a formula or a link. */
  mono: { type: Boolean, default: false },
  /** No drag handle: for a box that sits in a row or is only read. */
  fixed: { type: Boolean, default: false },
  /** Marks the field invalid: sets `aria-invalid`, which `fieldInvalid.css` draws from `--field-invalid-border`. */
  invalid: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const el = ref(/** @type {HTMLTextAreaElement | null} */ (null))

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
  <textarea
    ref="el"
    class="text-input text-area"
    :class="{ 'text-area--mono': mono, 'text-area--fixed': fixed }"
    :aria-invalid="invalid ? 'true' : undefined"
    v-bind="valueAttr"
    @input="emit('update:modelValue', /** @type {HTMLTextAreaElement} */ ($event.target).value)"
  />
</template>

<style scoped>
.text-area {
  box-sizing: border-box;
  width: 100%;
  min-height: var(--tap);
  padding: var(--space-3) var(--space-4h);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  color: var(--text-1);
  font-family: inherit;
  line-height: 1.4;
  resize: vertical;
  /* 16px: iOS Safari zooms the page on focus of anything smaller. Do not restyle this down. */
  font-size: var(--text-size-xl);
}

.text-area:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.text-area--mono {
  font-family: var(--font-mono);
}

.text-area--fixed {
  resize: none;
}
</style>
