<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * One row of the History list, and — when it is the selected row — its action
 * bar and inline edit form (`TODO/ui-032`, §§14-18).
 *
 * **Why the actions live on the selected row rather than on every row.** §16
 * decided it and gives the reason: at 390px, five icons beside every row put a
 * destructive-looking control next to every tap target and invite accidental
 * toggles while scrolling. Revealing them on the selected row costs one extra
 * tap and removes that entirely. It is also what keeps a row a legal 44px tap
 * target instead of a strip of 20px ones.
 *
 * **Why the edit form is inline and not a popover.** §15 puts it "inside the
 * selected timeline row; not the Inspector" — the Inspector edits the *current*
 * state of a selected body (`ui-029`), this edits a *past record*. Same fields,
 * different target, and putting them in visibly different places is what stops
 * the two being confused. At phone width it scrolls with the sheet, which a
 * popover pinned to a row would not.
 *
 * **Enablement is never guessed.** Every disabled button here carries the real
 * reason from `useTimelineCommands` — §17's static `canMove`, §15's
 * `stepParamEditability`, §18's inactive-row rule — rather than a local
 * heuristic. CLAUDE.md's Interaction Model is explicit that a control is
 * disabled until its preconditions are actually met, and an honest *reason* is
 * what makes a disabled control teach instead of frustrate.
 *
 * **Design intent (`TODO/ai-003`).** A row whose step carries intent (why an AI or MCP
 * client made it) shows a small note icon — a separate 44px button beside the row, so
 * expanding never selects. Expanding shows the intent and the origin chip under the row; it
 * is not always-visible text, which keeps the phone sheet short. The intent is untrusted
 * (it comes from whatever file was opened), so it is rendered with `{{ }}` text
 * interpolation only, never `v-html`.
 */
