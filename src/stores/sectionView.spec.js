// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import { useSectionViewStore } from './sectionView.js'

/** @type {[number[], number[]]} */
const BOX = [
  [0, 0, 0],
  [20, 10, 30],
]

describe('sectionView store', () => {
  /** @type {ReturnType<typeof useSectionViewStore>} */
  let s
  beforeEach(() => {
    setActivePinia(createPinia())
    s = useSectionViewStore()
  })

  it('refuses to turn on with nothing drawn', () => {
    s.turnOn()
    expect(s.on).toBe(false)
    expect(s.state).toBeNull()
  })

  it('turns on at Z, at the centre of the box', () => {
    s.setBounds(BOX)
    s.turnOn()
    expect(s.state).toEqual({ axis: 'z', offsetMm: 15, flipped: false, scope: 'all' })
    expect(s.chip).toBe('Section Z = 15 mm')
  })

  it('re-centres on an axis change and ranges to the box plus 1 mm', () => {
    s.setBounds(BOX)
    s.turnOn()
    s.setAxis('x')
    expect(s.offsetMm).toBe(10)
    expect(s.range).toEqual([-1, 21])
  })

  it('clamps a typed offset into range', () => {
    s.setBounds(BOX)
    s.turnOn()
    s.setOffset(500)
    expect(s.offsetMm).toBe(31)
    s.setOffset(Number.NaN)
    expect(s.offsetMm).toBe(31)
  })

  it('pulls an offset back when the scene moves, and says so', () => {
    s.setBounds(BOX)
    s.turnOn()
    s.setOffset(30)
    s.setBounds(/** @type {[number[], number[]]} */ ([
      [0, 0, 0],
      [20, 10, 10],
    ]))
    expect(s.offsetMm).toBe(11)
    expect(s.chip).toContain('kept inside the model')
  })

  it('turns itself off when the last body goes', () => {
    s.setBounds(BOX)
    s.turnOn()
    s.setBounds(null)
    expect(s.on).toBe(false)
  })

  it('maps flip and only-selected into the renderer state, and warns on an empty selection', () => {
    s.setBounds(BOX)
    s.turnOn()
    s.flip()
    s.setSelectedOnly(true)
    expect(s.state).toMatchObject({ flipped: true, scope: 'selected' })
    expect(s.chip).toBe('Section: nothing selected')
    s.setSelectedCount(1)
    expect(s.chip).toBe('Section Z = 15 mm')
  })

  it('yields to the Split sheet with a notice', () => {
    s.setBounds(BOX)
    s.turnOn()
    s.turnOffForSplit()
    expect(s.on).toBe(false)
    expect(s.chip).toBe('Section off while Split is open')
    s.turnOn()
    expect(s.chip).toBe('Section Z = 15 mm')
  })
})
