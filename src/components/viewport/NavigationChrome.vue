<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Its aria-pressed buttons stay hand-built (ui-122): they are icon toggles in a floating cluster (and a preset picker), not a labelled single-choice row, so SegmentedToggle's radio model does not fit. -->
<script setup>
/**
 * On-screen orbit / pan / zoom controls.
 *
 * This component exists because of one specific line in SECOND-ATTEMPT.md's stop
 * note: *"clicking dragging in the 3D viewport just rotates the base grid"* —
 * orbit-only navigation with no independently reachable pan or zoom. CLAUDE.md
 * turned that into a hard rule: the viewport needs navigation chrome "reachable
 * without a keyboard", because a touch device has none.
 *
 * Every button here emits an event the parent turns into a call on the *same*
 * `src/render/camera.js` model that pointer-drag drives — one camera state, two
 * input paths, never two parallel implementations.
 *
 * The direction pad acts in whichever drag mode is active, so the mode toggle
 * changes what both the pad *and* a viewport drag do — that is what keeps the
 * on-screen control and the gesture honestly equivalent rather than two
 * different features that happen to look alike.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import IconButton from '../controls/IconButton.vue'
import BasePopover from '../layout/BasePopover.vue'
import { MOUSE_NAV_PRESETS, useSettingsStore } from '../../stores/settings.js'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { useCollisionWatchStore } from '../../stores/collisionWatch.js'
import { useSectionViewStore } from '../../stores/sectionView.js'
import { useSectionBlocked } from '../../composables/useSectionBlocked.js'
import SectionPanel from './SectionPanel.vue'

/**
 * The layout store decides the form (`TODO/ui-202`): `chromeTier` sizes the pad (the tablet's narrow
 * pane, `ui-084`), `navTier` says whether the cluster is open inline (the Library has its labels) or
 * one popup icon (every narrower Library tier). Never measured here.
 */
const panelLayout = usePanelLayoutStore()
const chromeTier = computed(() => panelLayout.layout.chromeTier)
const navTier = computed(() => panelLayout.layout.navTier)

/** The shared `openPopout` slot's id for this popup, so it and the Library and Operations pop-outs close each other. */
const POPOUT_ID = 'nav:chrome'

const props = defineProps({
  dragMode: {
    type: /** @type {import('vue').PropType<'orbit' | 'pan' | 'select'>} */ (String),
    required: true,
  },
  /**
   * Whether the **Select** drag mode is offered (`TODO/io-016`). The Shared view shows someone
   * else's project with nothing selectable, so a mode that drags a selection box would be a
   * control that does nothing; it is left out there, and the rest of the pad is unchanged.
   */
  canSelect: { type: Boolean, default: true },
  /**
   * Whether the **Section** button is offered (`TODO/ui-203`). Like Select it is left out of the
   * Shared view's presentation, which shows the model and nothing to cut.
   */
  canSection: { type: Boolean, default: true },
  /**
   * Whether the sketch editor is open (`TODO/sketch-001`).
   *
   * While it is, a plain drag *draws* rather than orbits or pans, so the drag-mode row
   * below would be selecting between three things none of which are happening, and the
   * mouse-nav preset beside it configures the very gesture that has been reclaimed. The
   * whole row is hidden for the duration rather than disabled, and the pad below pans.
   * (A deliberate departure from the disabled-not-hidden rule, found by `ui-020`'s drive: that
   * rule is for operation buttons, where "needs operands" is information.)
   *
   * There is no Sketch toggle here: a sketch is a primitive, entered from the Library or from the
   * Inspector's **Edit sketch**, never from navigation chrome.
   */
  sketching: { type: Boolean, default: false },
  /**
   * Whether an open phone-width sheet has pushed this cluster up off the bottom edge
   * (`TODO/ui-046`). The popup icon rides the raise (the lift is the layout's own inset); a
   * change closes an open popup, so a popup opened for one sheet does not come back over the
   * next. Before `ui-202` this prop also folded the cluster; the phone is now always the icon.
   */
  raised: { type: Boolean, default: false },
  /**
   * Whether the sketch editor's Slices/Extrude sheet is open (`TODO/sketch-001`). On a narrow
   * *viewport* the icon lifts above the sheet (a container query, so it holds at tablet too).
   */
  sketchSheet: { type: Boolean, default: false },
})

const emit = defineEmits(['step', 'zoom', 'mode', 'reset'])

