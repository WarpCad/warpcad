<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Inspector's **Variables** section (`TODO/ui-059`): create, edit, rename and delete the
 * project's named values. It belongs to the project, not to a body, so it works with an empty
 * selection and is mounted in every Inspector state.
 *
 * Changing a value commits in one Undo step and states its blast radius ("piModel 4 → 5 — 3
 * parameters on 2 parts changed"); a value that would break a dependent is held and handed to
 * the repair dialog `ui-052` already has. Deleting a variable something reads opens the usage
 * dialog — there is no plain destructive delete. Every refusal shows core's reason verbatim.
 *
 * Formulas (`TODO/FIND-core-078`): **+ → Formula** creates one (one Undo step). When a part a
 * formula measures changes — a field edit on another body, or Undo — the same blast-radius line
 * says which formula moved and what that reached: *overhang 40 mm → 60 mm — 1 parameter on 1
 * part changed*. A change the panel made itself announces its own line instead.
 */
import { computed, ref, watch } from 'vue'

import { VariableInUseError, useVariableCommands } from '../../composables/useVariableCommands.js'
import { useDocumentStore } from '../../stores/document.js'
import { useRepairDialogStore } from '../../stores/repairDialog.js'
import { useVariablesUiStore } from '../../stores/variablesUi.js'
import VariableAddForm from './VariableAddForm.vue'
import VariableRow from './VariableRow.vue'
import VariableUsageDialog from './VariableUsageDialog.vue'

const documentStore = useDocumentStore()
const repairDialog = useRepairDialogStore()
const ui = useVariablesUiStore()
const commands = useVariableCommands()

const adding = ref(false)
const error = ref('')
/** @type {import('vue').Ref<{ name: string, consumers: import('../../core/variables.js').VariableConsumer[], error: string } | null>} */
const usage = ref(null)

const rows = computed(() => {
  void documentStore.version
  return commands.list()
})

/** @param {() => void} action @returns {boolean} Whether it went through. */
function attempt(action) {
  error.value = ''
  try {
    action()
    return true
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : String(failure)
    return false
  }
}

/** @param {Record<string, any>} definition */
function onAdd(definition) {
  const { kind, ...rest } = definition
  const action = kind === 'formula' ? () => commands.defineFormula(/** @type {any} */ (rest)) : () => commands.define(/** @type {any} */ (definition))
  if (attempt(action)) adding.value = false
}

// A formula's value moved because something it measures did (TODO/FIND-core-078).
let formulaValues = commands.formulaValues()
watch(
  () => documentStore.version,
  (version) => {
    const before = formulaValues
    formulaValues = commands.formulaValues()
    if (ui.announcementVersion === version) return
    const lines = commands.formulaChanges(before)
    if (lines.length > 0) ui.announce(lines.join('; '), version)
  },
)

/** @param {string} name @param {number | boolean | string} value */
function onSet(name, value) {
  attempt(() => {
    const result = commands.set(name, value)
    if ('needsRepair' in result) repairDialog.show({ edit: result.edit, breakages: result.breakages })
  })
}

/** @param {string} name @param {{ min?: number | null, max?: number | null }} patch */
function onRange(name, patch) {
  attempt(() => commands.setRange(name, patch))
}

/**
 * @param {string} name
 * @param {{ label?: string, description?: string }} patch
 * @param {(text: string) => void} fail Shows core's refusal under the editor that sent it.
 * @param {() => void} done
 */
function onDescribe(name, patch, fail, done) {
  try {
    commands.describe(name, patch)
    done()
  } catch (failure) {
    fail(failure instanceof Error ? failure.message : String(failure))
  }
}

/** @param {string} name */
function onRemove(name) {
  error.value = ''
  try {
    commands.remove(name)
  } catch (failure) {
    if (failure instanceof VariableInUseError) usage.value = { name, consumers: failure.consumers, error: '' }
    else error.value = failure instanceof Error ? failure.message : String(failure)
  }
}

function onKeep() {
  const open = usage.value
  if (!open) return
  try {
    commands.remove(open.name, { keepValues: true })
    usage.value = null
  } catch (failure) {
    open.error = failure instanceof Error ? failure.message : String(failure)
  }
}
</script>

<template>
  <section class="variables" data-testid="inspector-variables" :data-open="ui.open ? 'true' : 'false'">
    <div class="variables__bar">
      <button type="button" class="variables__toggle" :aria-expanded="ui.open" data-testid="variables-header" @click="ui.open = !ui.open">
        Variables <span class="variables__count">({{ rows.length }})</span>
      </button>
      <button type="button" class="variables__add" aria-label="Add variable" data-testid="variable-add" @click="adding = !adding; ui.open = true">+</button>
    </div>
    <template v-if="ui.open">
      <VariableAddForm v-if="adding" @submit="onAdd" @cancel="adding = false" />
      <p v-if="ui.announcement && ui.announcementVersion === documentStore.version" class="variables__note" role="status" data-testid="variable-announcement">{{ ui.announcement }}</p>
      <p v-if="error" class="variables__error" role="alert" data-testid="variable-error">{{ error }}</p>
      <ul class="variables__list">
        <VariableRow v-for="row in rows" :key="row.variable.name" :row="row" @set="onSet" @range="onRange" @rename="(from, to) => attempt(() => commands.rename(from, to))" @describe="onDescribe" @remove="onRemove" />
      </ul>
      <p v-if="rows.length === 0 && !adding" class="variables__empty" data-testid="variables-empty">
        No variables yet. Tap + to add one, or bind a field from the Parameters list.
      </p>
    </template>
    <VariableUsageDialog v-if="usage" :name="usage.name" :consumers="usage.consumers" :error="usage.error" @keep="onKeep" @cancel="usage = null" />
  </section>
</template>

<style scoped>
.variables {
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin-top: 6px;
}

.variables__bar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  border-bottom: 1px solid var(--border);
}

.variables__toggle {
  flex: 1;
  min-height: var(--tap);
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-3);
  font: inherit;
  font-size: var(--text-size-xs);
  font-weight: var(--weight-bold);
  letter-spacing: 0.05em;
  text-align: left;
  text-transform: uppercase;
  cursor: pointer;
  touch-action: manipulation;
}

.variables__count {
  font-weight: var(--weight-regular);
  letter-spacing: 0;
}

.variables__add {
  min-width: var(--tap);
  min-height: var(--tap);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-size-display);
  cursor: pointer;
  touch-action: manipulation;
}

.variables__toggle:focus-visible,
.variables__add:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.variables__list {
  margin: 0;
  padding: 0;
}

.variables__note,
.variables__empty {
  margin: 6px 0 0;
  font-size: var(--text-size-sm);
  line-height: 1.45;
  color: var(--text-2);
}

.variables__error {
  margin: 6px 0 0;
  font-size: var(--text-size-sm);
  color: var(--danger);
}
</style>
