// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Panel layout between laptop and phone width (`TODO/ui-079`) — **UI state only**.
 *
 * As a window narrows, the Library column and the Operations toolbar each give up space in
 * small, separate steps instead of both jumping at the 640px phone breakpoint. Every tier and
 * every track width comes from **one** measured number, the width of `.app__body` (`W`), plus
 * whether the chat panel is open. The viewport pane width the Operations tier keys on is
 * *computed* from the target tracks, never measured, so an animating grid track can never feed
 * back into a tier decision: a window parked exactly on a breakpoint is stable with no
 * hysteresis.
 *
 * The numbers below are `TODO/ui-079` stage 1's measurement, in Chromium, Firefox and WebKit
 * at 1440×900 (the widest engine wins; Firefox renders labels widest, as `ui-015` found). The
 * same table is recorded above `.app__body` in `src/views/AppView.vue`; keep the two in step.
 *
 * | Measured (px)                                   | Chromium | WebKit | Firefox |
 * |-------------------------------------------------|----------|--------|---------|
 * | Operations row, labelled, one line (14 buttons) | 1040     | 1064   | 1072    |
 * | Operations row, icon-only 44px squares, gap 4   | 668      | 668    | 668     |
 * | `.ops` width for the labelled row in ≤ 2 lines  | 541      | 554    | 559     |
 * | `.ops` width for the icon row in ≤ 3 lines      | 250      | 250    | 250     |
 * | Orientation gizmo footprint (top-right, 12 in)  | 130×177  | 130×178| 130×179 |
 *
 * The orientation gizmo rows below measured the axis triad. `TODO/ui-158` replaced it with the shaded
 * view cube: 96px wide (the 55px-side cube in a 96px box, Home and Views buttons under it), 168px wide
 * on a coarse pointer at 600px and up. Both stay inside the 184/150px reserves below, which is why those
 * reserves did not change.
 *
 * `TODO/ui-084` stage 1 added the viewport chrome, measured the same way (the compact forms are
 * the existing ≤ 480px rules, measured at a 390px and a 470px page):
 *
 * | Measured (px)                                   | Chromium | WebKit | Firefox |
 * |-------------------------------------------------|----------|--------|---------|
 * | Navigation pad, full (bottom-left, 12 in)       | 205×188  | 209×188| 209×188 |
 * | Navigation pad, compact (8 in)                  | 190×164  | 194×164| 194×164 |
 * | Orientation gizmo, compact (8 in)               | 106×138  | 106×138| 106×138 |
 *
 * `.ops` is capped at `pane − 24 − 184` (`ui-015`'s gizmo-avoiding cap, so it can never reach
 * the gizmo whatever the tier). Hence the two Operations thresholds on the pane `P`:
 * labels while `P ≥ 559 + 208 + 5` (two lines, plus 5px for system-font variance); `TODO/ui-204`
 * replaced the old three-line icons threshold (250 + 208) with the one-row width
 * (`OPS_ICONS_MIN_PANE_PX`); below those, groups.
 *
 * @module stores/panelLayout
 */

import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

/** At or below this `.app__body` width the phone layout (bottom sheets) applies, unchanged. */
export const PHONE_MAX_WIDTH_PX = 640

/** From this width up an open chat panel is a grid column rather than a sheet (`ai-006`). */
export const CHAT_COLUMN_MIN_WIDTH_PX = 1100

/** The chat column's own track width. */
export const CHAT_COLUMN_WIDTH_PX = 340

/** The viewport pane never falls below this anywhere above phone width. */
export const PANE_MIN_WIDTH_PX = 340

/**
 * Library breakpoints, in `E` (the width Library, pane and Inspector share). A breakpoint is
 * the smallest `E` of the wider tier.
 */
export const LIBRARY_LABELS_MIN_E_PX = 1024
export const LIBRARY_ICONS_MIN_E_PX = 790