// While sketching, a plain drag draws and the direction pad pans: orbit is
// suspended, so the pad must not claim to orbit either.
const verb = computed(() => (props.sketching || props.dragMode === 'pan' ? 'Pan' : 'Orbit'))

/** What the collapsed icon shows: the mode a drag (or the pad) does now. */
const MODE_ICONS = Object.freeze({
  orbit: { glyph: '⟳', word: 'Orbit' },
  pan: { glyph: '✥', word: 'Pan' },
  select: { glyph: '⬚', word: 'Select' },
})
const modeIcon = computed(() => MODE_ICONS[props.sketching ? 'pan' : props.dragMode] ?? MODE_ICONS.orbit)

// TODO/ui-019: the mouse-navigation preset is read straight from the settings store.
const settings = useSettingsStore()
/** `TODO/ui-178`: the ⚙ menu's **Show collisions** switch. */
const collisions = useCollisionWatchStore()
const settingsOpen = ref(false)

/** `TODO/ui-203`: the **Section** button is a view control, so it lives in the mode row. */
const section = useSectionViewStore()
const sectionBlocked = useSectionBlocked(() => props.sketching)
const sectionTitle = computed(() => sectionBlocked.value || 'Cut the model open (Shift+S)')

function toggleSection() {
  if (sectionBlocked.value) return
  section.toggle()
}

function toggleSettings() {
  settingsOpen.value = !settingsOpen.value
}

/** @param {string} id */
function choosePreset(id) {
  settings.setMouseNavPreset(id)
  // Closing on selection keeps the menu from lingering over the viewport
  // for the drag the user is about to make to try the new preset out.
  settingsOpen.value = false
}

/**
 * Collapsed to the popup icon: in every Library tier below the labelled one (`ui-202` replaces
 * `ui-046`'s raised fold, `ui-124`'s narrow-canvas fold and the sketch editor's fold, all of which
 * only ever applied there), and at laptop width once the user has folded it (`ui-163`).
 */
const collapsed = computed(() => navTier.value === 'popup' || settings.navFolded)

/** Whether the popup is showing: it holds the shared slot. */
const popupOpen = computed(() => collapsed.value && panelLayout.openPopout === POPOUT_ID)

/** The icon, for the popover's anchor and to return focus to. */
const toggleRef = ref(/** @type {{ el: HTMLElement | null, focus: () => void } | null} */ (null))
const anchorEl = computed(() => toggleRef.value?.el ?? null)

/** BasePopover's props while collapsed; the inline wrapper is a bare `div` and takes none. */
const wrapperProps = computed(() =>
  /** @type {any} */ (
    collapsed.value ? { open: true, testid: 'nav-popup', title: 'Navigation controls', anchor: anchorEl.value, placement: 'top-start' } : {}
  ),
)

function closePopup() {
  if (panelLayout.openPopout === POPOUT_ID) panelLayout.openPopout = null
  settingsOpen.value = false
}

/** Close from the popover (Escape or a press outside): focus returns to the icon unless it went elsewhere. */
function onPopoverClose() {
  const frame = document.activeElement
  const wasInside = !frame || frame === document.body || Boolean(frame.closest('[data-testid="nav-popup"]'))
  closePopup()
  if (wasInside) toggleRef.value?.focus()
}

function toggleExpanded() {
  if (popupOpen.value) closePopup()
  else panelLayout.openPopout = POPOUT_ID
}

/**
 * The fold button: at laptop width, put the cluster away into the popup icon (remembered, `ui-163`).
 * In the popup form it only closes the popup, which is already the cluster's form.
 */
function foldAway() {
  if (navTier.value === 'inline') settings.setNavFolded(true)
  closePopup()
}

/** At laptop width, a folded cluster's popup offers the way back to the inline form. */
function unfold() {
  settings.setNavFolded(false)
  closePopup()
}

// A raise, a sketch or its sheet changes what is under the popup: close it rather than let it come back.
watch(
  () => [props.raised, props.sketching, props.sketchSheet],
  () => closePopup(),
)
// Back to the inline form (a wider window, an unfold): the slot is given back.
watch(collapsed, (now) => {
  if (!now) closePopup()
})
onBeforeUnmount(closePopup)