import { computed, nextTick, ref, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import IconButton from '../controls/IconButton.vue'
import NumberField from '../controls/NumberField.vue'
import BaseChip from '../display/BaseChip.vue'
import { useSketchEditorCommands } from '../../composables/useSketchEditorCommands.js'
import { useTimelineCommands } from '../../composables/useTimelineCommands.js'
import { originChipText } from '../../core/origin.js'
import { userReason } from '../../core/userReason.js'
import { useTimelineStore } from '../../stores/timeline.js'
import CheckboxRow from '../controls/CheckboxRow.vue'
import SelectInput from '../controls/SelectInput.vue'
import TextInput from '../controls/TextInput.vue'

const props = defineProps({
  row: {
    type: /** @type {import('vue').PropType<import('../../stores/timeline.js').TimelineRowView>} */ (
      Object
    ),
    required: true,
  },
  selected: { type: Boolean, default: false },
  /**
   * True when a body the user has selected in the 3D view is one this row
   * touches. §13's single passive link between the two selections: "a subtle
   * tint, without selecting or scrolling anything."
   */
  related: { type: Boolean, default: false },
})

const emit = defineEmits(['select'])

const timeline = useTimelineStore()
const commands = useTimelineCommands()
const sketchCommands = useSketchEditorCommands()

/** @type {import('vue').Ref<HTMLElement | null>} */
const rootEl = ref(null)

const editing = ref(false)
/** `TODO/ai-003`: whether this row's intent is expanded. Per row, not persisted. */
const intentOpen = ref(false)
const intentId = computed(() => `timeline-intent-${props.row.step}`)
// A closed list, never the file's own words (`src/core/origin.js`, `TODO/ai-009`).
const originLabel = computed(() => originChipText(props.row.origin))
/** @type {import('vue').Ref<Record<string, any>>} */
const draft = ref({})

const editVerdict = computed(() => commands.editability(props.row.id))
const fields = computed(() => commands.fieldsFor(props.row.id))
const upVerdict = computed(() => commands.canMove(props.row.id, -1))
const downVerdict = computed(() => commands.canMove(props.row.id, 1))

/** A sketch's params are outlines, which a form cannot show, so its **Edit** opens the sketch editor instead. */
const opensSketchEditor = computed(() => sketchCommands.canEdit(props.row.id).editable)

/**
 * The editor has nowhere to say where the sketch is, so the row offers its Position boxes by their own button
 * (`TODO/FIND-ui-219`): a sketch that a Subtract has used is on no body to drag or to select.
 */
const positionOffered = computed(
  () => opensSketchEditor.value && fields.value.some((field) => field.key === 'center'),
)

/**
 * §18: a rollback target must be **active** and **not the last row** — there
 * would be no tail to deactivate otherwise.
 */
const rollbackVerdict = computed(() => {
  if (!props.row.active) {
    return { allowed: false, reason: 'This step is already inactive' }
  }
  if (props.row.step >= timeline.stepCount) {
    return { allowed: false, reason: 'There is nothing after this step to roll back past' }
  }
  return { allowed: true, reason: null }
})

/** The `broken` reason to show: the shadow check's, or the last refusal's. */
const brokenReason = computed(() => {
  // `TODO/ui-129`: the plain sentence; the raw text (record ids and all) stays in the document.
  if (props.row.broken !== null) return userReason(props.row.broken)
  const failing = timeline.error?.broken
  return failing && failing.id === props.row.id ? userReason(failing.reason) : null
})

/**
 * `TODO/ui-146`: a row that is offered **Re-link** is brought into view when it is offered, so
 * the button is on screen even when another row's open action bar has pushed it past the fold
 * of the panel. `nearest` scrolls only as far as needed, and not at all when it already fits.
 */
watch(
  () => props.row.relinkTo !== null,
  (offered) => {
    if (offered) void nextTick(() => rootEl.value?.scrollIntoView?.({ block: 'nearest' }))
  },
  { immediate: true },
)

/**
 * `TODO/ui-155`: selecting a row brings the whole of it (its reason and its action bar) into view
 * in the sheet's list, so on a phone the buttons are not left half under the stacked peek bars.
 * It runs on mount as well (`TODO/ui-164`), for a row that is already selected when History opens.
 */
watch(
  () => props.selected,
  (isSelected) => {
    if (isSelected) void nextTick(() => rootEl.value?.scrollIntoView?.({ block: 'nearest' }))
  },
  // `TODO/ui-164`: a row that mounts already selected (the merge banner's Show selects the row and
  // opens History in the same tick) is brought into view too, not only a row selected afterwards.
  { immediate: true },
)

// Selecting a different row closes any form this one had open, so an abandoned
// edit can never be applied later by a stray Enter.
watch(
  () => props.selected,
  (isSelected) => {
    if (!isSelected) editing.value = false
  }
)

function startEdit() {
  // Once a Subtract has used a sketch, no body on screen offers **Edit sketch**, so this row is the way back to
  // it (`TODO/FIND-ai-086`).
  if (opensSketchEditor.value) {
    timeline.setOpen(false)
    sketchCommands.openEdit(props.row.id)
    return
  }
  openForm()
}

function openForm() {
  /** @type {Record<string, any>} */
  const next = {}
  for (const field of fields.value) {
    next[field.key] = Array.isArray(field.value) ? field.value.slice() : field.value
  }
  draft.value = next
  editing.value = true
  void nextTick(() => {
    const first = /** @type {HTMLElement | null} */ (
      document.querySelector('[data-testid^="timeline-field-"]')
    )
    first?.focus()
  })
}

/**
 * The draft's current value for a vector field, typed.
 *
 * Read through a helper rather than indexed inline in the template: `draft` is
 * a `Record<string, any>` (a record's params genuinely are heterogeneous), and
 * iterating it directly in `v-for` leaves the loop index inferred as
 * `string | number`, which is neither true nor useful.
 *
 * @param {import('../../composables/useTimelineCommands.js').StepField} field
 * @returns {number[]}
 */
function vectorOf(field) {
  const value = draft.value[field.key]
  return Array.isArray(value) ? /** @type {number[]} */ (value) : []
}

/**
 * One component of a vector param.
 *
 * Bound through an explicit handler rather than `v-model` on an array element:
 * a per-axis `v-model` into `draft[key][i]` mutates the array in place, which
 * leaves the original record's array aliased when the edit is then cancelled.
 * Copy-on-write here is what makes Cancel actually cancel.
 *
 * @param {import('../../composables/useTimelineCommands.js').StepField} field
 * @param {number} index
 * @param {number} value
 */
function onVectorInput(field, index, value) {
  const next = (draft.value[field.key] ?? []).slice()
  next[index] = value
  draft.value[field.key] = next
}

function apply() {
  const result = commands.applyEdit(props.row.id, draft.value)
  // §15 on failure: "the form stays open with the value the user typed." The
  // named error is already on the strip via the store, and the chip below.
  if (result.ok) editing.value = false
}

function cancel() {
  editing.value = false
  timeline.clearError()
}
</script>

<template>
  <li ref="rootEl" class="row-wrap" :class="{ 'row-wrap--broken': brokenReason !== null }">
    <div class="row-line">
      <button
        type="button"
        class="row"
        :class="{
          'row--selected': selected,
          'row--suppressed': row.suppressed,
          'row--inactive': !row.active && !brokenReason,
          'row--broken': brokenReason !== null,
          'row--conditioned-off': row.inactiveBy !== null,
          'row--related': related && !selected,
        }"
        :data-testid="`timeline-row-${row.step}`"
        :data-step-id="row.id"
        :data-active="row.active"
        :data-suppressed="row.suppressed"
        :data-conditioned-off="row.inactiveBy !== null"
        :aria-current="selected ? 'true' : undefined"
        @click="emit('select', row.id)"
      >
        <span class="row__step" aria-hidden="true">{{ row.step }}</span>
        <span class="row__text">{{ row.text }}</span>
        <span class="row__chips">
          <BaseChip v-if="row.suppressed" tone="quiet" size="sm" data-testid="chip-suppressed">
            suppressed
          </BaseChip>
          <BaseChip v-if="!row.active && !brokenReason" tone="quiet" size="sm" data-testid="chip-inactive">inactive</BaseChip>
          <!-- A condition (TODO/ui-052): shown whether or not it currently holds, so a row
               that only exists on a Pi 4 says so on a Pi 4 too. While it does not hold the
               row greys like a suppressed one, but carries this chip instead of the
               "suppressed" label, so the two can be told apart. -->
          <BaseChip
            v-if="row.condition"
            class="chip--condition"
            size="sm"
            dashed
            data-testid="timeline-condition-chip"
            :data-holds="row.inactiveBy === null ? 'true' : 'false'"
            :title="row.condition.sentence"
          >
            <span class="chip__ellipsis">{{ row.condition.chip }}</span>
          </BaseChip>
          <BaseChip
            v-if="brokenReason"
            tone="warn"
            size="sm"
            data-testid="chip-broken"
            :title="brokenReason"
          >
            broken
          </BaseChip>
          <!-- §19 point 2: a step someone else added is never hidden — it is in
               History with an origin chip, so the user can see it and can
               Suppress or Edit it like any other step. Absent for local edits,
               which is almost all of them today. -->
          <BaseChip v-if="row.origin !== 'local'" size="sm" data-testid="chip-origin">{{ originLabel }}</BaseChip>
        </span>
      </button>
      <!-- TODO/ui-146 (was data-006's option c, in the actions bar): on the row itself, so a
           phone user sees it without scrolling the roughly 130 px panel. Only on a broken tail
           row that broke because a step inserted while rolled back moved the body it builds
           on. Nothing re-points until this is pressed; a row broken for any other reason
           never shows it. -->
      <BaseButton
        v-if="row.relinkTo !== null"
        class="row__relink"
        variant="primary"
        narrow
        data-testid="timeline-relink"
        title="Point this step at the body’s new position, so it can be built again"
        @click="commands.relinkStep(row.id)"
      >
        Re-link
      </BaseButton>
      <IconButton
        v-if="row.intent !== null"
        class="row__intent-toggle"
        label="Why this step exists"
        data-testid="timeline-intent-toggle"
        :expanded="intentOpen"
        :aria-controls="intentId"
        @click="intentOpen = !intentOpen"
      >
        <svg class="row__intent-icon" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 1.5h7l3 3v10H3z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M5.5 7h5M5.5 9.5h5M5.5 12h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
        </svg>
      </IconButton>
    </div>

    <!-- TODO/ui-220: a row that counts some names ("+ 57 more") lists them all while it is selected,
         in a block that scrolls itself so the row stays inside the panel. Focusable, so the arrow
         keys can scroll it. A `title` would not do: a phone has no hover. -->
    <p
      v-if="selected && row.fullText"
      class="row__all"
      role="group"
      aria-label="Every name in this step"
      tabindex="0"
      data-testid="timeline-all-names"
    >
      {{ row.fullText }}
    </p>

    <div v-if="row.intent !== null && intentOpen" :id="intentId" class="intent" data-testid="timeline-intent">
      <BaseChip class="intent__origin" size="sm" data-testid="timeline-intent-origin">{{ originLabel }}</BaseChip>
      <p class="intent__text">{{ row.intent }}</p>
    </div>

    <!-- The broken chip's reason, printed (`TODO/ui-062`): its `title` is a hover tooltip, and a
         phone has no hover — so on the selected row the reason ("conflicts with step 6 (Move
         Cube 1, by you)") is plain text, read the same way at every width. -->
    <p v-if="selected && brokenReason" class="row__broken-reason" data-testid="timeline-broken-reason">
      {{ brokenReason }}
    </p>

    <div v-if="selected" class="actions" data-testid="timeline-actions">
      <BaseButton
        data-testid="timeline-edit"
        :disabled="!editVerdict.editable || editing"
        :title="editVerdict.reason ?? 'Edit this step’s values'"
        @click="startEdit()"
      >
        Edit
      </BaseButton>
      <BaseButton
        v-if="positionOffered"
        data-testid="timeline-position"
        :disabled="!editVerdict.editable || editing"
        :title="editVerdict.reason ?? 'Move this sketch: change its X, Y and Z'"
        @click="openForm()"
      >
        Position
      </BaseButton>
      <BaseButton
        data-testid="timeline-suppress"
        :aria-pressed="row.suppressed"
        :title="
          row.suppressed
            ? 'Put this step back into the document'
            : 'Take this step out without deleting it'
        "
        @click="commands.setSuppressed(row.id, !row.suppressed)"
      >
        {{ row.suppressed ? 'Unsuppress' : 'Suppress' }}
      </BaseButton>
      <BaseButton
        data-testid="timeline-move-up"
        :disabled="!upVerdict.allowed"
        :title="upVerdict.reason ?? 'Move this step one position earlier'"
        @click="commands.moveStep(row.id, -1)"
      >
        Move up
      </BaseButton>
      <BaseButton
        data-testid="timeline-move-down"
        :disabled="!downVerdict.allowed"
        :title="downVerdict.reason ?? 'Move this step one position later'"
        @click="commands.moveStep(row.id, 1)"
      >
        Move down
      </BaseButton>
      <BaseButton
        data-testid="timeline-rollback"
        :disabled="!rollbackVerdict.allowed"
        :title="rollbackVerdict.reason ?? 'Stop evaluating after this step — nothing is deleted'"
        @click="commands.rollBackTo(row.id)"
      >
        Roll back to here
      </BaseButton>
    </div>

    <form v-if="selected && editing" class="edit" data-testid="timeline-edit-form" @submit.prevent="apply()">
      <label v-for="field in fields" :key="field.key" class="edit__field">
        <span class="edit__label">{{ field.label }}</span>

        <NumberField
          v-if="field.kind === 'number'"
          v-model="draft[field.key]"
          class="edit__input"
          live
          :data-testid="`timeline-field-${field.key}`"
        />

        <span v-else-if="field.kind === 'vector'" class="edit__vector">
          <NumberField
            v-for="(component, index) in vectorOf(field)"
            :key="index"
            class="edit__input edit__input--axis"
            live
            :model-value="component"
            :aria-label="`${field.label} ${field.axes?.[index] ?? index + 1}`"
            :data-testid="`timeline-field-${field.key}-${index}`"
            @update:model-value="onVectorInput(field, index, $event)"
          />
        </span>

        <SelectInput
          v-else-if="field.kind === 'choice'"
          v-model="draft[field.key]"
          class="edit__select"
          :data-testid="`timeline-field-${field.key}`"
        >
          <option v-for="choice in field.choices" :key="choice.value" :value="choice.value">
            {{ choice.label }}
          </option>
        </SelectInput>

        <CheckboxRow v-else-if="field.kind === 'boolean'" v-model="draft[field.key]" :data-testid="`timeline-field-${field.key}`" />

        <TextInput
          v-else
          v-model="draft[field.key]"
          class="edit__input"
          type="text"
          :data-testid="`timeline-field-${field.key}`"
        />
      </label>

      <div class="edit__buttons">
        <BaseButton type="submit" variant="primary" data-testid="timeline-apply">
          Apply
        </BaseButton>
        <BaseButton data-testid="timeline-cancel" @click="cancel()">
          Cancel
        </BaseButton>
      </div>
    </form>
  </li>
</template>

<style scoped>
.row-wrap {
  list-style: none;
  border-bottom: 1px solid var(--border);
}

.row-line {
  display: flex;
  align-items: stretch;
}

.row {
  flex: 1;
  min-width: 0;
  /* §13: rows are ≥44px tall — a list you scroll with a thumb is a list whose
     rows are tap targets. */
  min-height: var(--tap);
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4h);
  border: 0;
  border-left: 3px solid transparent;
  background: transparent;
  color: var(--text-1);
  font-family: inherit;
  font-size: var(--text-size-md);
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}

