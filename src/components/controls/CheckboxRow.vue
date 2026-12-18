<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A tick box or a radio with its words, as one tap-sized row (`TODO/ui-185`): the `<label>` plus `<input>` pair about thirty
 * places wrote by hand. The default slot is the text.
 *
 * - `type` is `checkbox` (default) or `radio`.
 * - `v-model` works as on a native input: a boolean for one box, an array with a `value` for a group, the chosen `value` for
 *   radios. Leave it out and drive the box with `:checked` and `@change` instead, as several rows do.
 * - `class` and `style` land on the row (the `<label>`); every other attribute (`data-testid`, `disabled`, `name`, `value`,
 *   `role="switch"`, `@change`) lands on the `<input>`, so a spec that finds the box by its test id still ticks it.
 * - `compact` is the tighter row for a popover list.
 * - `row-attrs` is for what belongs on the row itself: a `data-testid` on the label, a `title`.
 */
import { computed, getCurrentInstance, useAttrs } from 'vue'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  modelValue: { type: [Boolean, String, Number, Array], default: undefined },
  type: { type: String, default: 'checkbox' },
  /** Attributes for the `<label>` row, such as `{ 'data-testid': 'x', title: 'y' }`. */
  rowAttrs: { type: Object, default: () => ({}) },
  /** The tighter row a popover list uses: `--tap-compact` tall, a smaller gap. */
  compact: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const attrs = useAttrs()

/** True when the parent used `v-model`, even while the bound value is still `undefined`. */
const controlled = 'onUpdate:modelValue' in (getCurrentInstance()?.vnode.props ?? {})

const inputAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

const model = computed({
  get: () => props.modelValue,
  set: (next) => emit('update:modelValue', next),
})

</script>

<template>
  <label class="checkbox-row" :class="[attrs.class, { 'checkbox-row--compact': compact }]" :style="/** @type {any} */ (attrs.style)" v-bind="rowAttrs">
    <input v-if="controlled" v-model="model" class="checkbox-row__input" :type="type" v-bind="inputAttrs" />
    <input v-else class="checkbox-row__input" :type="type" v-bind="inputAttrs" />
    <slot />
  </label>
</template>

<style scoped>
.checkbox-row {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  min-height: var(--tap);
  cursor: pointer;
}

/* The words take the size and colour of where the row sits; a caller sets them on its own class. */
.checkbox-row--compact {
  gap: var(--space-3);
  min-height: var(--tap-compact);
}

.checkbox-row__input {
  flex: none;
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--accent);
}

.checkbox-row__input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.checkbox-row__input:disabled {
  cursor: default;
}
</style>
