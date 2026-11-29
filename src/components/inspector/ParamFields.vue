<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Inspector's **Parameters** section, split out of `Inspector.vue` by `TODO/ui-052`
 * (the panel was ~1,700 lines, past CLAUDE.md's "extract any panel over ~30 template
 * lines" rule, and this task was adding the most to it).
 *
 * - A primitive's numbers: `ui-029`'s append-path fields, unchanged.
 * - A **composite**'s params (`ui-052`): a catalogue choice — a Pi's Model, a bolt's spec
 *   and fit — is a native `<select>` fed by the registry's `paramOptions`, committed on
 *   `change`; its numbers (a bolt's length, a Pi's clearance) are ordinary fields. Native
 *   on purpose: iOS/iPadOS render it as the system wheel picker, the best touch control
 *   there is, for free.
 * - A change that would break a dependent is **held**: the select shows the new value in
 *   a pending state and the repair dialog (`DependentRepairDialog.vue`, driven through
 *   `stores/repairDialog.js`) decides. Cancel snaps the select back.
 * - While drilled into one part of a composite, the parent's params show read-only with
 *   a one-tap way back up to the whole body — a part has no model of its own to change.
 * - While drilled into one part of a **group** whose record is a native primitive
 *   (`TODO/ui-104`), the part's own fields are editable: a Cube part's Corner radius and
 *   Rounded axis, the same controls a whole Cube has. The edit swaps the part's record in
 *   place (`useParamCommands`' `setPartParam`); a composite or combined part says why not.
 * - A field's schema hints (`TODO/ui-057`, gears) draw − and + steppers, one-tap usual
 *   values and a derived note; fields in the `shaft` group sit under a collapsed
 *   **Shaft & hub** heading, with the nested features (`ShaftFeatureFields.vue`) below them.
 */
import { computed, nextTick, ref, watch } from 'vue'

import NumberField from '../controls/NumberField.vue'
import { useParamCommands } from '../../composables/useParamCommands.js'
import { hasEditableParams, lookupEntry, paramOptions } from '../../core/kernel/registry.js'
import { effectiveUserPart } from '../../core/userPart.js'
import { resolveParams, variablesOf } from '../../core/variables.js'
import { formatMmValue } from '../../core/units.js'
import { meshPartInfo } from '../../io/meshPart.js'
import { useVariableCommands } from '../../composables/useVariableCommands.js'
import { useDocumentStore } from '../../stores/document.js'
import { useModelImportStore } from '../../stores/modelImport.js'
import { useTimelineStore } from '../../stores/timeline.js'
import { useRepairDialogStore } from '../../stores/repairDialog.js'
import { userReason } from '../../core/userReason.js'
import { useSelectionStore } from '../../stores/selection.js'
import { useVariablesUiStore } from '../../stores/variablesUi.js'
import ParamBindButton from './ParamBindButton.vue'
import ParamBindPopover from './ParamBindPopover.vue'
import ParamBoundChip from './ParamBoundChip.vue'
import ShaftFeatureFields from './ShaftFeatureFields.vue'
import SectionHeading from '../display/SectionHeading.vue'

const props = defineProps({
  body: {
    type: /** @type {import('vue').PropType<import('../../core/inspector.js').BodyDescription>} */ (Object),
    required: true,
  },
})

const documentStore = useDocumentStore()
const selection = useSelectionStore()
const repairDialog = useRepairDialogStore()
const paramCommands = useParamCommands()
const variableCommands = useVariableCommands()
const variablesUi = useVariablesUiStore()

/** Plain-language names for the ops whose result has no params of its own. */
const BLOCKING_OP_LABELS = Object.freeze({
  'boolean.union': 'Union',
  'boolean.subtract': 'Subtract',
  'boolean.intersect': 'Intersect',
  'group.assemble': 'Group',
  'group.merge': 'Group',
})

const isSubPart = computed(() => Boolean(props.body.subPart))

/** @returns {import('../../core/paramEdit.js').ParamEditability} */
const editability = computed(() => {
  void documentStore.version
  const part = props.body.subPart
  if (part) return paramCommands.canEditPart(props.body.id, part.partName)
  return paramCommands.canEdit(props.body.id)
})

/** The drilled-into part's name, or `undefined` on a whole body. */
const partName = computed(() => props.body.subPart?.partName)

/**
 * Commit one scalar or choice — a part's own record when drilled into a group's part
 * (`TODO/ui-104`), else the body's.
 *
 * @param {string} key
 * @param {any} value
 * @returns {import('../../composables/useParamCommands.js').ParamResult | void}
 */
function setOne(key, value) {
  if (partName.value !== undefined) return paramCommands.setPartParam(props.body.id, partName.value, key, value)
  return paramCommands.setParam(props.body.id, key, value)
}

const editable = computed(() => editability.value.editable)

/** A part the person saved to the Library (`TODO/ui-055`), not a built-in recipe. */
const isUserPart = computed(() => props.body.op.startsWith('user.'))

/**
 * What the part is when it was imported from a model file (`TODO/io-009`), else `null`. A mesh
 * has no parametric sizes, so the section says that instead of listing nothing.
 */
const meshInfo = computed(() => {
  void documentStore.version
  if (isSubPart.value || !props.body.op.startsWith('user.')) return null
  const part = effectiveUserPart(props.body.op)
  return part === undefined ? null : meshPartInfo(part)
})

/**
 * **Units** for a selected imported mesh (`TODO/ui-107`): an STL states none, and an import no
 * longer has a My parts row to change them on. A 3MF states its units, so it offers none.
 */
const MESH_UNITS = Object.freeze(['mm', 'cm', 'inch'])
const modelImport = useModelImportStore()
const timeline = useTimelineStore()

/** @param {Event} event */
function onMeshUnits(event) {
  const select = /** @type {HTMLSelectElement} */ (event.target)
  modelImport.setUnits(props.body.id, /** @type {'mm' | 'cm' | 'inch'} */ (select.value))
}

/** A group's part whose record is a composite recipe (`TODO/ui-104`): its options live in History. */
const partIsRecipe = computed(() => isSubPart.value && lookupEntry(editability.value.blockedBy ?? '')?.kind === 'composite')

/** A recipe nobody has described yet — the note says why, not "an operation". */
const isRecipePart = computed(() => Boolean(props.body.isRecipe) && !editable.value)

const blockingOpLabel = computed(() => {
  const op = editability.value.blockedBy
  if (!op) return ''
  return /** @type {Record<string, string>} */ (BLOCKING_OP_LABELS)[op] ?? op
})

/** The last rejected value's message — `ui-027`'s kernel-error surface, reused. */
const paramError = ref(/** @type {string | null} */ (null))
/** The field the refusal belongs to (`field.key`), or `''` for the panel-level fallback (TODO/ui-100). */
const errorKey = ref('')
watch(() => props.body.id, () => { paramError.value = null; errorKey.value = '' })

/** The section's root, to find the refusal line once it is painted. */
const root = ref(/** @type {HTMLElement | null} */ (null))

/**
 * TODO/ui-136: bring a new refusal into view above the phone sheet's pinned Delete row. The line
 * sits under the edited field, which can leave it behind the sticky footer after the focus scroll;
 * `scroll-margin-bottom` on `.params__error` is the footer's height, so `nearest` stops short of it.
 */
watch(paramError, async (message) => {
  if (message === null) return
  await nextTick()
  const line = root.value?.querySelector('[data-testid="inspector-param-error"]')
  if (line && typeof line.scrollIntoView === 'function') line.scrollIntoView({ block: 'nearest' })
})

/**
 * Whether `key` is the field the current refusal is about.
 *
 * @param {string} key
 */
function invalidFor(key) {
  return paramError.value !== null && errorKey.value === key
}

/** Whether the refusal has no known field and shows panel-level, under the list. */
const orphanError = computed(() => paramError.value !== null && !props.body.params.some((field) => field.key === errorKey.value))

/**
 * The composite this drilled-into part belongs to, when that composite has params a user
 * could change from its whole-body selection — for the "Select the whole …" note.
 */
const parent = computed(() => {
  void documentStore.version
  const bodyId = selection.subPart?.bodyId
  if (!isSubPart.value || !bodyId) return null
  const record = documentStore.raw.recordOf(bodyId)
  if (!record || !hasEditableParams(record.op)) return null
  const params = record.params ?? {}
  const schema = paramOptions(record.op, params)
  const fields = Object.entries(schema).map(([key, field]) => {
    const value = params[key] ?? (field.kind === 'number' ? field.default : undefined)
    const shown =
      field.kind === 'enum'
        ? field.options.find((option) => Object.is(option.value, value))?.label ?? String(value ?? '')
        : `${formatMmValue(Number(value))} ${field.unit}`.trim()
    return { key, label: field.label, shown }
  })
  const firstEnum = Object.values(schema).find((field) => field.kind === 'enum')
  return { bodyId, name: record.name ?? bodyId, fields, noun: (firstEnum?.label ?? 'parameters').toLowerCase() }
})

// --- sections and gear hints (TODO/ui-057) ----------------------------------------

const shaftOpen = ref(false)
watch(() => props.body.id, () => { shaftOpen.value = false })

/** The ungrouped fields, then the **Shaft & hub** group when the part has one. */
const sections = computed(() => {
  const main = { id: 'main', fields: props.body.params.filter((field) => field.group !== 'shaft') }
  const shaft = props.body.params.filter((field) => field.group === 'shaft')
  return shaft.length === 0 && !props.body.shaft ? [main] : [main, { id: 'shaft', fields: shaft }]
})

/**
 * A schema heading as a test id slug (`TODO/ui-165`: a hinge's Type, Size, Lugs, Hardware).
 *
 * @param {string} heading
 */
const headingSlug = (heading) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** @param {import('../../core/inspector.js').ParamField} field */
const testIdOf = (field) => field.testId ?? `inspector-param-${field.key}`

/**
 * One step of a stepper, held inside the field's range.
 *
 * @param {import('../../core/inspector.js').ParamField} field
 * @param {1 | -1} direction
 */
function step(field, direction) {
  const next = Number(field.value) + direction * (field.step ?? 1)
  if (next < (field.min ?? -Infinity) || next > (field.max ?? Infinity)) return
  commitNumberField(field.key, next)
}

/** @param {Record<string, unknown>} values Several params of the whole part; `undefined` removes one. */
function commitFeature(values) {
  const result = paramCommands.setCompositeParams(props.body.id, values)
  if (result && 'needsRepair' in result) {
    repairDialog.show({ edit: result.edit, breakages: result.breakages, pending: null })
  }
}

/** The selected part's params as it is built now: bindings resolved. */
function currentParams() {
  const raw = documentStore.raw
  const variables = new Map(variablesOf(raw).map((variable) => [variable.name, variable]))
  return resolveParams(raw.recordOf(props.body.id)?.params ?? {}, variables).params
}

// --- variable binding (TODO/ui-059) -----------------------------------------------

/**
 * The slot `bindableParams` offers for a param path, or `undefined` — which is the whole
 * rule for whether a bind control shows. Nothing here decides bindability.
 *
 * @param {string} path
 */
function slotFor(path) {
  if (!editable.value) return undefined
  return props.body.bind?.slots.find((candidate) => candidate.path === path)
}

/** @param {string} path */
function popoverKeyOf(path) {
  return `${props.body.bind?.recordId ?? ''}:${path}`
}

/**
 * Core's reason a field has no bind control, as the row's tooltip — absent when the field
 * simply is not a number, choice or yes/no.
 *
 * @param {string} path
 */
function whyUnbindable(path) {
  if (slotFor(path) !== undefined) return undefined
  return props.body.bind?.reason ?? undefined
}

/**
 * A chip's value text: a choice by its label, a number with its unit.
 *
 * @param {import('../../core/inspector.js').ParamField} field
 * @param {{ value: number } | undefined} [component]
 */
function boundShown(field, component) {
  if (component) return displayValue(component.value, field.unit)
  if (field.kind === 'enum') {
    return field.options?.find((option) => Object.is(option.value, field.value))?.label ?? String(field.value)
  }
  return displayValue(field.value, field.unit)
}

/**
 * The value "New variable from this value…" seeds from, in the slot's own type.
 *
 * @param {import('../../core/inspector.js').ParamField} field
 * @param {number} [index]
 */
function seedValueOf(field, index) {
  if (index !== undefined) return field.components?.[index]?.value ?? 0
  if (slotFor(field.key)?.kind === 'boolean') return field.value === 'true'
  return field.value ?? 0
}

/** @param {string} path */
function onUnbind(path) {
  paramError.value = null
  errorKey.value = path.split('.')[0]
  try {
    variableCommands.unbind(props.body.bind?.recordId ?? '', path)
  } catch (error) {
    paramError.value = error instanceof Error ? error.message : String(error)
  }
}

// --- typed fields (focus snapshot, the Transform section's own pattern) -------------

const editingField = ref('')
const editingSnapshot = ref('')

/**
 * @param {string} key
 * @param {string} display
 */
function fieldValue(key, display) {
  return editingField.value === key ? editingSnapshot.value : display
}

/**
 * @param {Event} event
 * @param {string} key
 */
function onFieldFocus(event, key) {
  editingSnapshot.value = /** @type {HTMLInputElement} */ (event.target).value
  editingField.value = key
}

/** @param {KeyboardEvent} event */
function onFieldEnter(event) {
  /** @type {HTMLInputElement} */ (event.target).blur()
}

/**
 * @param {any} value
 * @param {string} unit
 */
function displayValue(value, unit) {
  if (typeof value !== 'number') return String(value ?? '')
  return unit === 'mm' ? formatMmValue(value) : String(value)
}

/**
 * `text.label`'s string (TODO/render-002) — the only free-text param, so the only
 * `text` field a user may edit; other text fields (a boolean shown as "true") stay
 * read-only.
 *
 * @param {import('../../core/inspector.js').ParamField} field
 */
function isLabelText(field) {
  return field.kind === 'text' && field.key === 'text'
}

/** @param {import('../../core/inspector.js').ParamField} field */
function fieldEditable(field) {
  return (
    editable.value &&
    (field.kind === 'number' || field.kind === 'vector' || field.kind === 'enum' || isLabelText(field))
  )
}

/**
 * Run one edit; a held composite edit opens the repair dialog, a rejection is shown.
 *
 * @param {() => import('../../composables/useParamCommands.js').ParamResult | void} edit
 * @param {import('../../stores/repairDialog.js').PendingField | null} pending
 * @param {string} [key] The edited field's `field.key`, so the refusal shows beside it.
 * @returns {boolean} Whether it was refused.
 */
function runEdit(edit, pending, key = '') {
  paramError.value = null
  errorKey.value = key
  try {
    const result = edit()
    if (result && 'needsRepair' in result) {
      repairDialog.show({ edit: result.edit, breakages: result.breakages, pending })
    }
    return false
  } catch (error) {
    paramError.value = error instanceof Error ? error.message : String(error)
    return true
  }
}

/**
 * A numeric scalar, committed by `NumberField` (`TODO/ui-115`).
 *
 * @param {string} key
 * @param {number} value
 */
function commitNumberField(key, value) {
  if (!editable.value) return
  runEdit(() => setOne(key, value), null, key)
}

/**
 * The label text, the one free-text param: committed on blur.
 *
 * @param {Event} event
 * @param {string} key
 */
function commitTextField(event, key) {
  const raw = /** @type {HTMLInputElement} */ (event.target).value
  editingField.value = ''
  if (!editable.value) return
  // Unlike a number, an empty string is refused loudly rather than ignored, and the
  // field is put back by hand since nothing the binding can see changed.
  if (runEdit(() => setOne(key, raw), null, key)) {
    /** @type {HTMLInputElement} */ (event.target).value = fieldValue(`param-${key}`, raw)
  }
}

/**
 * @param {string} key
 * @param {number} index
 * @param {number} value
 */
function commitParamComponent(key, index, value) {
  if (!editable.value) return
  const part = partName.value
  runEdit(
    () =>
      part === undefined
        ? paramCommands.setParamComponent(props.body.id, key, index, value)
        : paramCommands.setPartParamComponent(props.body.id, part, key, index, value),
    null,
    key,
  )
}

// --- enum selects ---------------------------------------------------------------

/**
 * The option the select shows, as its DOM value: the held value while the repair dialog
 * is open for this field, else the document's own. `String(value)` as the DOM value — a
 * `<select>` only speaks strings — and {@link onEnumChange} maps it back to the option's
 * own typed value, so a Pi's model stays the number `4`, never `"4"`.
 *
 * @param {import('../../core/inspector.js').ParamField} field
 * @returns {string}
 */
function selectedValue(field) {
  const held = pendingFor(field)
  return String(held ? held.value : field.value)
}

/** @param {import('../../core/inspector.js').ParamField} field */
function pendingFor(field) {
  const held = repairDialog.pending
  return repairDialog.open && held && held.bodyId === props.body.id && held.key === field.key ? held : null
}

/**
 * @param {Event} event
 * @param {import('../../core/inspector.js').ParamField} field
 */
function onEnumChange(event, field) {
  const select = /** @type {HTMLSelectElement} */ (event.target)
  const option = (field.options ?? []).find((candidate) => String(candidate.value) === select.value)
  if (!option || !editable.value) return
  const refused = runEdit(() => setOne(field.key, option.value), {
    bodyId: props.body.id,
    key: field.key,
    value: option.value,
  }, field.key)
  // A refusal changed nothing the binding can see, so put the DOM back by hand.
  if (refused) select.value = selectedValue(field)
}
</script>

<template>
  <section
    ref="root"
    class="params"
    data-testid="inspector-params"
    :data-editable="editable ? 'true' : 'false'"
    :data-blocked-by="editability.blockedBy ?? ''"
  >
    <SectionHeading class="params__title">Parameters</SectionHeading>
    <template v-for="section in sections" :key="section.id">
    <button
      v-if="section.id === 'shaft'"
      type="button"
      class="params__group"
      data-testid="gear-shaft-toggle"
      :aria-expanded="shaftOpen"
      @click="shaftOpen = !shaftOpen"
    >
      <span aria-hidden="true">{{ shaftOpen ? '▾' : '▸' }}</span> Shaft &amp; hub
    </button>
    <dl v-if="section.id !== 'shaft' || shaftOpen" class="params__fields">
      <template v-for="(field, index) in section.fields" :key="field.key">
        <dt
          v-if="field.heading && field.heading !== section.fields[index - 1]?.heading"
          class="params__heading"
          :data-testid="`inspector-heading-${headingSlug(field.heading)}`"
        >
          {{ field.heading }}
        </dt>
        <template v-if="field.kind === 'vector'">
          <dt class="params__label" :title="whyUnbindable(`${field.key}.0`)">
            {{ field.label }}<span v-if="field.unit" class="params__unit"> ({{ field.unit }})</span>
          </dt>
          <dd class="params__value params__value--vector">
            <template v-for="(component, index) in field.components" :key="component.label">
              <ParamBoundChip
                v-if="component.bound"
                :id="`${field.key}-${component.label.toLowerCase()}`"
                :name="component.bound.name"
                :problem="component.bound.problem"
                :shown="boundShown(field, component)"
                :note="variableCommands.variesNoteOf(body.bind?.recordId ?? '', `${field.key}.${index}`)"
                @edit="variablesUi.reveal(component.bound.name)"
                @unbind="onUnbind(`${field.key}.${index}`)"
              />
              <label v-else class="params__component">
                <span class="params__component-label">{{ component.label }}</span>
                <NumberField
                  class="params__input"
                  :class="{ 'params__input--editable': fieldEditable(field), 'params__input--invalid': invalidFor(field.key) }"
                  :unit="field.unit === 'mm' ? 'mm' : ''"
                  :readonly="!fieldEditable(field)"
                  :invalid="invalidFor(field.key)"
                  :data-testid="`inspector-param-${field.key}-${component.label.toLowerCase()}`"
                  :aria-label="`${field.label} ${component.label}${field.unit === 'mm' ? ' in millimetres' : ''}`"
                  :model-value="component.value"
                  @update:model-value="commitParamComponent(field.key, index, $event)"
                />
              </label>
            </template>
          </dd>
          <dd v-if="field.components?.some((_c, index) => slotFor(`${field.key}.${index}`))" class="params__bindrow">
            <template v-for="(component, index) in field.components" :key="`b-${component.label}`">
              <ParamBindButton
                v-if="slotFor(`${field.key}.${index}`) && !component.bound"
                :id="`${field.key}-${component.label.toLowerCase()}`"
                :label="`${field.label} ${component.label}`"
                :popover-key="popoverKeyOf(`${field.key}.${index}`)"
                :axis="component.label"
              />
              <!-- TODO/ui-128 #3: an axis with no button (already bound, or unbindable) keeps its
                   column, so the Y and Z buttons stay under their own inputs. -->
              <span v-else class="params__bindgap" aria-hidden="true" />
            </template>
          </dd>
          <template v-for="(component, index) in field.components" :key="`p-${component.label}`">
            <dd v-if="variablesUi.popoverKey === popoverKeyOf(`${field.key}.${index}`) && slotFor(`${field.key}.${index}`)" class="params__popover">
              <ParamBindPopover
                :record-id="body.bind?.recordId ?? ''"
                :path="`${field.key}.${index}`"
                :bind-slot="/** @type {any} */ (slotFor(`${field.key}.${index}`))"
                :label="`${field.label} ${component.label}`"
                :value="component.value"
                :unit="field.unit"
              />
            </dd>
          </template>
        </template>

        <template v-else-if="field.kind === 'enum'">
          <dt class="params__label" :title="whyUnbindable(field.key)">
            <label :for="`param-select-${field.key}`">{{ field.label }}</label>
          </dt>
          <dd class="params__value">
            <ParamBoundChip
              v-if="field.bound"
              :id="field.key"
              :name="field.bound.name"
              :problem="field.bound.problem"
              :shown="boundShown(field)"
              :note="variableCommands.variesNoteOf(body.bind?.recordId ?? '', field.key)"
              @edit="variablesUi.reveal(/** @type {any} */ (field.bound).name)"
              @unbind="onUnbind(field.key)"
            />
            <select
              v-else
              :id="`param-select-${field.key}`"
              class="params__select"
              :class="{ 'params__select--pending': pendingFor(field), 'params__select--invalid': invalidFor(field.key) }"
              :disabled="!fieldEditable(field)"
              :data-testid="testIdOf(field)"
              :aria-invalid="invalidFor(field.key) ? 'true' : undefined"
              :data-pending="pendingFor(field) ? 'true' : 'false'"
              :value="selectedValue(field)"
              @change="onEnumChange($event, field)"
            >
              <option v-for="option in field.options" :key="String(option.value)" :value="String(option.value)">
                {{ option.label }}
              </option>
            </select>
            <ParamBindButton
              v-if="slotFor(field.key) && !field.bound"
              :id="field.key"
              :label="field.label"
              :popover-key="popoverKeyOf(field.key)"
            />
          </dd>
          <dd v-if="variablesUi.popoverKey === popoverKeyOf(field.key) && slotFor(field.key)" class="params__popover">
            <ParamBindPopover
              :record-id="body.bind?.recordId ?? ''"
              :path="field.key"
              :bind-slot="/** @type {any} */ (slotFor(field.key))"
              :label="field.label"
              :value="seedValueOf(field)"
            />
          </dd>
        </template>

        <template v-else>
          <dt class="params__label" :title="whyUnbindable(field.key)">{{ field.label }}</dt>
          <dd class="params__value">
            <ParamBoundChip
              v-if="field.bound"
              :id="field.key"
              :name="field.bound.name"
              :problem="field.bound.problem"
              :shown="boundShown(field)"
              :note="variableCommands.variesNoteOf(body.bind?.recordId ?? '', field.key)"
              @edit="variablesUi.reveal(/** @type {any} */ (field.bound).name)"
              @unbind="onUnbind(field.key)"
            />
            <template v-else>
              <input
                v-if="field.kind === 'text'"
                class="params__input"
                :class="{ 'params__input--editable': fieldEditable(field), 'params__input--invalid': invalidFor(field.key) }"
                type="text"
                :readonly="!fieldEditable(field)"
                :data-testid="testIdOf(field)"
                :aria-invalid="invalidFor(field.key) ? 'true' : undefined"
                :aria-label="`${field.label}`"
                :value="fieldValue(`param-${field.key}`, displayValue(field.value, field.unit))"
                @focus="onFieldFocus($event, `param-${field.key}`)"
                @blur="commitTextField($event, field.key)"
                @keydown.enter.prevent="onFieldEnter"
              />
              <button
                v-if="field.kind === 'number' && field.stepper"
                type="button"
                class="params__step"
                :data-testid="`${testIdOf(field)}-decrease`"
                :aria-label="`Decrease ${field.label}`"
                :disabled="!fieldEditable(field) || Number(field.value) <= (field.min ?? -Infinity)"
                @click="step(field, -1)"
              >
                −
              </button>
              <NumberField
                v-if="field.kind !== 'text'"
                class="params__input"
                :class="{
                  'params__input--editable': fieldEditable(field),
                  'params__input--invalid': invalidFor(field.key),
                  'params__input--tall': field.testId,
                }"
                :unit="field.unit === 'mm' ? 'mm' : ''"
                :integer="field.integer"
                :readonly="!fieldEditable(field)"
                :invalid="invalidFor(field.key)"
                :data-testid="testIdOf(field)"
                :aria-label="`${field.label}${field.unit === 'mm' ? ' in millimetres' : ''}`"
                :model-value="Number(field.value)"
                @update:model-value="commitNumberField(field.key, $event)"
              />
              <button
                v-if="field.kind === 'number' && field.stepper"
                type="button"
                class="params__step"
                :data-testid="`${testIdOf(field)}-increase`"
                :aria-label="`Increase ${field.label}`"
                :disabled="!fieldEditable(field) || Number(field.value) >= (field.max ?? Infinity)"
                @click="step(field, 1)"
              >
                +
              </button>
              <span v-if="field.unit" class="params__unit">{{ field.unit }}</span>
            </template>
            <ParamBindButton
              v-if="slotFor(field.key) && !field.bound"
              :id="field.key"
              :label="field.label"
              :popover-key="popoverKeyOf(field.key)"
            />
          </dd>
          <dd v-if="variablesUi.popoverKey === popoverKeyOf(field.key) && slotFor(field.key)" class="params__popover">
            <ParamBindPopover
              :record-id="body.bind?.recordId ?? ''"
              :path="field.key"
              :bind-slot="/** @type {any} */ (slotFor(field.key))"
              :label="field.label"
              :value="seedValueOf(field)"
              :unit="field.unit"
            />
          </dd>
        </template>
        <dd v-if="field.note" class="params__fieldnote" :data-testid="`${testIdOf(field)}-note`">{{ field.note }}</dd>
        <dd v-if="field.quickPicks && fieldEditable(field) && !field.bound" class="params__picks">
          <button
            v-for="pick in field.quickPicks"
            :key="pick"
            type="button"
            class="params__pick"
            :data-testid="`${testIdOf(field)}-pick-${pick}`"
            :aria-pressed="field.value === pick"
            :aria-label="`${field.label} ${pick}`"
            @click="commitNumberField(field.key, pick)"
          >
            {{ pick }}{{ field.unit === 'deg' ? '°' : '' }}
          </button>
        </dd>
        <dd v-if="invalidFor(field.key)" class="params__error params__error--field" role="alert" data-testid="inspector-param-error">{{ userReason(paramError) }}</dd>
      </template>
    </dl>
    <ShaftFeatureFields
      v-if="section.id === 'shaft' && shaftOpen && body.shaft"
      :body="body"
      :editable="editable && !isSubPart"
      :commit="commitFeature"
      :current-params="currentParams"
    />
    </template>

    <p v-if="orphanError" class="params__error" role="alert" data-testid="inspector-param-error">{{ userReason(paramError) }}</p>

    <!-- Drilled into one part of a composite: its parent's choices, read-only, and the way
         back up to where they can be changed (TODO/ui-052). -->
    <div v-if="parent" class="params__parent" data-testid="inspector-params-parent">
      <dl class="params__fields">
        <template v-for="field in parent.fields" :key="field.key">
          <dt class="params__label">{{ field.label }}</dt>
          <dd class="params__value">
            <input class="params__input" type="text" readonly :value="field.shown" :data-testid="`inspector-parent-param-${field.key}`" />
          </dd>
        </template>
      </dl>
      <p class="params__note" data-testid="inspector-params-parent-note">
        Select the whole {{ parent.name }} to change its {{ parent.noun }}.
        <button type="button" class="params__link" data-testid="inspector-params-select-parent" @click="selection.stepUp()">
          Select {{ parent.name }}
        </button>
      </p>
    </div>

    <div v-else-if="meshInfo" class="params__mesh">
      <p class="params__note" data-testid="inspector-mesh-note">
        Imported model: {{ meshInfo.name }} ({{ meshInfo.triangleCount.toLocaleString('en-US') }} triangles). A
        mesh is not parametric, so it has no sizes to edit — Size below is a measurement. Move,
        rotate, combine and cut it as usual.<template v-if="!meshInfo.unitsStated"> If the size looks wrong, the file was
        drawn in other units: change Units.</template>
      </p>
      <label v-if="!meshInfo.unitsStated" class="params__mesh-units">
        <span class="params__label">Units</span>
        <select
          class="params__input params__select"
          data-testid="inspector-mesh-units"
          :value="meshInfo.units ?? 'mm'"
          :aria-label="`Units of ${meshInfo.name}`"
          :disabled="timeline.previewing"
          @change="onMeshUnits($event)"
        >
          <option v-for="unit in MESH_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
        <span v-if="!meshInfo.unitsConfirmed" class="params__badge" data-testid="inspector-mesh-assumed">Units assumed: mm</span>
      </label>
    </div>
    <!-- A repeat body (TODO/ui-069): these are its source's parameters, changed on the source. -->
    <p v-else-if="body.repeat && !isSubPart" class="params__note" data-testid="inspector-params-repeat-note">
      These are {{ body.repeat.sourceName }}'s. Change them on {{ body.repeat.sourceName }} (Go to
      {{ body.repeat.sourceName }} above) and every repeat follows.
    </p>
    <!-- A group's part (TODO/ui-104): editable when its own record is a primitive, else why not. -->
    <p v-else-if="isSubPart && editable" class="params__note" data-testid="inspector-params-part-note">
      These are {{ body.subPart?.partName }}'s own sizes. Change one to rebuild just this part
      inside {{ body.subPart?.groupName }} — it keeps its name, colour and Hidden by default, and
      the group's other parts stay where they are.
    </p>
    <p
      v-else-if="isSubPart && editability.blockedBy"
      class="params__note"
      data-testid="inspector-params-part-note"
      :data-blocked-by="editability.blockedBy"
    >
      <template v-if="partIsRecipe">
        {{ body.subPart?.partName }} is a ready-made part, so its options are changed from its row in
        History, not here.
      </template>
      <template v-else>
        {{ body.subPart?.partName }} is a {{ blockingOpLabel || 'combination' }} of other shapes, so it
        has no parameters of its own to change here.
      </template>
    </p>
    <p v-else-if="!editable && !isSubPart" class="params__note" data-testid="inspector-params-note">
      <template v-if="isRecipePart">
        These are catalogue values for a ready-made part whose options aren't described yet, so
        they can't be changed here. Move, rotate and delete all work as usual.
      </template>
      <template v-else-if="editability.blockedBy === 'group.merge'">
        This group merged other shapes' parts, so it has no parameters of its own. A built-in
        shape's options, such as a Raspberry Pi's Model, are in that shape's row in History.
      </template>
      <template v-else>
        This shape is a {{ blockingOpLabel || 'combination' }} of other shapes, so it has no
        parameters of its own. Select one of the shapes it was built from to change its size.
      </template>
    </p>
    <p
      v-else-if="editable && body.isRecipe && isUserPart"
      class="params__note"
      data-testid="inspector-params-recipe-note"
    >
      These sizes were exposed when the part was saved. Change one to rebuild this part in place — it
      keeps its position, rotation and colours, and its parts keep their names.
    </p>
    <p v-else-if="editable && body.isRecipe" class="params__note" data-testid="inspector-params-recipe-note">
      Pick another option to rebuild this part in place — it keeps its position, rotation and
      colours. If something depends on a part the new option doesn't have, you'll be asked what to do.
    </p>
  </section>
