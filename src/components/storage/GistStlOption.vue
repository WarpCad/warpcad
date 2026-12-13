<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * **Include STL files** for a gist publish (`TODO/FIND-io-048`), shared by the Share sheet's gist
 * group and **File ▾ → Save as gist…**. Layout only: the choice, the sizes and the refusal are
 * `stores/gistStlChoice.js`'s; the publish reads the same store, so what is ticked here is what is
 * published (and what **Save to gist** publishes later, since the choice is remembered per project).
 *
 * - **Precondition** — at least one body. With none the checkbox is disabled and the reason is under
 *   it (`<prefix>-why`).
 * - **Trigger** — the checkbox (`<prefix>-include`), unticked by default. Ticking it reveals a native
 *   **Quality** select (`<prefix>-quality`: Draft, Normal, Fine, Print, the design's preselected) and
 *   the estimate line (`<prefix>-estimate`). Under **Quality**, **Parts** (`<prefix>-parts`,
 *   `TODO/io-050`): one checkbox a body (`<prefix>-part-<id>`). A visible one starts ticked, a hidden
 *   one unticked and marked *hidden in the view*; one with no solid is disabled, *nothing to export*.
 *   It scrolls past about five rows.
 * - **Feedback** — each level's option carries its size once measured, and the estimate line names the
 *   count, the level, the total and any body that will be left out, hidden ones by name. A level over GitHub's file limit
 *   shows the refusal (`<prefix>-refusal`) and the parent disables its publish button.
 *
 * Sizes are measured in the export worker a moment after the option is ticked or the project changes,
 * never on the main thread. At 390 px the select and the estimate stack under the checkbox; every
 * control keeps the 44 px tap size.
 */
import { onBeforeUnmount, watch } from 'vue'

import { GIST_STL_QUALITIES, gistStlEstimateLine, gistStlOptionLabel } from '../../core/gistExtras.js'
import { useDocumentStore } from '../../stores/document.js'
import { useGistStlChoiceStore } from '../../stores/gistStlChoice.js'

const props = defineProps({
  /** The data-testid prefix: `share-gist-stl` in the Share sheet, `save-gist-stl` in the dialog. */
  testidPrefix: { type: String, required: true },
  /** While the service is being talked to. */
  disabled: { type: Boolean, default: false },
  /** The staged extra files left ticked, by name; absent, all of them. */
  extras: { type: Array, default: undefined },
  /** The refusal to show (the parent's `refusalFor`, which knows the ticked extras). */
  refusal: { type: String, default: '' },
})

const choice = useGistStlChoiceStore()
const documentStore = useDocumentStore()

/** How long the project must stay still before its sizes are measured. */
const MEASURE_AFTER_MS = 250
/** @type {ReturnType<typeof setTimeout> | null} */
let timer = null

function cancelTimer() {
  if (timer !== null) clearTimeout(timer)
  timer = null
}

watch(
  () => [choice.includeStl, choice.canInclude, documentStore.version, (props.extras ?? []).join('\n')],
  () => {
    cancelTimer()
    if (!choice.includeStl || !choice.canInclude) return
    timer = setTimeout(() => {
      timer = null
      void choice.measure(props.extras === undefined ? {} : { extras: /** @type {string[]} */ (props.extras) })
    }, MEASURE_AFTER_MS)
  },
  { immediate: true }
)

onBeforeUnmount(cancelTimer)

/** @param {Event} event */
function toggle(event) {
  choice.setIncludeStl(/** @type {HTMLInputElement} */ (event.target).checked)
}

/**
 * @param {string} id
 * @param {Event} event
 */
function togglePart(id, event) {
  choice.setPart(id, /** @type {HTMLInputElement} */ (event.target).checked)
}

/** @param {Event} event */
function chooseLevel(event) {
  choice.setStlQuality(/** @type {HTMLSelectElement} */ (event.target).value)
}
</script>

<template>
  <div class="gist-stl" :data-testid="props.testidPrefix">
    <label class="gist-stl__check">
      <input
        type="checkbox"
        :checked="choice.includeStl && choice.canInclude"
        :disabled="props.disabled || !choice.canInclude"
        :data-testid="`${props.testidPrefix}-include`"
        :aria-describedby="choice.canInclude ? undefined : `${props.testidPrefix}-why`"
        @change="toggle"
      />
      <span>Include STL files</span>
    </label>
    <p v-if="!choice.canInclude" :id="`${props.testidPrefix}-why`" class="gist-stl__note" :data-testid="`${props.testidPrefix}-why`">
      {{ choice.whyNot }}
    </p>
    <template v-else-if="choice.includeStl">
      <label class="gist-stl__label" :for="`${props.testidPrefix}-quality`">Quality</label>
      <div class="gist-stl__select-wrap">
        <select
          :id="`${props.testidPrefix}-quality`"
          class="gist-stl__select"
          :value="choice.stlQuality"
          :disabled="props.disabled"
          :data-testid="`${props.testidPrefix}-quality`"
          @change="chooseLevel"
        >
          <option v-for="level in GIST_STL_QUALITIES" :key="level" :value="level">{{ gistStlOptionLabel(level, choice.sizes) }}</option>
        </select>
      </div>
      <fieldset class="gist-stl__parts" :data-testid="`${props.testidPrefix}-parts`">
        <legend class="gist-stl__label">Parts</legend>
        <ul class="gist-stl__list">
          <li v-for="row in choice.partRows" :key="row.id">
            <label class="gist-stl__check">
              <input
                type="checkbox"
                :checked="row.ticked"
                :disabled="props.disabled || row.empty"
                :data-testid="`${props.testidPrefix}-part-${row.id}`"
                @change="togglePart(row.id, $event)"
              />
              <span class="gist-stl__part">
                {{ row.name }}
                <span v-if="row.empty" class="gist-stl__tag">nothing to export</span>
                <span v-else-if="row.hidden" class="gist-stl__tag">hidden in the view</span>
              </span>
            </label>
          </li>
        </ul>
      </fieldset>
      <p class="gist-stl__note" aria-live="polite" :data-testid="`${props.testidPrefix}-estimate`">
        {{ gistStlEstimateLine(choice.stlQuality, choice.sizes, choice.hiddenNames) }}
      </p>
      <p v-if="props.refusal" class="gist-stl__refusal" role="alert" :data-testid="`${props.testidPrefix}-refusal`">{{ props.refusal }}</p>
    </template>
  </div>
</template>

<style scoped>
.gist-stl {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.gist-stl__check {
  display: flex;
  align-items: center;
  gap: var(--space-4h);
  min-height: var(--tap);
  font-size: var(--text-size-lg);
  color: var(--text-1);
  cursor: pointer;
}

.gist-stl__check input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--accent);
}

