// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether the phone's navigation toggle, lifted over a bottom sheet, would reach the Operations toolbar
 * (`TODO/ui-237`), and if so where it goes beside the toolbar. Measured when the toolbar, the view or what
 * covers the view's foot changes size, never per frame.
 *
 * The lifted place is worked out from the view's hidden bottom inset, not from the toggle, so docking the
 * toggle does not change the answer.
 *
 * On a phone held sideways ({@link SIDEWAYS_QUERY}) it always docks: there the panel stands beside the
 * toolbar, and an unlifted toggle at the view's foot would sit under its own popup.
 *
 * @module composables/useNavigationBesideToolbar
 */

import { onBeforeUnmount, ref, watch } from 'vue'

/** The collapsed toggle's gap above what covers the foot (`NavigationChrome.vue`), its size, and the room kept. */
const FOOT_GAP_PX = 8
const TOGGLE_PX = 44
const CLEAR_PX = 4
/** The media query under which the Analyse panel stands beside the toolbar (`AnalysisPanel.vue`, `AppView.vue`). */
const SIDEWAYS_QUERY = '(min-width: 480px) and (max-width: 640px) and (max-height: 449px)'

/**
 * @param {() => boolean} isOpen Whether the sheet the toggle is lifted over is up.
 * @returns {import('vue').Ref<number | null>} The toggle's left edge beside the toolbar, in CSS px from the
 *   view's left, or `null` where it stays lifted.
 */
export function useNavigationBesideToolbar(isOpen) {
  const leftPx = ref(/** @type {number | null} */ (null))
  /** @type {ResizeObserver | null} */
  let sizes = null

  function measure() {
    const view = document.querySelector('[data-testid="viewport"]')
    const toolbar = document.querySelector('[data-testid="operations-toolbar"]')
    const covered = document.querySelector('.viewport__covered')
    const box = toolbar?.getBoundingClientRect()
    if (!view || !covered || !box || box.width === 0) {
      leftPx.value = null
      return
    }
    const liftedTopPx = covered.getBoundingClientRect().top - FOOT_GAP_PX - TOGGLE_PX
    const docks = liftedTopPx < box.bottom + CLEAR_PX || window.matchMedia?.(SIDEWAYS_QUERY).matches === true
    leftPx.value = docks ? Math.round(box.right - view.getBoundingClientRect().left + FOOT_GAP_PX) : null
  }

  function stop() {
    sizes?.disconnect()
    sizes = null
    leftPx.value = null
  }

  watch(
    isOpen,
    (open) => {
      stop()
      if (!open || typeof ResizeObserver === 'undefined') return
      sizes = new ResizeObserver(measure)
      for (const selector of ['[data-testid="viewport"]', '[data-testid="operations-toolbar"]', '.viewport__covered']) {
        const element = document.querySelector(selector)
        if (element !== null) sizes.observe(element)
      }
      measure()
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(stop)

  return leftPx
}
