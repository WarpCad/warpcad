<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * A gear's **Shaft & hub** features (`TODO/ui-057` over `TODO/core-048`): the bore's fit and
 * angle, and one switch per feature with that feature's own fields under it. What a gear
 * takes, what each field holds and what a switch writes are all `core/gear/features.js`'s;
 * this component lays them out and sends whole values back. The recipe judges them, and a
 * refusal is shown under the feature it came from.
 */
import { ref, watch } from 'vue'

import NumberField from '../controls/NumberField.vue'
import { featureDefault } from '../../core/gear/features.js'
import { userReason } from '../../core/userReason.js'
import SelectInput from '../controls/SelectInput.vue'

const props = defineProps({
  /** The selected gear, with `shaft` set. */
  body: {
    type: /** @type {import('vue').PropType<import('../../core/inspector.js').BodyDescription>} */ (Object),
    required: true,
  },
  editable: { type: Boolean, default: false },
  /** Commit params of the whole gear; `undefined` removes one. Throws a refusal. */
  commit: {
    type: /** @type {import('vue').PropType<(values: Record<string, unknown>) => void>} */ (Function),
    required: true,
  },
  /** The record's current params, bindings resolved: what a switch's first value is read from. */
  currentParams: {
    type: /** @type {import('vue').PropType<() => Record<string, any>>} */ (Function),
    required: true,
  },
})

const error = ref('')
/** The feature (or `boreFit`) the refusal came from. */
const errorKey = ref('')
watch(() => props.body.id, () => { error.value = '' })

/**
 * @param {string} key
 * @param {() => Record<string, unknown>} values
 * @returns {boolean} Whether it was refused.
 */
function run(key, values) {
  error.value = ''
  errorKey.value = key
  try {
    props.commit(values())
    return false
  } catch (refusal) {
    error.value = refusal instanceof Error ? refusal.message : String(refusal)
    return true
  }
}

/** @param {Event} event @param {import('../../core/gear/features.js').ShaftFeature} feature */
function onToggle(event, feature) {
  const box = /** @type {HTMLInputElement} */ (event.target)
  const on = box.checked
  const refused = run(feature.key, () => ({
    [feature.key]: on ? featureDefault(props.body.op, props.currentParams(), feature.key) : undefined,
  }))
  // A refusal changed nothing the binding can see, so put the box back by hand.
  if (refused) box.checked = !on
}

/**
 * @param {import('../../core/gear/features.js').ShaftFeature} feature
 * @param {string} key `''` when the feature is the value itself.
 * @param {unknown} value
 */
function setField(feature, key, value) {
  return run(feature.key, () => ({
    [feature.key]: key === '' ? value : { .../** @type {object} */ (props.currentParams()[feature.key]), [key]: value },
  }))
}

/**
 * @param {Event} event
 * @param {import('../../core/gear/features.js').ShaftFeature} feature
 * @param {import('../../core/gear/features.js').ShaftField} field
 */
function onChoice(event, feature, field) {
  const select = /** @type {HTMLSelectElement} */ (event.target)
  const option = field.options?.find((candidate) => String(candidate.value) === select.value)
  if (!option) return
  if (setField(feature, field.key, option.value)) select.value = String(field.value)
}

/** @param {Event} event */
function onBoreFit(event) {
  const select = /** @type {HTMLSelectElement} */ (event.target)
  const previous = props.body.shaft?.boreFit ?? ''
  if (run('boreFit', () => ({ boreFit: select.value || undefined }))) select.value = previous
}

/** @param {string} feature @param {string} field */
const testIdOf = (feature, field) => `gear-${feature}${field === '' ? '' : `-${field}`}`
</script>

<template>
  <div v-if="body.shaft" class="shaft" data-testid="gear-shaft-features">
    <div class="shaft__row">
      <label class="shaft__label" for="gear-bore-fit">Bore fit</label>
      <SelectInput
        id="gear-bore-fit"
        class="shaft__select"
        data-testid="gear-boreFit"
        :disabled="!editable"
        :value="body.shaft.boreFit"
        @change="onBoreFit"
      >
        <option value="">As drawn</option>
        <option value="close">Close</option>
        <option value="loose">Loose</option>
      </SelectInput>
    </div>
    <p v-if="error && errorKey === 'boreFit'" class="shaft__error" role="alert" data-testid="gear-shaft-error">{{ userReason(error) }}</p>
    <div class="shaft__row">
      <span class="shaft__label">Bore angle (deg)</span>
      <NumberField
        class="shaft__input"
        data-testid="gear-boreAngleDeg"
        aria-label="Bore angle in degrees"
        :readonly="!editable"
        :model-value="body.shaft.boreAngleDeg"
        @update:model-value="run('boreAngleDeg', () => ({ boreAngleDeg: $event }))"
      />
    </div>
    <p v-if="error && errorKey === 'boreAngleDeg'" class="shaft__error" role="alert" data-testid="gear-shaft-error">{{ userReason(error) }}</p>

    <fieldset v-for="feature in body.shaft.features" :key="feature.key" class="shaft__feature">
      <label class="shaft__switch">
        <input
          type="checkbox"
          :data-testid="`gear-${feature.key}-on`"
          :checked="feature.on"
          :disabled="!editable"
          @change="onToggle($event, feature)"
        />
        {{ feature.label }}
      </label>
      <div v-for="field in feature.fields" :key="field.key" class="shaft__row">
        <span class="shaft__label">{{ field.label }}<template v-if="field.unit"> ({{ field.unit }})</template></span>
        <SelectInput
          v-if="field.kind === 'choice'"
          class="shaft__select"
          :data-testid="testIdOf(feature.key, field.key)"
          :aria-label="field.label"
          :disabled="!editable"
          :value="String(field.value)"
          @change="onChoice($event, feature, field)"
        >
          <option v-for="option in field.options" :key="String(option.value)" :value="String(option.value)">
            {{ option.label }}
          </option>
        </SelectInput>
        <NumberField
          v-else
          class="shaft__input"
          :data-testid="testIdOf(feature.key, field.key)"
          :aria-label="`${field.label}${field.unit === 'mm' ? ' in millimetres' : ''}`"
          :unit="field.unit === 'mm' ? 'mm' : ''"
          :readonly="!editable"
          :model-value="Number(field.value)"
          @update:model-value="setField(feature, field.key, $event)"
        />
      </div>
      <p v-if="error && errorKey === feature.key" class="shaft__error" role="alert" data-testid="gear-shaft-error">{{ userReason(error) }}</p>
    </fieldset>
  </div>
</template>

<style scoped>
.shaft {
  display: grid;
  gap: var(--space-3);
  margin-top: var(--space-3);
}

.shaft__feature {
  display: grid;
  gap: var(--space-3);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
}

.shaft__row {
  display: grid;
  gap: var(--space-2);
}

.shaft__label {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.shaft__switch {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  min-height: var(--tap);
  font-size: var(--text-size-sm);
  color: var(--text-1);
  cursor: pointer;
}

.shaft__switch input {
  width: 20px;
  height: 20px;
  accent-color: var(--accent);
}

.shaft__select {
  width: 100%;
  min-width: 0;
}

/* 44px and 16px text: a real tap target that iOS Safari does not zoom on focus. */
.shaft__input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: var(--tap);
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-size-xl);
}

.shaft__input:focus-visible,
.shaft__switch input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.shaft__error {
  scroll-margin-bottom: 96px;
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--danger);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font-size: var(--text-size-xs);
  line-height: 1.4;
}
</style>