.gist-stl__label {
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

/* A native select, so a phone opens its own picker. WebKit ignores `min-height` on a native select
   and draws it under the tap size, so its own rendering is off and the caret is the wrapper's
   (the Export popover's Resolution select does the same, `TODO/core-035`). */
.gist-stl__select-wrap {
  position: relative;
}

.gist-stl__select-wrap::after {
  content: '▾';
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  font-size: var(--text-size-sm);
  color: var(--text-2);
  pointer-events: none;
}

.gist-stl__select {
  -webkit-appearance: none;
  appearance: none;
  box-sizing: border-box;
  width: 100%;
  height: var(--tap);
  padding: 0 var(--space-7) 0 var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font-family: inherit;
  /* 16px: iOS Safari zooms the page on focus of anything smaller. */
  font-size: var(--text-size-xl);
}

.gist-stl__select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.gist-stl__check input {
  flex: none;
}

.gist-stl__parts {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

/* A legend's own padding would indent it past the Quality label. */
.gist-stl__parts legend {
  padding: 0;
}

/* About five rows, then the list scrolls, so Save stays reachable on a phone. */
.gist-stl__list {
  max-height: calc(var(--tap) * 5.5);
  overflow-y: auto;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gist-stl__part {
  min-width: 0;
  overflow-wrap: anywhere;
}

.gist-stl__tag {
  margin-left: var(--space-2);
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.gist-stl__note,
.gist-stl__refusal {
  margin: 0;
  font-size: var(--text-size-md);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.gist-stl__refusal {
  color: var(--danger);
}
</style>
