// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'

import NavigationChrome from './NavigationChrome.vue'
import { usePanelLayoutStore } from '../../stores/panelLayout.js'
import { useSectionViewStore } from '../../stores/sectionView.js'
import { useSettingsStore } from '../../stores/settings.js'
import { useSplitSheetStore } from '../../stores/splitSheet.js'

// The popup is teleported to <body>, so it outlives a wrapper that is not unmounted.
enableAutoUnmount(afterEach)

/**
 * The navigation controls collapse to one popup icon whenever the Library is not in its labelled
 * tier (`TODO/ui-202`), and to the same icon at laptop width once the user folds them (`ui-163`).
 */
describe('NavigationChrome popup (TODO/ui-202)', () => {
  /** @type {ReturnType<typeof usePanelLayoutStore>} */
  let layout
  /** @type {ReturnType<typeof useSettingsStore>} */
  let settings

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    layout = usePanelLayoutStore()
    settings = useSettingsStore()
    document.body.innerHTML = ''
  })

  /** @param {number} width @param {Record<string, unknown>} [props] */
  function mountAt(width, props = {}) {
    layout.setBodyWidth(width)
    return mount(NavigationChrome, { props: { dragMode: 'orbit', ...props }, attachTo: document.body })
  }

  const byId = (/** @type {string} */ id) => document.body.querySelector(`[data-testid="${id}"]`)
  const toggle = () => /** @type {HTMLButtonElement} */ (byId('nav-expand-toggle'))
  const press = async (/** @type {Element | null} */ el) => {
    if (!el) throw new Error('press: no such element')
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))
    const button = /** @type {HTMLElement} */ (el)
    button.click()
    await nextTick()
    await nextTick()
  }

  it('at laptop width the cluster is inline and there is no popup icon', () => {
    mountAt(1440)
    expect(byId('nav-step-up')).not.toBeNull()
    expect(byId('nav-fold')).not.toBeNull()
    expect(toggle()).toBeNull()
  })

  it.each([390, 820, 1023])('at %ipx the cluster starts as one popup icon, closed', (width) => {
    mountAt(width)
    expect(toggle()).not.toBeNull()
    expect(toggle().getAttribute('aria-label')).toBe('Navigation controls')
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(byId('nav-step-up')).toBeNull()
    expect(byId('nav-mode-orbit')).toBeNull()
  })

  it('the icon shows the active drag mode', async () => {
    const w = mountAt(390)
    expect(byId('nav-expand-word')?.textContent).toBe('Orbit')
    await w.setProps({ dragMode: 'pan' })
    expect(byId('nav-expand-word')?.textContent).toBe('Pan')
    await w.setProps({ dragMode: 'select' })
    expect(byId('nav-expand-word')?.textContent).toBe('Select')
  })

  it('a tap opens the popup with every control and takes the shared popout slot', async () => {
    mountAt(390)
    await press(toggle())
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    expect(layout.openPopout).toBe('nav:chrome')
    for (const id of ['nav-mode-orbit', 'nav-mode-pan', 'nav-mode-select', 'nav-settings-gear', 'nav-step-up', 'nav-step-down', 'nav-step-left', 'nav-step-right', 'nav-reset', 'nav-zoom-in', 'nav-zoom-out', 'nav-fold']) {
      expect(byId(id), id).not.toBeNull()
    }
  })

  it('a second tap on the icon closes it', async () => {
    mountAt(390)
    await press(toggle())
    await press(toggle())
    expect(byId('nav-step-up')).toBeNull()
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(layout.openPopout).toBeNull()
  })

  it('Escape closes it and focus returns to the icon', async () => {
    mountAt(390)
    await press(toggle())
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick()
    await nextTick()
    expect(byId('nav-step-up')).toBeNull()
    expect(layout.openPopout).toBeNull()
    expect(document.activeElement).toBe(toggle())
  })

  it('a press outside closes it and is not swallowed', async () => {
    mountAt(390)
    const outside = document.createElement('div')
    document.body.appendChild(outside)
    let reached = false
    outside.addEventListener('pointerdown', () => {
      reached = true
    })
    await press(toggle())
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))
    await nextTick()
    await nextTick()
    expect(reached).toBe(true)
    expect(byId('nav-step-up')).toBeNull()
    expect(layout.openPopout).toBeNull()
  })

  it('pad, zoom and mode presses emit and leave it open', async () => {
    const w = mountAt(390)
    await press(toggle())
    await press(byId('nav-step-up'))
    await press(byId('nav-step-up'))
    await press(byId('nav-zoom-in'))
    await press(byId('nav-mode-pan'))
    await press(byId('nav-reset'))
    expect(w.emitted('step')).toEqual([['up'], ['up']])
    expect(w.emitted('zoom')).toEqual([['in']])
    expect(w.emitted('mode')).toEqual([['pan']])
    expect(w.emitted('reset')).toHaveLength(1)
    expect(byId('nav-step-up')).not.toBeNull()
    expect(layout.openPopout).toBe('nav:chrome')
  })

  it('opening a Library or Operations pop-out closes it, and opening it closes theirs', async () => {
    mountAt(390)
    await press(toggle())
    layout.openPopout = 'library-section:basic'
    await nextTick()
    await nextTick()
    expect(byId('nav-step-up')).toBeNull()
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    layout.openPopout = 'ops-group:boolean'
    await press(toggle())
    expect(layout.openPopout).toBe('nav:chrome')
    expect(byId('nav-step-up')).not.toBeNull()
  })

  it('at laptop width the fold button collapses the cluster to the same icon, remembered', async () => {
    mountAt(1440)
    await press(byId('nav-fold'))
    expect(settings.navFolded).toBe(true)
    expect(byId('nav-step-up')).toBeNull()
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    await press(toggle())
    expect(byId('nav-step-up')).not.toBeNull()
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
  })

  it('a folded laptop cluster offers the way back inline from inside its popup', async () => {
    mountAt(1440)
    await press(byId('nav-fold'))
    await press(toggle())
    expect(byId('nav-fold')).toBeNull()
    await press(byId('nav-unfold'))
    expect(settings.navFolded).toBe(false)
    expect(toggle()).toBeNull()
    expect(byId('nav-step-up')).not.toBeNull()
    expect(layout.openPopout).toBeNull()
  })

  it('folding from the popup at phone width closes it and keeps the icon', async () => {
    mountAt(390)
    await press(toggle())
    await press(byId('nav-fold'))
    expect(byId('nav-step-up')).toBeNull()
    expect(toggle()).not.toBeNull()
    expect(layout.openPopout).toBeNull()
  })

  it('widening past the labelled tier brings the cluster back inline and closes the popup', async () => {
    mountAt(390)
    await press(toggle())
    layout.setBodyWidth(1440)
    await nextTick()
    await nextTick()
    expect(toggle()).toBeNull()
    expect(byId('nav-step-up')).not.toBeNull()
    expect(layout.openPopout).toBeNull()
  })

  it('a raise, a sketch or a sketch sheet closes an open popup', async () => {
    const w = mountAt(390)
    await press(toggle())
    await w.setProps({ raised: true })
    await nextTick()
    expect(byId('nav-step-up')).toBeNull()
    await press(toggle())
    await w.setProps({ sketching: true })
    await nextTick()
    expect(byId('nav-step-up')).toBeNull()
  })

  it('sketching hides the drag-mode row inside the popup, as inline', async () => {
    mountAt(390, { sketching: true })
    await press(toggle())
    expect(byId('nav-mode-orbit')).toBeNull()
    expect(byId('nav-step-up')).not.toBeNull()
  })

  it('the preset menu opens inside the popup and a choice closes only the menu', async () => {
    mountAt(390)
    await press(toggle())
    await press(byId('nav-settings-gear'))
    expect(byId('nav-settings-panel')).not.toBeNull()
    await press(byId('nav-preset-shift-or-right-pans'))
    expect(byId('nav-settings-panel')).toBeNull()
    expect(byId('nav-step-up')).not.toBeNull()
  })

  describe('the Section button (TODO/ui-203)', () => {
    /** @type {ReturnType<typeof useSectionViewStore>} */
    let section
    beforeEach(() => {
      section = useSectionViewStore()
      section.bounds = [
        [0, 0, 0],
        [10, 10, 10],
      ]
    })
    const button = () => /** @type {HTMLButtonElement} */ (byId('section-toggle'))

    it('sits in the mode row after Select and before the gear, inline at laptop width', () => {
      mountAt(1440)
      const ids = [...(byId('nav-mode-orbit')?.parentElement?.children ?? [])].map((el) => el.getAttribute('data-testid'))
      expect(ids).toEqual(['nav-mode-orbit', 'nav-mode-pan', 'nav-mode-select', 'section-toggle', 'nav-settings-gear'])
    })

    it('is inside the popup at phone width, not beside the icon', async () => {
      mountAt(390)
      expect(button()).toBeNull()
      await press(toggle())
      expect(button()).not.toBeNull()
    })

    it('turns the cut on and off, and shows pressed', async () => {
      mountAt(1440)
      expect(button().getAttribute('aria-pressed')).toBe('false')
      await press(button())
      expect(section.on).toBe(true)
      expect(button().getAttribute('aria-pressed')).toBe('true')
      await press(button())
      expect(section.on).toBe(false)
    })

    it('is disabled, with its reason, until a body is drawn and while the Split sheet is open', async () => {
      section.bounds = null
      mountAt(1440)
      expect(button().disabled).toBe(true)
      expect(button().title).toMatch(/Add a body/)
      section.bounds = [
        [0, 0, 0],
        [1, 1, 1],
      ]
      await nextTick()
      expect(button().disabled).toBe(false)
      useSplitSheetStore().isOpen = true
      await nextTick()
      expect(button().disabled).toBe(true)
      expect(button().title).toMatch(/Split/)
    })

    it('goes away with the mode row while sketching, and is left out of the Shared view', async () => {
      const w = mountAt(1440, { sketching: true })
      expect(button()).toBeNull()
      await w.setProps({ sketching: false, canSection: false })
      expect(button()).toBeNull()
    })

    it('puts a "section on" badge on the collapsed icon only while a section is on', async () => {
      mountAt(390)
      expect(byId('nav-section-badge')).toBeNull()
      section.toggle()
      await nextTick()
      expect(byId('nav-section-badge')).not.toBeNull()
      section.turnOff()
      await nextTick()
      expect(byId('nav-section-badge')).toBeNull()
    })

    it('opens the panel inside the navigation controls, and has no badge when the cluster is inline', async () => {
      mountAt(1440)
      await press(button())
      expect(byId('section-panel')).not.toBeNull()
      expect(byId('navigation-chrome')?.contains(byId('section-panel'))).toBe(true)
      expect(byId('nav-section-badge')).toBeNull()
    })
  })
})
