<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **analysis panel** (`TODO/ui-206`, `stores/analysisPanel.js`): what the Inspector's Analyse
 * section opens. It shows the tool's own result for the one selected body, laid out by
 * `src/ai/analysisCard.js`: the verdict, the numbers with their units, the tool's sentences, and the
 * assumptions and what was not checked, folded. Nothing is worked out here.
 *
 * **Show on part** puts `ui-205`'s marker on the edge it tips over (and draws the edge); **Tilt it**
 * opens the Tilt test on that edge at the tip angle. Non-modal, so the view still orbits and pans.
 * From tablet width up it sits under the Operations toolbar and stops above the navigation controls
 * (`TODO/ui-221`). At every width its buttons are held at its foot while the form and figures scroll (`TODO/ui-225`).
 * On a phone it is a short sheet along the bottom, above the Library and Inspector tabs;
 * it steps aside while the Inspector's sheet, History's (`TODO/ui-222`) or the Assistant's (`ui-226`) is
 * open and comes back when that sheet closes. There the view's navigation chrome sits above it
 * (`TODO/ui-215`): the panel reports its height and `AppView` lifts the chrome by it.
 *
 * **Stress analysis** (`TODO/ui-209`) adds a progress bar with **Stop** while it solves, and its **Show on
 * part** colours the body blue to red with the legend (`stores/resultField.js`), as the Assistant's card does.
 *
 * **Wing loads** (`TODO/ui-211`) reads like a strength check, its marker on the spar or the wing's root.
 *
 * **Folding** (`TODO/ui-213`): while a marker or colours are on the part, at every width, the sheet folds to its
 * title row and its buttons, so it does not cover them and **Hide marker** stays in reach. **See the figures**
 * unfolds it and **See the part** folds it again. Folding leaves the camera where the person put it.
 *
 * **Lighten** (`TODO/ui-210`) previews its result in the view (`composables/useLightenPreviewView.js`), and
 * its first line says what Apply would land: pockets a person can edit, or a mesh and why (`TODO/FIND-ai-086`).
 * **Apply** and **Discard** take the place of Done until one is pressed. The form folds away meanwhile and
 * the panel narrows, so the previewed part is in sight; Discard brings the form back as it was filled in.
 * On a phone the sheet still covers the part, so **See the shape** folds it the same way. Only Apply changes
 * the project.
 *
 * **A new answer comes into view** (`TODO/ui-232`, `composables/useAnswerInView.js`): its first line, marked
 * `data-answer-head`, is scrolled to the panel's top.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import ErrorLine from '../display/ErrorLine.vue'
import BaseSheet from '../layout/BaseSheet.vue'
import AnalysisCardBody from '../display/AnalysisCardBody.vue'
import HullInputs from './HullInputs.vue'
import LightenInputs from './LightenInputs.vue'
import StrengthInputs from './StrengthInputs.vue'
import StressInputs from './StressInputs.vue'
import WingInputs from './WingInputs.vue'
import { analysisCardOf, hullPanelCardOf, landsLineOf, lightenPanelCardOf, tippingCardOf } from '../../ai/analysisCard.js'
import { useAnswerInView } from '../../composables/useAnswerInView.js'
import { useBelowToolbar } from '../../composables/useBelowToolbar.js'
import { useNavigationReach } from '../../composables/useNavigationReach.js'
import { resultFieldOf } from '../../core/analysis/resultField.js'
import { useAnalysisMarkerStore } from '../../stores/analysisMarker.js'
import { PANEL_MARKER_ID, useAnalysisPanelStore } from '../../stores/analysisPanel.js'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { useResultFieldStore } from '../../stores/resultField.js'

const panel = useAnalysisPanelStore()
const marker = useAnalysisMarkerStore()
const resultField = useResultFieldStore()
const layout = usePanelLayoutStore()

