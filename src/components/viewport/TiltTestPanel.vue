<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Tilt test**'s banner and panel (TODO/ui-177, `stores/tiltTest.js`). First the banner asks
 * for the edge the part rocks on; then the panel holds the Tilt slider, the angle, the marks where
 * something is hit, the line naming what, Include plug clearance, Change edge and Done. Escape
 * leaves from either. The 3D view draws the rest (`composables/useTiltTestView.js`).
 *
 * Non-modal, so the view still orbits and pans. From tablet width up both sit under the Operations
 * toolbar; on a phone the panel is a short sheet along the bottom, above the Library tab.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import NumberField from '../controls/NumberField.vue'
import BaseSheet from '../layout/BaseSheet.vue'
import { formatDeg } from '../../core/tiltReadout.js'
import { useTiltTestStore } from '../../stores/tiltTest.js'

const tilt = useTiltTestStore()

const [minDeg, maxDeg] = tilt.rangeDeg
const spanDeg = maxDeg - minDeg

/** `data-edge`: the picked edge's ends, mm, for the specs. */
const edgeText = computed(() => {
  const edge = tilt.edge
  if (edge === null) return ''
  return [edge.fromMm, edge.toMm].map((point) => point.map((value) => Math.round(value * 1000) / 1000).join(',')).join(';')
})

/** Each mark's place on the track, as shares of the range, and what it says. */
const marks = computed(() =>
  tilt.ticks.map((tick) => {
    const names = tick.parts.length > 3 ? `${tick.parts.slice(0, 3).join(', ')} and ${tick.parts.length - 3} more` : tick.parts.join(', ')
    return {
      ...tick,
      names: tick.parts.join(', '),
      style: { '--layout-tilt-from': (tick.fromDeg - minDeg) / spanDeg, '--layout-tilt-width': (tick.toDeg - tick.fromDeg) / spanDeg },
      label: `${names}: ${tick.seated ? 'overlaps where it sits, ' : 'hit '}from ${formatDeg(tick.fromDeg)} to ${formatDeg(tick.toDeg)}`,
    }
  }),
)

/** On a phone the list is one line until tapped. */
const unfolded = ref(false)

/** @param {Event} event */
function onSlide(event) {
  tilt.setAngle(Number(/** @type {HTMLInputElement} */ (event.target).value))
}

/** @param {number | null} value */
function onTyped(value) {
  if (value === null) return
  tilt.setAngle(value)
  tilt.release()
}

// --- under the toolbar (tablet and laptop) ----------------------------------

/** The toolbar's lower left corner, where the banner and the panel hang from. */
const anchor = ref({ '--layout-tilt-top': '64px', '--layout-tilt-left': '12px' })
/** @type {ResizeObserver | null} */
let observer = null

function measure() {
  const toolbar = document.querySelector('[data-testid="operations-toolbar"]')
  if (!toolbar) return
  const box = toolbar.getBoundingClientRect()
  anchor.value = { '--layout-tilt-top': `${Math.round(box.bottom + 8)}px`, '--layout-tilt-left': `${Math.round(box.left)}px` }
}

function unwatchToolbar() {
  observer?.disconnect()
  observer = null
  window.removeEventListener('resize', measure)
}

watch(
  () => tilt.step,
  (step) => {
    unfolded.value = false
    if (step === 'off') {
      unwatchToolbar()
      return
    }
    measure()
    const toolbar = document.querySelector('[data-testid="operations-toolbar"]')
    if (observer === null && toolbar && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(toolbar)
      window.addEventListener('resize', measure)
    }
  },
)
onBeforeUnmount(unwatchToolbar)
</script>