/** Library track widths. The labelled column eases 200 → 240 from its breakpoint to E = 1440. */
export const LIBRARY_LABELS_MIN_PX = 200
export const LIBRARY_LABELS_MAX_PX = 240
export const LIBRARY_LABELS_FULL_E_PX = 1440
export const LIBRARY_ICONS_PX = 72
export const LIBRARY_POPOUT_PX = 64

/** The Inspector track eases 220 → 280 between these `E` values; one form above phone. */
export const INSPECTOR_MIN_PX = 220
export const INSPECTOR_MAX_PX = 280
export const INSPECTOR_MIN_E_PX = 780
export const INSPECTOR_FULL_E_PX = 1280

/** The Operations tiers, keyed on the computed pane width (see the module doc for the sums). */
export const OPS_LABELS_MIN_PANE_PX = 772

/**
 * The smallest pane that holds the icon toolbar in **one** row (`TODO/ui-204`), measured the way
 * `ui-079` measured the old constants: in Chromium and Firefox the 15 icon buttons (Align and Split at
 * their 44px tap size, the rest `--tap-compact`, gap 4) are 716px on one line. `.ops` adds its 6px
 * padding and 1px border each side (14px) and is capped at `P − 24 − reserve`, with the full 184px
 * gizmo reserve, so `P ≥ 716 + 14 + 24 + 184 = 938`. A pane narrower than that shows the group
 * launchers rather than icons wrapped onto two or three rows (the old 458 was the three-row figure).
 *
 * That is wider than `OPS_LABELS_MIN_PANE_PX`, and the labelled row (two lines) takes every pane
 * from 772 up, so today the icons tier is never chosen: panes under 772 go straight to groups. The
 * tier stays in the types, the ranks and the CSS so that raising the labelled threshold later needs
 * no rework.
 */
export const OPS_ICONS_MIN_PANE_PX = 938

/**
 * The viewport chrome's tier (`TODO/ui-084`), keyed on the computed pane like the Operations tier.
 * From this pane width up the navigation pad and the orientation gizmo are full size; below it they
 * take their compact form. It is the smallest pane where the full 184px gizmo reserve still leaves
 * the 14-button icon toolbar on two lines: `.ops` inner width `P − 24 − 184 − 2·6 − 2·1` must hold
 * `7 × 44 + 6 × 4 = 332`, so `P ≥ 554`, which is E = 855 with no chat.
 */
export const CHROME_FULL_MIN_PANE_PX = 554

/**
 * The width the Operations toolbar leaves for the orientation gizmo at the top right, per chrome
 * tier (`.ops`'s `max-width: calc(100% − 24px − var(--layout-gizmo-reserve))`). Full: the 130px gizmo,
 * its 12px inset and `ui-015`'s 42px margin. Compact: the 106px gizmo and its 8px inset, plus a
 * 36px margin, which still leaves the toolbar 48px clear of the gizmo and keeps the tablet
 * reference's icon toolbar on two lines instead of three (P = 523.2 at 820).
 */
export const GIZMO_RESERVE_FULL_PX = 184
export const GIZMO_RESERVE_COMPACT_PX = 150

const LIBRARY_SLOPE = (LIBRARY_LABELS_MAX_PX - LIBRARY_LABELS_MIN_PX) / (LIBRARY_LABELS_FULL_E_PX - LIBRARY_LABELS_MIN_E_PX)
const INSPECTOR_SLOPE = (INSPECTOR_MAX_PX - INSPECTOR_MIN_PX) / (INSPECTOR_FULL_E_PX - INSPECTOR_MIN_E_PX)

/**
 * @typedef {'labels' | 'icons' | 'popout' | 'sheet'} LibraryTier
 * @typedef {'labels' | 'icons' | 'groups'} OpsTier
 * @typedef {'full' | 'compact'} ChromeTier
 * @typedef {'inline' | 'popup'} NavTier
 * @typedef {{
 *   phone: boolean,
 *   libraryTier: LibraryTier,
 *   libraryWidthPx: number,
 *   inspectorWidthPx: number,
 *   paneWidthPx: number,
 *   opsTier: OpsTier,
 *   chromeTier: ChromeTier,
 *   navTier: NavTier,
 *   gizmoReservePx: number,
 * }} PanelLayout
 */