const card = computed(() => (panel.kind === 'tipping' ? tippingCardOf(panel.result) : panel.kind === 'hull' ? hullPanelCardOf(panel.result) : null))
/** `TODO/ui-208`: a strength result, as the Assistant's card reads it (one template, `AnalysisCardBody`). */
const strengthCard = computed(() => (panel.kind === 'lighten' ? lightenPanelCardOf(panel.result, panel.margin) : panel.kind === 'strength' || panel.kind === 'stress' || panel.kind === 'wing' ? analysisCardOf(panel.result) : null))
/** `TODO/FIND-ai-086`: pockets to edit, or a mesh and why, before Apply puts it in the project. */
const lands = computed(() => (panel.kind === 'lighten' ? landsLineOf(panel.result) : null))
/** `TODO/ui-209`: a stress or vibration result carries a field handle that colours the body, while it is still held. */
const hasField = computed(() => panel.kind === 'stress' && strengthCard.value !== null && strengthCard.value.fieldHandle !== '' && resultFieldOf(strengthCard.value.fieldHandle) !== null)
/** Whatever the open kind shows: what Show on part marks, and what the assumptions come from. */
const shownCard = computed(() => card.value ?? strengthCard.value)
const shown = computed(() => (hasField.value ? resultField.isShown(PANEL_MARKER_ID) : marker.isShown(PANEL_MARKER_ID)))
/** Something to show on the part: a field's colours, or a marker at a point. */
const markable = computed(() => hasField.value || (shownCard.value !== null && shownCard.value.pointMm !== null))

function toggleMarker() {
  const value = shownCard.value
  if (value === null) return
  if (hasField.value) {
    if (shown.value) resultField.hide()
    else resultField.show({ itemId: PANEL_MARKER_ID, handle: strengthCard.value?.fieldHandle ?? '' })
    return
  }
  if (value.pointMm === null) return
  if (shown.value) {
    marker.hide()
    return
  }
  // A wing's marker sits on its spar when one was checked (`TODO/ui-211`), so the card names the body.
  const bodyId = panel.kind === 'wing' && strengthCard.value ? strengthCard.value.bodyId : panel.bodyId
  marker.show({ itemId: PANEL_MARKER_ID, bodyId, pointMm: value.pointMm, label: value.label, pathsMm: value.pathsMm, caption: value.caption })
}

const anchor = useBelowToolbar(() => panel.open)
/** From tablet width up the panel stops above the navigation controls in the same corner (`TODO/ui-221`). */
const navReachPx = useNavigationReach(() => panel.open && !panel.covered)
const placement = computed(() => ({ ...anchor.value, '--layout-nav-reach': `${navReachPx.value}px` }))

/** The sheet's own height (`TODO/ui-215`): folded, unfolded and each form differ, so it is measured, not listed. */
/** @type {ResizeObserver | null} */
let sizeObserver = null
function unwatchSheet() {
  sizeObserver?.disconnect()
  sizeObserver = null
  panel.setSheetHeightPx(0)
}
watch(
  () => panel.open && !panel.covered,
  (drawn) => {
    unwatchSheet()
    const sheet = drawn ? /** @type {HTMLElement | null} */ (document.querySelector('[data-testid="analysis-panel"]')) : null
    if (sheet === null || typeof ResizeObserver === 'undefined') return
    sizeObserver = new ResizeObserver(() => panel.setSheetHeightPx(sheet.offsetHeight))
    sizeObserver.observe(sheet, { box: 'border-box' })
  },
  { flush: 'post', immediate: true },
)
onBeforeUnmount(unwatchSheet)

/**
 * Something in the view that the sheet would cover (`TODO/ui-213`): a marker or colours at any width, or a
 * Lighten preview (`TODO/ui-210`) on a phone. Folded, only the title row and the buttons stay. A marker or
 * colours fold it as they come on; a preview keeps its figures until **See the shape**.
 */
const foldable = computed(() => shown.value || (layout.layout.phone && panel.previewing))
const foldAsked = ref(false)
watch(
  [shown, () => panel.previewing],
  () => {
    foldAsked.value = shown.value
  },
  { immediate: true },
)
const folded = computed(() => foldable.value && foldAsked.value)

const scrollListeners = useAnswerInView({
  element: () => document.querySelector('[data-testid="analysis-panel"]'),
  session: () => panel.session,
  arrivals: () => panel.arrivals,
  whole: () => panel.open && !panel.covered && !folded.value,
  previewing: () => panel.previewing,
})
</script>