<template>
  <BaseSheet :open="tilt.step === 'edge'" tier="dock" class="tilt-banner" testid="tilt-banner" title="Tilt test" :style="anchor" @escape="tilt.cancel()">
    <p class="tilt-banner__text" role="status">Tap the edge it rocks on</p>
    <BaseButton variant="quiet" data-testid="tilt-cancel" @click="tilt.cancel()">Cancel</BaseButton>
  </BaseSheet>

  <BaseSheet
    :open="tilt.step === 'tilt'"
    tier="dock"
    class="tilt-panel"
    testid="tilt-panel"
    title="Tilt test"
    :style="anchor"
    :data-edge="edgeText"
    :data-sweep="tilt.sweepState"
    :data-hit-count="String(tilt.hits.length)"
    @escape="tilt.cancel()"
  >
    <div class="tilt-panel__tilt">
      <label class="tilt-panel__slider">
        <span class="tilt-panel__label">Tilt</span>
        <input
          type="range"
          data-testid="tilt-slider"
          aria-label="Tilt angle"
          :min="minDeg"
          :max="maxDeg"
          step="0.1"
          :value="tilt.angleDeg"
          @input="onSlide"
          @change="tilt.release()"
          @pointerup="tilt.release()"
        />
      </label>
      <NumberField
        class="tilt-panel__degrees"
        unit="deg"
        data-testid="tilt-degrees"
        aria-label="Tilt angle in degrees"
        :min="minDeg"
        :max="maxDeg"
        :model-value="tilt.angleDeg"
        @update:model-value="onTyped"
      />
      <span class="tilt-panel__unit" aria-hidden="true">°</span>
    </div>
    <div class="tilt-panel__ticks" data-testid="tilt-ticks">
      <button
        v-for="(mark, index) in marks"
        :key="index"
        type="button"
        class="tilt-panel__tick"
        :class="{ 'tilt-panel__tick--clearance': mark.clearance, 'tilt-panel__tick--seated': mark.seated }"
        data-testid="tilt-tick"
        :data-parts="mark.names"
        :data-from="mark.fromDeg.toFixed(3)"
        :data-to="mark.toDeg.toFixed(3)"
        :style="mark.style"
        :title="mark.label"
        :aria-label="mark.label"
        @click="tilt.jumpTo(mark)"
      />
      <span v-if="tilt.sweepState === 'running'" class="tilt-panel__sweeping">Marking where it hits…</span>
    </div>
    <p
      class="tilt-panel__hits"
      :class="{ 'tilt-panel__hits--unfolded': unfolded, 'tilt-panel__hits--hit': tilt.hits.length > 0 }"
      role="status"
      aria-live="polite"
      data-testid="tilt-hits"
      @click="unfolded = !unfolded"
    >
      {{ tilt.line }}
    </p>
    <p v-if="tilt.notChecked.length > 0" class="tilt-panel__note" data-testid="tilt-not-checked">Not checked: {{ tilt.notChecked.join(', ') }}</p>
    <label class="tilt-panel__check">
      <input
        type="checkbox"
        data-testid="tilt-include-clearance"
        :checked="tilt.includeClearance"
        @change="tilt.setIncludeClearance(/** @type {HTMLInputElement} */ ($event.target).checked)"
      />
      Include plug clearance
    </label>
    <div class="tilt-panel__actions">
      <BaseButton variant="quiet" data-testid="tilt-change-edge" @click="tilt.changeEdge()">Change edge</BaseButton>
      <BaseButton variant="primary" data-testid="tilt-done" @click="tilt.cancel()">Done</BaseButton>
    </div>
  </BaseSheet>
</template>

<style scoped>
/* Tablet and laptop: hung under the Operations toolbar, at the view's left. */
body :global(.sheet.tilt-banner),
body :global(.sheet.tilt-panel) {
  top: var(--layout-tilt-top);
  right: auto;
  bottom: auto;
  left: var(--layout-tilt-left);
  max-height: calc(100dvh - var(--layout-tilt-top) - 8px);
  border-radius: var(--radius-lg);
  background: var(--surface-1);
  padding: var(--space-3) var(--space-4);
  gap: var(--space-2);
}

