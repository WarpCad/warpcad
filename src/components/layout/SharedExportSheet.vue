<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Export STL** sheet of the Shared view (`TODO/ui-166`), opened by **Export STL…**
 * (`shared-export-open`). Every rule is `stores/sharedExport.js`'s; this is the layout.
 *
 * - **Parts**: a checkbox row per body, with **All** and **None**; a body hidden in the author's
 *   view says so and starts unticked.
 * - **Resolution**, then **Files** when there is a choice, then the line saying what will be
 *   written, **Cancel** and **Export**, pinned to the sheet's bottom edge.
 * - A slow export reads *Exporting…* and *Writing …*; a refusal is a `role="alert"` and the sheet
 *   stays open.
 *
 * A bottom sheet at phone width (the parts list scrolls, the model shows above), a card from
 * 641px. The backdrop is clear, so the parts being highlighted stay visible. Body names arrived
 * in a link: text only.
 */
import BaseButton from '../controls/BaseButton.vue'
import SelectInput from '../controls/SelectInput.vue'
import { useSharedExportStore } from '../../stores/sharedExport.js'
import BaseSheet from './BaseSheet.vue'
import CheckboxRow from '../controls/CheckboxRow.vue'
import BaseBanner from '../display/BaseBanner.vue'

const store = useSharedExportStore()
</script>

<template>
  <BaseSheet
    :open="store.isOpen"
    modal
    scrim="clear"
    card
    width="360px"
    testid="shared-export"
    backdrop-testid="shared-export-backdrop"
    title="Export STL"
    help-topic="shared-export"
    @backdrop="store.close()"
    @escape="store.close()"
  >
    <form class="shared-export" @submit.prevent="store.commit()">
      <div class="shared-export__bar">
        <h3 class="shared-export__heading">Parts</h3>
        <BaseButton variant="link" data-testid="shared-export-all" @click="store.tickAll()">All</BaseButton>
        <BaseButton variant="link" data-testid="shared-export-none" @click="store.tickNone()">None</BaseButton>
      </div>
      <ul class="shared-export__parts" aria-label="Parts">
        <li v-for="row in store.rows" :key="row.id">
          <CheckboxRow
            class="shared-export__row"
            :checked="row.ticked"
            @change="store.toggle(row.id)"
            :row-attrs="{ 'data-testid': 'shared-export-part', 'data-body-id': row.id }"
          >
            <span class="shared-export__name">{{ row.name }}</span>
            <span v-if="row.hidden" class="shared-export__hidden">hidden in the view</span>
          </CheckboxRow>
        </li>
      </ul>

      <label class="shared-export__field">
        <span class="shared-export__heading">Resolution</span>
        <SelectInput
          class="shared-export__select"
          data-testid="shared-export-resolution"
          :model-value="store.resolution"
          @update:model-value="store.chooseResolution($event)"
        >
          <option v-for="option in store.resolutionOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </SelectInput>
      </label>

      <fieldset v-if="store.layoutOptions.length > 0" class="shared-export__files" data-testid="shared-export-files">
        <legend class="shared-export__heading">Files</legend>
        <CheckboxRow
          v-for="option in store.layoutOptions"
          :key="option.value"
          class="shared-export__row"
          type="radio"
          name="shared-export-layout"
          :value="option.value"
          :checked="store.layout === option.value"
          @change="store.chooseLayout(option.value)"
          :row-attrs="{ 'data-testid': `shared-export-layout-${option.value}` }"
        >
          <span class="shared-export__name">{{ option.label }}</span>
        </CheckboxRow>
      </fieldset>

      <div class="shared-export__foot">
        <p v-if="store.summary" class="shared-export__line" data-testid="shared-export-summary">{{ store.summary }}</p>
        <p v-if="store.unbuiltNote" class="shared-export__line shared-export__line--warn" data-testid="shared-export-unbuilt">{{ store.unbuiltNote }}</p>
        <p v-if="store.blockedText" class="shared-export__line" role="status" data-testid="shared-export-blocked">{{ store.blockedText }}</p>
        <BaseBanner v-if="store.error" class="shared-export__error" role="alert" data-testid="shared-export-error" layout="box" tone="danger">{{ store.error }}</BaseBanner>
        <p v-if="store.pending" class="shared-export__line" role="status" data-testid="shared-export-pending">Writing {{ store.pendingFile }}…</p>
        <div class="shared-export__actions">
          <BaseButton fill size="large" data-testid="shared-export-cancel" @click="store.close()">Cancel</BaseButton>
          <BaseButton fill size="large" type="submit" variant="primary" data-testid="shared-export-commit" :disabled="!store.canExport">
            {{ store.pending ? 'Exporting…' : 'Export' }}
          </BaseButton>
        </div>
      </div>
    </form>
  </BaseSheet>
</template>

<style scoped>
.shared-export {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.shared-export__bar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.shared-export__bar .shared-export__heading {
  flex: 1;
}

.shared-export__bar > button {
  min-width: var(--tap);
}

.shared-export__heading {
  margin: 0;
  padding: 0;
  font-size: var(--text-size-xs);
  font-weight: var(--weight-medium);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-3);
}

/* The list scrolls, so thirty parts never push the model or Export off the screen. */
.shared-export__parts {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 24dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.shared-export__row {
  padding: 0 var(--space-4);
  font-size: var(--text-size-lg);
  line-height: 1.3;
}

.shared-export__row:has(input:focus-visible) {
  outline: var(--focus-ring);
  outline-offset: -2px;
}

.shared-export__name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.shared-export__hidden {
  flex: none;
  font-size: var(--text-size-sm);
  color: var(--text-3);
}

.shared-export__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

/* WebKit ignores `min-height` on a native select and draws it under the 44px target, so its own
   rendering is off and the caret is the wrapper's. */
.shared-export__select {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: var(--tap);
  padding-right: var(--space-7);
}

.shared-export__field {
  position: relative;
}

.shared-export__field::after {
  content: '▾';
  position: absolute;
  right: var(--space-4h);
  bottom: calc(var(--tap) / 2);
  transform: translateY(50%);
  color: var(--text-2);
  pointer-events: none;
}

.shared-export__files {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

/* Pinned: on a short screen the sheet scrolls under Export, never past it. */
.shared-export__foot {
  position: sticky;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
  background: var(--surface-1);
  /* A sticky element stops at the sheet's padding; paint over it, or rows scroll past underneath.
     A shadow is clipped by the sheet and adds nothing to its scroll height. */
  box-shadow: 0 40px 0 0 var(--surface-1);
}

.shared-export__line {
  margin: 0;
  font-size: var(--text-size-sm);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.shared-export__line--warn {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--warn) 14%, var(--surface-1));
  color: var(--text-1);
}

.shared-export__error.base-banner {
  margin: 0;
}

.shared-export__actions {
  display: flex;
  gap: var(--space-4);
}
</style>
