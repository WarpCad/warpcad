<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A native `<select>` styled like `TextInput.vue` (`TODO/ui-115`). Native on purpose: iOS shows a
 * wheel with `<optgroup>` headings, which the Split sheet's joint list relies on. Options go in the
 * default slot; `v-model` is the selected value.
 */
import './fieldInvalid.css'

defineProps({
  /** Marks the field invalid: sets `aria-invalid`, which `fieldInvalid.css` draws from `--field-invalid-border`. */
  invalid: { type: Boolean, default: false },
  /** The selected value. An option bound with `:value="4"` reports the number `4`, not the text. */
  modelValue: { type: [String, Number, Boolean, Object], default: '' },
  /** The compact 32 px variant for a row that lists many selects (the Library rows). */
  dense: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

/**
 * Report the chosen option's own value: Vue keeps a bound `:value` on the option as `_value`, so a typed
 * value (a Pi's model, the number `4`) is not flattened to the text a native select reports.
 * @param {Event} event
 */
function onChange(event) {
  const select = /** @type {HTMLSelectElement} */ (event.target)
  const option = /** @type {(HTMLOptionElement & { _value?: unknown }) | undefined} */ (select.selectedOptions?.[0])
  emit('update:modelValue', option && '_value' in option ? option._value : select.value)
}
</script>

<template>
  <select
    class="select-input"
    :class="{ 'select-input--dense': dense }"
    :aria-invalid="invalid ? 'true' : undefined"
    :value="modelValue"
    @change="onChange"
  >
    <slot />
  </select>
</template>

<style scoped>
.select-input {
  box-sizing: border-box;
  /* WebKit's native select ignores min-height (it measured ~30px), so a dropdown's target is explicit too. */
  height: var(--tap);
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

/* A list box (a `size` above 1) grows with its rows instead. */
.select-input[size]:not([size='1']) {
  height: auto;
}

.select-input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

/* A setting reached deliberately beside a primary tap target: 32px, 14px text. */
.select-input--dense {
  height: 32px;
  min-height: 32px;
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-size-sm);
}
</style>