body :global(.sheet.tilt-banner) {
  flex-direction: row;
  align-items: center;
  max-width: min(360px, calc(100vw - 132px));
}

body :global(.sheet.tilt-panel) {
  width: min(340px, calc(100vw - 32px));
}

.tilt-banner__text {
  margin: 0;
  font-size: var(--text-size-md);
  font-weight: var(--weight-medium);
}

.tilt-panel__tilt {
  display: flex;
  align-items: flex-end;
  gap: var(--space-3);
}

.tilt-panel__slider {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
}

.tilt-panel__label {
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

/* A 44px thumb on a thin track: the marks below are placed on the same 22px insets. */
.tilt-panel__slider input {
  appearance: none;
  width: 100%;
  height: 44px;
  margin: 0;
  background: transparent;
  touch-action: none;
}

.tilt-panel__slider input::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--border);
}

.tilt-panel__slider input::-moz-range-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--border);
}

.tilt-panel__slider input::-webkit-slider-thumb {
  appearance: none;
  width: 44px;
  height: 44px;
  margin-top: -19px;
  border-radius: var(--radius-pill);
  border: 2px solid var(--accent);
  background: var(--surface-1);
}

.tilt-panel__slider input::-moz-range-thumb {
  box-sizing: border-box;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-pill);
  border: 2px solid var(--accent);
  background: var(--surface-1);
}

.tilt-panel__unit {
  align-self: center;
  margin-left: calc(-1 * var(--space-2));
  color: var(--text-2);
}

.tilt-panel__degrees {
  width: 64px;
  height: var(--tap);
}

.tilt-panel__ticks {
  position: relative;
  flex: none;
  height: var(--tap);
  margin-right: calc(64px + 8px + var(--space-3));
}

/* The whole height takes the tap; the visible mark is a bar across its middle. */
.tilt-panel__tick {
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(22px + var(--layout-tilt-from) * (100% - 44px));
  width: calc(var(--layout-tilt-width) * (100% - 44px));
  min-width: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.tilt-panel__tick::before {
  content: '';
  position: absolute;
  top: 6px;
  right: 0;
  left: 0;
  height: 12px;
  border-inline: 2px solid var(--danger);
  background: color-mix(in srgb, var(--danger) 55%, transparent);
}

.tilt-panel__tick--clearance::before {
  top: 20px;
  background: color-mix(in srgb, var(--danger) 25%, transparent);
}

.tilt-panel__tick--seated::before {
  top: 20px;
  background: transparent;
  border: 1px dashed var(--danger);
}

.tilt-panel__sweeping {
  position: absolute;
  inset: 0;
  font-size: var(--text-size-xs);
  color: var(--text-2);
  pointer-events: none;
}

.tilt-panel__hits {
  flex: none;
  margin: 0;
  font-size: var(--text-size-sm);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.tilt-panel__hits--hit {
  color: var(--danger);
  font-weight: var(--weight-medium);
}

.tilt-panel__note {
  margin: 0;
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.tilt-panel__check {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--tap);
  font-size: var(--text-size-sm);
}

.tilt-panel__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
}

/* Phone: a short sheet along the bottom, above the Library tab; the list is one line until tapped,
   and the checkbox shares a row with the two buttons. The banner stays under the toolbar, clear of
   the view cube. */
@media (max-width: 640px) {
  body :global(.sheet.tilt-panel) {
    top: auto;
    bottom: 52px;
    left: 0;
    width: 100%;
    max-height: 60dvh;
    display: grid;
    grid-template-columns: 1fr auto;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  }

  .tilt-panel__tilt,
  .tilt-panel__ticks,
  .tilt-panel__hits,
  .tilt-panel__note {
    grid-column: 1 / -1;
  }

  .tilt-panel__hits {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .tilt-panel__hits--unfolded {
    white-space: normal;
  }

  .tilt-panel__actions {
    gap: var(--space-2);
  }
}
</style>
