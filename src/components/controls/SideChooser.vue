<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A choice of one side of a part (`TODO/ui-208`): −X, +X, −Y, +Y, −Z, +Z, as six tap-sized buttons in a
 * 3 × 2 grid (a column per axis, the minus above the plus), each edged with its axis colour from the view
 * cube's tokens (`--axis-x`, `--axis-y`, `--axis-z`). With `axes` it offers the three whole axes (X, Y, Z)
 * in a row instead.
 *
 * It is a `role="radiogroup"` with a roving tabindex, like `SegmentedToggle.vue`: Tab enters once, on the
 * chosen button, and the arrow keys move the choice and the focus together. Each button is a `role="radio"`
 * with `aria-checked`, a `data-value` (`-x`, `+x`, `x`, ...) and, when `testid` is set, a `data-testid` of
 * `<testid>-minus-x`, `<testid>-plus-x` or `<testid>-x`. The value is a side or axis name, never a
 * coordinate: `core/analysis/sidePoint.js` turns it into a point.
 *
 * With `multiple` (`TODO/ui-210`, Keep solid) any number of sides may be pressed: a `role="group"` of
 * `role="checkbox"` buttons, each its own Tab stop, and the value is an array in the chooser's order.
 */
import { computed, ref } from 'vue'

const props = defineProps({
  /** The chosen side (`-x` ... `+z`), or axis (`x`, `y`, `z`) with `axes`; `''` for none yet. An array of sides with `multiple`. */
  modelValue: { type: /** @type {import('vue').PropType<string | string[]>} */ ([String, Array]), default: '' },
  /** Offer the three axes instead of the six sides. */
  axes: { type: Boolean, default: false },
  /** Let several sides be pressed at once. */
  multiple: { type: Boolean, default: false },
  /** The accessible name of the group. */
  label: { type: String, default: undefined },
  /** Prefix for each button's `data-testid`. */
  testid: { type: String, default: undefined },
})

const emit = defineEmits(['update:modelValue'])

const SIDES = ['-x', '+x', '-y', '+y', '-z', '+z']
const AXES = ['x', 'y', 'z']
const buttons = ref(/** @type {HTMLButtonElement[]} */ ([]))

const options = computed(() =>
  (props.axes ? AXES : SIDES).map((value) => ({
    value,
    axis: value.slice(-1),
    label: value.replace('-', '\u2212').toUpperCase(),
    name: value.length === 1 ? `${value.toUpperCase()} axis` : `${value[0] === '-' ? 'Minus' : 'Plus'} ${value[1].toUpperCase()}`,
    id: value.length === 1 ? value : `${value[0] === '-' ? 'minus' : 'plus'}-${value[1]}`,
  })),
)

/** The button that takes the Tab stop: the chosen one, else the first. */
const tabStop = computed(() => (options.value.some((o) => o.value === props.modelValue) ? props.modelValue : options.value[0]?.value))

/** @param {string} value */
const isChosen = (value) => (Array.isArray(props.modelValue) ? props.modelValue.includes(value) : props.modelValue === value)

/** @param {string} value */
function press(value) {
  if (!props.multiple) {
    emit('update:modelValue', value)
    return
  }
  emit(
    'update:modelValue',
    options.value.map((option) => option.value).filter((side) => (side === value ? !isChosen(side) : isChosen(side))),
  )
}

/** @param {KeyboardEvent} event @param {number} index */
function onKeydown(event, index) {
  if (props.multiple) return
  const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
  const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
  if (!forward && !back) return
  event.preventDefault()
  const n = options.value.length
  const next = (index + (forward ? 1 : -1) + n) % n
  emit('update:modelValue', options.value[next].value)
  buttons.value[next]?.focus()
}
</script>

<template>
  <div class="side-chooser" :class="{ 'side-chooser--axes': axes }" :role="multiple ? 'group' : 'radiogroup'" :aria-label="label">
    <button
      v-for="(option, index) in options"
      :key="option.value"
      ref="buttons"
      type="button"
      :role="multiple ? 'checkbox' : 'radio'"
      class="side-chooser__option"
      :class="`side-chooser__option--${option.axis}`"
      :aria-checked="isChosen(option.value) ? 'true' : 'false'"
      :aria-label="option.name"
      :tabindex="multiple || option.value === tabStop ? 0 : -1"
      :data-value="option.value"
      :data-testid="testid ? `${testid}-${option.id}` : undefined"
      @click="press(option.value)"
      @keydown="onKeydown($event, index)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.side-chooser {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(2, auto);
  grid-auto-flow: column;
  gap: var(--space-2);
}

.side-chooser--axes {
  grid-template-rows: auto;
  grid-auto-flow: row;
}

.side-chooser__option {
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-top-width: 4px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font-family: inherit;
  font-size: var(--text-size-md);
  cursor: pointer;
  touch-action: manipulation;
}

.side-chooser__option--x {
  border-top-color: var(--axis-x);
}

.side-chooser__option--y {
  border-top-color: var(--axis-y);
}

.side-chooser__option--z {
  border-top-color: var(--axis-z);
}

.side-chooser__option[aria-checked='true'] {
  border-color: var(--accent);
  border-top-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}
</style>