</template>

<style scoped>
.params {
  margin-top: 10px;
  padding-top: var(--space-4);
  border-top: 1px solid var(--border);
}


.params__fields {
  display: grid;
  gap: var(--space-3) var(--space-4);
  margin: 0;
}

.params__heading {
  margin-top: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--border);
  font-size: var(--text-size-xs);
  font-weight: var(--weight-medium);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-3);
}

.params__heading:first-child {
  margin-top: 0;
  padding-top: 0;
  border-top: none;
}

.params__label {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.params__value {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin: 0 0 2px;
}

.params__value--vector {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
}

.params__component {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.params__component-label {
  font-family: var(--font-mono);
  font-size: var(--text-size-2xs);
  color: var(--text-3);
}

.params__input {
  width: 100%;
  min-width: 0;
  min-height: 34px;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font-family: var(--font-mono);
  font-size: var(--text-size-sm);
}

.params__input:read-only {
  color: var(--text-2);
  cursor: default;
}

.params__input--editable {
  border-color: var(--border-strong);
  color: var(--text-1);
}

.params__input--invalid,
.params__select--invalid {
  border-color: var(--danger);
  outline: 1px solid var(--danger);
}

.params__input--editable:focus-visible,
.params__select:focus-visible,
.params__link:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

/* A native select: the iOS wheel picker on touch, 44px so it is a real tap target, and
   16px text so iOS Safari does not zoom the page on focus. WebKit ignores `min-height` on
   a natively drawn select (it measured 23px), so the height is explicit (TODO/ui-101). */
.params__select {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  height: 44px;
  min-height: 44px;
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-size-xl);
}

.params__select:disabled {
  color: var(--text-2);
  opacity: 0.8;
}

/* Held while the repair dialog decides — visibly not yet the body's value. */
.params__select--pending {
  border-style: dashed;
  border-color: var(--warn);
}

.params__bindrow {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
  margin: 0 0 2px;
}

.params__popover {
  margin: 0 0 4px;
}

.params__unit {
  font-family: var(--font-mono);
  font-size: var(--text-size-xs);
  color: var(--text-3);
}

.params__mesh-units {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-4h);
  margin-top: 8px;
}

