<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Overlap** check's list (TODO/ui-176, `stores/overlapCheck.js`): one row per overlap, naming
 * body × part with its volume and size, or "No overlaps" and the closest gap; Include clearance
 * zones; Done. Tapping a row frames the camera on that overlap and flashes it. The 3D view draws the
 * red (`composables/useOverlapCheckView.js`).
 *
 * Non-modal, so the view still orbits and the bodies can still be moved. From tablet width up it
 * sits under the Operations toolbar and stops above the navigation controls (`TODO/ui-224`); on a phone
 * it is a short sheet along the bottom, above the Library and Inspector tabs and under their sheets.
 */
import { computed, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import BaseSheet from '../layout/BaseSheet.vue'
import { useBelowToolbar } from '../../composables/useBelowToolbar.js'
import { useNavigationReach } from '../../composables/useNavigationReach.js'
import { useOverlapCheckStore } from '../../stores/overlapCheck.js'
import CheckboxRow from '../controls/CheckboxRow.vue'
import ErrorLine from '../display/ErrorLine.vue'

const check = useOverlapCheckStore()
const anchor = useBelowToolbar(() => check.open)
/** From tablet width up the list stops above the navigation controls in the same corner (`TODO/ui-224`). */
const navReachPx = useNavigationReach(() => check.open)
const placement = computed(() => ({ ...anchor.value, '--layout-nav-reach': `${navReachPx.value}px` }))

const summary = computed(() => {
  if (check.status === 'failed') return ''
  if (check.status === 'running') return 'Checking…'
  const count = check.rows.length
  return count === 0 ? 'No overlaps' : `${count} overlap${count === 1 ? '' : 's'}`
})

// A new check starts at the top of the list.
watch(
  () => check.open,
  () => {
    const list = document.querySelector('[data-testid="overlap-list"]')
    if (list) list.scrollTop = 0
  },
)
</script>

<template>
  <BaseSheet
    :open="check.open"
    tier="dock"
    class="overlap-results"
    testid="overlap-results"
    title="Overlap"
    :style="placement"
    :data-status="check.status"
    :data-stale="check.stale ? 'true' : 'false'"
    @escape="check.close()"
  >
    <div class="overlap-results__head">
      <p class="overlap-results__summary" :class="{ 'overlap-results__summary--hit': check.rows.length > 0 }" role="status" aria-live="polite" data-testid="overlap-summary">
        {{ summary }}
      </p>
      <BaseButton variant="quiet" data-testid="overlap-close" @click="check.close()">Done</BaseButton>
    </div>
    <p v-if="check.gapLine" class="overlap-results__gap" data-testid="overlap-gap">{{ check.gapLine }}</p>
    <ErrorLine v-if="check.error" class="overlap-results__error" data-testid="overlap-error" :text="check.error" />
    <ul v-if="check.rows.length > 0" class="overlap-results__list" data-testid="overlap-list">
      <li v-for="(row, index) in check.rows" :key="row.key">
        <button type="button" class="overlap-results__row" data-testid="overlap-row" :data-clearance="row.clearance ? 'true' : 'false'" @click="check.focusRow(index)">
          <span class="overlap-results__name">{{ row.label }}</span>
          <span class="overlap-results__size">
            <span v-if="row.clearance" class="overlap-results__tag">plug clearance</span>
            {{ row.volume }}, {{ row.size }}
          </span>
        </button>
      </li>
    </ul>
    <CheckboxRow
      class="overlap-results__check"
      data-testid="overlap-include-hidden"
      :checked="check.includeHidden"
      @change="check.setIncludeHidden(/** @type {HTMLInputElement} */ ($event.target).checked)"
    >
      Include clearance zones
    </CheckboxRow>
  </BaseSheet>
</template>

<style scoped>
/* Tablet and laptop: hung under the Operations toolbar, at the view's left. It stops above the navigation
   controls (`TODO/ui-224`), but keeps four tap targets' height in a window too short for both. */
body :global(.sheet.overlap-results) {
  top: var(--layout-below-top);
  right: auto;
  bottom: auto;
  left: var(--layout-below-left);
  width: min(320px, calc(100vw - 32px));
  max-height: min(
    420px,
    calc(100dvh - var(--layout-below-top) - 8px),
    max(calc(var(--tap) * 4), calc(100dvh - var(--layout-below-top) - 8px - var(--layout-nav-reach)))
  );
  border-radius: var(--radius-lg);
  background: var(--surface-1);
  padding: var(--space-3) var(--space-4);
  gap: var(--space-2);
}

.overlap-results__head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.overlap-results__summary {
  margin: 0;
  font-size: var(--text-size-md);
  font-weight: var(--weight-medium);
}

.overlap-results__summary--hit {
  color: var(--danger);
}

.overlap-results__gap {
  margin: 0;
  font-size: var(--text-size-sm);
  overflow-wrap: anywhere;
}

.overlap-results__list {
  display: grid;
  flex: 0 1 auto;
  min-height: var(--tap);
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

/* The old answer while the new one is on its way. */
.sheet[data-stale='true'] .overlap-results__list,
.sheet[data-stale='true'] .overlap-results__gap {
  opacity: 0.55;
}

.overlap-results__row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: var(--space-1);
  width: 100%;
  min-height: var(--tap);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-1);
  font: inherit;
  font-size: var(--text-size-sm);
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}

.overlap-results__row:hover,
.overlap-results__row:focus-visible {
  border-color: var(--accent);
}

/* Inset: the list scrolls, and an outer ring is clipped at its edges. */
.overlap-results__row:focus-visible {
  outline: var(--focus-ring);
  outline-offset: -3px;
}

.overlap-results__name {
  overflow-wrap: anywhere;
}

.overlap-results__size {
  font-size: var(--text-size-xs);
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}

.overlap-results__tag {
  margin-right: var(--space-2);
  color: var(--danger);
  font-weight: var(--weight-medium);
}

.overlap-results__check {
  flex: none;
  font-size: var(--text-size-sm);
}

/* Phone: a short sheet along the bottom, above the Library and Inspector tabs. It sits below their
   sheets, so opening the Inspector to type a position puts it over the list, not under it. */
@media (max-width: 640px) {
  body :global(.sheet.overlap-results) {
    z-index: var(--z-panel);
    top: auto;
    bottom: calc(var(--layout-library-tab-height) + 44px + var(--layout-app-strip-height));
    left: 0;
    width: 100%;
    max-height: 248px;
    padding-bottom: var(--space-2);
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  }
}
</style>
