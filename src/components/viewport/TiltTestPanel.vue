<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Tilt test**'s banner and panel (TODO/ui-177, `stores/tiltTest.js`). First the banner asks
 * for the edge the part rocks on; then the panel holds the Tilt slider, the angle, the marks where
 * something is hit, the line naming what, Include plug clearance, Change edge and Done. Escape
 * leaves from either. The 3D view draws the rest (`composables/useTiltTestView.js`).
 *
 * Non-modal, so the view still orbits and pans. From tablet width up both sit under the Operations
 * toolbar, and the panel stops above the navigation controls, scrolling inside with Change edge and
 * Done held at its foot (`TODO/ui-224`); on a phone the panel is a short sheet along the bottom, above
 * the Library tab.
 */
import { computed, ref, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import NumberField from '../controls/NumberField.vue'
import BaseSheet from '../layout/BaseSheet.vue'
import { useBelowToolbar } from '../../composables/useBelowToolbar.js'
import { useNavigationReach } from '../../composables/useNavigationReach.js'
import { formatTiltDeg } from '../../core/tiltReadout.js'
import { useTiltTestStore } from '../../stores/tiltTest.js'
import CheckboxRow from '../controls/CheckboxRow.vue'
import RangeInput from '../controls/RangeInput.vue'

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
      label: `${names}: ${tick.seated ? 'overlaps where it sits, ' : 'hit '}from ${formatTiltDeg(tick.fromDeg)} to ${formatTiltDeg(tick.toDeg)}`,
    }
  }),
)

/** On a phone the list is one line until tapped. */
const unfolded = ref(false)

/**
 * The degrees field reads to one decimal, the slider's step; the angle itself is not rounded (`TODO/ui-231`).
 *
 * @param {number} degrees
 */
const formatDegrees = (degrees) => String(Math.round(degrees * 10) / 10)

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

// Under the toolbar (tablet and laptop).
const anchor = useBelowToolbar(() => tilt.step !== 'off')
/** From tablet width up the panel stops above the navigation controls in the same corner (`TODO/ui-224`). */
const navReachPx = useNavigationReach(() => tilt.step === 'tilt')
const placement = computed(() => ({ ...anchor.value, '--layout-nav-reach': `${navReachPx.value}px` }))
watch(
  () => tilt.step,
  () => {
    unfolded.value = false
  },
)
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
    :style="placement"
    :data-edge="edgeText"
    :data-sweep="tilt.sweepState"
    :data-hit-count="String(tilt.hits.length)"
    @escape="tilt.cancel()"
  >
    <div class="tilt-panel__tilt">
      <label class="tilt-panel__slider">
        <span class="tilt-panel__label">Tilt</span>
        <RangeInput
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
        :format="formatDegrees"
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
    <CheckboxRow
      class="tilt-panel__check"
      data-testid="tilt-include-clearance"
      :checked="tilt.includeClearance"
      @change="tilt.setIncludeClearance(/** @type {HTMLInputElement} */ ($event.target).checked)"
    >
      Include plug clearance
    </CheckboxRow>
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
  top: var(--layout-below-top);
  right: auto;
  bottom: auto;
  left: var(--layout-below-left);
  max-height: calc(100dvh - var(--layout-below-top) - 8px);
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

/* It stops above the navigation controls (`TODO/ui-224`), but keeps four tap targets' height in a window
   too short for both, and never passes the window's foot. */
body :global(.sheet.tilt-panel) {
  width: min(340px, calc(100vw - 32px));
  max-height: min(
    calc(100dvh - var(--layout-below-top) - 8px),
    max(calc(var(--tap) * 4), calc(100dvh - var(--layout-below-top) - 8px - var(--layout-nav-reach)))
  );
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
  /* Placed on the slider's thumb travel: half a thumb (`RangeInput`'s `--space-8` wide) in from each end. */
  left: calc(var(--space-8) / 2 + var(--layout-tilt-from) * (100% - var(--space-8)));
  width: calc(var(--layout-tilt-width) * (100% - var(--space-8)));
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

/* Dragging the thumb must not scroll the panel. */
.tilt-panel__slider input {
  touch-action: none;
}

.tilt-panel__check {
  font-size: var(--text-size-sm);
}

.tilt-panel__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
}

/* Held at the panel's foot while the rest scrolls; the margin and padding cover the sheet's own. */
@media (min-width: 641px) {
  /* A focused control scrolls clear of the held buttons. */
  body :global(.sheet.tilt-panel) {
    scroll-padding-bottom: calc(var(--tap) + var(--space-3));
  }

  .tilt-panel__actions {
    position: sticky;
    bottom: calc(-1 * var(--space-3));
    margin-bottom: calc(-1 * var(--space-3));
    padding-bottom: var(--space-3);
    background: var(--surface-1);
  }
}

/* Phone: a short sheet along the bottom, above the Library tab; the list is one line until tapped,
   and the checkbox shares a row with the two buttons. The banner stays under the toolbar, clear of
   the view cube. */
@media (max-width: 640px) {
  body :global(.sheet.tilt-panel) {
    top: auto;
    bottom: calc(var(--layout-library-tab-height) + var(--layout-app-strip-height));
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