/** @type {ReadonlyArray<{dir: string, glyph: string, cell: string}>} */
const STEPS = Object.freeze([
  { dir: 'up', glyph: '▲', cell: 'up' },
  { dir: 'left', glyph: '◀', cell: 'left' },
  { dir: 'right', glyph: '▶', cell: 'right' },
  { dir: 'down', glyph: '▼', cell: 'down' },
])
</script>

<template>
  <div
    class="chrome"
    :class="{
      'chrome--raised': raised,
      'chrome--sketching': sketching,
      'chrome--sketch-sheet': sketchSheet,
      'chrome--collapsed': collapsed,
    }"
    data-testid="navigation-chrome"
    :data-drag-mode="dragMode"
    :data-chrome-tier="chromeTier"
    :data-nav-tier="navTier"
  >
    <!-- TODO/ui-202: the one icon, in the corner the full cluster used to fill. Its glyph is the drag
         mode, so the mode reads without opening it. Same test id as the old ✥ View toggle. -->
    <IconButton
      v-if="collapsed"
      ref="toggleRef"
      bordered
      class="chrome__expand"
      label="Navigation controls"
      :expanded="popupOpen"
      data-testid="nav-expand-toggle"
      @click="toggleExpanded"
    >
      <span class="chrome__expand-glyph" aria-hidden="true">{{ modeIcon.glyph }}</span>
      <span class="chrome__expand-word" data-testid="nav-expand-word" aria-hidden="true">{{ modeIcon.word }}</span>
      <!-- TODO/ui-203: a cut model is never unexplained while the cluster is put away. -->
      <span v-if="section.on && canSection" class="chrome__badge" data-testid="nav-section-badge" role="img" aria-label="Section on" />
    </IconButton>

    <!-- The cluster, once: inline, or as the popup above the icon. A popover is created only while
         open, and its Escape and outside-press closing are BasePopover's. -->
    <component
      :is="collapsed ? BasePopover : 'div'"
      v-if="!collapsed || popupOpen"
      v-bind="wrapperProps"
      @close="onPopoverClose"
    >
      <div class="chrome__cluster" :class="{ 'chrome__cluster--popup': collapsed }">
        <div v-if="!sketching" class="chrome__modes" role="group" aria-label="Viewport drag mode">
          <BaseButton
            size="compact"
            class="chrome__mode"
            :variant="dragMode === 'orbit' ? 'primary' : 'default'"
            :aria-pressed="dragMode === 'orbit'"
            data-testid="nav-mode-orbit"
            title="Drag to orbit"
            @click="emit('mode', 'orbit')"
          >
            Orbit
          </BaseButton>
          <BaseButton
            size="compact"
            class="chrome__mode"
            :variant="dragMode === 'pan' ? 'primary' : 'default'"
            :aria-pressed="dragMode === 'pan'"
            data-testid="nav-mode-pan"
            title="Drag to pan"
            @click="emit('mode', 'pan')"
          >
            Pan
          </BaseButton>
          <BaseButton
            v-if="canSelect"
            size="compact"
            class="chrome__mode"
            :variant="dragMode === 'select' ? 'primary' : 'default'"
            :aria-pressed="dragMode === 'select'"
            data-testid="nav-mode-select"
            title="Drag a box to select several bodies (TODO/ui-024)"
            aria-label="Drag to select"
            @click="emit('mode', 'select')"
          >
            Select
          </BaseButton>
          <BaseButton
            v-if="canSection"
            size="compact"
            class="chrome__mode chrome__section"
            :variant="section.on ? 'primary' : 'default'"
            :aria-pressed="section.on ? 'true' : 'false'"
            :disabled="sectionBlocked !== '' && !section.on"
            :title="sectionTitle"
            :aria-label="sectionTitle"
            data-testid="section-toggle"
            @click="toggleSection"
          >
            Section
          </BaseButton>
          <IconButton
            bordered
            size="compact"
            class="chrome__gear"
            label="View settings"
            :aria-expanded="settingsOpen"
            data-testid="nav-settings-gear"
            @click="toggleSettings"
          >
            ⚙
          </IconButton>
        </div>

        <div v-if="settingsOpen" class="chrome__presets" data-testid="nav-settings-panel">
          <div class="chrome__preset-list" role="group" aria-label="Mouse navigation preset">
            <BaseButton
              v-for="preset in MOUSE_NAV_PRESETS"
              :key="preset.id"
              size="compact"
              align="start"
              class="chrome__preset"
              :variant="settings.mouseNavPreset === preset.id ? 'primary' : 'default'"
              :aria-pressed="settings.mouseNavPreset === preset.id"
              :data-testid="`nav-preset-${preset.id}`"
              @click="choosePreset(preset.id)"
            >
              {{ preset.label }}
            </BaseButton>
          </div>
          <!-- TODO/ui-178. Not in the Shared view, where nothing can be moved. The menu stays open, so
               the switch is seen to change. -->
          <BaseButton
            v-if="canSelect"
            size="compact"
            class="chrome__switch"
            role="switch"
            :aria-checked="collisions.on"
            data-testid="show-collisions"
            @click="collisions.setOn(!collisions.on)"
          >
            <span>Show collisions</span>
            <span aria-hidden="true">{{ collisions.on ? 'On' : 'Off' }}</span>
          </BaseButton>
        </div>

        <div class="chrome__row">
          <div class="chrome__pad" role="group" :aria-label="`${verb} the camera`">
            <IconButton
              v-for="step in STEPS"
              :key="step.dir"
              bordered
              class="chrome__btn"
              :style="{ gridArea: step.cell }"
              :label="`${verb} camera ${step.dir}`"
              :data-testid="`nav-step-${step.dir}`"
              @click="emit('step', step.dir)"
            >
              {{ step.glyph }}
            </IconButton>
            <IconButton
              bordered
              class="chrome__btn chrome__btn--reset"
              style="grid-area: center"
              label="Reset camera position, zoom and orientation"
              data-testid="nav-reset"
              @click="emit('reset')"
            >
              ⌂
            </IconButton>
          </div>

          <div class="chrome__zoom" role="group" aria-label="Zoom">
            <IconButton bordered class="chrome__btn" label="Zoom in" data-testid="nav-zoom-in" @click="emit('zoom', 'in')">
              +
            </IconButton>
            <IconButton bordered class="chrome__btn" label="Zoom out" data-testid="nav-zoom-out" @click="emit('zoom', 'out')">
              −
            </IconButton>
            <!-- TODO/ui-163: the fold button takes the zoom column's spare third slot, so no pad or zoom
                 button moves. Bottom, not top: under Select and the gear it took 1.75% of the taps
                 `ui-149` scatters around Select (`nav-chrome-tap.e2e.js`). At laptop width it folds the
                 cluster into the popup icon; a folded cluster's popup offers the way back instead. -->
            <IconButton
              v-if="navTier === 'inline' && settings.navFolded"
              bordered
              class="chrome__btn chrome__fold"
              label="Keep navigation controls open"
              data-testid="nav-unfold"
              @click="unfold"
            >
              <span aria-hidden="true">⌃</span>
            </IconButton>
            <IconButton
              v-else
              bordered
              class="chrome__btn chrome__fold"
              label="Hide navigation controls"
              data-testid="nav-fold"
              @click="foldAway"
            >
              <span aria-hidden="true">⌄</span>
            </IconButton>
          </div>
        </div>
      </div>
    </component>
    <!-- TODO/ui-203: the Section panel opens beside the cluster (or the icon); the phone's sheet is its own. -->
    <SectionPanel v-if="canSection" />
  </div>