.params__mesh-units .params__select {
  width: auto;
  min-width: 96px;
}

.params__badge {
  padding: var(--space-1) var(--space-4);
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  color: var(--text-2);
  font-size: var(--text-size-xs);
}

.params__note {
  margin: 10px 0 0;
  font-size: var(--text-size-xs);
  line-height: 1.45;
  color: var(--text-3);
}

.params__input--tall {
  height: var(--tap);
  font-size: var(--text-size-xl);
}

.params__step,
.params__pick {
  flex: none;
  min-width: var(--tap);
  min-height: var(--tap);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font: inherit;
  cursor: pointer;
}

.params__step:disabled {
  color: var(--text-3);
  cursor: default;
}

.params__picks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: 0 0 2px;
}

.params__pick[aria-pressed='true'] {
  border-color: var(--accent);
  color: var(--accent);
}

.params__fieldnote {
  margin: 0 0 2px;
  font-family: var(--font-mono);
  font-size: var(--text-size-xs);
  color: var(--text-3);
}

.params__group {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: var(--tap);
  margin-top: var(--space-3);
  padding: 0;
  border: none;
  background: none;
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-size-sm);
  cursor: pointer;
}

.params__step:focus-visible,
.params__pick:focus-visible,
.params__group:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.params__link {
  min-height: 44px;
  padding: 0 var(--space-2);
  border: none;
  background: none;
  color: var(--accent);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.params__error--field {
  margin: 0 0 2px;
  border-color: var(--danger);
}

.params__error {
  /* The pinned Delete row's height (TODO/ui-136), so scrolling a refusal into view clears it. */
  scroll-margin-bottom: 96px;
  margin: 8px 0 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font-size: var(--text-size-xs);
  line-height: 1.4;
}
</style>
