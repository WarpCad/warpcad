<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A slider (`TODO/ui-185`): the pill track and tap-tall thumb the Opacity row drew by hand, now the one look for every range
 * input so a chosen style's `--accent`, `--border-strong` and `--surface-2` reach all of them.
 *
 * `min`, `max`, `step`, `disabled`, `aria-label`, `data-testid` and the `@input` / `@change` listeners pass through to the
 * `<input>`. `v-model` is the number; leave it out and bind `:value` with an `@input` handler instead. The track keeps vertical
 * page scrolling (`touch-action: pan-y`), so dragging the thumb sideways moves the value and dragging up or down scrolls.
 */
import { computed } from 'vue'

const props = defineProps({
  /** The value. Omit it for a field bound with `:value`. */
  modelValue: { type: Number, default: undefined },
})

const emit = defineEmits(['update:modelValue'])

const valueAttr = computed(() => (props.modelValue === undefined ? {} : { value: props.modelValue }))
</script>

<template>
  <input
    class="range-input"
    type="range"
    v-bind="valueAttr"
    @input="emit('update:modelValue', Number(/** @type {HTMLInputElement} */ ($event.target).value))"
  />
</template>

<style scoped>
.range-input {
  appearance: none;
  width: 100%;
  height: var(--tap);
  margin: 0;
  background: transparent;
  cursor: pointer;
  touch-action: pan-y;
}

.range-input::-webkit-slider-runnable-track {
  height: var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--surface-2);
}

.range-input::-moz-range-track {
  height: var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--surface-2);
}

.range-input::-webkit-slider-thumb {
  appearance: none;
  width: var(--space-8);
  height: var(--tap);
  margin-top: calc((var(--space-4) - var(--tap)) / 2 - 1px);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--accent);
}

.range-input::-moz-range-thumb {
  width: var(--space-8);
  height: var(--tap);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--accent);
}

.range-input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.range-input:disabled {
  cursor: default;
  opacity: var(--opacity-disabled);
}
</style>