.row:hover {
  background: var(--surface-2);
}

.row--selected {
  /* §13: "a selected row gets an accent left bar" — deliberately not the 3D
     highlight, because a row selection and a body selection are two different
     selections and must never look like one. */
  border-left-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}

.row-wrap--broken {
  /* TODO/ui-146: the one amber treatment, the same as the Inspector's box for the same
     problem (BaseBanner's warn box), in place of grey-and-red. The tint covers the row, its
     reason and its buttons. */
  background: color-mix(in srgb, var(--warn) 12%, transparent);
}

.row--broken,
.row--broken:hover {
  border-left-color: var(--warn);
  background: transparent;
}

.row__relink {
  align-self: center;
  flex: none;
  margin-right: var(--space-2);
}

.row--related {
  background: color-mix(in srgb, var(--accent) 5%, transparent);
}

.row--suppressed .row__text {
  /* Legible without colour — strike-through plus the chip's own word, per §16's
     phone rule. */
  text-decoration: line-through;
  color: var(--text-3);
}

.row--inactive {
  opacity: 0.55;
}

/* Greyed like a suppressed row, without the strike-through: nothing was switched off by
   hand, the condition simply does not hold right now (TODO/ui-052). */
.row--conditioned-off .row__text {
  color: var(--text-3);
}