<template>
  <BaseSheet
    :open="panel.open && !panel.covered"
    tier="dock"
    class="analysis-panel"
    testid="analysis-panel"
    :title="panel.title"
    :help-topic="panel.helpTopic"
    :style="placement"
    :data-kind="panel.kind ?? ''"
    :data-status="panel.status"
    :data-folded="folded ? 'true' : 'false'"
    :data-previewing="panel.previewing ? 'true' : 'false'"
    v-on="scrollListeners"
    @escape="panel.close()"
  >
    <HullInputs v-if="panel.kind === 'hull'" />
    <StrengthInputs v-else-if="panel.kind === 'strength'" />
    <StressInputs v-else-if="panel.kind === 'stress'" />
    <WingInputs v-else-if="panel.kind === 'wing'" />
    <LightenInputs v-else-if="panel.kind === 'lighten' && !panel.previewing" />
    <p v-if="panel.status === 'stopped'" class="analysis-panel__stopped" role="status" data-answer-head data-testid="analysis-panel-stopped">Stopped; nothing was changed.</p>
    <ErrorLine v-if="panel.status === 'failed'" class="analysis-panel__error" :text="panel.error ?? ''" data-answer-head data-testid="analysis-panel-error" />
    <template v-else-if="card">
      <p class="analysis-panel__verdict" :class="`analysis-panel__verdict--${card.verdict.toLowerCase()}`" :data-stale="panel.stale ? 'true' : 'false'" role="status" aria-live="polite" data-answer-head data-testid="analysis-panel-verdict">
        {{ card.verdict }}
      </p>
      <dl class="analysis-panel__numbers" :data-stale="panel.stale ? 'true' : 'false'">
        <div v-for="entry in card.numbers" :key="entry.label" class="analysis-panel__number">
          <dt>{{ entry.label }}</dt>
          <dd data-testid="analysis-panel-number" :data-label="entry.label">{{ entry.value }}</dd>
        </div>
      </dl>
      <p class="analysis-panel__summary" data-testid="analysis-panel-summary">{{ card.summary }}</p>
      <p v-if="card.note" class="analysis-panel__summary" data-testid="analysis-panel-note">{{ card.note }}</p>
      <details class="analysis-panel__list" data-testid="analysis-panel-assumptions">
        <summary>Assumptions</summary>
        <ul>
          <li v-for="line in card.assumptions" :key="line">{{ line }}</li>
        </ul>
      </details>
      <details class="analysis-panel__list" data-testid="analysis-panel-not-checked">
        <summary>Not checked</summary>
        <ul>
          <li v-for="line in card.notChecked" :key="line">{{ line }}</li>
        </ul>
      </details>
    </template>
    <template v-else-if="strengthCard">
      <p v-if="lands" class="analysis-panel__lands" role="status" :data-as="lands.as" data-answer-head data-testid="analysis-panel-lands">{{ lands.line }}</p>
      <AnalysisCardBody :card="strengthCard" prefix="analysis-panel" compact :data-stale="panel.stale ? 'true' : 'false'" data-answer-head data-testid="analysis-panel-strength-result" />
      <details class="analysis-panel__list" data-testid="analysis-panel-assumptions">
        <summary>Assumptions</summary>
        <ul>
          <li v-for="line in strengthCard.assumptions" :key="line">{{ line }}</li>
        </ul>
      </details>
      <details class="analysis-panel__list" data-testid="analysis-panel-not-checked">
        <summary>Not checked</summary>
        <ul>
          <li v-for="line in strengthCard.notChecked" :key="line">{{ line }}</li>
        </ul>
      </details>
    </template>
    <div class="analysis-panel__actions">
      <BaseButton v-if="foldable" data-testid="analysis-panel-fold" :aria-expanded="folded ? 'false' : 'true'" @click="foldAsked = !foldAsked">
        {{ folded ? 'See the figures' : panel.previewing ? 'See the shape' : 'See the part' }}
      </BaseButton>
      <BaseButton v-if="markable" data-testid="analysis-panel-show-on-part" :pressed="shown" @click="toggleMarker()">
        {{ shown ? (hasField ? 'Hide colours' : 'Hide marker') : 'Show on part' }}
      </BaseButton>
      <BaseButton v-if="card && card.tilt" data-testid="analysis-panel-tilt-it" title="Open the Tilt test on the edge it tips over, at the tip angle" @click="panel.tiltIt()">
        Tilt it
      </BaseButton>
      <template v-if="panel.previewing">
        <BaseButton data-testid="analysis-panel-discard" @click="panel.discard()">Discard</BaseButton>
        <BaseButton variant="primary" :disabled="!panel.canApply" :title="lands?.as === 'features' ? 'Cut the pockets from the part, as sketches and Subtracts you can edit' : 'Put the lightened part in the project and hide the original'" data-testid="analysis-panel-apply" @click="panel.apply()">Apply</BaseButton>
      </template>
      <BaseButton v-else variant="primary" data-testid="analysis-panel-done" @click="panel.close()">Done</BaseButton>
    </div>
  </BaseSheet>
