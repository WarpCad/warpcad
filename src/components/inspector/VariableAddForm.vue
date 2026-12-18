<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **+** form of the Variables section (`TODO/ui-059`): a name, a kind, an initial value
 * and, for a choice, its options as a comma-separated list. It only parses what was typed;
 * core's `defineVariable` judges the name, kind, range and options, and its reason is what
 * the panel shows.
 *
 * **Formula** (`TODO/FIND-core-078`) swaps the value for a formula box with **Insert…** and a
 * preview line; **Create** stays disabled while the preview shows an error (or the box is
 * empty). It submits `{ kind: 'formula', name, formula, unit }`, which the panel hands to
 * `defineFormula`. The preview writes nothing.
 */
import { computed, ref } from 'vue'

import { useVariableCommands } from '../../composables/useVariableCommands.js'
import { formulaPreviewLine, parseOptionList } from '../../composables/variableEntry.js'
import NumberField from '../controls/NumberField.vue'
import FormulaEditor from './FormulaEditor.vue'
import BaseButton from '../controls/BaseButton.vue'

const emit = defineEmits(['submit', 'cancel'])

const commands = useVariableCommands()

const name = ref('')
const kind = ref(/** @type {'number' | 'boolean' | 'enum' | 'formula'} */ ('number'))
const value = ref(0)
const unit = ref('mm')
const flag = ref(false)
const options = ref('')
const formula = ref('')
const description = ref('')
const describing = ref(false)

const preview = computed(() => formulaPreviewLine(commands.previewFormula(formula.value), unit.value))
const blocked = computed(() => kind.value === 'formula' && !preview.value.ok)

function submit() {
  if (blocked.value) return
  if (kind.value === 'formula') {
    /** @type {Record<string, any>} */
    const definition = { kind: 'formula', name: name.value.trim(), formula: formula.value }
    if (unit.value !== '') definition.unit = unit.value
    if (description.value.trim() !== '') definition.description = description.value.trim()
    emit('submit', definition)
    return
  }
  /** @type {Record<string, any>} */
  const definition = { name: name.value.trim(), kind: kind.value }
  if (kind.value === 'number') {
    definition.value = value.value
    if (unit.value !== '') definition.unit = unit.value
  } else if (kind.value === 'boolean') {
    definition.value = flag.value
  } else {
    const list = parseOptionList(options.value)
    definition.options = list
    definition.value = list[0]?.value
  }
  if (description.value.trim() !== '') definition.description = description.value.trim()
  emit('submit', definition)
}
</script>

<template>
  <form class="vadd" data-testid="variable-add-form" @submit.prevent="submit">
    <label class="vadd__field">Name
      <input v-model="name" class="vadd__input" type="text" autocapitalize="off" autocomplete="off" spellcheck="false" data-testid="variable-add-name" />
    </label>
    <label class="vadd__field">Kind
      <select v-model="kind" class="vadd__input" data-testid="variable-add-kind">
        <option value="number">Number</option>
        <option value="boolean">Yes / no</option>
        <option value="enum">Choice</option>
        <option value="formula">Formula</option>
      </select>
    </label>
    <div v-if="kind === 'formula'" class="vadd__field">Formula
      <FormulaEditor v-model="formula" :preview="preview" label="Formula" @enter="submit" />
    </div>
    <label v-if="kind === 'number'" class="vadd__field">Value
      <NumberField v-model="value" class="vadd__input" :unit="unit === 'mm' || unit === 'deg' ? unit : ''" live data-testid="variable-add-value" />
    </label>
    <label v-if="kind === 'number' || kind === 'formula'" class="vadd__field">Unit
      <select v-model="unit" class="vadd__input" data-testid="variable-add-unit">
        <option value="mm">mm</option>
        <option value="deg">deg</option>
        <option value="">none</option>
      </select>
    </label>
    <button v-if="!describing && description === ''" type="button" class="vadd__link" data-testid="variable-add-describe" @click="describing = true">Add a description</button>
    <label v-else class="vadd__field">Description (optional)
      <textarea v-model="description" class="vadd__input vadd__text" rows="2" maxlength="500" placeholder="Why this value" data-testid="variable-add-description" />
    </label>
    <label v-if="kind === 'boolean'" class="vadd__check"><input v-model="flag" type="checkbox" data-testid="variable-add-flag" /> Starts as yes</label>
    <label v-if="kind === 'enum'" class="vadd__field">Choices, comma separated
      <input v-model="options" class="vadd__input" type="text" autocapitalize="off" placeholder="4, 5" data-testid="variable-add-options" />
    </label>
    <div class="vadd__actions">
      <BaseButton type="submit" variant="primary" narrow :disabled="blocked" data-testid="variable-add-create">{{ kind === 'formula' ? 'Create' : 'Add variable' }}</BaseButton>
      <BaseButton narrow data-testid="variable-add-cancel" @click="emit('cancel')">Cancel</BaseButton>
    </div>
  </form>
</template>

<style scoped>
.vadd {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4) 0;
}

.vadd__field,
.vadd__check {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.vadd__check {
  flex-direction: row;
  align-items: center;
  min-height: var(--tap);
}

.vadd__input {
  min-height: var(--tap);
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-size-xl);
}

.vadd__link {
  align-self: flex-start;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  font-size: var(--text-size-sm);
  text-decoration: underline;
  cursor: pointer;
}

.vadd__text {
  font-family: inherit;
  font-size: var(--text-size-md);
  resize: vertical;
}

.vadd__actions {
  display: flex;
  gap: var(--space-3);
}

.vadd__input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}
</style>