.row--conditioned-off {
  opacity: 0.7;
}

.row__step {
  min-width: 18px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  font-size: var(--text-size-xs);
}

.row__text {
  flex: 1;
  min-width: 0;
}

.row__chips {
  display: flex;
  gap: var(--space-2);
  flex-shrink: 0;
}

.chip--condition {
  max-width: 14em;
  min-width: 0;
}

.chip__ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Layout only: the toggle sits beside the row at its own width. The look is `IconButton`'s. */
.row__intent-toggle {
  align-self: stretch;
  height: auto;
}

.row__intent-icon {
  width: 16px;
  height: 16px;
}

.row__all {
  margin: 0 var(--space-4h) var(--space-3) var(--space-5);
  /* Four lines, then it scrolls. */
  max-height: 5.4em;
  overflow-y: auto;
  overscroll-behavior: contain;
  font-size: var(--text-size-sm);
  line-height: 1.35;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

/* The phone's History sheet is short: three lines, so the step's buttons stay in view. */
@media (max-width: 640px) {
  .row__all {
    max-height: 4.05em;
  }
}

.row__broken-reason {
  margin: 0;
  padding: 0 var(--space-4h) var(--space-3) var(--space-5);
  font-size: var(--text-size-sm);
  line-height: 1.35;
  color: var(--text-1);
  overflow-wrap: anywhere;
}

.intent {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  padding: 0 var(--space-4h) var(--space-4) var(--space-5);
}

.intent__text {
  margin: 0;
  color: var(--text-2);
  font-size: var(--text-size-sm);
  line-height: 1.45;
  /* Untrusted text: keep its own line breaks, and never let a long token widen the sheet. */
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: 0 var(--space-4h) var(--space-4) var(--space-5);
}

/* Buttons here are `BaseButton`s; the strip only lays them out. */
.edit {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: 0 var(--space-4h) var(--space-4h) var(--space-5);
}

.edit__field {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.edit__label {
  min-width: 72px;
  color: var(--text-2);
  font-size: var(--text-size-sm);
}

.edit__vector {
  display: flex;
  gap: var(--space-2);
}

.edit__input {
  flex: 1;
  min-width: 0;
}

.edit__input--axis {
  width: 64px;
  flex: 0 0 auto;
}

/* WebKit ignores min-height on a natively drawn select and measures it at 23px, so the
   height is explicit (the same fix as the Inspector's .params__select, TODO/ui-101). */
.edit__select {
  flex: 1;
  min-width: 0;
}

.edit__buttons {
  display: flex;
  gap: var(--space-3);
}
</style>