</template>

<style scoped>
/* Tablet and laptop: hung under the Operations toolbar, at the view's left (the Tilt test's place). It stops
   above the navigation controls (`TODO/ui-221`), but keeps 240px in a window too short for both, and never
   passes the window's foot. */
body :global(.sheet.analysis-panel) {
  top: var(--layout-below-top);
  right: auto;
  bottom: auto;
  left: var(--layout-below-left);
  width: min(340px, calc(100vw - 32px));
  max-height: min(
    calc(100dvh - var(--layout-below-top) - 8px),
    max(240px, calc(100dvh - var(--layout-below-top) - 8px - var(--layout-nav-reach)))
  );
  overflow-y: auto;
  /* A focused control scrolls clear of the buttons held at the foot. */
  scroll-padding-bottom: calc(var(--tap) + var(--space-3));
  border-radius: var(--radius-lg);
  background: var(--surface-1);
  /* The side padding, which the held buttons' row covers too: change it here, not in `padding`. */
  --layout-analysis-pad-x: var(--space-4);
  padding: var(--space-3) var(--layout-analysis-pad-x);
  gap: var(--space-2);
}

/* The hull's three inputs sit on one row, so its panel is a little wider (a phone keeps its full width). */
@media (min-width: 641px) {
  body :global(.sheet.analysis-panel[data-kind='hull']) {
    width: min(400px, calc(100vw - 32px));
  }

  /* The strength form has three choices on a row, so it is wider again. */
  body :global(.sheet.analysis-panel[data-kind='strength']),
  body :global(.sheet.analysis-panel[data-kind='stress']),
  body :global(.sheet.analysis-panel[data-kind='wing']),
  body :global(.sheet.analysis-panel[data-kind='lighten'][data-previewing='false']) {
    width: min(460px, calc(100vw - 32px));
  }
}

/* A marker, colours or a preview on the part (`TODO/ui-213`): the title row and the buttons stay. From tablet
   width up they make a narrow column at the view's left, the buttons stacked: the framed part is in the middle
   of the view, so a narrow card at the edge stays off it where a wide, short strip would not. */
body :global(.sheet.analysis-panel[data-folded='true'] > :not(.sheet__head, .analysis-panel__actions)) {
  display: none;
}

@media (min-width: 641px) {
  body :global(.sheet.analysis-panel[data-folded='true'][data-kind]) {
    width: 200px;
    --layout-analysis-pad-x: var(--space-3);
  }

  body :global(.sheet.analysis-panel[data-folded='true'] > .analysis-panel__actions) {
    flex-direction: column;
  }
}

.analysis-panel__stopped {
  margin: 0;
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.analysis-panel__error {
  margin: 0;
  font-size: var(--text-size-sm);
}

.analysis-panel__lands {
  margin: 0;
  font-size: var(--text-size-md);
  font-weight: var(--weight-medium);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.analysis-panel__verdict {
  margin: 0;
  font-size: var(--text-size-lg);
  font-weight: var(--weight-medium);
}

.analysis-panel__verdict--falls,
.analysis-panel__verdict--balances,
.analysis-panel__verdict--capsizes,
.analysis-panel__verdict--sinks {
  color: var(--danger);
}

[data-stale='true'] {
  opacity: 0.55;
}

.analysis-panel__numbers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2) var(--space-3);
  margin: 0;
}