</template>

<style scoped>
.chrome {
  position: absolute;
  left: calc(12px + var(--layout-safe-left));
  bottom: calc(12px + var(--layout-viewport-bottom-inset) + var(--layout-placement-chip-room));
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
  box-shadow: var(--shadow-overlay);
}

/* TODO/ui-202: collapsed, the corner holds just the one icon button, with no frame of its own. The
   popup is teleported to the body (BasePopover), so nothing here grows the footprint over the canvas. */
.chrome.chrome--collapsed {
  left: calc(8px + var(--layout-safe-left));
  bottom: calc(8px + var(--layout-viewport-bottom-inset) + var(--layout-placement-chip-room));
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  backdrop-filter: none;
  box-shadow: none;
}

.chrome__cluster {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

/* The nav buttons are `IconButton` and `BaseButton`: the look (outline, fill, hover, focus ring) is
   theirs. What stays here is size and placement. */

/* The one icon: a --tap square holding the mode's glyph over its name (ui-128 #2's pattern). */
.chrome .chrome__expand {
  position: relative;
  width: var(--tap);
  height: var(--tap);
  grid-auto-flow: row;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 0;
  padding: 0;
  line-height: 1;
  font-size: var(--text-size-xl);
  box-shadow: var(--shadow-overlay);
}

/* TODO/ui-203: the dot that says a section is on while the icon is all that shows. */
.chrome__badge {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 10px;
  height: 10px;
  border-radius: var(--radius-round);
  background: var(--accent);
  border: 2px solid var(--surface-1);
  pointer-events: none;
}

.chrome__expand-word {
  font-size: var(--text-size-2xs);
  font-weight: var(--weight-medium);
}

.chrome__cluster .chrome__gear[aria-expanded='true'] {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.chrome__modes {
  display: flex;
  /* TODO/ui-149: 12 px between the mode buttons (ui-135 had 6), so a fingertip scattered around one rarely lands on its neighbour. */
  gap: var(--space-5);
}

.chrome__cluster .chrome__mode {
  flex: 1;
  min-width: 0;
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  font-size: var(--text-size-sm);
}

/* TODO/ui-203: the longest label in the row keeps its own width, so "Section" is never clipped. */
.chrome__cluster .chrome__mode.chrome__section {
  flex: 0 0 auto;
}

.chrome__cluster .chrome__gear {
  flex: 0 0 auto;
  width: var(--tap);
  height: var(--tap);
  min-height: var(--tap);
  font-size: var(--text-size-lg);
}

/* Inline, the menu opens upward from the modes row so it never reaches toward the orientation
   gizmo (top-right) or grows the cluster's footprint while closed. */
.chrome__presets {
  position: absolute;
  left: 0;
  bottom: 100%;
  margin-bottom: 6px;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  min-width: 220px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
  box-shadow: var(--shadow-overlay);
}

/* In the popup the menu opens in the flow under the modes row: the popover scrolls rather than clips it. */
.chrome__cluster--popup .chrome__presets {
  position: static;
  margin: 0;
  padding: 0;
  min-width: 0;
  border: 0;
  background: none;
  backdrop-filter: none;
  box-shadow: none;
}

.chrome__preset-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.chrome__cluster .chrome__preset {
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  font-size: var(--text-size-sm);
}

/* TODO/ui-178: a full 44 px row at every width, with its state at the far end. */
.chrome__cluster .chrome__switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: var(--tap);
  padding: 0 var(--space-4h);
  font-size: var(--text-size-sm);
}

.chrome__row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.chrome__pad {
  display: grid;
  grid-template-areas:
    '. up .'
    'left center right'
    '. down .';
  gap: var(--space-1);
}

.chrome__zoom {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

/* TODO/ui-163: the zoom column is three buttons tall, as tall as the pad, so its top button sits
   right under Select and the gear. A fingertip aimed at Select then lands on it (`ui-149`'s scatter,
   `nav-chrome-tap.e2e.js`: 3.3% with the column flush under the mode row, 2.5% at a 10px clearance,
   against a 2% bound, and 0 at 14px). So the column starts 8px lower and the Zoom in and out buttons are
   2px shorter than the pad's (the touch floor `viewport-scaffold.e2e.js` asserts), which pays for it: the
   column stays exactly the pad's height. The fold button keeps the pad button's full size. */
.chrome__cluster .chrome__zoom {
  margin-top: var(--space-4);
  gap: 0;
}

.chrome__cluster .chrome__zoom .chrome__btn:not(.chrome__fold) {
  height: calc(var(--tap) - 2px);
}

/* The fold button sits in the zoom column's bottom slot. */
.chrome__cluster .chrome__fold {
  font-size: var(--text-size-xl);
}

.chrome__cluster .chrome__btn {
  font-size: var(--text-size-lg);
  line-height: 1;
}

.chrome__cluster .chrome__btn--reset {
  font-size: var(--text-size-xl);
}

/* TODO/sketch-001: with the Slices/Extrude sheet open on a narrow viewport (phone, and the tablet's
   390px column) the icon lifts above the sheet (capped at 24% by `SketchPanelSheet.vue`). This is the
   lift only: `ui-046`'s raised fold, `ui-124`'s narrow-canvas fold and the sketch editor's fold are
   all the popup icon now (`ui-202`), decided by `navTier`. */
@container viewport (max-width: 520px) {
  .chrome--sketch-sheet {
    bottom: calc(8px + var(--layout-viewport-bottom-inset) + var(--layout-placement-chip-room) + 24%);
  }
}
</style>