/**
 * The tiers and target track widths for one `.app__body` width. Pure: no DOM, no window, and
 * no allocation beyond the one result object (the observer calls it once per frame while a
 * window edge is dragged).
 *
 * @param {{ bodyWidthPx: number, chatColumn: boolean }} input `bodyWidthPx` is `W`, in CSS px;
 *   `chatColumn` is whether the chat panel is open (it only becomes a column from 1100px).
 * @returns {PanelLayout}
 */
export function panelLayoutFor({ bodyWidthPx, chatColumn }) {
  if (bodyWidthPx <= PHONE_MAX_WIDTH_PX) {
    return {
      phone: true,
      libraryTier: 'sheet',
      libraryWidthPx: 0,
      inspectorWidthPx: 0,
      paneWidthPx: bodyWidthPx,
      // `TODO/ui-204`: the group launchers at every phone width (it was the icon row, wrapped three deep).
      opsTier: 'groups',
      // The phone keeps its own compaction (`@media (max-width: 480px)` in `NavigationChrome.vue`
      // and `OrientationGizmo.vue`) and the full reserve, exactly as before `TODO/ui-084`.
      chromeTier: 'full',
      navTier: 'popup',
      gizmoReservePx: GIZMO_RESERVE_FULL_PX,
    }
  }
  const sharedPx = chatColumn && bodyWidthPx >= CHAT_COLUMN_MIN_WIDTH_PX ? bodyWidthPx - CHAT_COLUMN_WIDTH_PX : bodyWidthPx

  const inspectorWidthPx = Math.min(
    INSPECTOR_MAX_PX,
    Math.max(INSPECTOR_MIN_PX, INSPECTOR_MIN_PX + (sharedPx - INSPECTOR_MIN_E_PX) * INSPECTOR_SLOPE),
  )

  /** @type {LibraryTier} */
  let libraryTier
  let libraryWidthPx
  if (sharedPx >= LIBRARY_LABELS_MIN_E_PX) {
    libraryTier = 'labels'
    libraryWidthPx = Math.min(LIBRARY_LABELS_MAX_PX, LIBRARY_LABELS_MIN_PX + (sharedPx - LIBRARY_LABELS_MIN_E_PX) * LIBRARY_SLOPE)
  } else if (sharedPx >= LIBRARY_ICONS_MIN_E_PX) {
    libraryTier = 'icons'
    libraryWidthPx = LIBRARY_ICONS_PX
  } else {
    libraryTier = 'popout'
    libraryWidthPx = LIBRARY_POPOUT_PX
  }

  const paneWidthPx = sharedPx - libraryWidthPx - inspectorWidthPx
  /** @type {OpsTier} */
  const opsTier =
    paneWidthPx >= OPS_LABELS_MIN_PANE_PX ? 'labels' : paneWidthPx >= OPS_ICONS_MIN_PANE_PX ? 'icons' : 'groups'
  /** @type {ChromeTier} */
  const chromeTier = paneWidthPx >= CHROME_FULL_MIN_PANE_PX ? 'full' : 'compact'
  const gizmoReservePx = chromeTier === 'full' ? GIZMO_RESERVE_FULL_PX : GIZMO_RESERVE_COMPACT_PX

  // `TODO/ui-202`: the navigation controls follow the Library. Open inline only while the Library has
  // its labels; in any narrower tier they are one popup icon. A separate field from `chromeTier`
  // (which sizes the pad and the gizmo), so the gizmo's compact form is untouched.
  /** @type {NavTier} */
  const navTier = libraryTier === 'labels' ? 'inline' : 'popup'

  return { phone: false, libraryTier, libraryWidthPx, inspectorWidthPx, paneWidthPx, opsTier, chromeTier, navTier, gizmoReservePx }
}