.analysis-panel__number dt {
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.analysis-panel__number dd {
  margin: 0;
  font-size: var(--text-size-md);
  font-variant-numeric: tabular-nums;
}

.analysis-panel__summary {
  margin: 0;
  font-size: var(--text-size-sm);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.analysis-panel__list {
  font-size: var(--text-size-sm);
}

/* The fold's row is a full tap target. */
.analysis-panel__list > summary {
  display: flex;
  align-items: center;
  min-height: var(--tap);
  cursor: pointer;
  color: var(--text-2);
}

.analysis-panel__list ul {
  margin: 0;
  padding-left: var(--space-4);
  line-height: 1.4;
}

/* Held at the panel's foot while the rest scrolls (`TODO/ui-225`), at every width; the margins and padding cover
   the sheet's own, at the foot and at both sides, or a list's bullets show beside it (`TODO/ui-238`). */
.analysis-panel__actions {
  position: sticky;
  bottom: calc(-1 * var(--space-3));
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
  margin: 0 calc(-1 * var(--layout-analysis-pad-x)) calc(-1 * var(--space-3));
  padding: 0 var(--layout-analysis-pad-x) var(--space-3);
  background: var(--surface-1);
}

/* Phone: a short sheet along the bottom, scrolling inside itself. It docks above the Library tab and
   the Inspector's tab both: one body is always selected while it is open, so the Inspector's tab is
   always there, and it must stay reachable to edit the part under the panel. The strip lifts the sheet,
   so the same height comes off its own (`TODO/ui-229`). It is also no taller than the room between the
   Operations toolbar and the tabs (`TODO/ui-237`), with a floor of 7rem, its title and held buttons. */
@media (max-width: 640px) {
  body :global(.sheet.analysis-panel) {
    top: auto;
    bottom: calc(var(--layout-library-tab-height) + var(--layout-inspector-tab-height) + var(--layout-app-strip-height));
    left: 0;
    width: 100%;
    max-height: min(
      max(min(50dvh, 160px), calc(50dvh - var(--layout-app-strip-height))),
      max(7rem, calc(100dvh - var(--layout-below-top) - var(--layout-library-tab-height) - var(--layout-inspector-tab-height) - var(--layout-app-strip-height)))
    );
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  }

  .analysis-panel__summary {
    font-size: var(--text-size-xs);
  }
}

/* A phone held sideways, too short for the sheet under the Operations toolbar (`TODO/ui-237`): it stands
   beside the toolbar instead, from the toolbar's top down to the tabs, past the navigation toggle. Its
   buttons are not held there but scroll with the rest: the panel is as short as 110px, and held buttons,
   two rows of them at 480px wide, left no room for a 44px control above. */
@media (min-width: 480px) and (max-width: 640px) and (max-height: 449px) {
  body :global(.sheet.analysis-panel) {
    right: 0;
    left: var(--layout-beside-toolbar-left);
    width: auto;
    max-height: calc(100dvh - var(--layout-toolbar-top) - var(--layout-library-tab-height) - var(--layout-inspector-tab-height) - var(--layout-app-strip-height));
    scroll-padding-bottom: 0;
  }

  .analysis-panel__actions {
    position: static;
    margin-bottom: 0;
    padding-bottom: 0;
  }

  /* Folded (`TODO/ui-213`), it keeps to the right edge, its buttons two to a row: at the full width beside
     the toolbar it covered the marker framed in the middle of the view. */
  body :global(.sheet.analysis-panel[data-folded='true']) {
    left: auto;
    width: min(230px, calc(100vw - var(--layout-beside-toolbar-left)));
    --layout-analysis-pad-x: var(--space-3);
  }

  body :global(.sheet.analysis-panel[data-folded='true'] > .analysis-panel__actions) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
