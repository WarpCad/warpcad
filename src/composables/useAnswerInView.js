// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where the Analyse panel is scrolled (`TODO/ui-232`). An answer somebody asked for comes up with its first
 * line at the panel's top, above the buttons held at its foot. Anything else leaves the panel where it is: a
 * result going stale, an edit working it out again, and an answer arriving under someone who is typing.
 *
 * The panel also comes back as it was left after folding or stepping aside (both lose its scroll), and a new
 * analysis, or the form coming back from a preview, starts at its head. Only the panel's own `scrollTop` is
 * written, and focus is never moved.
 *
 * @module composables/useAnswerInView
 */
import { watch } from 'vue'

/**
 * @param {object} state
 * @param {() => HTMLElement | null} state.element The panel, when it is drawn.
 * @param {() => number} state.session Counts the analyses opened.
 * @param {() => number} state.arrivals Counts the answers that were asked for.
 * @param {() => boolean} state.whole Drawn and not folded.
 * @param {() => boolean} state.previewing A preview has taken the form's place.
 * @returns {Record<string, (event: Event) => void>} Listeners for the panel's frame.
 */
export function useAnswerInView({ element, session, arrivals, whole, previewing }) {
  let keptTop = 0
  /** An answer has arrived that the panel has not yet been moved to. */
  let unseen = false
  /** The panel has just come back, and its scroll is not yet the one to remember. */
  let restoring = false
  /** @type {EventTarget | null} The field with typed text that Enter or leaving it has not yet taken. */
  let typingIn = null

  /** @param {number} top */
  function moveTo(top) {
    keptTop = top
    const panel = element()
    if (panel !== null) panel.scrollTop = top
  }

  function showAnswer() {
    const panel = element()
    if (panel === null || !whole() || !unseen) return
    unseen = false
    const head = panel.querySelector('[data-answer-head]')
    if (head === null || (typingIn !== null && typingIn === document.activeElement)) return
    const gap = Number.parseFloat(getComputedStyle(panel).rowGap) || 0
    moveTo(panel.scrollTop + head.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientTop - gap)
  }

  // In this order: a new session or a returning form starts at the head, and an answer then moves from there.
  watch(
    session,
    () => {
      unseen = false
      typingIn = null
      moveTo(0)
    },
    { flush: 'post' },
  )
  watch(
    previewing,
    (on) => {
      if (!on) moveTo(0)
    },
    { flush: 'post' },
  )
  watch(
    whole,
    (now) => {
      if (!now) return
      // A form drawn again focuses its first field, which scrolls to it: at once, or (Firefox) a frame later.
      restoring = true
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          restoring = false
          moveTo(keptTop)
          showAnswer()
        }),
      )
    },
    { flush: 'post' },
  )
  watch(
    arrivals,
    () => {
      unseen = true
      showAnswer()
    },
    { flush: 'post' },
  )

  return {
    scroll: (event) => {
      // A folded panel is too short to scroll: the browser's 0 there is not where the person left it.
      if (whole() && !restoring) keptTop = /** @type {HTMLElement} */ (event.target).scrollTop
    },
    input: (event) => {
      typingIn = event.target
    },
    // On the way down: the field's own handler asks the question, and the answer is placed before the key bubbles.
    keydownCapture: (event) => {
      if (/** @type {KeyboardEvent} */ (event).key === 'Enter') typingIn = null
    },
    pointerdown: (event) => {
      if (event.target !== typingIn) typingIn = null
    },
    focusout: () => {
      typingIn = null
    },
  }
}