/**
 * How long `data-panel-animating` stays on `.app__body` after a tier change (`TODO/ui-079` stage
 * 7). It turns on the grid's 180ms track transition; the extra 40ms lets the transition finish
 * before the flag comes off, and it is also the fallback for a `transitionend` that never fires.
 */
export const PANEL_ANIMATING_MS = 220

/** How compact each Library tier is: higher is more compact. The phone sheet is the most. */
export const LIBRARY_TIER_RANK = Object.freeze({ labels: 0, icons: 1, popout: 2, sheet: 3 })

/** How compact each Operations tier is: higher is more compact. */
export const OPS_TIER_RANK = Object.freeze({ labels: 0, icons: 1, groups: 2 })

/**
 * What a change from one layout to the next calls for (`TODO/ui-079` stage 7). Pure, and no
 * allocation: the store calls it on every observed width, once per frame while an edge is dragged.
 *
 * - `none`: every tier is unchanged. The fluid tracks follow the window edge at once.
 * - `animate`: a Library, Operations or chrome tier changed above phone width, so the grid tracks
 *   ease to their new widths.
 * - `instant`: the change crosses the phone breakpoint, where the grid becomes one column and the
 *   panels become sheets; there is nothing to interpolate.
 *
 * @param {PanelLayout} prev
 * @param {PanelLayout} next
 * @returns {'none' | 'animate' | 'instant'}
 */
export function motionFor(prev, next) {
  if (prev.phone !== next.phone) return 'instant'
  // Two phone layouts always agree on every tier, so they land on `none` here.
  if (prev.libraryTier === next.libraryTier && prev.opsTier === next.opsTier && prev.chromeTier === next.chromeTier) return 'none'
  return 'animate'
}

/**
 * The content tier to render while the grid tracks animate (`TODO/ui-079` "Smoothness mechanics"):
 * shrinking swaps to the compact form **first**, so it is already in before the track narrows;
 * growing keeps the compact form until the track has widened, so the wide form never has to fit a
 * column mid-animation. Text never squashes or wraps on the way.
 *
 * @template {string} T
 * @param {Readonly<Record<T, number>>} rank how compact each tier is ({@link LIBRARY_TIER_RANK}, {@link OPS_TIER_RANK})
 * @param {T} shown the tier on screen now
 * @param {T} target the layout's tier
 * @returns {T} `target`, unless it is less compact than `shown`, in which case `shown` for now
 */
export function contentTierFor(rank, shown, target) {
  return rank[target] < rank[shown] ? shown : target
}

/**
 * The Library tier while a placement drag may be under way (`TODO/ui-079` "Resizing while something
 * is open"): a drag holds the tier it started in until `pointerup`, so a tier change never unmounts
 * the row the press began on (on touch WebKit sends the rest of the gesture to that element). Phone
 * width is taken at once: its media queries have already turned the panel into the sheet.
 *
 * @param {LibraryTier} held the tier on screen
 * @param {LibraryTier} next the tier the layout now calls for
 * @param {boolean} dragging whether a placement drag is under way
 * @returns {LibraryTier}
 */
export function libraryTierDuringDrag(held, next, dragging) {
  return dragging && next !== 'sheet' ? held : next
}

/** @returns {boolean} */
function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

/**
 * The layout store: the one measured number, whether the chat is open, and which pop-out (of
 * either panel) is open — only one at a time across both (`ui-079` stages 5–6 use it).
 *
 * It also owns the tier-change motion (stage 7): `animating` is `.app__body`'s
 * `data-panel-animating`, and `libraryContentTier` / `opsContentTier` are the tiers the panels
 * render, which trail `layout` only while a track grows ({@link contentTierFor}).
 */
export const usePanelLayoutStore = defineStore('panelLayout', () => {
  /** `.app__body` width in CSS px. Seeded synchronously so the first frame is the right tier. */
  const bodyWidthPx = ref(typeof window === 'undefined' ? 1440 : window.innerWidth)
  /** Whether the chat panel is open (`panelLayoutFor` decides whether that is a column). */
  const chatColumn = ref(false)
  /** @type {import('vue').Ref<string | null>} */
  const openPopout = ref(null)
  /**
   * Where each operation popover was last dragged to, in viewport px (`TODO/ui-087`), keyed by the
   * popover's kind. Session only and never persisted: a stale position is more often wrong than right.
   * @type {import('vue').Ref<Record<string, { left: number, top: number }>>}
   */
  const popoverPlacements = ref({})

  const layout = computed(() => panelLayoutFor({ bodyWidthPx: bodyWidthPx.value, chatColumn: chatColumn.value }))
  /**
   * Whether the observer has written once. Until it has, every change (that first write correcting
   * the `innerWidth` seed, a chat restored open at startup) is still the first render, and never
   * animates (`TODO/ui-079` stage 7).
   */
  let measured = false

  /**
   * The `ResizeObserver`'s one write. A zero or non-finite width (a detached or hidden body)
   * is ignored rather than read as "phone".
   *
   * @param {number} widthPx
   */
  function setBodyWidth(widthPx) {
    if (!Number.isFinite(widthPx) || widthPx <= 0) return
    bodyWidthPx.value = widthPx
    measured = true
  }

  /** @param {boolean} open */
  function setChatColumn(open) {
    chatColumn.value = open
  }

  /**
   * Record a popover's dragged position. An existing entry is updated in place, so a drag that
   * writes on every pointer move does not allocate.
   *
   * @param {string} kind
   * @param {number} left viewport px
   * @param {number} top viewport px
   */
  function setPopoverPlacement(kind, left, top) {
    const placed = popoverPlacements.value[kind]
    if (placed) {
      placed.left = left
      placed.top = top
    } else {
      popoverPlacements.value[kind] = { left, top }
    }
  }

  /** @param {string} kind */
  function clearPopoverPlacement(kind) {
    delete popoverPlacements.value[kind]
  }

  /** Whether the grid tracks are animating to a new tier. Never on the first render. */
  const animating = ref(false)
  /** The tiers the panels render; see {@link contentTierFor}. Seeded settled, like `layout`. */
  const libraryContentTier = ref(layout.value.libraryTier)
  const opsContentTier = ref(layout.value.opsTier)
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let animatingTimer

  /**
   * The grid tracks have reached their new widths (`.app__body`'s `transitionend`): swap the wide
   * content in. The flag stays on until its own timer, which does the same if the event never comes.
   */
  function finishTrackAnimation() {
    libraryContentTier.value = layout.value.libraryTier
    opsContentTier.value = layout.value.opsTier
  }

  /** Settle at once: no flag, the layout's tiers on screen. */
  function settle() {
    if (animatingTimer !== undefined) clearTimeout(animatingTimer)
    animatingTimer = undefined
    animating.value = false
    finishTrackAnimation()
  }

  // Synchronous, so the flag, the content swap and the new tracks land in the same render. It runs
  // for every observed width; `motionFor` returns `none` for all but a tier change.
  watch(
    layout,
    (next, prev) => {
      const motion = motionFor(prev, next)
      if (motion === 'none') return
      if (motion === 'instant' || !measured || prefersReducedMotion()) {
        settle()
        return
      }
      libraryContentTier.value = contentTierFor(LIBRARY_TIER_RANK, libraryContentTier.value, next.libraryTier)
      opsContentTier.value = contentTierFor(OPS_TIER_RANK, opsContentTier.value, next.opsTier)
      animating.value = true
      if (animatingTimer !== undefined) clearTimeout(animatingTimer)
      animatingTimer = setTimeout(settle, PANEL_ANIMATING_MS)
    },
    { flush: 'sync' },
  )

  return {
    bodyWidthPx,
    chatColumn,
    openPopout,
    popoverPlacements,
    layout,
    animating,
    libraryContentTier,
    opsContentTier,
    setBodyWidth,
    setChatColumn,
    setPopoverPlacement,
    clearPopoverPlacement,
    finishTrackAnimation,
  }
})
